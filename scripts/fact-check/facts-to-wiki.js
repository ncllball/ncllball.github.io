// Turns facts-2027.json into the read-only wiki page "NCLL Facts 2027" (Outline › Sources of Truth).
//
//   node scripts/fact-check/facts-to-wiki.js --out page.md     write the page's markdown
//   node scripts/fact-check/facts-to-wiki.js --published <docId>  record that the page now matches this facts file
//
// The wiki page is a copy for reading. The facts file stays the master: change the file, re-run this, and paste the
// markdown over the page (Claude does it with the Outline tools). wiki-page.json keeps a fingerprint of the facts file
// the page was made from; check-facts.js warns when the file has changed since.
// Draft numbers (sponsorship.approved = false) are NOT shown: the page says "pending approval" instead.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FACTS = path.join(__dirname, "facts-2027.json");
const STATE = path.join(__dirname, "wiki-page.json");
const raw = fs.readFileSync(FACTS, "utf8");
const facts = JSON.parse(raw);
// Line endings normalized so Windows (CRLF) and GitHub's checkout (LF) give the same fingerprint.
const sha = crypto.createHash("sha256").update(raw.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };

if (arg("--published")) {
	fs.writeFileSync(STATE, JSON.stringify({ docId: arg("--published"), factsSha: sha, published: new Date().toISOString().slice(0, 10) }, null, 1) + "\n");
	console.log(`wiki-page.json: page ${arg("--published")} matches facts ${sha}`);
	process.exit(0);
}

const v = (x) => (x && typeof x === "object" && !Array.isArray(x) && "value" in x ? x.value : x);
const cell = (s) => (s === undefined || s === null || s === "" ? "—" : String(s).replace(/\|/g, "/").replace(/\n/g, " "));
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const date = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? `${MON[+m[2] - 1]} ${+m[3]}, ${m[1]}` : s; };
const money = (n) => (typeof n === "number" ? `$${n.toLocaleString("en-US")}` : n);

function divisionTable(sport) {
	const rows = [["Division", "Fee", "League age", "Born", "Register by", "Sign-ups close", "Teams form", "Teams set"]];
	const notes = [];
	for (const d of facts.programs[sport].divisions) {
		let fee = v(d.fee);
		if (fee === 0) { fee = "$0 *"; notes.push(`\\* ${d.label}: ${facts.notes.softballSeniorsFee || "fee set later"}.`); }
		else fee = money(fee);
		const born = v(d.born);
		const st = (d.status || "current").replace(/^current\s*\((.*)\)$/, "$1");
		const label = st && st !== "current" ? `${d.label} (${st})` : d.label;
		rows.push([label, fee, v(d.leagueAge), born ? `${date(born.from)} – ${date(born.to)}` : "",
			date(v(d.registerBy)), date(v(d.scClose)), v(d.placement), v(d.teamAssignment)].map(cell));
	}
	const md = [`| ${rows[0].join(" | ")} |`, `|${rows[0].map(() => "---").join("|")}|`, ...rows.slice(1).map((r) => `| ${r.join(" | ")} |`)];
	return md.concat(notes.length ? ["", ...notes] : []).join("\n");
}

const sp = facts.sponsorship || {};
const sponsor = sp.approved
	? [`| Package | Price |`, `|---|---|`,
		`| One team, A through Seniors | ${money(sp.teamABtoSeniors)} |`,
		`| One team, Tee Ball or Kindy | ${money(sp.teamTeeKindy)} |`,
		`| All-Stars presenting sponsor | ${money(sp.allStarsPresenting)} |`,
		`| All-Stars team supporter | ${money(sp.allStarsTeamSupporter)} |`].join("\n")
	: `**Pending approval.** The 2027 sponsor prices are drafts until the President approves them; they'll show here then. Past prices: Sponsorship & Fundraising › Sponsor Prices.`;

const m = facts.money || {};
const don = v(m.donationLevels) || {};
const spend = v(m.spending2026) || {};
const spendRows = Object.entries(spend).filter(([k]) => k !== "total").map(([k, p]) => `| ${k} | ${p}% |`);

const out = [
	`> **Read only.** This page is made from NCLL's facts file (\`scripts/fact-check/facts-2027.json\`), the one master copy of the league's 2027 decisions. Edits here are overwritten. To change a fact, ask the Registrar: it changes in the facts file first, then here, on the website and in Sports Connect.`,
	``,
	`*Made ${new Date().toISOString().slice(0, 10)} from facts file version \`${sha}\`. One of NCLL's three sources of truth, with* [*2027 Season Dates*](https://wiki.ncllball.com/doc/2027-season-dates-aZ9q5fxsqb) *(dates) and* [*Current Board of Directors & Key Volunteers*](https://wiki.ncllball.com/doc/current-board-of-directors-key-volunteers-9ZZZYB1bh9) *(who holds each role); see* [*How NCLL keeps its facts straight*](https://wiki.ncllball.com/doc/welcome-to-the-ncll-wiki-TPVaQARWUD)*.*`,
	``,
	`## Baseball divisions`, ``, divisionTable("baseball"), ``,
	`## Softball divisions`, ``, divisionTable("softball"), ``,
	`"Register by" is the date we ask families to register by; Sports Connect stays open until "Sign-ups close" if there's room.`, ``,
	`## Key dates`, ``,
	`* **Register by:** ${facts.dates.registerBy} (baseball AAA and Majors: ${facts.dates.registerByBaseballAAAMajors})`,
	`* **Assessments, baseball:** ${facts.dates.assessmentsBaseball}`,
	`* **Assessments, softball:** ${facts.dates.assessmentsSoftball}`,
	``,
	`## Money`, ``,
	`* **Sibling discount:** ${v(m.siblingDiscount)}`,
	`* **Sports Connect service fee:** ${v(m.scServiceFee)}`,
	`* **Checkout donation levels:** ${Object.entries(don).map(([k, a]) => `${k} ${money(a)}`).join(" · ")}`,
	``,
	`**Where 2026 money went** (total ${money(spend.total)}):`, ``,
	`| Area | Share |`, `|---|---|`, ...spendRows, ``,
	`## Sponsor prices`, ``, sponsor, ``,
	`## Teams and play`, ``,
	`* **Team volunteers:** ${v(facts.volunteerRoles)}`,
	`* **Forming teams:** ${v(facts.teamFormation)}`,
	`* **Pitching:** ${v(facts.pitching)}`,
	`* **Paperwork season:** ${v(facts.notes.paperworkSeason)}`,
].join("\n");

const file = arg("--out");
if (file) { fs.writeFileSync(file, out + "\n"); console.log(`wrote ${file} (facts ${sha})`); } else console.log(out);
