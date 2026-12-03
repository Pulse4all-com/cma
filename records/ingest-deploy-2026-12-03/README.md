# cma-ingest on ce2465e0, dev and prod, 3 December 2026

Martin ran `tools/runners/ingest-deploy.sh` on main 7f938c2 from 05:35 to 05:43 Amsterdam time (439 s): `cma-ingest`'s
service and its jobs, dev first, then prod, after the dry run of 2 December 2026 (`records/ingest-deploy-2026-12-02`).
It ships the ingest Dependabot updates merged on 2 December 2026: #348 (node 22.23.5-alpine), #346
(cloud-sql-connector 1.13.1, libphonenumber-js 1.13.17) and #351 (cross-spawn 7.1.2).

This note was written down by Claude Code on 3 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/ingest-deploy-2026-12-03/ingest-deploy.log` on his machine) is not in this folder. No key, no
secret, no personal data.

## The run: RESULT ingest-deploy: OK

| Step | Result |
|---|---|
| The image | `ingest:ce2465e0` (the last commit under `ingest/`, #351), built in p4a-cma-prod in 37 s |
| Dev: the service | revision cma-ingest-00019-h9f, health `ce2465e0` |
| Dev: the jobs | all 11 on the image |
| Dev: the schedules | unchanged |
| Prod: compared again right before its deploy | nothing but the image |
| Prod: the service | revision cma-ingest-00030-kcb, 100 % on the latest revision; health through `https://ingest.pulse4all.app` `ce2465e0`; the `run.app` address 404 |
| Prod: the jobs | all 11 on the image |
| Prod: the schedules | unchanged |
| The runner | `RESULT ingest-deploy: OK` |

## What shipped beyond the Dependabot updates

Prod's service moved from ed12030 (#311). So besides #348, #346 and #351 it now also runs #312's Airtable adapter
(e55ea6c) and #321's reconcile change (e48e2d2), which the jobs had run since 25 November 2026
(`records/0009zt-ingest-2026-11-25`).

## System health after the deploys (06:01)

This is after both of the morning's deploys: this one and `cma-web` on 16ed1dd (`records/pr-355-merge-2026-12-03`).

- The heartbeat was Fresh.
- Two sources were on Needs attention, both from before the deploys:
  - HubSpot Subscriptions: one Forms poll `http_502` on 2 December 2026 at 17:30; events are arriving.
  - Shopify Pulse4all GB: 40 events parked for review, last event 03:32.

GB is being looked into separately and is not part of this record's result.
