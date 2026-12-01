# N07e on dev after its merge, and prod's Browser check, 1 December 2026

`Pulse4all-com/cma#324` (N07e, the Content-Security-Policy's step 2) merged as 3760015 (`records/pr-324-merge-2026-12-01`).
Martin then checked prod in the browser and ran `tools/runners/n07e-dev.sh 3760015` against dev.

The sections "The dev run" and "Prod's Browser check" were written down by Claude Code on 1 December 2026 at Martin's
request, from his report, and the facts are his. His runner's log (`records/n07e-dev-2026-12-01/n07e-dev.log` on his
machine) is not in this folder. "The diagnosis" is Claude Code's, from local runs in its own session (mock data, no
database, no Google Cloud), named as such. No key, no secret, no personal data.

## The dev run (21:20 to 21:25 Amsterdam time): RESULT FAIL

| Step | Result |
|---|---|
| The image `web:3760015` in prod's registry | found |
| Dev's cma-web onto the image | revision cma-web-00088-xj9, ready |
| Health through the proxy | version 3760015, auth mock, data api |
| `verify:csp` against dev (gating) | `ALL 14 PASS` |
| `verify:theme` against dev (gating) | FAIL: `locator.click` timed out after 30 s on `[data-testid="agent-toggle"]` (`web/verify/theme.mjs:286`, Calls per agent's rows opened) |
| `verify:layout` against dev (reported only) | stopped: `locator.focus` timed out after 30 s on `[data-testid="outbound-talkAvg"] button[data-header-hint]` (`expectLiveBoard`, `web/verify/layout.mjs:1586`) |

The run's result is FAIL because `verify:theme` gates and stopped on its first wait.

## Prod's Browser check (Version 3760015)

Live board (Newco), Welcome previewed as Agent, Flash, Lead cohorts, Roster planner, and Team hours with Correct open: all
rendered with data. DevTools' console filtered on "Refused" was empty on every page. The Issues counter stood at 86 on the
Roster planner; it was not read.

## The diagnosis: dev's data, not a regression from #324

Both failures are (a) dev's data, not (b) a regression from #324 nor (c) a verifier out of date with main.

- What the two elements need. Calls per agent's rows and their `agent-toggle` are rendered only when the tenant has
  telephony and the period holds a person's calls; without telephony the page says "No telephony connected" and has no
  table (`web/src/app/(shell)/reports/calls-per-agent/page.tsx`, `CallsPerAgentTable.tsx`). The Live board's Outbound
  today panel, with its `outbound-talkAvg` tile and that tile's hint (`HeaderHint`, always rendered with the tile), is
  rendered only when the tenant has telephony (`OutboundLive.tsx` returns nothing for `outbound` null, which
  `readCallsNow` gives without a telephony connection). Neither depends on the time of day: `cma.outbound_today_of`
  returns one row of zeros on a day without calls, so the tile is there with telephony.
- Dev's Newco has no telephony connection: every recorded dev run of `verify:api` notes "no telephony connection in this
  tenant" (for example `records/0009l-dev-2026-11-13/verify-api.txt`, line 321). Both elements are therefore absent in
  dev, and both verifiers waited 30 s for them. They are written for mock data (their headers and RUNBOOK 5: "against a
  local mock server"), where Newco has telephony; `n07e-dev.sh` was their first run against dev's api data.
- Not #324: local standalone builds of 3760015 and of 145009a (main before #324) in mock mode, the clock set to
  1 December 2026 21:20 (`CMA_FAKE_NOW`, the dev run's time), give the same answers: `verify:theme` PASS (103 pages, 142
  tables, a hint on 45 report pages) on both; `verify:layout` FAIL with the same 4 problems on both (Funnel's two scroll
  containers for invest-analyst, Speed goals' status lines), none on the Live board, and no stop. #324 changes the CSP
  and `proxy.ts` only; `verify:csp`'s 14 checks passed in dev, including the after-load checks on the Live board, and
  prod's Browser check found every page rendered with data and nothing refused.

## The fix (the pull request that adds this record)

`verify:theme` keeps gating. It reads the server's data mode from `/api/health`: on api data a check whose data the page
does not hold (a person's row to open, a table, a header hint) is left out with a `note  left out on api data:` line and
counted in its PASS line; on mock data each such absence stays a problem, and nothing waits 30 s for a missing row.
`verify:layout` runs each part under a guard (a part that stops is a problem of that part, the run goes on), counts the
Live board's tile before it focuses it, and on api data checks a board without telephony as its not-connected state, with
a note. `n07e-dev.sh`'s header says what the run needs from dev's data: nothing, and the notes are to be read.
