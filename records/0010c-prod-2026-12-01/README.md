# Addition 0010c in prod, 1 December 2026

Addition 0010c, Lead cohorts' read without JIT compilation (`cma.lead_cohort_rows_of` with `set jit = off`;
`Pulse4all-com/cma#340`), run in prod (cma-prod-pg) by Martin on 1 December 2026 from 05:51 to 06:06 Amsterdam time with
`tools/runners/migration.sh prod` after the merge: 258, 259 normal and provoked, and 121 (refused, dev only).

This note was written down by Claude Code on 1 December 2026 at Martin's request, from his report, and the results are
his. The runner's log (`records/0010c-prod-2026-12-01/` on his machine) is not in this folder, and neither is the plan
(no `explain-lead-cohorts.txt` was attached). Verdicts, counts and times only: no key, no secret, no personal data, no
tenant id.

## The run

| Step | Result |
|---|---|
| The runner | `RESULT migration-0010c-prod: OK`, 901 s in all (expected 1 to 3 minutes: prod's one vCPU was busy for 15 minutes) |
| 258 | committed |
| 259 | `PASS 0010c`, 4 OK |
| 259, provoked | 0 OK, 4 FAIL |
| 121 | refused: dev only, its expected answer in prod |

259's rows:

| Check | Result |
|---|---|
| S1, S2 | OK |
| E1 pulse4all-invest | 0 deals, equal; 51.3 ms now, 16.1 ms with 120's definition |
| E1 pulse4all-subscriptions | 1,514 deals, 0 only now, 0 only before; 109,918.6 ms now (jit off), 250,835.0 ms with 120's definition (session jit on) |
| E1 pulse4all-subscriptions, provoked | FAIL as designed; 251,620.4 ms on the new side, 240,551.2 ms on 120's |

## The page after the run

The request log still shows the page failing after 0010c:

| Time (UTC) | Route | Status | totalMs | dbMs | What the page showed |
|---|---|---|---|---|---|
| 2026-12-01T05:15:40Z | `/reports/lead-cohorts` | 200 | 15,053.3 | 15,034.7 | "This page could not be loaded", digest 2489857612 |

dbMs of 15,034.7 is the application's statement timeout (`CMA_DB_STATEMENT_TIMEOUT_MS`, 15 s). The 15 s in 258's header
was that timeout, never how long the read really takes.

## The plan in prod

Martin's `EXPLAIN (ANALYZE, BUFFERS, SETTINGS)` in prod, as cma_owner with jit off, of `cma.lead_cohorts_of` for
pulse4all-subscriptions over the page's default span: planning 39.2 ms, execution 114,166.7 ms. Of that, 112.9 s is one
lateral per lead deal (loops=1514):

| Node (per lead deal) | Estimated | Actual | Time |
|---|---|---|---|
| Limit → Sort (co.source_created_at, co.id) → Nested Loop | | | |
| Index Scan `commerce_order_created_idx` (the tenant's orders in the deal's window) | 70 rows | 5,278.09 rows per loop | 11.6 s |
| Index Scan `crm_contact_ref_external_idx` | | 7,991,022 loops | 63.9 s |
| Index Scan `crm_contact_pkey` | | 7,493,868 loops | 22.5 s |
| Filter to the deal's contacts | | 0.09 rows left per loop | |

This is `cma.lead_to_order_of`'s lateral over `cma.contact_store_orders_of` (234's definition), inlined. For each lead
deal the planner starts from every order of the tenant in the deal's window and looks up each order's customer among the
contacts, when it should start from the deal's few contacts and look up their orders. The indexes for that direction
exist: `crm_contact_ref`'s primary key (tenant_id, contact_id, system) and `commerce_order_customer_idx` (tenant_id,
connection_id, customer_source_id).

## Conclusion

- 0010c is correct and stays. Both definitions return the same rows (1,514 lead deals, 0 different), and in the normal
  run JIT added about 140 s (250.8 s with it, 109.9 s without).
- 0010c does not fix the page. Without JIT the read still takes about 110 s, seven times the 15 s timeout. The cause is
  `cma.lead_to_order_of`'s join order, shown above. Addition 0010f (`264`/`265`) changes that.

A reading by Claude Code, not part of the report: the provoked run measured both sides at about 240 to 250 s, the side
without JIT the slower one. So the 140 s difference was not repeated within the same 15 minutes, while the vCPU was busy
throughout. Both runs agree on the point that matters: neither side gets anywhere near 15 s.
