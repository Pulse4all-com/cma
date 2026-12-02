# #325's image on dev, 2 December 2026

After the merge of `Pulse4all-com/cma#353` (230a0d6, no build; `records/pr-353-merge-2026-12-02`) Martin ran
`tools/runners/web-dev.sh --sha ef55b8d security csp theme` on main 230a0d6 against dev, from 07:13 to 07:16 Amsterdam
time: dev's cma-web onto #325's image (ef55b8d, the merge of N07g; `records/pr-325-merge-2026-12-02`), then the three
verifiers through the proxy. 230a0d6 changed no file that builds, and its `web/verify/theme.mjs` is the one that ran.

This note was written down by Claude Code on 2 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/web-dev-2026-12-02/web-dev.log` on his machine) is not in this folder. No key, no secret, no
personal data.

## The dev run (07:13 to 07:16): RESULT OK

| Step | Result |
|---|---|
| The image `web:ef55b8d` in prod's registry | found |
| Dev's cma-web onto the image | revision cma-web-00090-hq4 ready, on `web:ef55b8d` |
| Health through the proxy | version ef55b8d |
| `verify:security` against dev (gating) | `ALL 12 PASS` |
| `verify:csp` against dev (gating) | `ALL 14 PASS` |
| `verify:theme` against dev (gating) | PASS: 103 pages, 0 problems; 53 checks left out on api data, each with the page's reason printed |
| The runner | `RESULT web-dev: OK` |

With this run #325's dev step is done: its gating verifiers passed against dev on its own image. The run of 2 December
2026 at 06:11 (`records/n07e-dev-2026-12-02`) had failed on `verify:theme`'s 21 problems with the `theme.mjs` before #353;
this run used #353's. `verify:layout` was not part of this run.
