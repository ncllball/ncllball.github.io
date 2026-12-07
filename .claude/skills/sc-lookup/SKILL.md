---
name: sc-lookup
description: Look someone up in Sports Connect (Common › Search & Manage Users) read-only, and report their security role, players, volunteer roles and orders. Use when John asks "look up X in SC", "what perms does X have", "bring X up in search and manage".
---

# Look someone up in Sports Connect (read-only)

Use the VS Code integrated browser (`mcp__integrated-browser-mcp__*`). Look only: never click Save, Merge, Delete, role edits or "Login as". Any change to a person's account needs John's yes first, one person at a time.

## 1. Sign in

1. `browser_navigate` to `https://www.ncllball.com/Default.aspx?tabid=1936865` (Common › Search & Manage Users).
2. If it lands on `login.stacksports.com`: the page shows saved accounts. Pick **claude@ncllball.com** (find the `<p>` with that text, tag its parent with `data-pick`, then `browser_click` that selector; a scripted `.click()` doesn't work).
3. If it asks for the password: `pwsh -File C:\NCLL\ncllball.github.io\.claude\tools\cred-clip.ps1 SC_CLAUDE_PASSWORD`, then `browser_press_key` Ctrl+V on `input[type=password]`, check `value.length` > 0, press Enter, then **always** run `cred-clip.ps1 -Clear`. Never print or type the password yourself.
4. Navigate to the Search & Manage Users URL again after login (it may land on My Account).

## 2. Search

Fields (prefix `#dnn_ctr2030455_PlayerQuickSearch_`):

| What you have | Field |
|---|---|
| Email | `txtEmail` (best: unique) |
| Account holder name | `txtAccountFirstName`, `txtAccountLastName` |
| Player name | `txtPlayerFirstName`, `txtPlayerLastName` |
| Volunteer name | `txtVolunteerFirstName`, `txtVolunteerLastName` |
| Username | `txtUserName` |
| Team | `txtTeamName` |
| Order number | `txtOrderNumber` |

Click Reset (`#BtnReset`) first if a previous search is filled in. `browser_type` into the field with `submit: true`. An email can be found in `data/people/sc-personal.json` (ncll-board, PC only), mail, or the SC export in `C:\NCLL\ncll-board\data\exports\`.

If several accounts match, list them (name, username, created date) and ask which one before opening any.

## 3. Read the result

Read with `browser_eval` on `document.body.innerText` from the "(Primary User)" line on. Report:

- **Site Security Role** (`Registered Users` = regular user, no admin). Anything else is an admin role: name each one.
- Username, email, created date.
- Participants (players), volunteer roles this season, orders: counts and programs only.

## 4. What goes where

- Reply to John only. Phones, addresses, kids' names and birth dates stay out of pages, the wiki, memory and commits.
- If the roles differ from `C:\NCLL\ncll-board\data\people\sc-personal.json` (the Ops Board's personal-accounts list), tell John and offer to update that file. Don't change it without saying so.
