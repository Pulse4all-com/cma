# The merge of #346, 2 December 2026

`Pulse4all-com/cma#346` (Dependabot: the ingest-minor-patch group in `/ingest`: cloud-sql-connector 1.13.1, libphonenumber-js 1.13.17) was squash-merged by Martin on 2 December 2026.

This note was written down by Claude Code on 2 December 2026 at Martin's request, from his report, and the facts are his.
The merge's files and sha are read from main. No key, no secret, no personal data.

| Step | Result |
|---|---|
| The files | 2, `ingest/package.json` and `ingest/package-lock.json`: under `ingest/` only, so no build of `cma-web` |
| The merge | squash-merged as 120ba97 |
| Ingest's tests | `npm test` ALL 76 PASS on #346 and #348 together |
| npm audit in `ingest/` | 0 vulnerabilities |
| Deployed | `cma-ingest` not yet (by hand with `docs/ingest/deploy.sh`, dev first: `docs/ingest/README.md`, Deploy) |

The three Dependabot merges of the morning on `ingest/` are #348 (611a088), #346 (120ba97) and #351 (ce2465e), in that
order on main.
