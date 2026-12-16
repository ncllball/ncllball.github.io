// ncll-wiki-style: adds a few CSS rules to wiki.ncllball.com (self-hosted Outline) on the way out.
// Why: Outline code blocks are the only blocks with a Copy button, but they never wrap and show line numbers.
// Email templates on the wiki use ```text code blocks so readers get a Copy button (John, 2026-12-10).
//   - every code block wraps long lines (copying still gives the original paragraphs)
//   - "text" code blocks (email templates) drop the line numbers and use the normal wiki font
// Turn off: Cloudflare dashboard › Workers & Pages › ncll-wiki-style › delete the route (or `npx wrangler@4 delete`).
// The wiki's CSP allows inline styles (style-src 'self' 'unsafe-inline'), checked 2026-12-10.

const CSS = `
.ProseMirror .code-block pre,.ProseMirror .code-block pre code{white-space:pre-wrap!important;overflow-wrap:anywhere}
.ProseMirror .code-block[data-language="text"] .code-block-line-number{display:none!important}
.ProseMirror .code-block[data-language="text"]{--line-number-gutter-width:0!important}
.ProseMirror .code-block[data-language="text"] pre,.ProseMirror .code-block[data-language="text"] pre code{font-family:inherit!important;font-size:inherit!important;line-height:1.6}
.ProseMirror h2 + .code-block[data-language="text"] pre code::before{content:"Subject: ";font-weight:700}
/* sidebar Home, Search, Drafts: baseball-theme icons (John 2026-12-10, option F) */
a[href="/home"] > div > svg,a[href="/home"] svg:first-of-type{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23d71920' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3 4 10v10h16V10z'/%3E%3Cpath d='M9 20l3-4 3 4'/%3E%3C/svg%3E") center/20px 20px no-repeat}
a[href="/home"] svg:first-of-type > *{display:none}
a[href="/search"] > div > svg,a[href="/search"] svg:first-of-type{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23d71920' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='10.5' cy='10.5' r='6.5'/%3E%3Cpath d='M6.5 6.5c1.6 1.4 1.6 6.6 0 8M14.5 6.5c-1.6 1.4-1.6 6.6 0 8'/%3E%3Cpath d='m20 20-4.5-4.5'/%3E%3C/svg%3E") center/20px 20px no-repeat}
a[href="/search"] svg:first-of-type > *{display:none}
a[href="/drafts"] > div > svg,a[href="/drafts"] svg:first-of-type{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23d71920' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 20 17 7'/%3E%3Cpath d='M15 5l4 4 1.5-1.5a2.8 2.8 0 0 0-4-4z'/%3E%3Ccircle cx='6' cy='6' r='2'/%3E%3C/svg%3E") center/20px 20px no-repeat}
a[href="/drafts"] svg:first-of-type > *{display:none}
/* sidebar: always-visible arrow on rows that have sub-pages (Outline shows its expand arrow only on hover, so
   readers missed sub-pages; John 2026-12-14). Keys off Outline's own Expand/Collapse button, which only rows
   with children have. If an Outline update renames it, the arrows just stop showing. */
a:has(> span > button[aria-label="Expand"]),a:has(> span > button[aria-label="Collapse"]){position:relative}
a:has(> span > button[aria-label="Expand"]) > span > div,a:has(> span > button[aria-label="Collapse"]) > span > div{padding-right:16px}
a:has(> span > button[aria-label="Expand"])::after,a:has(> span > button[aria-label="Collapse"])::after{content:"";position:absolute;right:12px;top:50%;width:6px;height:6px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-50%) rotate(-45deg);opacity:.5;pointer-events:none;transition:transform .15s}
a:has(> span > button[aria-label="Collapse"])::after{transform:translateY(-75%) rotate(45deg)}
/* hide it while the row is hovered or its menu is open: Outline's "..." menu shows in the same spot then (John 12/14) */
div:hover > a:has(> span > button[aria-label])::after,a:has(> span > button[aria-label]):hover::after,div:focus-within > a:has(> span > button[aria-label])::after{opacity:0}
`;

// NCLL tools in a panel (John 2026-12-15: "embed it in the wiki"). Any wiki link to an NCLL tool page on
// ncllball.github.io/tools/ (first one: the League Age and Division Finder) opens in a panel over the page instead
// of a new tab; Ctrl/Cmd-click still opens a tab. The tool is never inserted into the page text itself: wiki pages
// are live editors, and anything added inside them could be saved into the document. Served from this Worker at
// /__ncll/embed.js because the wiki's CSP only runs scripts from wiki.ncllball.com. Turn off: remove the
// <script src="/__ncll/embed.js"> part of the head line below and redeploy.
const EMBED_PREFIXES = ["https://ncllball.github.io/tools/"];
const EMBED = `(() => {
  if (window.__ncllEmbed) return; window.__ncllEmbed = 1;
  const PREFIXES = ${JSON.stringify(EMBED_PREFIXES)};
  let wrap = null;
  function close() { if (!wrap) return; wrap.style.display = "none"; wrap.querySelector("iframe").src = "about:blank"; }
  function open(url, title) {
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "ncll-embed";
      wrap.setAttribute("style", "position:fixed;inset:0;z-index:2147483002;background:rgba(10,34,64,.45);display:none;align-items:center;justify-content:center;padding:16px");
      wrap.innerHTML = '<div role="dialog" aria-modal="true" style="background:#fff;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.3);width:min(620px,100%);height:min(720px,100%);display:flex;flex-direction:column;overflow:hidden;font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif">'
        + '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:#0a2240;color:#fff"><strong class="t" style="flex:1;font-size:15px"></strong>'
        + '<a class="o" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline;font-size:13px">Open in new tab</a>'
        + '<button class="x" aria-label="Close" style="background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 4px">&times;</button></div>'
        + '<iframe title="NCLL tool" allow="clipboard-write" style="flex:1;border:0;width:100%"></iframe></div>';  // clipboard-write: tools' Copy buttons (bracket generator)
      document.body.appendChild(wrap);
      wrap.querySelector(".x").addEventListener("click", close);
      wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    }
    wrap.querySelector(".t").textContent = title;
    wrap.querySelector("a.o").href = url;
    wrap.querySelector("iframe").src = url;
    wrap.style.display = "flex";
  }
  document.addEventListener("click", (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a || !PREFIXES.some((p) => a.href.startsWith(p))) return;
    e.preventDefault(); e.stopPropagation();
    open(a.href, (a.textContent || "").trim() || "NCLL tool");
  }, true);
})();`;

export default {
	async fetch(request) {
		if (new URL(request.url).pathname === "/__ncll/embed.js") {
			return new Response(EMBED, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "max-age=60" } });
		}
		const response = await fetch(request);
		const type = response.headers.get("content-type") || "";
		if (!type.includes("text/html")) return response;
		return new HTMLRewriter()
			// The "Ask the wiki" button (cloudflare/wiki-ask, route /__ask/*). It shows only on pages in its scope
			// (Photo Day test, 2026-12-14). Remove this script line to turn the button off everywhere.
			.on("head", { element(el) { el.append(`<style id="ncll-wiki-style">${CSS}</style><script src="/__ask/widget.js?v=4" defer></script><script src="/__ncll/embed.js?v=2" defer></script>`, { html: true }); } })
			.transform(response);
	},
};
