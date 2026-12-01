# Addition 0010f in dev, 1 December 2026

Addition 0010f, lead to order driven from the deal's contacts (`cma.lead_to_order_of` re-created;
`Pulse4all-com/cma#344`), run in dev (cma-dev-pg) by Martin on 1 December 2026 from 08:09 to 08:09:44 with
`tools/runners/migration.sh dev` from the branch at 4f127f3, before the merge: 264, 265 normal and provoked, and the
reruns 259, 41, 75, 95 and 121.

This note was written down by Claude Code on 1 December 2026 at Martin's request, from his report, and the results are
his. The runner's log (`records/0010f-dev-2026-12-01/` on his machine) is not in this folder. Verdicts, counts and
times only: no key, no secret, no personal data.

| Step | Result |
|---|---|
| The runner | `RESULT migration-0010f-dev: OK` in 30 s |
| 264 | `INSERT 0 1`, `COMMIT` |
| 265 | `PASS 0010f`, 10 OK |
| 265, provoked | 0 OK, 10 FAIL; E1 and E2 of pulse4all-subscriptions show "1 only now" |
| 259 rerun | `PASS 0010c`, 4 OK |
| 41 rerun | 2 PASS |
| 75 rerun | 24 PASS |
| 95 rerun (edited by this addition, its A5) | 36 PASS |
| 121 rerun | 22 PASS |

265's figures:

| Tenant | Lead deals in the span | E4, the new report's read |
|---|---|---|
| pulse4all-subscriptions | 2 | 16.8 ms against the 5,000 ms budget |
| pulse4all-invest | 0 | 24.3 ms against the 5,000 ms budget |

Dev holds only 2 lead deals. So this run proves that the new definition gives the same rows and the same report as
94's, and that every check behaves as designed (each passes, and each fails when provoked). It says nothing about the
speed. The proof of the speed is 265 in prod, where 94's side took about 114 s for pulse4all-subscriptions
(`records/0010c-prod-2026-12-01`), and the request log's dbMs for `/reports/lead-cohorts` after it.
