# The merge of #324 (N07e), 1 December 2026

`Pulse4all-com/cma#324` (N07e: the Content-Security-Policy's step 2, a nonce per request, decision D11) was squash-merged
by Martin with the merge runner (`tools/runners/pr-merge.sh`) on 1 December 2026 at 21:11 Amsterdam time.

This note was written down by Claude Code on 1 December 2026 at Martin's request, from his report, and the facts are his.
His runner's log (`records/pr-324-merge-2026-12-01/` on his machine) is not in this folder. No key, no secret, no
personal data.

| Step | Result |
|---|---|
| The merge | squash-merged at head 065f1ef as 3760015 |
| The prod build | the merge touches `web/` outside `web/verify/`: Cloud Build trigger cma-web-main, build 3470aba0, `SUCCESS` |
| Prod | cma-web moved from revision cma-web-00175-qk7 to image 3760015 |

Prod's Browser check on Version 3760015 and dev's run of `tools/runners/n07e-dev.sh 3760015` are in
`records/n07e-dev-2026-12-01/README.md`. The rollback target, should 3760015 have to leave prod, is cma-web-00175-qk7.
