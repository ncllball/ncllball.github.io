# Rules tables: Codex citation fixes (Nov 18 check) — status 2026-11-19

**Result: nothing to change.** Both draft tables already contain every fix from the Nov 18 Codex checks; they were updated after the checks ran (the tables' own headers say "checked … November 18"). No cells were edited on 2026-11-19. Spot checks against the sources (LL 2026 rulebook export `ncll-board/data/rulebook/rules-2026.json`; D8 text files in `ncll-board/data/rules-sources/d8/`) agree with the current cells. Rulebook text is paraphrased only.

## Baseball (`_drafts/rules-table-baseball.md`; check file: 19 errors + 2 `?`)

| Cell (row / column) | Check said | Table now | Source cite | Verified |
| --- | --- | --- | --- | --- |
| Pitch rows ×5 / Tee Ball | tag LL, Reg. I(a)(3); keep Tee Ball Page §C1 | **LL** [Reg. I(a)(3); Tee Ball Page §C1] | Reg. I(a)(3) | yes (tee/coach delivery found in rulebook) |
| Infield fly / A, AA, Majors, Intermediate, Junior, Senior | fair fly, ordinary effort, no bunts/line drives | "Fair fly, easy for infielder; no bunts/line drives; base/out conditions above" + header definition | Rule 2.00 (Infield Fly); Rule 6.05(d) | yes (ordinary-effort + line-drive exclusion in rulebook) |
| Walks / hit by pitch / A | resolve HBP under Rule 6.08(b) | "qualifying hit-by-pitch earns first — LL [Rule 6.08(b)]" | Rule 6.08(b) | yes |
| Batting order / AAA | tag LL, Rule 4.04 Note 1 | **LL** [Rule 4.04, Note 1] | Rule 4.04 | already applied |
| Infield fly / AAA | add fair-fly + exclusions to D8 trigger | "Fair fly, likely easy infield catch; no bunts/line drives" — D8 | AAA Supp. Local §4 | already applied |
| Who pitches / Majors, Intermediate, Junior, Senior | tag LL; Reg. VI(a), Rule 8.01, Reg. VIII(d) | **LL** [Reg. VI(a); Rule 8.01; Reg. VIII(d)] | as cited | already applied |
| Minimum playing time / Majors | NCLL for all-games; D8 for completed games | **NCLL** [Majors Page §E3] + LL at-bat; note below table gives D8 layer | Majors Supp. Local §3; Reg. IV(i) | already applied |
| Placement / Majors | resolve under Reg. IV(f) | "missed assessments need board-accepted excuse — LL [Reg. IV(f); Board §3]" | Reg. IV(f) | yes (tryout/excuse rule in rulebook) |
| NCLL call-ups / Senior | cite Senior Page §G7 | cites §G7; question kept open | Senior Page §G7 | already applied |

## Softball (`_drafts/rules-table-softball.md`; check file: 6 errors + 16 `?`)

| Cell (row / column) | Check said | Table now | Source cite | Verified |
| --- | --- | --- | --- | --- |
| Ages / A | LL Reg. IV(a) Minor League Note 1; charter still open | applied; charter `?` kept (Decisions Q8) | Reg. IV(a) Note 1 | already applied |
| Ages / AA | remove `?`; D8 approval for 10 | "District Administrator approval needed for 10 — D8 [AA Supp. §2]" | AA Supp. §2 | yes (D8 text) |
| Who pitches / A, AA; Walks / AA; Time cutoff / A, AA, AAA; Runs per inning / A, AA, AAA; Stealing / A | remove `?` | no `?`; cites kept | A/AA/AAA Supp. §§12, 18–26 | yes for A §12, §18 (section numbers match D8 text) |
| Minimum play / AA, AAA, Majors | outs not innings; pregame safety request | "Nine defensive outs, three infield"; safety-exception note above tables | AA/AAA/Majors Supp. §14 | yes (D8 text) |
| Fielders / AA | cite Rule 1.01 Note; 4.01 Note 1; keep classification open | applied; `?` kept for competitive vs instructional | Rules 1.01, 4.01 | already applied |
| Batting helmets / A | drop player base coaches; add A Supp. §9 | "only adults coach bases — D8 [A Supp. §9]" | A Supp. §9 | yes (§9 bars players coaching on the field) |
| Hit / overthrow advances / A, AA | boundary home-run exception; §§6, 23/24 | "boundary homers exempt" — D8 [A Supp. §§6, 23] / [AA Supp. §§6, 24] | A/AA Supp. §6 | yes (D8 §6 boundary rule; AA dropped ball ≠ overthrow) |
| Assessments / Juniors | LL Reg. IV(f) attend-or-excuse | "Attend spring assessment unless a majority of the board accepts an excuse — LL [Reg. IV(f)]" | Reg. IV(f) | yes |

## Not changed, needs John (decisions, not citation errors)

These are the tables' own open questions; Codex agreed they can't be settled from the sources.

- **Baseball:** Kindy innings/time limit, coach-pitch counts, field distances, fielder count; Tee Ball fielder count; A / Intermediate / Junior / Senior call-up programs (none documented); AA mixed pitching format and 90-minute cutoff (Board Q1); AA tenth fielder (competitive vs instructional); AAA unfinished-game playing time; Senior D8-only batting order choice.
- **Softball:** A's charter and whether the full City A supplement governs NCLL/RUG games (Decisions Q8); AA competitive vs instructional (tenth fielder); A courtesy-runner adoption.
- **Live pages:** both tables end with a "Live page fixes needed" list (19 baseball, 16 softball) — CMS rules pages that still conflict with the resolved rules. Those pages were not touched.
