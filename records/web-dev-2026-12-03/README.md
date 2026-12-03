# #355's image on dev, 3 December 2026

After the merge of `Pulse4all-com/cma#355` (16ed1dd; `records/pr-355-merge-2026-12-03`), Martin did two things on his
machine:

- He ran `npm ci` in `web/` and installed the Chromium that playwright 1.65.1 expects (Chromium 159, browser revision
  1255).
- From 05:56 to 05:59 Amsterdam time he ran `tools/runners/web-dev.sh --sha 16ed1dd security csp theme` against dev.

This note was written down by Claude Code on 3 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/web-dev-2026-12-03/web-dev.log` on his machine) is not in this folder. No key, no secret, no
personal data.

## The dev run (05:56 to 05:59): RESULT OK

| Step | Result |
|---|---|
| Dev's cma-web onto the image | revision cma-web-00091-f9s, on `web:16ed1dd` |
| `verify:security` against dev (gating) | `ALL 12 PASS` |
| `verify:csp` against dev (gating) | `ALL 14 PASS` |
| `verify:theme` against dev (gating) | PASS: 103 pages, 0 problems; 53 checks left out on api data |
| The runner | `RESULT web-dev: OK` |

This is the first run of the browser verifiers on the Chromium that playwright 1.65.1 ships. #355's own local runs used an
older Chromium (#355's description).
