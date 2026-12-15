// ncll-wiki-ask: "Ask the wiki" on wiki.ncllball.com (self-hosted Outline). Route: wiki.ncllball.com/__ask/*
// Started 2026-12-14 as a test on the Photo Day Coordinator pages (John: "build the photo day test and i want to
// capture the question log").
//
// How it keeps permissions: every Outline call below is made WITH THE ASKER'S OWN WIKI LOGIN (their cookie is
// passed through), so Outline only returns pages that person can already open. There is no shared index.
// The pages + question go to Ask NCLL's /api/wiki (Cloudflare Pages project ask-ncll), which holds the Claude key,
// answers only from those pages and logs the question (prefix "w:", no names, only the wiki role).
// Secret: WIKI_TOKEN (same value as ask-ncll's WIKI_TOKEN; kept in C:\NCLL\secrets\wiki-ask-token.txt).
// The button is added to every wiki page by ncll-wiki-style (<script src="/__ask/widget.js">) but only shows on
// pages in scope. To widen the test: add to SCOPE_ROOTS / SCOPE_COLLECTIONS. Role Logins is never read.
// 12/14 (John: "what about league reference files"): League Reference collection added.
// Turn off: remove the <script> line from ncll-wiki-style and redeploy, or delete this Worker's route.

const WIKI = "https://wiki.ncllball.com";
const ANSWER = "https://ask-ncll.pages.dev/api/wiki";
const VOTE = "https://ask-ncll.pages.dev/api/vote";
const SCOPE_NAME = "Photo Day and League Reference";
const SCOPE_ROOTS = ["b0bf58ce-9276-4149-acf0-4e7d6f884615"];       // Photo Day Coordinator (and everything under it)
const SCOPE_COLLECTIONS = ["ab368c72-606b-4697-b9b4-fd560a2cbc05"]; // League Reference (whole collection)
const BLOCKED_COLLECTIONS = new Set(["2b6b4ec5-514b-4747-b967-3e03ba3729b4"]); // Role Logins: never sent anywhere

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function outline(path, body, cookie) {
  const r = await fetch(`${WIKI}/api/${path}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json", cookie: cookie || "", origin: WIKI }, body: JSON.stringify(body || {}) });
  if (!r.ok) { const e = new Error(`outline ${path} ${r.status}`); e.status = r.status; throw e; }
  return (await r.json()).data;
}

// Which pages are in scope, as the asker (titles and ids only, no page text, so this stays cheap as the wiki grows).
// Roots are walked from the page itself (not via the Roles collection) so share-only role accounts (e.g. Photo Day
// Organizer) work too. Pages the asker can't open never come back from Outline, so they're simply not in the list.
async function scopeIndex(cookie) {
  const out = new Map();
  async function walk(id, depth) {
    if (out.has(id) || depth > 5 || out.size > 400) return;
    let info; try { info = await outline("documents.info", { id }, cookie); } catch { return; }
    if (BLOCKED_COLLECTIONS.has(info.collectionId)) return;
    out.set(info.id, { id: info.id, title: info.title, url: info.url });
    let kids = []; try { kids = await outline("documents.list", { parentDocumentId: id, limit: 100 }, cookie); } catch { /* none */ }
    for (const k of kids || []) await walk(k.id, depth + 1);
  }
  for (const r of SCOPE_ROOTS) await walk(r, 0);
  for (const c of SCOPE_COLLECTIONS) {
    if (BLOCKED_COLLECTIONS.has(c)) continue;
    let tree = []; try { tree = await outline("collections.documents", { id: c }, cookie); } catch { continue; }
    const flat = (n) => { if (!out.has(n.id)) out.set(n.id, { id: n.id, title: n.title, url: n.url }); (n.children || []).forEach(flat); };
    (tree || []).forEach(flat);
  }
  return out;
}

// Search step (John 12/14: "this is as small as it will ever be"): never read the whole scope. Run Outline's own
// search as the asker, keep in-scope hits, rank them, and read only the best few pages plus the page being viewed.
const STOP = new Set("the a an and or but of to in on for with at by from is are was were be been do does did how what when where who whom which why can could should would will i me my we our you your it its this that these those there here about into as if than then so not no yes any all some get got need have has had am pm per vs".split(" "));
async function findDocs(question, pageUrlId, index, cookie, history) {
  const words = [...new Set((question.toLowerCase().match(/[a-z0-9@'’]+/g) || []).map((w) => w.replace(/['’]s$/, "")).filter((w) => w.length > 2 && !STOP.has(w)))];
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, "");
  const stems = words.map(stem);
  const cand = new Map();  // id -> {id, title, url, score, snippet}
  const bump = (d, pts, snippet) => { const c = cand.get(d.id) || { id: d.id, title: d.title, url: d.url, score: 0, snippet: "" }; c.score += pts; if (snippet && !c.snippet) c.snippet = snippet; cand.set(d.id, c); };
  // 1) Titles of every in-scope page (cheap: the index has them all).
  for (const d of index.values()) {
    const tw = (d.title || "").toLowerCase().match(/[a-z0-9@]+/g) || [];
    const hit = stems.filter((s) => tw.some((t) => stem(t) === s)).length;
    if (hit) bump(d, hit * 3);
  }
  // 2) Outline's own full-text search, as the asker; earlier hits count more.
  const queries = [words.join(" "), ...[...words].sort((a, b) => b.length - a.length).slice(0, 5)].filter(Boolean);
  const results = await Promise.all(queries.map((q) => outline("documents.search", { query: q, limit: 25 }, cookie).catch(() => [])));
  results.forEach((hits, qi) => (hits || []).forEach((h, pos) => {
    const d = h.document; if (!d || !index.has(d.id)) return;
    bump(index.get(d.id), (qi === 0 ? 4 : 1) * (1 + (25 - pos) / 25), (h.context || "").replace(/<[^>]+>/g, "").slice(0, 300));
  }));
  const current = [...index.values()].find((d) => pageUrlId && (d.url || "").endsWith("-" + pageUrlId));
  const top = [...cand.values()].sort((a, b) => b.score - a.score).slice(0, 15);
  // 3) Claude picks which of the top candidates to read (falls back to the top scores if that step fails).
  let pick = top.slice(0, 5).map((c) => c.id);
  if (top.length > 3) {
    try {
      const r = await fetch(ANSWER, { method: "POST", headers: { "content-type": "application/json", "x-wiki-token": globalThis.__WIKI_TOKEN },
        body: JSON.stringify({ mode: "pick", question, history: history || [], candidates: top.map((c, i) => ({ n: i + 1, title: c.title, snippet: c.snippet })) }) });
      const j = await r.json();
      const chosen = (j.picks || []).map((n) => top[n - 1]).filter(Boolean).map((c) => c.id);
      if (chosen.length) pick = chosen.slice(0, 5);
    } catch { /* keep the score-based pick */ }
  }
  pick = [...new Set([...pick, ...(current ? [current.id] : [])])].slice(0, 6);
  const infos = await Promise.all(pick.map((id) => outline("documents.info", { id }, cookie).catch(() => null)));
  const docs = []; let budget = 100000;
  for (const info of infos) {
    if (!info || BLOCKED_COLLECTIONS.has(info.collectionId) || !(info.text || "").trim() || budget <= 0) continue;
    const text = info.text.slice(0, Math.min(35000, budget)); budget -= text.length;
    docs.push({ title: info.title, url: WIKI + info.url, text });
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
  let index, docs;
  try { index = await scopeIndex(cookie); docs = await findDocs(question, String(body.pageId || ""), index, cookie, body.history); }
  catch (e) { return json({ error: "Couldn't read the wiki pages. Try again." }, 502); }
  if (!index.size) return json({ error: `You don't have access to the ${SCOPE_NAME} pages.` }, 403);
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
    <div class="log"><div class="hint">Ask about Photo Day or anything in League Reference (Sports Connect how-tos, field names, naming, board meetings…). Answers come only from those wiki pages, with links.</div></div>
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
  const inScope = () => !!ids && ids.some((u) => location.pathname.includes(u));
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
    if (path === "/__ask/scope" && request.method === "GET") {
      try { const index = await scopeIndex(request.headers.get("cookie") || ""); return json({ scope: SCOPE_NAME, ids: [...index.values()].map((d) => (d.url || "").split("-").pop()).filter(Boolean) }); }
      catch { return json({ scope: SCOPE_NAME, ids: [] }); }
    }
    if (path === "/__ask/ask" && request.method === "POST") return ask(request);
    if (path === "/__ask/vote" && request.method === "POST") {
      const r = await fetch(VOTE, { method: "POST", headers: { "content-type": "application/json" }, body: await request.text() });
      return json(await r.json().catch(() => ({})), r.status);
    }
    return json({ error: "Not found." }, 404);
  },
};
