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
`;

export default {
	async fetch(request) {
		const response = await fetch(request);
		const type = response.headers.get("content-type") || "";
		if (!type.includes("text/html")) return response;
		return new HTMLRewriter()
			.on("head", { element(el) { el.append(`<style id="ncll-wiki-style">${CSS}</style>`, { html: true }); } })
			.transform(response);
	},
};
