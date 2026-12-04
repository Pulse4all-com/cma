# Addition 0010g in dev, 4 December 2026

Addition 0010g, `cma.ingest_event_requeue` (parked ingest events back to the sweep; `Pulse4all-com/cma#357`), run in dev
(cma-dev-pg) by Martin on 4 December 2026 at 06:46 Amsterdam time with `tools/runners/migration.sh dev 266 267` from the
branch at 74a05c3, before the merge: 266, then 267 normal and provoked. No function is re-created, so no other verify
reruns (266's header).

This note was written down by Claude Code on 4 December 2026 at Martin's request, from his report, and the results are
his. The runner's log (`records/0010g-dev-2026-12-04/` on his machine) is not in this folder. Verdicts and counts only:
no key, no secret, no personal data, no tenant id.

| Step | Result |
|---|---|
| First: `ingest/`'s `npm test` on 74a05c3 | ALL PASS |
| 266 | `CREATE FUNCTION`, `REVOKE`, `INSERT 0 1`, `COMMIT` |
| 267 | 7 PASS (S1, A1 to A6) |
| 267, provoked | 0 PASS, 7 FAIL |
| The runner | `RESULT` `OK` |

Prod ran after the merge: `records/0010g-prod-2026-12-04`.
