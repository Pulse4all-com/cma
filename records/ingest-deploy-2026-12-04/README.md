# cma-ingest on 1f8a4267, dev and prod, and the GB requeue, 4 December 2026

Martin ran `tools/runners/ingest-deploy.sh` on main 1f8a426 (the merge of #357) from 06:52 to 07:00 Amsterdam time
(433 s): `cma-ingest`'s service and its jobs, dev first, then prod. It ships #357's ingest change: the HubSpot ref search
names only the contact ref properties the portal holds, and a failed CRM lookup names its call and HubSpot's category.
After it, the 42 parked Shopify Pulse4all GB events were sent back to the sweep with `cma.ingest_event_requeue`
(addition 0010g, `records/0010g-prod-2026-12-04`).

This note was written down by Claude Code on 4 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/ingest-deploy-2026-12-04/` on his machine) and the Studio output are not in this folder.
Counts, times and codes only: no key, no secret, no personal data, no tenant or connection id, no event id.

## The deploy: RESULT OK

| Step | Result |
|---|---|
| The image | `ingest:1f8a4267`, built in 28 s |
| Dev: the service | revision cma-ingest-00020-smn |
| Dev: the jobs | all 11 on the image |
| Prod: the service | revision cma-ingest-00031-xdh; health through `https://ingest.pulse4all.app` `1f8a4267`; the `run.app` address 404 |
| Prod: the jobs | all 11 on the image |
| What changed | only the image and `INGEST_VERSION`, in both |
| The runner | `RESULT` `OK` |

## The requeue (Studio, cma-prod-pg)

At 07:04, `cma.ingest_event_requeue(<Shopify Pulse4all GB>, 'crm_http_400')` answered one row:

| error | requeued | oldest occurred | newest occurred |
|---|---|---|---|
| `crm_http_400` | 42 | 25 September 2026 | 4 December 2026, 00:44 |

The 42 are the 40 found on 3 December 2026 (`records/ingest-deploy-2026-12-03`, System health) and 2 parked since, still
on the old code.

At 07:07, the status of the 42:

| Status | Events | When | Attempts |
|---|---|---|---|
| `processed` | 41 | 07:05 | 1 |
| `ignored` | 1 (the object is gone at Shopify) | 07:05 | 1 |

So the sweep read all 42 on the new code at its first try.

That status check read `cma.audit_log` by `new_row->>'requeue'` without a time window and took 46.8 s, as no index
serves that key; `docs/OPERATIONS.md` 10 now gives the check with a window on `changed_at` (the same PR as this record).

## The one GB event not requeued

One more GB event was not parked, so the requeue left it: a `cma.reconcile` event for `commerce_customer` from 03:32, at
attempt 9, due again at 07:40.

Its outcome, read in Studio (cma-prod-pg) at 09:15:

| Event | Status | When | Attempts | Error | Ingest |
|---|---|---|---|---|---|
| `cma.reconcile`, `commerce_customer`, from 03:32 | `processed` | 07:41:23 | 10 | none | `1f8a4267` |

At 09:15 no Shopify Pulse4all GB event was `received`, `failed` or `needs_review`: 0.

## The outcome

All 43 `crm_http_400` events of Shopify Pulse4all GB are resolved: 42 by the requeue (41 `processed`, 1 `ignored`) and 1
by its own retry (`processed` at attempt 10), all on `ingest:1f8a4267`.
