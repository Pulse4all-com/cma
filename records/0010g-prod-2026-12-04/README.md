# Addition 0010g in prod, 4 December 2026

Addition 0010g, `cma.ingest_event_requeue` (`Pulse4all-com/cma#357`), run in prod (cma-prod-pg) by Martin on 4 December
2026 at 06:50 Amsterdam time with `tools/runners/migration.sh prod 266 267` on main at 1f8a426 (the merge of #357): 266,
then 267 normal and provoked. 267 writes nothing in prod: its two tenants are throwaway ones inside a subtransaction that
is always rolled back.

This note was written down by Claude Code on 4 December 2026 at Martin's request, from his report, and the results are
his. The runner's log (`records/0010g-prod-2026-12-04/` on his machine) is not in this folder. Verdicts and counts only:
no key, no secret, no personal data, no tenant id.

| Step | Result |
|---|---|
| 266 | `CREATE FUNCTION`, `REVOKE`, `INSERT 0 1`, `COMMIT` |
| 267 | 7 PASS (S1, A1 to A6), on its throwaway tenants |
| 267, provoked | 0 PASS, 7 FAIL |
| The runner | `RESULT` `OK` |

The answers are the same as dev's (`records/0010g-dev-2026-12-04`). The function's first use in prod, after the ingest
deploy: `records/ingest-deploy-2026-12-04`, The requeue.
