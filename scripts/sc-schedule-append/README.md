# Sports Connect schedule append

`append.js` adds a CSV of games to an **existing** Sports Connect schedule, so a later wave of games goes into the same division schedule instead of a new one, without emailing families.

Why it exists (tested in ZZ TEST on 2026-12-15, `ncll-board/docs/gc-sync-test.md` steps 57–58):

- Sports Connect only imports a CSV when it **creates** a schedule.
- Adding games to a **posted** schedule emails every family one "Game Added" message per game.
- Adding them while the schedule is **unposted**, then posting with **No** to "notify team members?", sends nothing. GameChanger drops the schedule's games while it's unposted (about a minute) and brings them back as the same events.

## Steps

1. Schedules › Manage Schedules › pick the program › **Unpost** the schedule. Do it at a quiet time, not on a game day.
2. **Edit** › step **2**: any team that isn't in the schedule yet › its **+** under Unallocated Teams › **Save Allocated Teams**. Never Regenerate Schedule.
3. Step **3** (Edit Matches) is open. Load `append.js` in the page (DevTools console; or ask Claude to run it in the integrated browser), then:
   - `await ncllAppend(csvText)`: dry run. Lists problems (unknown team, location or field; bad date or time), games it would skip as already there, and games it would add. Changes nothing.
   - `await ncllAppend(csvText, {go: true})`: adds the games to the list on screen.
4. Check the list, then **Save & Continue** (Sports Connect validates every game) › **Save & Finish**.
5. **Post** › **No**. Tell the coaches yourself.

Running it twice is safe: games already in the schedule (same home, away, date and start) are skipped.

## CSV

The Sports Connect game-import format (same file the VP would import):

```
SortOrder,RoundNo,HomeTeam,AwayTeam,MatchDate,StartTime,EndTime,Location,Field
1,1,Baseball AAA 01 – Miner,Baseball AAA 02 – Packer,4/10/2027,10:00,12:00,Lower Woodland Playfield,Field #3
```

Dates `M/D/YYYY`, times 24-hour `HH:MM`, names exactly as in Sports Connect (Field Names page on the wiki).

Practice schedules aren't supported yet (their form has one Team, not Home/Away).
