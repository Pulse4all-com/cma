# N07e on dev after #352, 2 December 2026

`Pulse4all-com/cma#352` (the api-data branch of `verify:theme` and `verify:layout`) merged as ca00973
(`records/pr-352-merge-2026-12-02`). Martin then ran `tools/runners/n07e-dev.sh 3760015` on main ca00973 against dev.
ca00973 changed no file that builds, so the image is still 3760015's.

The section "The dev run" was written down by Claude Code on 2 December 2026 at Martin's request, from his report, and
the facts are his. His runner's log (`records/n07e-dev-2026-12-02/n07e-dev.log` on his machine) is not in this folder.
"What #352 covered and what it did not" is Claude Code's, read from the code of main ca00973 and from local runs in its
own session (mock data, no database, no Google Cloud), named as such. No key, no secret, no personal data.

## The dev run (06:11 to 06:26 Amsterdam time, 868 s): RESULT FAIL

| Step | Result |
|---|---|
| The image `web:3760015` in prod's registry | found |
| Dev's cma-web onto the image | revision ready |
| Health through the proxy | version 3760015, auth mock, data api |
| `verify:csp` against dev (gating) | `ALL 14 PASS` (14 s) |
| `verify:theme` against dev (gating) | FAIL, 21 problems (116 s), and 33 `note  left out on api data` lines |
| `verify:layout` against dev (reported only) | ran to its end: FAIL, 414 problems (712 s) |

The run's result is FAIL because `verify:theme` gates.

The 33 notes were the no-access pages (identities dev does not hold), Inbound's, Calls' and Calls per agent's
not-connected states (`inbound-not-connected`, `calls-not-connected`, `agents-not-connected`). The 21 problems were all a
missing element, none a colour or contrast:

| Page | Identity | Problem |
|---|---|---|
| `/configuration/sources/00000000-0000-7000-8000-00000000c001` | admin | no table to check |
| `/configuration/sources/00000000-0000-7000-8000-00000000c002` | admin | no table to check |
| `/reports/intake?range=month` | manager | no header hint to open |
| `/reports/forms?range=month` | manager | no table to check |
| `/reports/forms?range=month&group=week` | analyst | no table to check |
| `/reports/email?range=month` | manager | no table to check |
| `/reports/email?range=month&group=week` | analyst | no table to check |
| `/reports/email-per-agent?range=month` | manager | no person's row, no not-linked row, no header hint, no table to check (4) |
| `/reports/first-orders?range=month` | manager | no table to check |
| `/reports/first-orders?range=month&group=week` | analyst | no table to check |
| `/reports/first-orders?range=month&group=market` | manager | no table to check |
| `/reports/first-orders?range=month&group=level` | analyst | no table to check |
| `/reports/orders-per-person?range=month` | manager | no header hint, no table to check (2) |
| `/reports/attempts?range=month` | manager | no table to check |
| `/reports/attempts?range=month&group=pipeline&attempted=some&outcome=won` | analyst | no table to check |
| `/reports/attempts-per-agent?range=month` | manager | no header hint, no table to check (2) |

## What #352 covered and what it did not (Claude Code)

- Covered: an absence where the page names its state by a test id: the no-access and not-found pages, and a part's
  `…not-connected` or `…-empty` element. That is the telephony dev's Newco lacks, which stopped the run of
  1 December 2026 (`records/n07e-dev-2026-12-01`): theme no longer waited on Calls per agent's rows and ran to its end,
  and so did layout, each part under its guard.
- Not covered, 19 of the 21: the period's empty state written as a plain paragraph without a test id. Each of the
  eight reports, when the period holds nothing of its own, renders `<p class="text-body text-p4a-muted">` with its copy
  key `empty` (or Attempts' `noDecided`) in place of the table, the rows and the headers that carry the hints:
  "Nothing came in during this period" (Intake), "No submissions in this period" (Forms), "No email in this period"
  (Email, Email per agent), "No first orders in this period" (First orders), "No first orders via the call center in
  this period" (Orders per person), "No deals in this period" (Attempts, Attempts per agent). #352's rule only looked
  for test ids, so these stayed problems. That the texts are what dev showed is read from the pages' code and the
  problems' shape (a missing table and hint, no missing colour); the next dev run prints the text in each note.
- Not covered, 2 of the 21: the mock's connection ids c001 (customer records) and c002 (telephony) exist in mock data
  only; dev answers "This connection does not exist", a card without a test id, so no table.
- The change that follows is in the pull request that adds this record: on api data `verify:theme` also takes a visible
  paragraph in main whose whole text is a page's empty state (copy key `empty` in `src/lib/copy.ts`) as the page's
  reason, and opens the three mock connections' pages at the tenant's own connection of each kind; `--self-test` proves
  the branches. `verify:layout`'s 414 are not fixed there; that pull request's description groups them and proposes how
  layout runs against dev.
