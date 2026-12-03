# The ingest deploy runner's dry run, 2 December 2026

After the merge of `Pulse4all-com/cma#354` (7f938c2; `records/pr-354-merge-2026-12-02`) Martin ran
`tools/runners/ingest-deploy.sh --dry-run` on main from 08:51 to 08:52 Amsterdam time: every read and comparison, the
`deploy.sh` calls printed, no write.

This note was written down by Claude Code on 3 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/ingest-deploy-2026-12-02/ingest-deploy-dry.log` on his machine) is not in this folder. Names
only: no key, no secret value, no personal data.

| Step | Result |
|---|---|
| `ingest-state.mjs --self-test` | 25 PASS |
| Dev: the service, the jobs and the schedules against what `deploy.sh` sets | nothing but the image and `INGEST_VERSION` |
| Prod: the same | nothing but the image and `INGEST_VERSION` |
| The four `deploy.sh` calls | printed: dev's service, dev's jobs, prod's service with `--front ingest.pulse4all.app`, `--tenant pulse4all-subscriptions` and 19 secrets by name, prod's jobs |
| The runner | `RESULT ingest-deploy-dry: OK` |

The real run followed the next morning (`records/ingest-deploy-2026-12-03`).
