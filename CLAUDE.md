# NCLL Project Instructions

## What the site is for

North Central Little League (Seattle) registers as many kids as it can every year, adding players until time runs out or the fields can't take more. Field capacity is a real limit but hasn't been hit yet. Alongside that, the goal is a better experience for players, parents and volunteers. The website is a vehicle for that. Most families read it on phones, so content has to read well on mobile. (Kept from the old `.github/copilot-instructions.md`, retired 2026-10-29.)

## Repo Layout: CMS/ vs everything else

**Inside `CMS/` = the HTML of a page on ncllball.com; outside it = not.** Set up 2026-10-28.

- `CMS/` mirrors the ncllball.com menu (Website Manager › Pages). A page's file sits in its menu parent's folder; a page with sub-pages gets a subfolder named after it. Top-level menu folders: `Season/2027` (the "2027" menu; rename the folder with the menu at each season rollover, and update `TOP_FOLDERS` in `ncll-board/sitemap.py`), `Programs`, `Registration`, `Resources`, `Get-Involved`, `About`. Example: Programs › Player Development hub → `CMS/Programs/playerdev-hub.html` (its programs are cards on that page, not sub-pages).
- Every file in `CMS/` carries its `CMS: tabid=… | mid=…` header and a `[rN · date · tabid]` marker. Families never load these files from GitHub; the content is pasted into the CMS module, and the tabid in the file (not the folder) ties it to its page.
- Division rules: each division's rules page is a hidden ncllball.com page under Programs › baseball / softball (files `CMS/Programs/baseball/*-rules.html`, `CMS/Programs/softball/*-rules.html`, tabids 2252520–2252534), linked from the hub cards' rules icons. The working source is Outline › Programs › Division Rules — edit there first, then rebuild the page. The division name is the module title (Module Settings › Title, shown in the red bar, sticky), not an h1 in the content; the sources line at the top is a Little League / District 8 / NCLL / Note list like the rules below. A dateline opens each page (`p.rules-asof`: 2026 rules · pulled · last updated, then a line saying each rule cites its source, the rulebook governs, and the page moves to the 2027 rules when released): bump "Last updated" only when a rule changes, not for layout. Every Little League / District 8 bullet ends with its citation (rule, regulation or D8 supplement section), copied from the Outline doc's "Cite:" line, never guessed. Their styling (sticky red bar, layer labels) lives in `assets/css.css` `.division-rules`; never put a `<style>` block in a rules module (it trips the CMS WAF). The old `_Rules/` forwarders were retired 2026-10-29 (git history has them).
- Cards (`ncll-card`, plain and toggle): how they're built and wired is in `docs/cards.md`; read it before adding or changing a card. Related links boxes (markup, the four group names, one label per destination) follow `docs/related-links.md`. Notes under lists/tables follow `docs/footnote-patterns-demo.html` (default: `section.footies` with the info icon), and colors come from the tokens shown in `docs/color-swatches.html`. Player Development programs are cards on the PD hub (no separate program pages since 2026-11-06); their dates and costs, and the hub's At a Glance table, follow `docs/playerdev-pages.md`. Uniform models and sizes come from `docs/uniform-specs/specs.md` (the master; update it before the uniform pages).
- Outside `CMS/`: `QR/` (served from ncllball.github.io — public links and printed QR codes, so don't move them without fixing every link; `QR/go/<name>/` are the QR forwarders, built from `scripts/qr/links.json` by `scripts/qr/qr-build.py`, never renamed once printed), `docs/templates/` (seasonal versions of a page that aren't live right now, e.g. the Home Run Derby pre-event modules; copy back into `CMS/` when it's their season), `docs/allstars-application-source.html` (source for the yearly All-Stars application PDF; print it to PDF, upload as a new `docs/YYYY.all-stars.application.BB.SB.pdf`), `_drafts/`, `_outline/` (staging for content headed to the Outline wiki; empty it once moved), `docs/`, `scripts/`, `images/` (Home Run Derby photos in `images/hrd/<year>/`), `assets/css.css` (the stylesheet; root `css.css` is only the bridge).
- Past seasons are git tags, not folders: at season rollover tag the repo `season-YYYY` before reworking that year's pages (`season-2025` exists). Browse old pages via the tag on GitHub.
- The repo is public and GitHub Pages serves every file. Kids' rosters and other working notes don't belong here; the Home Run Derby year-by-year history lives in Outline (Events › Home Run Derby › Home Run Derby — History).
- **Division names are division first** everywhere we write them: *AAA Baseball*, *Majors Softball*, *Tee Ball*, *Kindy* (never "Baseball AAA" or "SB Majors"). Only team names go sport first (*Baseball AA 03*); Sports Connect's own names and Little League's official names stay as they are. Master: `scripts/fact-check/facts-2027.json` › names.divisions (the fact-check flags the sport-first forms); wiki › NCLL Naming Conventions › Divisions. Decided by John (role names Nov 19, league standard Dec 10, 2026).
- When a page moves in the CMS menu, move its file to match. The NCLL Ops Board site map (`ncll-board/sitemap.py`) flags files whose folder doesn't match their menu spot, and tabid'd files outside `CMS/`.

## Google Analytics

ncllball.com reports to GA4 `G-RWR33H14KS` through Sports Connect — never add a GA tag to files in `CMS/`. Standalone pages served from ncllball.github.io (`QR/`, any new page families browse — not print sources) carry the tag right after `<meta charset>`:

```html
<script async src="https://www.googletagmanager.com/gtag/js?id=G-RWR33H14KS"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","G-RWR33H14KS");</script>
```

Links shared outside the site (emails, newsletters, social, QR codes, flyers) get UTM tags per `docs/utm-links.md`; never tag links between site pages.

## Hub Page URL Mapping

When linking to hub pages, use these canonical live URLs (not the GitHub Pages URLs):

| Local file | Live URL |
| --- | --- |
| `CMS/Resources/coaches-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2111982` |
| `CMS/Resources/events-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2244434` |
| `CMS/Get-Involved/helping-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2246341` |
| `CMS/Resources/parents-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2111981` |
| `CMS/Resources/safety-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2245729` |
| `CMS/Resources/umpires-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2111983` |
| `CMS/Resources/uniforms-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2113971` |
| `CMS/Get-Involved/volunteer-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2117276` |
| `CMS/Programs/baseball-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2111979` |
| `CMS/Programs/softball-hub.html` | `https://www.ncllball.com/Default.aspx?tabid=2111980` |

## Canonical & og:url

For hub pages, both `rel="canonical"` and `og:url` should point to the canonical ncllball.com URL (not the GitHub Pages URL). Example for coaches-hub:

```html
<link href="https://www.ncllball.com/Default.aspx?tabid=2111982" rel="canonical" />
<meta property="og:url" content="https://www.ncllball.com/Default.aspx?tabid=2111982" />
```

## Images & Documents Root

All images, PDFs, and other static assets are served from:

`https://ncllball.github.io/images`

Example: a file at `images/2026-safety.pdf` → `https://ncllball.github.io/images/2026-safety.pdf`

## Stylesheet: edit assets/css.css, deploy to Cloudflare

The site stylesheet is `assets/css.css`. It's served from Cloudflare Pages (project `ncll-assets` in NCLL's own Cloudflare account) at `https://assets.ncllball.com/css.css` (also `ncll-assets.pages.dev`), which deploys in seconds and makes browsers re-check it on every load (`assets/_headers`). After editing, run `pwsh -File scripts\deploy-css.ps1` (live in ~10 s), then commit and push for history. **ncllball.com pages link it through CloudFront, not assets.ncllball.com:** since Nov 2026 Sports Connect sends a Content-Security-Policy whose `style-src` blocks `assets.ncllball.com`, `ncllball.github.io` and `use.typekit.net` but allows `*.cloudfront.net` (and `frame-src` blocks `*.pages.dev`). So NCLL's own CloudFront distribution `ncll-css` (ID E2QN43TVTU0784, `https://d1nzp0zz3zqzdw.cloudfront.net/css.css`) passes through `ncll-assets.pages.dev` with caching disabled, so deploys still show in seconds. The AWS account is signed in under admin@ncllball.com (pay-as-you-go, free tier). No support case has been sent to Stack Sports about this (a draft was discussed 2026-11-10; John may not send one). Check the policy with `/csp-check` (runs `python -I scripts/csp-check.py`, which compares it host by host with what we found on 2026-11-10 and flags changes), or raw: `curl -sI "https://www.ncllball.com/Default.aspx?tabid=2252643" | grep -i content-security`. Root `css.css` is only a bridge (`@import` of the Cloudflare copy) for pages served from github.io; never put rules in it. The ncllball.com zone's Browser Cache TTL must stay "Respect Existing Headers" (otherwise Cloudflare forces a 4-hour browser cache on the stylesheet). Absolute URLs only inside the stylesheet (it's served from another host). wrangler is logged in as admin@ncllball.com with Pages + Workers scopes; if it asks to log in again, run `npx wrangler@4 login --browser=false --scopes account:read user:read pages:write zone:read workers:write workers_scripts:write workers_routes:write` and have John approve in Chrome/Edge (the editor's browser can't load Cloudflare's consent page). He must be signed in to dash.cloudflare.com as **admin@**, not registrar@ (that happened 12/10; check `npx wrangler@4 whoami` before any deploy).

## Wiki style Worker (wiki.ncllball.com)

`cloudflare/wiki-style/` is a Cloudflare Worker (`ncll-wiki-style`, route `wiki.ncllball.com/*`, admin@ account) that adds a small `<style id="ncll-wiki-style">` to every wiki page: all code blocks wrap, and ```` ```text ```` code blocks (used for email templates, so readers get Outline's Copy button) drop line numbers and use the normal font. It also puts an always-visible arrow on sidebar rows that have sub-pages (Outline shows its own only on hover; John 2026-12-14), and serves `/__ncll/embed.js`: any wiki link to an NCLL tool page under `https://ncllball.github.io/tools/` (`tools/league-age/`, the League Age and Division Finder, which reads the facts file; `tools/bracket/`, the Playoff Bracket Generator, which seeds from standings with each division's own tiebreakers and keeps entries only in the browser) opens in a panel over the page instead of a new tab (Ctrl/Cmd-click still opens a tab). The tool is never inserted into the page text, since wiki pages are live editors and anything added there could be saved into the document (John 2026-12-15). Deploy: `cd cloudflare/wiki-style && npx wrangler@4 deploy`. To undo: delete the route/Worker in the Cloudflare dashboard; Outline itself is untouched. Set up 2026-12-10 with John.

## Ask the wiki (wiki.ncllball.com)

`cloudflare/wiki-ask/` is a Cloudflare Worker (`ncll-wiki-ask`, route `wiki.ncllball.com/__ask/*`) that answers questions on the wiki. Test started 2026-12-14 on the Photo Day pages; same night widened to the whole wiki except Role Logins, Personal collections, archived collections, and the three not-reviewed collections (John: "leave them out until theyre reviewed"; `UNREVIEWED_COLLECTIONS` in the worker). Each question: title match + Outline search (as the asker), Claude picks up to 5 pages, then answers from those plus the page being viewed, so cost stays flat as the wiki grows. The button shows on every document and collection page. It reads pages with the asker's own wiki login, so it only sees what they can open, and never reads Role Logins. Answers and the question log (prefix `w:`, no names) come from Ask NCLL's `functions/api/wiki.js` (`C:\NCLL\ask-ncll`), which holds the Claude key; the two share the secret `WIKI_TOKEN` (`C:\NCLL\secrets\wiki-ask-token.txt`). The button script is added by `ncll-wiki-style`; remove that line to turn it off. Deploy: `cd cloudflare/wiki-ask && npx wrangler@4 deploy`.

## Standard Stylesheet Links

Every page uses one stylesheet link in `<head>` (CloudFront, see above):

```html
<link href="https://d1nzp0zz3zqzdw.cloudfront.net/css.css" rel="stylesheet" type="text/css" />
```

Fonts come from Google Fonts inside the stylesheet (since 2026-11-10): the `@font-face` block at the top of `assets/css.css` defines `noto-sans-display`, `noto-sans-display-semiconden`, `-condensed` and `-extraconde` (Noto Sans Display at 100/87.5/75/62.5% width) and `cronos-pro` (mapped to Source Sans 3). Body text (`--font_ui`) is `ncll-ui-sans`: Google's Noto Sans at 90% width, 6% larger (size-adjust: 106%) so card panels still fit 500px at 390px wide; Segoe UI is only the fallback now. If you change body-font size or width, re-run the panel fit check on every card page. Don't add the Typekit link (`use.typekit.net/ldx2icb.css`) to new pages: ncllball.com's security policy blocks it. Older pages still carry it harmlessly; drop it when a page is next edited. YouTube embeds must use `https://www.youtube.com/embed/...` (the policy blocks youtube-nocookie.com).

## HTML Attribute Conventions

`class` should be the first attribute on any element:

```html
<main class="coaches-landing" id="content" role="main">
<article class="ncll-card" aria-labelledby="...">
```

## Codex Handoff MCP

This repo has a project-local MCP bridge that lets Claude Code hand work to OpenAI Codex CLI.

- MCP server name: `codex-handoff`
- Server file: `.claude/tools/codex-handoff-mcp/index.js`
- Claude tools:
  - `mcp__codex-handoff__codex_status`
  - `mcp__codex-handoff__codex_handoff`
- Default Codex cwd: `C:\NCLL\ncllball.github.io`
- Default Codex sandbox: `workspace-write`

If Claude shows `codex-handoff` as pending, run `claude` interactively in this repo and approve the project MCP server. Use `codex_status` first to verify the bridge, then use `codex_handoff` to delegate tasks.

Example prompt:

```text
Use mcp__codex-handoff__codex_status first. Then use mcp__codex-handoff__codex_handoff to ask Codex to review this repo for the requested issue. Use read-only sandbox unless edits are required.
```
