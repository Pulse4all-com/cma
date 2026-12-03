# The merge of #354, 2 December 2026

`Pulse4all-com/cma#354` (the ingest deploy runner `tools/runners/ingest-deploy.sh` and its helper
`tools/runners/ingest-state.mjs`; the records of #353's merge and #325's dev run) was squash-merged by Martin with the
merge runner (`tools/runners/pr-merge.sh`) on 2 December 2026.

This note was written down by Claude Code on 3 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-354-merge-2026-12-02/` on his machine) is not in this folder. No key, no secret, no
personal data.

| Step | Result |
|---|---|
| The files | 8, none under `web/` outside `web/verify/`, not `cloudbuild.yaml`: no prod build |
| The merge | squash-merged at head afc7a38 as 7f938c2 |
| No build | no web build |
| The runner | `RESULT pr-354-merge: OK` |

The runner's first use is the dry run of the same day (`records/ingest-deploy-2026-12-02`).
