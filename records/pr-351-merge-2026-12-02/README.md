# The merge of #351, 2 December 2026

`Pulse4all-com/cma#351` (Dependabot: cross-spawn 7.0.6 to 7.1.2 in `/ingest`) was squash-merged by Martin on 2 December 2026.

This note was written down by Claude Code on 2 December 2026 at Martin's request, from his report, and the facts are his.
The merge's files and sha are read from main. No key, no secret, no personal data.

| Step | Result |
|---|---|
| The files | 1, `ingest/package-lock.json`: under `ingest/` only, so no build of `cma-web` |
| The merge | squash-merged as ce2465e |
| Ingest's tests | `npm test` ALL 76 PASS on #351's head rebased on main |
| npm audit in `ingest/` | 0 vulnerabilities |
| Deployed | `cma-ingest` not yet (by hand with `docs/ingest/deploy.sh`, dev first: `docs/ingest/README.md`, Deploy) |

The three Dependabot merges of the morning on `ingest/` are #348 (611a088), #346 (120ba97) and #351 (ce2465e), in that
order on main.
