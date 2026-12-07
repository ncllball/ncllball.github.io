const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const z = require("zod/v4");

const DEFAULT_CWD = process.env.CODEX_HANDOFF_DEFAULT_CWD || "C:\\NCLL\\ncllball.github.io";
const DEFAULT_TIMEOUT_MS = Number(process.env.CODEX_HANDOFF_TIMEOUT_MS || 20 * 60 * 1000);
const MAX_LOG_CHARS = Number(process.env.CODEX_HANDOFF_MAX_LOG_CHARS || 120000);

function truncateMiddle(text, maxChars = MAX_LOG_CHARS) {
  if (!text || text.length <= maxChars) return text || "";
  const keep = Math.floor((maxChars - 80) / 2);
  return `${text.slice(0, keep)}\n\n[... truncated ${text.length - maxChars} chars ...]\n\n${text.slice(-keep)}`;
}

function resolveCwd(cwd) {
  const resolved = path.resolve(cwd || DEFAULT_CWD);
  if (!fs.existsSync(resolved)) {
    throw new Error(`cwd does not exist: ${resolved}`);
  }
  if (!fs.statSync(resolved).isDirectory()) {
    throw new Error(`cwd is not a directory: ${resolved}`);
  }
  return resolved;
}

// ---- Tower link staging --------------------------------------------------
// Codex's Windows sandbox runs as CodexSandboxOffline/Online, which can't see
// John's T: mapping (\\TOWER\appdata\.claude\memory) or authenticate to it.
// So any T: path in the prompt/cwd/addDirs is swapped for a local copy under
// STAGE_ROOT; after the run, new or changed files are copied back to T:,
// except files that look like they hold personal contact details (held for
// review). Nothing on T: is ever deleted. Decided 2026-11-19 (N-137).
const STAGE_ROOT = process.env.CODEX_HANDOFF_STAGE_ROOT || "C:\\NCLL\\codex-stage";
const LINK_PREFIXES = ["T:\\", "\\\\TOWER\\appdata\\.claude\\memory\\"];
const STAGE_MAX_BYTES = Number(process.env.CODEX_HANDOFF_STAGE_MAX_BYTES || 300 * 1024 * 1024);
const LINK_PATH_RE = /(?:[Tt]:\\|\\\\TOWER\\appdata\\\.claude\\memory\\)[^\s"'`<>|*?)\]]*/g;
const PRIVACY_CHECKS = [
  { why: "email address (not @ncllball.com)", re: /[A-Za-z0-9._%+-]+@(?!ncllball\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { why: "phone number", re: /(?<!\d)(?:\(\d{3}\)\s?|\d{3}[-.\s])\d{3}[-.\s]\d{4}(?!\d)/ },
];

function linkRel(p) {
  const lower = p.toLowerCase();
  for (const prefix of LINK_PREFIXES) {
    if (lower.startsWith(prefix.toLowerCase())) return p.slice(prefix.length);
  }
  return null;
}

function dirSize(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const name of fs.readdirSync(p)) total += dirSize(path.join(p, name));
  return total;
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

// Returns { prompt, cwd, addDirs, stageDir, report } with T: paths rewritten.
function stageIn({ prompt, cwd, addDirs }) {
  const found = new Set();
  for (const m of String(prompt).matchAll(LINK_PATH_RE)) found.add(m[0].replace(/[.,;:]+$/, ""));
  if (cwd && linkRel(cwd) !== null) found.add(cwd);
  for (const d of addDirs || []) if (d && linkRel(d) !== null) found.add(d);
  if (found.size === 0) return null;

  const stageDir = path.join(STAGE_ROOT, `run-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const linkLocal = path.join(stageDir, "link");
  fs.mkdirSync(linkLocal, { recursive: true });
  const report = { stageDir, copiedIn: [], created: [], skipped: [] };
  const map = new Map();

  // Shortest paths first: a parent folder is copied once and its children are skipped.
  for (const original of [...found].sort((a, b) => a.length - b.length)) {
    const rel = linkRel(original);
    const local = path.join(linkLocal, rel);
    map.set(original, local);
    if (fs.existsSync(local)) continue; // already inside a copied parent
    if (fs.existsSync(original)) {
      const size = dirSize(original);
      if (size > STAGE_MAX_BYTES) {
        report.skipped.push(`${original} (${Math.round(size / 1e6)} MB, over the stage cap; name a smaller folder)`);
        fs.mkdirSync(local, { recursive: true });
        continue;
      }
      fs.mkdirSync(path.dirname(local), { recursive: true });
      fs.cpSync(original, local, { recursive: true, preserveTimestamps: true });
      report.copiedIn.push(original);
    } else {
      // Output path that doesn't exist yet: a folder if it has no extension.
      const isDir = !path.extname(local);
      fs.mkdirSync(isDir ? local : path.dirname(local), { recursive: true });
      report.created.push(original);
    }
  }

  let newPrompt = String(prompt);
  for (const [original, local] of [...map.entries()].sort((a, b) => b[0].length - a[0].length)) {
    newPrompt = newPrompt.split(original).join(local);
  }
  newPrompt +=
    `\n\nNOTE (codex-handoff): the T: drive isn't reachable from your sandbox. Every T: path above was replaced with a local copy under ${linkLocal}. ` +
    `Read and write there; new or changed files are copied back to T: after you finish. Don't use T: or \\\\TOWER paths.`;

  const mapPath = (p) => (p && map.has(p) ? map.get(p) : p);
  return {
    prompt: newPrompt,
    cwd: mapPath(cwd),
    addDirs: [...(addDirs || []).map(mapPath), linkLocal],
    stageDir,
    linkLocal,
    startedMs: Date.now(),
    report,
  };
}

function stageOut(stage) {
  const { report, linkLocal, startedMs } = stage;
  report.copiedBack = [];
  report.held = [];
  const linkRoot = LINK_PREFIXES[0];
  for (const file of walkFiles(linkLocal)) {
    if (fs.statSync(file).mtimeMs < startedMs - 2000) continue; // unchanged copy-in
    const dest = path.join(linkRoot, path.relative(linkLocal, file));
    let text = "";
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {}
    const hit = PRIVACY_CHECKS.find((c) => c.re.test(text));
    if (hit) {
      report.held.push(`${dest} (held: ${hit.why}; review ${file}, then copy it yourself)`);
      continue;
    }
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file, dest);
      report.copiedBack.push(dest);
    } catch (error) {
      report.held.push(`${dest} (copy failed: ${error.message}; local file ${file})`);
    }
  }
  // Keep the stage folder only if something needs a human look.
  if (report.held.length === 0) {
    try {
      fs.rmSync(stage.stageDir, { recursive: true, force: true });
      report.stageDir += " (removed)";
    } catch {}
  }
  return report;
}

function codexCommand(args) {
  if (process.platform === "win32") {
    return {
      command: "cmd.exe",
      args: ["/d", "/s", "/c", "codex", ...args],
    };
  }
  return { command: "codex", args };
}

function runCodexExec({ prompt, cwd, sandbox, model, timeoutMs, ephemeral, addDirs }) {
  return new Promise((resolve) => {
    const workingDir = resolveCwd(cwd);
    const finalPath = path.join(
      os.tmpdir(),
      `codex-handoff-${Date.now()}-${Math.random().toString(16).slice(2)}.txt`,
    );

    const args = [
      "exec",
      "--color",
      "never",
      "--sandbox",
      sandbox || "workspace-write",
      "--cd",
      workingDir,
      "--output-last-message",
      finalPath,
    ];

    if (ephemeral !== false) args.push("--ephemeral");
    if (model) args.push("--model", model);
    for (const addDir of addDirs || []) {
      if (addDir) args.push("--add-dir", path.resolve(addDir));
    }
    args.push("-");

    const startedAt = new Date();
    const cmd = codexCommand(args);
    const child = spawn(cmd.command, cmd.args, {
      cwd: workingDir,
      env: process.env,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    }, timeoutMs || DEFAULT_TIMEOUT_MS);

    child.stdout.on("data", (chunk) => {
      stdout = truncateMiddle(stdout + chunk.toString());
    });
    child.stderr.on("data", (chunk) => {
      stderr = truncateMiddle(stderr + chunk.toString());
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: null,
        timedOut,
        cwd: workingDir,
        error: String(error),
        stdout,
        stderr,
      });
    });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      let finalMessage = "";
      try {
        finalMessage = fs.existsSync(finalPath) ? fs.readFileSync(finalPath, "utf8") : "";
      } catch (error) {
        stderr = truncateMiddle(`${stderr}\nUnable to read final message file: ${error}`);
      }
      try {
        fs.rmSync(finalPath, { force: true });
      } catch {}

      resolve({
        ok: exitCode === 0 && !timedOut,
        exitCode,
        timedOut,
        cwd: workingDir,
        startedAt: startedAt.toISOString(),
        finishedAt: new Date().toISOString(),
        finalMessage: finalMessage.trim(),
        stdout,
        stderr,
      });
    });

    child.stdin.end(prompt);
  });
}

function runCodexVersion(cwd) {
  return new Promise((resolve) => {
    const cmd = codexCommand(["--version"]);
    const child = spawn(cmd.command, cmd.args, {
      cwd: cwd || DEFAULT_CWD,
      env: process.env,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => resolve({ ok: false, error: String(error), stdout, stderr }));
    child.on("close", (exitCode) => resolve({ ok: exitCode === 0, exitCode, stdout, stderr }));
  });
}

const server = new McpServer({
  name: "codex-handoff",
  version: "0.1.0",
});

server.registerTool(
  "codex_handoff",
  {
    description:
      "Hand a coding/repo task to OpenAI Codex CLI using `codex exec` and return Codex's final response. Use for implementation, review, investigation, or second-opinion tasks. T:\\ (Tower link) paths in the prompt, cwd or addDirs are handled automatically: Codex can't reach T:, so they're copied to a local stage first and new/changed files are copied back afterwards (files with non-NCLL emails or phone numbers are held; see linkStaging in the result). Write T: paths without spaces.",
    inputSchema: {
      prompt: z.string().min(1).describe("Task instructions to give Codex."),
      cwd: z
        .string()
        .optional()
        .describe(`Working directory for Codex. Defaults to ${DEFAULT_CWD}.`),
      sandbox: z
        .enum(["read-only", "workspace-write", "danger-full-access"])
        .optional()
        .default("workspace-write")
        .describe("Codex sandbox mode. Prefer read-only for investigation and workspace-write for edits."),
      model: z.string().optional().describe("Optional Codex model override, passed as --model."),
      timeoutMs: z
        .number()
        .int()
        .min(10000)
        .max(7200000)
        .optional()
        .describe("Timeout in milliseconds. Default is 20 minutes."),
      ephemeral: z
        .boolean()
        .optional()
        .default(true)
        .describe("Run Codex with --ephemeral so session files are not persisted."),
      addDirs: z
        .array(z.string())
        .optional()
        .describe("Optional extra writable/readable directories, passed as repeated --add-dir."),
      includeLogs: z
        .boolean()
        .optional()
        .default(false)
        .describe("Include Codex stdout/stderr logs in the returned text even when the run succeeds."),
    },
  },
  async (input) => {
    let stage = null;
    try {
      stage = stageIn(input);
    } catch (error) {
      return {
        isError: true,
        content: [{ type: "text", text: `Staging T: files failed, Codex not started: ${error.message}` }],
      };
    }
    const result = await runCodexExec(stage ? { ...input, prompt: stage.prompt, cwd: stage.cwd, addDirs: stage.addDirs } : input);
    const response = {
      ok: result.ok,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      cwd: result.cwd,
      startedAt: result.startedAt,
      finishedAt: result.finishedAt,
      finalMessage: result.finalMessage,
    };
    if (stage) response.linkStaging = stageOut(stage);

    if (!result.ok || input.includeLogs) {
      response.stdout = result.stdout;
      response.stderr = result.stderr;
      if (result.error) response.error = result.error;
    }

    return {
      isError: !result.ok,
      content: [
        {
          type: "text",
          text: JSON.stringify(response, null, 2),
        },
      ],
    };
  },
);

server.registerTool(
  "codex_status",
  {
    description: "Check that the Codex CLI is installed and visible to the MCP server.",
    inputSchema: {},
  },
  async () => {
    const result = await runCodexVersion(DEFAULT_CWD);
    return {
      isError: !result.ok,
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ok: result.ok,
              exitCode: result.exitCode,
              version: result.stdout.trim(),
              stderr: result.stderr.trim(),
              defaultCwd: DEFAULT_CWD,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("codex-handoff MCP server running");
}

main().catch((error) => {
  console.error("codex-handoff MCP server failed:", error);
  process.exit(1);
});
