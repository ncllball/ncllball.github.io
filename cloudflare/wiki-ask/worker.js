// ncll-wiki-ask: "Ask the wiki" on wiki.ncllball.com (self-hosted Outline). Route: wiki.ncllball.com/__ask/*
// Started 2026-12-14 as a test on the Photo Day pages; same night widened to League Reference, then the whole wiki
// (John: "add the rest of the wiki to the scope"). Question log captured (John: "i want to capture the question log").
//
// How it keeps permissions: every Outline call is made WITH THE ASKER'S OWN WIKI LOGIN (their cookie is passed
// through), so Outline only returns pages that person can already open. There is no shared index.
// Never read: Role Logins, anyone's Personal collection, and the not-reviewed collections (John 12/14: "leave them
// out until theyre reviewed"; move a page to a reviewed collection and it's in).
// Each question: (1) title match over the asker's collections, (2) Outline search as the asker, rank-weighted,
// (3) Claude picks up to 5 of the top 15 (ask-ncll /api/wiki mode "pick"), (4) answer from those + the page being
// viewed (ask-ncll /api/wiki, which holds the Claude key and logs the question: prefix "w:", no names, wiki role only).
// Only a handful of pages are read per question, so cost and speed stay flat as the wiki grows.
// Secret: WIKI_TOKEN (same value as ask-ncll's WIKI_TOKEN; kept in C:\NCLL\secrets\wiki-ask-token.txt).
// The button script is added to every wiki page by ncll-wiki-style; it shows on document and collection pages.
// Turn off: remove the <script> line from ncll-wiki-style and redeploy, or delete this Worker's route.

const WIKI = "https://wiki.ncllball.com";
const ANSWER = "https://ask-ncll.pages.dev/api/wiki";
const VOTE = "https://ask-ncll.pages.dev/api/vote";
const SCOPE_NAME = "the whole wiki";
const BLOCKED_COLLECTIONS = new Set(["2b6b4ec5-514b-4747-b967-3e03ba3729b4"]); // Role Logins: never sent anywhere
const UNREVIEWED_COLLECTIONS = new Set([
  "1ed21edb-3f08-4794-927e-639d3edee15a", // Review Queue
  "e072279c-2fd5-42d6-b5cd-36ae2357c364", // Roles — not reviewed yet
  "73d4ad22-d39e-4315-8d75-411831434f80", // Board — not reviewed yet
]);

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function outline(path, body, cookie) {
  const r = await fetch(`${WIKI}/api/${path}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json", cookie: cookie || "", origin: WIKI }, body: JSON.stringify(body || {}) });
  if (!r.ok) { const e = new Error(`outline ${path} ${r.status}`); e.status = r.status; throw e; }
  return (await r.json()).data;
}

// The asker's collections (minus Role Logins and Personal) and their page titles. Titles and ids only, no text.
async function scopeIndex(cookie) {
  const cols = (await outline("collections.list", { limit: 100 }, cookie)) || [];
  const allowed = new Map(), skip = new Set([...BLOCKED_COLLECTIONS, ...UNREVIEWED_COLLECTIONS]);  // John 12/14: leave unreviewed out until reviewed
  for (const c of cols) { if (c.isPersonal || /^personal$/i.test(c.name || "")) skip.add(c.id); else if (!skip.has(c.id)) allowed.set(c.id, c.name); }
  const index = new Map();
  const trees = await Promise.all([...allowed.keys()].map((id) => outline("collections.documents", { id }, cookie).then((t) => [id, t]).catch(() => [id, []])));
  for (const [cid, tree] of trees) {
    const flat = (n) => { if (!index.has(n.id)) index.set(n.id, { id: n.id, title: n.title, url: n.url, collectionId: cid }); (n.children || []).forEach(flat); };
    (tree || []).forEach(flat);
  }
  return { index, skip, allowed };
}

const STOP = new Set("the a an and or but of to in on for with at by from is are was were be been do does did how what when where who whom which why can could should would will i me my we our you your it its this that these those there here about into as if than then so not no yes any all some get got need have has had am pm per vs".split(" "));
async function findDocs(question, pageUrlId, scope, cookie, history) {
  const { index, skip } = scope;
  const words = [...new Set((question.toLowerCase().match(/[a-z0-9@'’]+/g) || []).map((w) => w.replace(/['’]s$/, "")).filter((w) => w.length > 2 && !STOP.has(w)))];
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, "");
  const stems = words.map(stem);
  const cand = new Map();
  const bump = (d, pts, snippet) => { const c = cand.get(d.id) || { id: d.id, title: d.title, url: d.url, collectionId: d.collectionId, score: 0, snippet: "" }; c.score += pts; if (snippet && !c.snippet) c.snippet = snippet; cand.set(d.id, c); };
  // 1) Titles of every page in the asker's collections.
  for (const d of index.values()) {
    const tw = (d.title || "").toLowerCase().match(/[a-z0-9@]+/g) || [];
    const hit = stems.filter((s) => tw.some((t) => stem(t) === s)).length;
    if (hit) bump(d, hit * 3);
  }
  // 2) Outline's full-text search as the asker (also finds pages only "Shared with me"); earlier hits count more.
  const queries = [words.join(" "), ...[...words].sort((a, b) => b.length - a.length).slice(0, 5)].filter(Boolean);
  const results = await Promise.all(queries.map((q) => outline("documents.search", { query: q, limit: 25 }, cookie).catch(() => [])));
  results.forEach((hits, qi) => (hits || []).forEach((h, pos) => {
    const d = h.document; if (!d || !d.collectionId || skip.has(d.collectionId)) return;
    if (d.archivedAt) return;
    bump({ id: d.id, title: d.title, url: d.url, collectionId: d.collectionId }, (qi === 0 ? 4 : 1) * (1 + (25 - pos) / 25), (h.context || "").replace(/<[^>]+>/g, "").slice(0, 300));
  }));
  // Search also returns pages from archived collections (e.g. Coaches, archived 11/13): check any collection that
  // isn't one of the asker's active ones and drop it if archived. A collection the asker can't look up (pages only
  // "Shared with me") is kept, since Outline gave them the page.
  const unknown = [...new Set([...cand.values()].map((c) => c.collectionId).filter((id) => id && !scope.allowed.has(id) && !skip.has(id)))];
  const infos0 = await Promise.all(unknown.map((id) => outline("collections.info", { id }, cookie).then((c) => [id, c]).catch(() => [id, null])));
  for (const [id, c] of infos0) if (c && c.archivedAt) skip.add(id);
  for (const [id, c] of [...cand.entries()]) if (skip.has(c.collectionId) || (c.archivedAt)) cand.delete(id);
  const top = [...cand.values()].sort((a, b) => b.score - a.score).slice(0, 15);
  // 3) Claude picks which candidates to read (falls back to the top scores if that step fails).
  let pick = top.slice(0, 5).map((c) => c.id);
  if (top.length > 3) {
    try {
      const r = await fetch(ANSWER, { method: "POST", headers: { "content-type": "application/json", "x-wiki-token": globalThis.__WIKI_TOKEN },
        body: JSON.stringify({ mode: "pick", question, history: history || [], candidates: top.map((c, i) => ({ n: i + 1, title: c.title + (UNREVIEWED_COLLECTIONS.has(c.collectionId) ? " (not reviewed yet)" : ""), snippet: c.snippet })) }) });
      const j = await r.json();
      const chosen = (j.picks || []).map((n) => top[n - 1]).filter(Boolean).map((c) => c.id);
      if (chosen.length) pick = chosen.slice(0, 5);
    } catch { /* keep the score-based pick */ }
  }
  // 4) Read the picks plus the page being viewed (Outline accepts the url id), as the asker.
  const ids = [...new Set([...(pageUrlId ? [pageUrlId] : []), ...pick])].slice(0, 6);
  const infos = await Promise.all(ids.map((id) => outline("documents.info", { id }, cookie).catch(() => null)));
  const docs = [], seen = new Set(); let budget = 100000;
  for (const info of infos) {
    if (!info || seen.has(info.id) || !info.collectionId || info.archivedAt || skip.has(info.collectionId) || !(info.text || "").trim() || budget <= 0) continue;
    seen.add(info.id);
    const text = info.text.slice(0, Math.min(35000, budget)); budget -= text.length;
    docs.push({ title: info.title, url: WIKI + info.url, text, reviewed: !UNREVIEWED_COLLECTIONS.has(info.collectionId) });
  }
  return docs;
}

async function ask(request) {
  const cookie = request.headers.get("cookie") || "";
  let body; try { body = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const question = String(body.question || "").trim().slice(0, 800);
  if (!question) return json({ error: "Ask a question." }, 400);
  let auth;
  try { auth = await outline("auth.info", {}, cookie); } catch (e) { return json({ error: "Sign in to the wiki first." }, 401); }
  let docs;
  try { const scope = await scopeIndex(cookie); docs = await findDocs(question, String(body.pageId || ""), scope, cookie, body.history); }
  catch (e) { return json({ error: "Couldn't read the wiki pages. Try again." }, 502); }
  const r = await fetch(ANSWER, {
    method: "POST",
    headers: { "content-type": "application/json", "x-wiki-token": globalThis.__WIKI_TOKEN },
    body: JSON.stringify({ question, history: body.history || [], scope: SCOPE_NAME, docs, meta: { role: auth.user?.role || "", page: String(body.page || "").slice(0, 200), ua: /Mobi|Android|iPhone/i.test(request.headers.get("user-agent") || "") ? "phone" : "computer" } }),
  });
  const out = await r.json().catch(() => ({ error: "Something went wrong." }));
  return json(out, r.status);
}

const WIDGET = `(() => {
  if (window.__ncllAsk) return; window.__ncllAsk = 1;
  const RED = "#d71920", NAVY = "#0a2240";
  let ids = null, open = false, history = [];
  const host = document.createElement("div"); host.id = "ncll-ask";
  const root = host.attachShadow({ mode: "open" });
  // Keep typing inside the panel: otherwise Outline's keyboard shortcuts (e.g. jump to Search) see the keys (John 12/14).
  for (const t of ["keydown", "keyup", "keypress"]) host.addEventListener(t, (e) => e.stopPropagation());
  root.innerHTML = \`<style>
    :host{all:initial}
    .fab{position:fixed;right:20px;bottom:44px;z-index:2147483000;background:\${RED};color:#fff;border:0;border-radius:999px;padding:10px 16px;font:600 14px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;display:none}
    .panel{position:fixed;right:20px;bottom:44px;z-index:2147483001;width:min(400px,calc(100vw - 24px));height:min(560px,calc(100vh - 64px));background:#fff;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.3);display:none;flex-direction:column;overflow:hidden;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d2433}
    .hd{background:\${NAVY};color:#fff;padding:10px 14px;display:flex;align-items:center;gap:8px}
    .hd b{flex:1;font-size:15px}.hd small{opacity:.75;font-weight:400}
    .x{background:none;border:0;color:#fff;font-size:20px;cursor:pointer;line-height:1}
    .log{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
    .m{padding:8px 11px;border-radius:10px;max-width:92%;word-wrap:break-word}
    .u{align-self:flex-end;background:#eef1f6}
    .a{align-self:flex-start;background:#fff;border:1px solid #e3e7ee}
    .a p{margin:0 0 6px}.a p:last-child{margin:0}.a ul,.a ol{margin:4px 0 6px;padding-left:20px}
    .a a{color:\${RED}}
    .th{margin-top:6px;display:flex;gap:6px}.th button{border:1px solid #d6dbe4;background:#fff;border-radius:6px;cursor:pointer;padding:2px 8px}
    .th button.on{background:\${NAVY};color:#fff;border-color:\${NAVY}}
    .hint{color:#5b6475;font-size:13px}
    form{display:flex;gap:8px;padding:10px;border-top:1px solid #e3e7ee}
    textarea{flex:1;resize:none;height:44px;border:1px solid #cfd6e2;border-radius:8px;padding:8px;font:inherit}
    .send{background:\${RED};color:#fff;border:0;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer}
    .ft{font-size:11.5px;color:#6b7383;padding:0 12px 8px}
  </style>
  <button class="fab">Ask the wiki</button>
  <div class="panel" role="dialog" aria-label="Ask the wiki">
    <div class="hd"><b>Ask the wiki <small>· test</small></b><button class="x" aria-label="Close">×</button></div>
    <div class="log"><div class="hint">Ask anything the wiki covers: how-tos, roles, rules, emails to send, who to contact. Answers come only from wiki pages you can open, with links.</div></div>
    <form><textarea placeholder="Type a question" aria-label="Your question"></textarea><button class="send" type="submit">Ask</button></form>
    <div class="ft">Test version. Questions are saved (without names) to improve the wiki.</div>
  </div>\`;
  const $ = (s) => root.querySelector(s);
  const fab = $(".fab"), panel = $(".panel"), log = $(".log"), ta = $("textarea");
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function md(t) {
    const inline = (s) => esc(s).replace(/\\[([^\\]]+)\\]\\(((?:https:\\/\\/wiki\\.ncllball\\.com)?\\/[^)\\s]*|https?:\\/\\/[^)\\s]+)\\)/g, '<a href="$2" target="_top">$1</a>').replace(/\\*\\*([^*]+)\\*\\*/g, "<b>$1</b>");
    const out = []; let list = null;
    for (const line of t.split(/\\n/)) {
      const ul = line.match(/^\\s*[-*] (.*)/), ol = line.match(/^\\s*\\d+[.)] (.*)/);
      if (ul || ol) { const tag = ul ? "ul" : "ol"; if (!list || list.tag !== tag) { if (list) out.push("</" + list.tag + ">"); list = { tag }; out.push("<" + tag + ">"); } out.push("<li>" + inline((ul || ol)[1]) + "</li>"); continue; }
      if (list) { out.push("</" + list.tag + ">"); list = null; }
      if (line.trim()) out.push("<p>" + inline(line) + "</p>");
    }
    if (list) out.push("</" + list.tag + ">");
    return out.join("");
  }
  function add(cls, html) { const d = document.createElement("div"); d.className = "m " + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function show(v) { open = v; panel.style.display = v ? "flex" : "none"; fab.style.display = v ? "none" : (inScope() ? "block" : "none"); if (v) ta.focus(); }
  fab.onclick = () => show(true); $(".x").onclick = () => show(false);
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("form").requestSubmit(); } });
  $("form").onsubmit = async (e) => {
    e.preventDefault(); const q = ta.value.trim(); if (!q) return;
    ta.value = ""; add("u", esc(q)); const a = add("a", '<span class="hint">Looking through the wiki pages…</span>');
    try {
      const r = await fetch("/__ask/ask", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ question: q, history, page: document.title, pageId: (location.pathname.match(/-([A-Za-z0-9]{8,12})(?:\\/|$)/) || [])[1] || "" }) });
      const j = await r.json();
      if (!r.ok || !j.answer) { a.innerHTML = esc(j.error || "Something went wrong."); return; }
      a.innerHTML = md(j.answer);
      history.push({ role: "user", text: q }, { role: "assistant", text: j.answer }); history = history.slice(-6);
      if (j.id) {
        const th = document.createElement("div"); th.className = "th"; th.innerHTML = '<button data-v="yes" aria-label="Helpful">👍</button><button data-v="no" aria-label="Not helpful">👎</button>';
        th.onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; th.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); fetch("/__ask/vote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: j.id, helpful: b.dataset.v }) }); };
        a.appendChild(th);
      }
      log.scrollTop = log.scrollHeight;
    } catch { a.innerHTML = "Something went wrong. Try again."; }
  };
  const inScope = () => /^\\/(doc|collection)\\//.test(location.pathname);
  function tick() { if (!open) fab.style.display = inScope() ? "block" : "none"; }
  function start() {
    document.body.appendChild(host);
    fetch("/__ask/scope", { credentials: "same-origin" }).then((r) => r.json()).then((j) => { ids = j.ids || []; tick(); }).catch(() => {});
    setInterval(tick, 800);
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();`;

export default {
  async fetch(request, env) {
    globalThis.__WIKI_TOKEN = env.WIKI_TOKEN;
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/__ask/widget.js") return new Response(WIDGET, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "max-age=60" } });
    if (path === "/__ask/scope") return json({ scope: SCOPE_NAME, ids: [] });  // old widgets; the button now shows on every doc/collection page
    if (path === "/__ask/ask" && request.method === "POST") return ask(request);
    if (path === "/__ask/vote" && request.method === "POST") {
      const r = await fetch(VOTE, { method: "POST", headers: { "content-type": "application/json" }, body: await request.text() });
      return json(await r.json().catch(() => ({})), r.status);
    }
    return json({ error: "Not found." }, 404);
  },
};
