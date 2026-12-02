# Addition 0010f in prod, 1 December 2026

Addition 0010f, lead to order driven from the deal's contacts (`cma.lead_to_order_of` re-created;
`Pulse4all-com/cma#344`), run in prod (cma-prod-pg) by Martin on 1 December 2026 with `tools/runners/migration.sh prod`
on main at 75c0e90 (the merge of #344), started at about 08:17 Amsterdam time, records check at 08:38:47: 264, 265 normal
and provoked, and the reruns 259, 41, 75, 95 and 121.

This note was written down by Claude Code on 1 December 2026 at Martin's request, from his report, and the results are
his. The runner's log (`records/0010f-prod-2026-12-01/` on his machine) is not in this folder. Verdicts, counts and
times only: no key, no secret, no personal data, no tenant id.

## The run

| Step | Result |
|---|---|
| 264 | `INSERT 0 1`, `COMMIT` (1 s) |
| 265 | `PASS 0010f`, 10 OK (426 s) |
| 265, provoked | no verdict: exit 2 after 692 s, the connection lost (below) |
| 259 rerun | `PASS 0010c`, 4 OK (3 s) |
| 41 rerun | 2 PASS (22 s) |
| 75, 95, 121 | refused: dev only, their expected answer in prod |

The runner's RESULT is FAIL, and for this reason only: 265's provoked run ended without a verdict. Every other step gave
its expected answer.

265's figures (now: 264's definition; before: 94's, kept in the script; the session with jit off):

| Check | pulse4all-subscriptions | pulse4all-invest |
|---|---|---|
| E1, the default span | 1,517 deals, 72 with an order, 0 only now, 0 only before, order equal; 132.7 ms now, 128,212.4 ms before | 0 deals; 20.1 ms now, 7.7 ms before |
| E2, 2025-12-02 to 2026-12-01 | the same 1,517 deals and 72 with an order, equal; 84.6 ms now, 291,674.8 ms before | 0 deals; 3.8 ms now, 5.5 ms before |
| E3, the report | 10 cohorts, 1,517 deals, equal; 2,392.7 ms now, 1,360.4 ms built from the rows kept | 25.6 ms |
| E4, the new report's read | 2,392.7 ms, within 5,000 ms | 25.6 ms |

259's rerun, pulse4all-subscriptions: 1,517 deals, 969.3 ms now against 1,066.6 ms with 120's definition. In the 0010c
run this morning (`records/0010c-prod-2026-12-01`) 259 took 362 s; now 3 s.

## 265 provoked: the connection lost

psql lost the connection at line 395 of the provoked script, during the old side's reads: "server closed the connection
unexpectedly". Postgres logged only "FATAL: connection to client lost" for Martin's session, at 07:35:59 UTC.
`gcloud sql operations list` shows only the nightly backups, so the instance did not restart, and the application and the
jobs were not affected. The connection was cut on the client's side (the Auth Proxy or the Chromebook's network) after
minutes of a single statement.

The provoked run was not repeated in prod: dev's provoked run (`records/0010f-dev-2026-12-01`) shows all 10 checks fail
when provoked, which is what a provoked run proves.

## The page after the run

Browser, Reports → Sales → Lead cohorts loads with its cohorts. The request log:

| Time (UTC) | Route | Kind | Status | totalMs | dbMs | Transactions |
|---|---|---|---|---|---|---|
| 2026-12-01T07:40:34.144Z | `/reports/lead-cohorts` | navigation | 200 | 421.2 | 415.1 | 2 |

The prefetches around it took 0 ms. Before 0010f every navigation ended at the 15 s statement timeout (dbMs 15,034 to
15,043.5; this morning at 05:15:40Z, 15,034.7).

## Conclusion

- 0010f fixes Lead cohorts in prod. The cause was `cma.lead_to_order_of`'s join order, as the plan in
  `records/0010c-prod-2026-12-01` showed: with the same rows, the old side took 128 s over the default span and 292 s
  over a year, the new side 133 ms and 85 ms.
- Next for speed: the attempts part of `cma.lead_cohorts_of` (the performance review's note in #344).
