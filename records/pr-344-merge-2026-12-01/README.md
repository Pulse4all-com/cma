# The merge of #344, 1 December 2026

`Pulse4all-com/cma#344` (addition 0010f, `264`/`265`, and the 0010c prod record) was squash-merged by Martin with the
merge runner (`tools/runners/pr-merge.sh`) on 1 December 2026 at 08:14:52.

This note was written down by Claude Code on 1 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-344-merge-2026-12-01/` on his machine) is not in this folder. No key, no secret, no
personal data.

| Step | Result |
|---|---|
| Does it merge cleanly? | `MERGEABLE`, `CLEAN` |
| The files | 10, none under `web/` outside `web/verify/`, not `cloudbuild.yaml`: no prod build |
| The merge | squash-merged at head cba68c7 as 75c0e90 |
| No build | none started in 2 minutes |
| The runner | `RESULT pr-344-merge: OK` |

0010f then ran in prod on 75c0e90 (`records/0010f-prod-2026-12-01`).
