# The merge of #325 (N07g), 2 December 2026

`Pulse4all-com/cma#325` (N07g: X-Requested-With and the sign-in notice, npm audit to zero, Back after Log out, WP8) was
squash-merged by Martin with the merge runner (`tools/runners/pr-merge.sh`) on 2 December 2026 from 06:30 to 06:35
Amsterdam time.

The sections "The merge" and "Prod's Browser check" were written down by Claude Code on 2 December 2026 at Martin's
request, from his report, and the facts are his. His runner's log (`records/pr-325-merge-2026-12-02/` on his machine) is
not in this folder. "npm audit on main" is Claude Code's, from its own session, named as such. No key, no secret, no
personal data.

## The merge

| Step | Result |
|---|---|
| The files | 36, among them files under `web/` outside `web/verify/`: a prod build |
| The merge | squash-merged at head 9ca1e42 as ef55b8d |
| The prod build | Cloud Build trigger cma-web-main, build cbc49775, `SUCCESS` |
| Prod | cma-web moved from revision cma-web-00176-ts8 (image 3760015) to image ef55b8d |

The rollback target, should ef55b8d have to leave prod, is cma-web-00176-ts8.

## Prod's Browser check (Version ef55b8d)

| Check | Result |
|---|---|
| Live board | polls (the board and the messages) answered 200 every 10 s |
| Messages | a message sent at 06:38 and read without an error |
| Roster, next week | a cell saved ("Saved") and cleared |
| Clock in, a status change, End workday, removing his own day | after 07:00; not yet reported when this note was written |

## npm audit on main (Claude Code, 2 December 2026)

`npm ci` and `npm audit` in `web/` on main ef55b8d (this session's branch, which changes only `web/verify/theme.mjs`
there): 1 critical, `cross-spawn` 7.0.0 to 7.0.6, "Command injection on Windows when spawning batch files"
(GHSA-ghv9-86vm-4v8m), a dev dependency. #325 brought `npm audit` to zero on 27 November 2026; this advisory came
after it. It concerns Windows only (Cloud Run and the Linux terminals do not spawn batch files) and is expected until
Dependabot's `Pulse4all-com/cma#350` (cross-spawn 7.0.6 to 7.1.2 in `/web`; `#351` for `/ingest`) is merged.
