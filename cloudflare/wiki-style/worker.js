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

export default {
	async fetch(request) {
		const response = await fetch(request);
		const type = response.headers.get("content-type") || "";
		if (!type.includes("text/html")) return response;
		return new HTMLRewriter()
			// The "Ask the wiki" button (cloudflare/wiki-ask, route /__ask/*). It shows only on pages in its scope
			// (Photo Day test, 2026-12-14). Remove this script line to turn the button off everywhere.
			.on("head", { element(el) { el.append(`<style id="ncll-wiki-style">${CSS}</style><script src="/__ask/widget.js?v=4" defer></script>`, { html: true }); } })
			.transform(response);
	},
};
