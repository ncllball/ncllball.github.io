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

// One short block per division (no dates: those live on 2027 Season Dates): teams, days and times, fields, size, format, umpires, playoffs, rules.
const st = (x) => (x && typeof x === "object" && x.status ? ` *(${x.status})*` : "");
const list = (a) => (Array.isArray(a) ? a.join(", ") : a);
const FIELD_LABEL = { games: "Games", home: "Home games", practice: "Practice", practice2026: "Practice (2026)", away: "Away" };
function fieldsLine(f) {
	f = v(f);
	if (!f) return "";
	if (typeof f !== "object") return f;
	return Object.entries(FIELD_LABEL).filter(([k]) => f[k]).map(([k, lab]) => `${lab}: ${list(f[k])}`).join(" · ");
}
function divisionDetails(sport) {
	const out = [];
	for (const d of facts.programs[sport].divisions) {
		const lines = [];
		const add = (label, text) => { if (text !== undefined && text !== null && text !== "") lines.push(`* **${label}:** ${cell(text)}`); };
		const teams = v(d.teams), cap = v(d.cap), roster = v(d.rosterSize);
		add("Teams", [teams !== undefined ? `${teams} team${teams === 1 ? "" : "s"}` : "", cap ? `cap ${cap} players` : "", roster ? `roster ${roster}` : ""].filter(Boolean).join(" · "));
		const gt = v(d.gameTimes);
		add("Days", [list(v(d.days)), d.eventsPerWeek && `${v(d.eventsPerWeek)} games and practices a week`, gt && typeof gt === "object" ? Object.entries(gt).map(([k, t]) => `${k[0].toUpperCase()}${k.slice(1)}: ${t}`).join("; ") : gt].filter(Boolean).join(" · "));
		add("Practices", v(d.practices));
		add("Fields", fieldsLine(d.fields));
		const fs = v(d.fieldSize);
		add("Field size", fs && typeof fs === "object" ? `bases ${fs.basePath}; pitching ${fs.pitching}${fs.fairBallArc ? `; fair-ball arc ${fs.fairBallArc}` : ""}` : fs);
		add("Format", v(d.format));
		add("Umpires", v(d.umpires));
		add("Playoffs", v(d.playoffs));
		const rp = v(d.rulesPage);
		if (rp && /^https?:/.test(rp)) add("Rules", `[${d.label} rules](${rp})`);
		const s = (d.status || "current").replace(/^current\s*\((.*)\)$/, "$1");
		out.push(`### ${d.label}${s && s !== "current" ? ` (${s})` : ""}`, "", ...lines, "");
	}
	return out.join("\n");
}

const sp = facts.sponsorship || {};
const sponsor = sp.approved
	? [`| Package | Price |`, `|---|---|`,
		`| One team, A through Seniors | ${money(sp.teamABtoSeniors)} |`,
		`| One team, Tee Ball or Kindy | ${money(sp.teamTeeKindy)} |`,
		`| All-Stars presenting sponsor | ${money(sp.allStarsPresenting)} |`,
		`| All-Stars team supporter | ${money(sp.allStarsTeamSupporter)} |`].join("\n")
	: `**Pending approval.** The 2027 sponsor prices are drafts until the President approves them; they'll show here then. Past prices: ask Sponsorships (sponsorships@ncllball.com).`;

const m = facts.money || {};
const don = v(m.donationLevels) || {};
const spend = v(m.spending2026) || {};
const spendRows = Object.entries(spend).filter(([k]) => k !== "total").map(([k, p]) => `| ${k} | ${p}% |`);

const out = [
	`> **Read only.** This page is made from NCLL's facts file (\`scripts/fact-check/facts-2027.json\`), the one master copy of the league's 2027 decisions. Edits here are overwritten. To change a fact, ask the Registrar: it changes in the facts file first, then here, on the website and in Sports Connect.`,
	``,
	`*Made ${new Date().toISOString().slice(0, 10)} from facts file version \`${sha}\`. One of NCLL's three sources of truth, with* [*2027 Season Dates*](https://wiki.ncllball.com/doc/2027-season-dates-aZ9q5fxsqb) *(dates) and* [*Current Board of Directors & Key Volunteers*](https://wiki.ncllball.com/doc/current-board-of-directors-key-volunteers-9ZZZYB1bh9) *(who holds each role); see* [*How NCLL Checks Its Facts*](https://wiki.ncllball.com/doc/how-ncll-checks-its-facts-xiOj4sbEcW)*.*`,
	``,
	`## Baseball divisions`, ``, divisionTable("baseball"), ``,
	`## Softball divisions`, ``, divisionTable("softball"), ``,
	`"Register by" is the date we ask families to register by; Sports Connect stays open until "Sign-ups close" if there's room.`, ``,
	`## Baseball division details`, ``, divisionDetails("baseball"),
	`## Softball division details`, ``, divisionDetails("softball"),
	`## Dates`, ``,
	`Every date (registration, assessments, practices, games, events) lives on [2027 Season Dates](https://wiki.ncllball.com/doc/2027-season-dates-aZ9q5fxsqb), the source of truth for dates. "Register by" and "Sign-ups close" above are registration settings, so they stay here.`, ``,
	`## Money`, ``,
	`* **Sibling discount:** ${v(m.siblingDiscount)}`,
	`* **Sports Connect service fee:** ${v(m.scServiceFee)}`,
	`* **Checkout donation levels:** ${Object.entries(don).map(([k, a]) => `${k} ${money(a)}`).join(" · ")}`,
	``,
	`**Where 2026 money went** (total ${money(spend.total)}):`, ``,
	`| Area | Share |`, `|---|---|`, ...spendRows, ``,
	`## Sponsor prices`, ``, sponsor, ``,
	`## Teams and play`, ``,
	...(facts.neighborhoods ? [`* **Neighborhoods we serve:** ${v(facts.neighborhoods)}. Who can play is set by the boundary and school rules on the Registration hub.`] : []),
	`* **Team volunteers:** ${v(facts.volunteerRoles)}`,
	`* **Forming teams:** ${v(facts.teamFormation)}`,
	`* **Pitching:** ${v(facts.pitching)}`,
	...(facts.fieldSizes ? [`* **Field sizes:** ${v(facts.fieldSizes)}`] : []),
	`* **Paperwork season:** ${v(facts.notes.paperworkSeason)}`,
	...(facts.names ? [``, `## Names`, ``, ...Object.values(facts.names).map((n) => `* **${v(n)}**${n.yearForm ? `; for a specific year, ${n.yearForm}` : ""}. ${n.why ? n.why[0].toUpperCase() + n.why.slice(1) + "." : ""}`)] : []),
	...divisionHistory(),
].join("\n");

// Division history (facts.divisionHistory): old names, then players per division per season as one table per sport
// (years down, divisions across). "*" = counted partly by league age (approximate). The per-year code table stays in the file.
function divisionHistory() {
	const SHOW_COUNTS = false;   // the wiki shows the mapping only (John 12/11); counts stay in the file
	const h = facts.divisionHistory;
	if (!h) return [];
	const lines = [``, `## Division history`, ``];
	if (h.labels) {
		lines.push(`**How each division has been written, and what it is today.** From the registration records (Little League sheets 2007–2026, Sports Connect 2025–2027). League ages are as written in that year's Sports Connect division name; earlier years don't record them, and age ranges can change from year to year.`, ``,
			`| Today | Written as | Years | League age 2025 | 2026 | 2027 |`, `|---|---|---|---|---|---|`,
			...h.labels.value.map((r) => `| **${r.today}** | ${r.writtenAs} | ${r.years} | ${r.leagueAge["2025"] || ""} | ${r.leagueAge["2026"] || ""} | ${r.leagueAge["2027"] || ""} |`), ``,
			`Not divisions: Jamboree (an end-of-season event) and the test programs (ZZ TEST, NCLL Test Organization).`, ``);
	} else if (h.oldNames) {
		lines.push(`**Old division names and what they are today** (as they appear in older records and team names):`, ``, `| Old name | Division today |`, `|---|---|`,
			...h.oldNames.value.map((o) => `| ${o.old} | ${o.now} |`), ``);
	}
	if (h.playersByYear && SHOW_COUNTS) {   // off: the wiki shows the mapping only (John 12/11); counts stay in the file
		const order = ["Tee Ball", "Kindy", "A", "AA", "AAA", "Majors", "Intermediate", "Juniors", "Seniors"];
		for (const sport of ["Baseball", "Softball"]) {
			const rows = h.playersByYear.rows.filter((r) => r.sport === sport);
			const divs = order.filter((d) => rows.some((r) => r.division === d));
			const years = [...new Set(rows.map((r) => r.year))].sort();
			lines.push(`**${sport} players by division**`, ``, `| Season | ${divs.join(" | ")} | Total |`, `|---|${divs.map(() => "---:").join("|")}|---:|`);
			for (const y of years) {
				const cells = divs.map((d) => { const r = rows.find((x) => x.year === y && x.division === d); return r ? `${r.players}${r.counted.startsWith("estimate") ? "*" : ""}` : ""; });
				const total = rows.filter((r) => r.year === y).reduce((s, r) => s + r.players, 0);
				lines.push(`| ${y} | ${cells.join(" | ")} | ${total} |`);
			}
			lines.push(``);
		}
		lines.push(`\\* Placed partly by league age, so approximate (age alone puts about 3 in 4 players in the right division). 2025 and 2026 come straight from Sports Connect. No records for 2011–2013 or 2017. 2021 softball ran combined teams (league ages 7–9 and 10–12), shown under A and AAA.`, ``);
	}
	if (h.codes) lines.push(`**Old division codes.** The yearly Little League registration exports record each player's division as a number, and its meaning changed from year to year (before 2019, A, AA and AAA shared one code). What each code meant each year is in the facts file, \`divisionHistory.codes\`.`);
	return lines;
}

const file = arg("--out");
if (file) { fs.writeFileSync(file, out + "\n"); console.log(`wrote ${file} (facts ${sha})`); } else console.log(out);
