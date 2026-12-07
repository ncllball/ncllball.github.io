#!/usr/bin/env node

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const ENDPOINT_FILE = path.join(process.cwd(), "_temp", "dnn-cms.endpoint");

function loadPlaywright() {
  const candidates = [
    "playwright",
    "C:\\temp\\codex-pw\\node_modules\\playwright",
  ];

  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try the next known install location.
    }
  }

  throw new Error(
    "Playwright is not installed. Run `npm install playwright` in this repo, or keep the C:\\temp\\codex-pw install available.",
  );
}

function usage(exitCode = 0) {
  console.log(`Usage:
  node scripts/dnn-radeditor-sync.js <local-html-file> [options]

Options:
  --save                 Click DNN Save after injecting. Without this, this is a dry run.
  --headless             Run browser headless. Default is headed so you can log in/inspect.
  --profile <dir>        Persistent browser profile. Default: _temp/dnn-cms-profile
  --keep-profile         Do NOT clear the browser profile before launching (default clears it).
  --tabid <id>           Override tabid discovered from the file header/canonical URL.
  --mid <id>             Override module ID discovered from the file header.
  --wait-login-ms <ms>   Time to wait for manual login. Default: 180000
  --bind                 Launch browser, log in, and bind as 'ncll-cms'. Stays alive until Ctrl+C.
                         Subsequent sync runs attach to this session automatically (no re-login).
  --help                 Show this help.

Login:
  The profile is cleared before each run by default so the Stack Sports login form always appears.
  Use --keep-profile to reuse a cached session. Pass SC_REGISTRAR_EMAIL and SC_REGISTRAR_PASSWORD for auto-login.

Examples:
  node scripts/dnn-radeditor-sync.js CMS/Season/2027/summerball27/summerball-faq.html
  node scripts/dnn-radeditor-sync.js CMS/Season/2027/summerball27/summerball-faq.html --save
  node scripts/dnn-radeditor-sync.js CMS/Season/2027/summerball-main.html --save
`);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = {
    bind: false,
    save: false,
    headless: false,
    profile: path.join(process.cwd(), "_temp", "dnn-cms-profile"),
    keepProfile: false,
    tabid: null,
    mid: null,
    waitLoginMs: 180000,
  };
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") usage(0);
    else if (arg === "--bind") args.bind = true;
    else if (arg === "--save") args.save = true;
    else if (arg === "--headless") args.headless = true;
    else if (arg === "--profile") args.profile = argv[++i];
    else if (arg === "--keep-profile") args.keepProfile = true;
    else if (arg === "--tabid") args.tabid = argv[++i];
    else if (arg === "--mid") args.mid = argv[++i];
    else if (arg === "--wait-login-ms") args.waitLoginMs = Number(argv[++i]);
    else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    else positionals.push(arg);
  }

  if (!args.bind && positionals.length !== 1) usage(1);
  if (!args.bind) args.file = positionals[0];
  return args;
}

function discoverCmsTarget(html) {
  const cmsLine = html.match(/CMS:\s*[^\n]*tabid\s*=\s*(\d+)[^\n]*mid\s*=\s*(\d+)/i);
  if (cmsLine) return { tabid: cmsLine[1], mid: cmsLine[2] };

  const editUrl = html.match(/Default\.aspx\?tabid=(\d+)&ctl=Edit&mid=(\d+)/i);
  if (editUrl) return { tabid: editUrl[1], mid: editUrl[2] };

  const canonical = html.match(/Default\.aspx\?tabid=(\d+)/i);
  return { tabid: canonical?.[1] || null, mid: null };
}

function revisionMarker(html) {
  return html.match(/\[r\d+\s*·\s*\d{4}-\d{2}-\d{2}\s*·\s*\d+\]/)?.[0] || null;
}

async function waitForManualLogin(page, editUrl, waitLoginMs, email, password) {
  const deadline = Date.now() + waitLoginMs;
  console.log("Waiting for authenticated DNN edit page. Complete login in the browser if prompted.");

  let lastUrl = "";
  let emailSubmitted = false;
  let passwordSubmitted = false;

  while (Date.now() < deadline) {
    const currentUrl = page.url();
    if (currentUrl !== lastUrl) {
      console.log(`[waitForLogin] url: ${currentUrl}`);
      lastUrl = currentUrl;
    }

    if (/www\.ncllball\.com\/Default\.aspx/i.test(currentUrl) && /ctl=Edit/i.test(currentUrl)) {
      return;
    }

    const hasEditor = await page
      .evaluate(() => Boolean(window.Sys?.Application?.getComponents?.().some((c) => /RadEditorDNN/i.test(c.get_id?.() || ""))))
      .catch(() => false);
    if (hasEditor) return;

    if (email && password && !passwordSubmitted && /login\.stacksports\.com/i.test(currentUrl)) {
      if (!emailSubmitted) {
        // Account selector: "Welcome Back! Select an account" — shown when --keep-profile reuses a session
        const accountTile = page.locator(`text="${email}"`).first();
        const tileVisible = await accountTile.isVisible().catch(() => false);
        if (tileVisible) {
          console.log("Account selector detected; clicking saved account.");
          await accountTile.click();
          emailSubmitted = true;
          await page.waitForTimeout(2000);
        } else {
          const emailInput = await page.waitForSelector(
            'input[name="email"], input[type="email"], input[placeholder*="Email" i]',
            { timeout: 5000, state: "visible" },
          ).catch(() => null);
          if (emailInput) {
            console.log("Email form detected; entering email.");
            await emailInput.fill(email);
            await page.getByRole("button", { name: /continue|next|sign in|log in/i }).first().click();
            emailSubmitted = true;
            console.log("Email submitted.");
            await page.waitForTimeout(2000);
          } else {
            // Stack Sports may show "Continue as <email>" when identity is cached in profile cookies.
            const continueBtn = await page.waitForSelector(
              'button, [role="button"]',
              { timeout: 3000, state: "visible" },
            ).catch(() => null);
            if (continueBtn) {
              const btnText = await continueBtn.textContent().catch(() => "");
              if (/continue|sign in|log in/i.test(btnText)) {
                console.log(`"${btnText.trim()}" button detected; clicking to proceed with cached identity.`);
                await continueBtn.click();
                emailSubmitted = true;
                await page.waitForTimeout(2000);
              }
            }
          }
        }
      }
      if (emailSubmitted && !passwordSubmitted) {
        const passwordInput = await page.waitForSelector(
          'input[type="password"], input[name="password"]',
          { timeout: 8000, state: "visible" },
        ).catch(() => null);
        if (passwordInput) {
          console.log("Password form detected; entering password.");
          await passwordInput.fill(password);
          await page.getByRole("button", { name: /continue|next|sign in|log in/i }).first().click();
          passwordSubmitted = true;
          console.log("Password submitted; waiting for OAuth redirect.");
          await page.waitForTimeout(3000);
        }
      }
    }

    if (/www\.ncllball\.com/i.test(currentUrl) && !/ctl=Edit/i.test(currentUrl)) {
      await page.goto(editUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
    } else if (!/login\.stacksports\.com|core-api\.bluesombrero\.com|www\.ncllball\.com/i.test(currentUrl)) {
      await page.goto(editUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
    }

    await page.waitForTimeout(1000);
  }

  throw new Error(`Timed out waiting for login after ${waitLoginMs}ms`);
}

async function maybeAutoLogin(page) {
  const email = process.env.SC_REGISTRAR_EMAIL;
  const password = process.env.SC_REGISTRAR_PASSWORD;
  if (!email || !password) return false;

  const emailInput = page.locator('input[name="email"], input[type="email"], input[placeholder*="Email" i]').first();
  if (!(await emailInput.count().catch(() => 0))) return false;

  console.log("Login form detected; using SC_REGISTRAR_EMAIL/SC_REGISTRAR_PASSWORD from environment.");
  await emailInput.fill(email);
  await page.getByRole("button", { name: /continue|next|sign in|log in/i }).first().click();

  const passwordInput = page.locator('input[type="password"], input[name="password"]').first();
  await passwordInput.waitFor({ timeout: 30000 });
  await passwordInput.fill(password);
  await page.getByRole("button", { name: /continue|next|sign in|log in/i }).first().click();
  return true;
}

async function runBind(args) {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(path.dirname(ENDPOINT_FILE), { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    args: ["--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();

  // Navigate to any DNN edit page to trigger login
  const loginUrl = `https://www.ncllball.com/Default.aspx?tabid=2111980&ctl=Edit&mid=2202640`;
  await page.goto(loginUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await waitForManualLogin(page, loginUrl, args.waitLoginMs, process.env.SC_REGISTRAR_EMAIL, process.env.SC_REGISTRAR_PASSWORD);

  const { endpoint } = await browser.bind("ncll-cms", { workspaceDir: process.cwd() });
  fs.writeFileSync(ENDPOINT_FILE, endpoint, "utf8");
  console.log(`Session bound as 'ncll-cms'.`);
  console.log(`Endpoint written to: ${ENDPOINT_FILE}`);
  console.log(`Sync runs will attach to this session. Press Ctrl+C to stop.`);

  process.on("SIGINT", async () => {
    console.log("\nShutting down bound session...");
    await browser.unbind().catch(() => {});
    fs.rmSync(ENDPOINT_FILE, { force: true });
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    process.exit(0);
  });

  await new Promise(() => {}); // stay alive
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.bind) return runBind(args);
  const t0 = Date.now();
  const absFile = path.resolve(process.cwd(), args.file);
  const fileHtml = fs.readFileSync(absFile, "utf8");
  const discovered = discoverCmsTarget(fileHtml);
  // HTML comments stay in the repo but aren't sent: visitors never see them, and with the rest of a big page they
  // push Cloudflare's WAF score over its limit, so the Save POST gets a silent 403 and nothing is stored
  // (that blocked every hub save from 2026-06-18 to 2026-10-23).
  // Whitespace is collapsed for the same reason, and <meta charset> is dropped: DNN's page sets the charset, and
  // that tag plus the Parents hub field cards scored a 403 on its own (2026-10-27).
  const html = fileHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<meta charset="[^"]*"\s*\/?>/i, "")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/ {2,}/g, " ");
  const tabid = String(args.tabid || discovered.tabid || "");
  const mid = String(args.mid || discovered.mid || "");

  if (!tabid || !mid) {
    throw new Error("Could not discover tabid and mid. Add a CMS header or pass --tabid and --mid.");
  }

  const sha256 = crypto.createHash("sha256").update(html, "utf8").digest("hex");
  const marker = revisionMarker(html);
  const editUrl = `https://www.ncllball.com/Default.aspx?tabid=${tabid}&ctl=Edit&mid=${mid}`;
  const liveUrl = `https://www.ncllball.com/Default.aspx?tabid=${tabid}`;
  const editorId = `dnn_ctr${mid}_EditHtml_txtContent_RadEditorDNN`;

  const { chromium } = loadPlaywright();
  let context;
  let usingBoundSession = false;

  const savedEndpoint = fs.existsSync(ENDPOINT_FILE)
    ? fs.readFileSync(ENDPOINT_FILE, "utf8").trim()
    : null;

  if (savedEndpoint) {
    try {
      const browser = await chromium.connect(savedEndpoint);
      context = browser.contexts()[0] || (await browser.newContext());
      usingBoundSession = true;
      console.log("Attached to bound session 'ncll-cms'.");
    } catch (e) {
      console.log(`Bound session unavailable (${e.message}); launching fresh browser.`);
      fs.rmSync(ENDPOINT_FILE, { force: true });
    }
  }

  if (!usingBoundSession) {
    if (!args.keepProfile && fs.existsSync(args.profile)) {
      fs.rmSync(args.profile, { recursive: true, force: true });
      console.log("Profile cleared (use --keep-profile to reuse).");
    }
    fs.mkdirSync(args.profile, { recursive: true });
    context = await chromium.launchPersistentContext(args.profile, {
      headless: args.headless,
      viewport: { width: 1440, height: 1000 },
      args: ["--disable-dev-shm-usage"],
    });
  }

  const page = context.pages()[0] || (await context.newPage());

  try {
    console.log(`File: ${absFile}`);
    console.log(`Target: tabid=${tabid}, mid=${mid}`);
    console.log(`SHA256: ${sha256}`);
    console.log(`Mode: ${args.save ? "SAVE" : "DRY RUN - no save button click"}`);

    await page.goto(editUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await waitForManualLogin(page, editUrl, args.waitLoginMs, process.env.SC_REGISTRAR_EMAIL, process.env.SC_REGISTRAR_PASSWORD);

    if (!/ctl=Edit/i.test(page.url())) {
      await page.goto(editUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    }

    await page.waitForFunction(
      ({ editorId }) => {
        const direct = typeof window.$find === "function" ? window.$find(editorId) : null;
        if (direct) return true;
        return Boolean(
          window.Sys?.Application
            ?.getComponents?.()
            .some((component) => /RadEditorDNN/i.test(component.get_id?.() || "")),
        );
      },
      { editorId },
      { timeout: 60000 },
    );

    const injected = await page.evaluate(
      ({ editorId, html, marker }) => {
        const findEditor = () => {
          const direct = typeof window.$find === "function" ? window.$find(editorId) : null;
          if (direct) return direct;
          return (
            window.Sys?.Application
              ?.getComponents?.()
              .find((component) => /RadEditorDNN/i.test(component.get_id?.() || "")) || null
          );
        };

        const editor = findEditor();
        if (!editor) {
          return {
            ok: false,
            reason: "RadEditor not found",
            components: window.Sys?.Application?.getComponents?.().map((c) => c.get_id?.()).filter(Boolean) || [],
          };
        }

        const before = editor.get_html ? editor.get_html(true) : "";

        // Let the editor convert the HTML (iframes/scripts become [youtubevideo …]-style tokens). Overriding
        // get_html to post the raw file is what Cloudflare's WAF blocks; the converted form passes.
        editor.set_html(html);
        const converted = editor.get_html(true);

        return {
          ok: true,
          editorId: editor.get_id?.() || editorId,
          beforeLength: before.length,
          afterLength: converted.length,
          sourceLength: html.length,
          hasMarker: marker ? converted.includes(marker) : null,
          hasStylesheet: /(ncllball\.github\.io|assets\.ncllball\.com)\/css\.css/.test(converted),
          hasTypekit: /use\.typekit\.net\/ldx2icb\.css/.test(converted),
          saveButtonFound: Boolean(document.querySelector('a[id*="cmdSave"]')),
        };
      },
      { editorId, html, marker },
    );

    console.log("Injection result:");
    console.log(JSON.stringify(injected, null, 2));

    if (!injected.ok) throw new Error(injected.reason || "Injection failed");
    if (!injected.saveButtonFound) throw new Error("Save button not found after injection");
    if (marker && !injected.hasMarker) throw new Error(`Revision marker not found after injection: ${marker}`);
    if (!injected.hasStylesheet) throw new Error("css.css link not found in source HTML — check the file has the standard stylesheet link in <head>.");

    // Ask the WAF first: post the editor's content to DNN Preview, which stores nothing. 403 here means Save would be blocked.
    const preview = await page.evaluate(async ({ editorId, mid }) => {
      const data = new FormData(document.forms[0]);
      data.set("__EVENTTARGET", `dnn$ctr${mid}$EditHtml$cmdPreview`);
      data.set(`dnn$ctr${mid}$EditHtml$txtContent$RadEditorDNN`, window.$find(editorId).get_html(true));
      const res = await fetch(location.href, { method: "POST", body: new URLSearchParams(data), credentials: "include" });
      return res.status;
    }, { editorId, mid });
    console.log(`Preview (WAF) check: HTTP ${preview}`);
    if (preview !== 200) {
      throw new Error(`Preview was rejected (HTTP ${preview}${preview === 403 ? ", Cloudflare WAF" : ""}); not saving. Bisect the page with preview POSTs to find the trigger.`);
    }

    if (!args.save) {
      console.log(`Dry run complete (${((Date.now() - t0) / 1000).toFixed(1)}s). Re-run with --save to click DNN Save.`);
      return;
    }

    // watch the Save POST itself: a blocked save looks exactly like a good one on screen
    let saveStatus = null;
    const onResponse = (res) => {
      if (res.request().method() === "POST" && res.url().includes(`mid=${mid}`)) saveStatus = res.status();
    };
    page.on("response", onResponse);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 90000 }).catch(() => null),
      page.click('a[id*="cmdSave"]'),
    ]);
    await page.waitForTimeout(3000);
    page.off("response", onResponse);
    console.log(`Save request status: ${saveStatus ?? "not seen"}. Current URL: ${page.url()}`);
    if (saveStatus && saveStatus >= 400) {
      throw new Error(`Save was rejected (HTTP ${saveStatus}${saveStatus === 403 ? ", Cloudflare WAF" : ""}). Nothing was stored.`);
    }

    // proof it stored: what a logged-out visitor gets (DNN may still serve a cached copy for a while)
    await page.goto(`${liveUrl}&_cmscheck=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    const liveCheck = await page.evaluate(async ({ marker, liveUrl }) => {
      const pub = await (await fetch(`${liveUrl}&_x=${Date.now()}`, { credentials: "omit" })).text();
      const text = document.body?.innerText || "";
      return {
        title: document.title,
        adminSeesMarker: marker ? text.includes(marker) : null,
        publicSeesMarker: marker ? pub.includes(marker) : null,
      };
    }, { marker, liveUrl });
    console.log("Live check:");
    console.log(JSON.stringify(liveCheck, null, 2));
    if (marker && !liveCheck.adminSeesMarker) {
      throw new Error(`The page doesn't show ${marker} after saving: the save did not take.`);
    }
    if (marker && !liveCheck.publicSeesMarker) {
      console.log("Saved, but the public page is still DNN's cached copy: run the dnn-bust skill or wait.");
    }
    console.log(`Saved and verified in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  } finally {
    if (!usingBoundSession) await context.close().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error.stack || String(error));
  process.exit(1);
});
