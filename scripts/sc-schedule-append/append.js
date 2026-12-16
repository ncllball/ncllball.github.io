/*
  NCLL Sports Connect schedule append (ncllAppend)
  -----------------------------------------------
  Adds the games in a CSV to an EXISTING Sports Connect schedule. It checks every team, location and
  field against what the schedule's "+ New Match" form offers, skips games already in the schedule,
  and adds the rest to the schedule's game list exactly as that form does (MatchID -1 = new). Nothing
  is saved until you click Save & Continue, where Sports Connect validates every game itself.
  Use it to add a later wave of games to one division's schedule instead of creating a second one.
  Tested in ZZ TEST 2026-12-15 (6 games in 3 s, duplicate skipped, saved, no emails, GameChanger once each).

  Why: Sports Connect can only import a CSV when it creates a NEW schedule. Adding games to a POSTED
  schedule emails every family one "Game Added" message per game. Adding them while the schedule is
  UNPOSTED sends nothing (tested in ZZ TEST, 2026-12-15; ncll-board/docs/gc-sync-test.md step 57).

  How to use (the whole procedure is on the wiki: League Reference › Schedule Imports):
    1. Manage Schedules › Unpost the schedule (no emails; its games leave GameChanger for a minute).
    2. Edit › step 2: teams not yet in the schedule › + › Save Allocated Teams (never Regenerate).
    3. Step 3 (Edit Matches) is open. Load this file in the page (DevTools console, or ask Claude), then:
         await ncllAppend(csvText)            // dry run: checks everything, adds nothing
         await ncllAppend(csvText, {go:true}) // adds the games
    4. Check the list, then Save & Continue › Save & Finish yourself.
    5. Post › answer No to "notify team members?" (no emails). Tell the coaches yourself.

  CSV: the same file as a Sports Connect game import:
    SortOrder,RoundNo,HomeTeam,AwayTeam,MatchDate,StartTime,EndTime,Location,Field
    1,1,Baseball AAA 01 – Miner,Baseball AAA 02 – Packer,4/10/2027,10:00,12:00,Lower Woodland Playfield,Field #3
  Dates M/D/YYYY, times 24-hour HH:MM; team, location and field names exactly as in Sports Connect.

  Practice schedules aren't supported yet (their form has one Team instead of Home/Away).
*/
(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const K = (id, role) => window.jQuery && jQuery("#" + id).data(role || "kendoDropDownList");
  const norm = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase();

  function parseCSV(text) {
    const lines = String(text).replace(/\r/g, "").split("\n").filter((l) => l.trim());
    const split = (l) => { const out = []; let cur = "", q = false;
      for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; }
      out.push(cur); return out.map((x) => x.trim()); };
    const head = split(lines[0]).map((h) => h.replace(/^﻿/, ""));
    const need = ["RoundNo", "HomeTeam", "AwayTeam", "MatchDate", "StartTime", "EndTime", "Location", "Field"];
    const miss = need.filter((n) => !head.includes(n));
    if (miss.length) throw new Error("CSV is missing columns: " + miss.join(", ") + " (use the Sports Connect game import format)");
    return lines.slice(1).map((l, i) => { const c = split(l); const o = { line: i + 2 }; head.forEach((h, j) => (o[h] = c[j] || "")); return o; });
  }
  const toDate = (d, t) => { const [m, dd, y] = d.split("/").map(Number); const [h, mi] = (t || "0:0").split(":").map(Number); return new Date(y, m - 1, dd, h, mi); };
  const mmdd = (d) => { const [m, dd, y] = d.split("/").map(Number); return `${String(m).padStart(2, "0")}/${String(dd).padStart(2, "0")}/${y}`; };
  const ampm = (t) => { let [h, m] = t.split(":").map(Number); const p = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${p}`; };

  function existingGames() {
    // rows of the Edit Matches grid: "Away @ Home", "MM/DD/YYYY [Day]", "hh:mm AM"
    return [...document.querySelectorAll("tr")].map((tr) => tr.innerText.split("\t").map((s) => s.trim()))
      .filter((c) => c.length > 5 && / @ /.test(c[2] || "") && /\d\d\/\d\d\/\d{4}/.test(c[3] || ""))
      .map((c) => ({ away: norm(c[2].split(" @ ")[0]), home: norm(c[2].split(" @ ")[1]), date: c[3].slice(0, 10), start: c[4] }));
  }
  const newMatchButton = () => [...document.querySelectorAll("a,button")].find((x) => x.offsetParent && /New Match/.test(x.textContent));
  const dialog = () => [...document.querySelectorAll(".k-window")].filter((d) => d.offsetParent).pop();

  async function openForm() {
    for (let attempt = 0; attempt < 2; attempt++) {
      await sleep(600);                       // let a closing form finish first
      newMatchButton().click();
      for (let i = 0; i < 50; i++) {          // up to 10 s
        if (dialog() && K("EditHomeTeamList") && K("EditLocationList")) { await sleep(400); return; }
        await sleep(200);
      }
    }
    throw new Error("The New Match form didn't open");
  }
  function closeForm() { const d = dialog(); const c = d && [...d.querySelectorAll("a,button")].find((b) => b.textContent.trim() === "Cancel"); if (c) c.click(); }
  const itemByText = (w, text) => w.dataSource.data().find((x) => norm(x[w.options.dataTextField] || x.Text || x.Name) === norm(text));

  const grid = () => window.jQuery && jQuery("#schedulePreviewGrid_six").data("kendoGrid");
  const hm = (d) => (d instanceof Date ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : String(d || "").slice(0, 5));
  const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : "");

  window.ncllAppend = async function (csvText, opts = {}) {
    const go = !!opts.go;
    const g = grid();
    if (!/verifyschedule/.test(location.hash) || !g || !newMatchButton())
      throw new Error("Open the schedule's step 3 (Edit Matches) first: Manage Schedules › Edit.");
    const rows = parseCSV(csvText);
    const report = { mode: go ? "ADD" : "DRY RUN", rows: rows.length, added: [], skipped: [], problems: [] };

    // 1) look up teams, locations and fields from the New Match form (what this schedule accepts)
    await openForm();
    const teams = K("EditHomeTeamList"), locs = K("EditLocationList"), fields = K("EditFieldList");
    const teamList = teams.dataSource.data().map((x) => ({ id: x[teams.options.dataValueField], name: x[teams.options.dataTextField] || x.Text }));
    const locList = locs.dataSource.data().map((x) => ({ id: x[locs.options.dataValueField], name: x[locs.options.dataTextField] || x.Text || x.Name }));
    const fieldList = fields.dataSource.data().map((x) => ({ id: x.FieldID, name: x.Name, loc: x.LocationID }));
    closeForm(); await sleep(500);
    const team = (n) => teamList.find((t) => norm(t.name) === norm(n));
    for (const r of rows) {
      for (const t of [r.HomeTeam, r.AwayTeam]) if (!team(t)) report.problems.push(`line ${r.line}: team "${t}" isn't in this schedule (add it in step 2 › Save Allocated Teams). In the schedule: ${teamList.map((t) => t.name).join(", ")}`);
      const loc = locList.find((l) => norm(l.name) === norm(r.Location));
      if (!loc) report.problems.push(`line ${r.line}: location "${r.Location}" not found in Sports Connect`);
      else if (!fieldList.some((f) => norm(f.name) === norm(r.Field) && String(f.loc) === String(loc.id))) report.problems.push(`line ${r.line}: field "${r.Field}" not found at "${r.Location}"`);
      if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(r.MatchDate)) report.problems.push(`line ${r.line}: date "${r.MatchDate}" isn't M/D/YYYY`);
      for (const t of [r.StartTime, r.EndTime]) if (!/^\d{1,2}:\d{2}$/.test(t)) report.problems.push(`line ${r.line}: time "${t}" isn't 24-hour HH:MM`);
      if (team(r.HomeTeam) && team(r.HomeTeam) === team(r.AwayTeam)) report.problems.push(`line ${r.line}: a team can't play itself`);
    }
    if (report.problems.length) { report.problems = [...new Set(report.problems)]; return report; }

    // 2) skip games already in the schedule (same home, away, date and start time), so a rerun can't double anything
    const have = g.dataSource.data().filter((m) => !m.IsDeleted);
    const todo = rows.filter((r) => {
      const h = team(r.HomeTeam).id, a = team(r.AwayTeam).id, d = ymd(toDate(r.MatchDate)), st = hm(toDate(r.MatchDate, r.StartTime));
      const dup = have.some((m) => String(m.HomeTeamID) === String(h) && String(m.AwayTeamID) === String(a) && ymd(new Date(m.Date)) === d && hm(m.StartTime instanceof Date ? m.StartTime : toDate(r.MatchDate, String(m.StartTime))) === st);
      if (dup) report.skipped.push(`line ${r.line}: already in the schedule (${r.AwayTeam} @ ${r.HomeTeam}, ${r.MatchDate} ${r.StartTime})`);
      return !dup;
    });
    const describe = (r) => `${r.AwayTeam} @ ${r.HomeTeam}, ${r.MatchDate} ${r.StartTime}–${r.EndTime}, ${r.Location} / ${r.Field}`;
    if (!go) { report.wouldAdd = todo.map(describe); return report; }

    // 3) add each game to the schedule's game list, exactly as the New Match form does (MatchID -1 = new)
    let sr = Math.max(0, ...g.dataSource.data().map((m) => Number(m.SrNo) || 0));
    for (const r of todo) {
      const loc = locList.find((l) => norm(l.name) === norm(r.Location));
      const f = fieldList.find((x) => norm(x.name) === norm(r.Field) && String(x.loc) === String(loc.id));
      const h = team(r.HomeTeam), a = team(r.AwayTeam);
      g.dataSource.add({
        SrNo: ++sr, MatchID: -1, MasterMatchId: 0, MatchOrderNo: 0, RoundNumber: Number(r.RoundNo) || 0,
        Date: toDate(r.MatchDate), StartTime: toDate(r.MatchDate, r.StartTime), EndTime: toDate(r.MatchDate, r.EndTime),
        FieldID: f.id, FieldName: f.name, LocationID: loc.id, LocationName: loc.name,
        HomeTeamID: h.id, AwayTeamID: a.id, Team1: h.name, Team2: a.name, Team1Type: 0, Team2Type: 0,
        IsDeleted: false, IsHideEditOptions: false, isTournamentGraphicalView: false, isAwayTeamDisplayFirst: false,
        EventType: "", ActionStatus: 0, StatusName: "None", IsMatchStatusCanceled: false, AssignedOfficials: 0,
        isGameAndSchedulePosted: false, IsEdited: true, ValidationErrorsList: [], ConflictsList: [], FieldStatus: 0,
        isGridAwayTeamEditable: true, isGridHomeTeamEditable: true, isNotesVisible: false,
      });
      report.added.push(`line ${r.line}: ${describe(r)}`);
    }
    report.next = "Check the list on screen, then Save & Continue (Sports Connect checks every game) › Save & Finish. Then Post › No.";
    return report;
  };
  return "ncllAppend loaded";
})();
