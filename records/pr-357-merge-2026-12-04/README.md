# The merge of #357, 4 December 2026

`Pulse4all-com/cma#357` (Shopify Pulse4all GB `crm_http_400`: the HubSpot ref search names only the properties the
portal holds, a CRM error names its call and HubSpot's category; addition 0010g, `cma.ingest_event_requeue`, 266/267)
was squash-merged by Martin with the merge runner (`tools/runners/pr-merge.sh`) on 4 December 2026.

This note was written down by Claude Code on 4 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-357-merge-2026-12-04/` on his machine) is not in this folder. No key, no secret, no
personal data.

| Step | Result |
|---|---|
| The files | 16, under `ingest/`, `db/`, `docs/` and `CHANGELOG.md`, none under `web/` outside `web/verify/`, not `cloudbuild.yaml`: no prod build |
| The merge | squash-merged at head 74a05c3 as 1f8a426 |
| No build | no web build |
| The runner | `RESULT` `OK` |

The ingest change reaches `cma-ingest` only by its own deploy: `records/ingest-deploy-2026-12-04`. The migration in
dev before the merge: `records/0010g-dev-2026-12-04`; in prod after it: `records/0010g-prod-2026-12-04`.
