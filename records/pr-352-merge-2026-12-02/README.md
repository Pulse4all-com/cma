# The merge of #352, 2 December 2026

`Pulse4all-com/cma#352` (N07e on dev: the records of #324's merge and the dev run of 1 December 2026; `verify:theme` and
`verify:layout` on dev's api data) was squash-merged by Martin with the merge runner (`tools/runners/pr-merge.sh`) on
2 December 2026 from 06:07 to 06:10 Amsterdam time.

This note was written down by Claude Code on 2 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-352-merge-2026-12-02/` on his machine) is not in this folder. No key, no secret, no
personal data.

| Step | Result |
|---|---|
| The files | 9, none under `web/` outside `web/verify/`, not `cloudbuild.yaml`: no prod build |
| The merge | squash-merged at head 4fb8e6c as ca00973 |
| No build | none started in 2 minutes |
| The runner | `RESULT pr-352-merge: OK` |

Martin then ran `tools/runners/n07e-dev.sh 3760015` on main ca00973 (`records/n07e-dev-2026-12-02`).
