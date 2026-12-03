# The merge of #355, 3 December 2026

`Pulse4all-com/cma#355` (Dependabot's web updates #347, #349 and #350 in one branch: node 22.23.5-alpine,
cloud-sql-connector 1.13.1, jose 6.2.18, playwright 1.65.1, Tailwind 4.3.5, cross-spawn 7.1.2; the `rimraf` override
removed) was squash-merged by Martin with the merge runner (`tools/runners/pr-merge.sh`) on 3 December 2026.

This note was written down by Claude Code on 3 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-355-merge-2026-12-03/` on his machine) is not in this folder. No key, no secret, no
personal data.

## The merge

| Step | Result |
|---|---|
| The files | 8, among them `web/Dockerfile` and `web/package*.json`: a prod build |
| The merge | squash-merged at head 6416241 as 16ed1dd |
| The prod build | Cloud Build trigger cma-web-main, build e360787a, `SUCCESS` (238 s) |
| Prod | cma-web moved from revision cma-web-00177-kq6 (image ef55b8d) to image 16ed1dd |

## Prod's Browser check on 16ed1dd

The check was done after a fresh sign-in in an incognito window.

| Check | Result |
|---|---|
| Sign-in through IAP (jose 6.2.18) | without error |
| Live board | without error |
| Lead cohorts | without error |
| A message | without error |
| A roster save | without error |
| System health | without error |

The roster save is a write through the database connection, so it went through cloud-sql-connector 1.13.1. System health
after both deploys: `records/ingest-deploy-2026-12-03`. The dev run of 16ed1dd: `records/web-dev-2026-12-03`.
