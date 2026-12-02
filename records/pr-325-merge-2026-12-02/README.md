# The merge of #325 (N07g), 2 December 2026

`Pulse4all-com/cma#325` (N07g: X-Requested-With and the sign-in notice, npm audit to zero, Back after Log out, WP8) was
squash-merged by Martin with the merge runner (`tools/runners/pr-merge.sh`) on 2 December 2026 from 06:30 to 06:35
Amsterdam time.

The sections "The merge", "Prod's Browser check" and "Traffic pinned to 3760015" were written down by Claude Code on 2 December 2026 at Martin's
request, from his report, and the facts are his. His runner's log (`records/pr-325-merge-2026-12-02/` on his machine) is
not in this folder. In "npm audit on main" the expectation is Martin's and the run that agrees with it Claude Code's,
named as such. No key, no secret, no personal data.

## The merge

| Step | Result |
|---|---|
| The files | 36, among them files under `web/` outside `web/verify/`: a prod build |
| The merge | squash-merged at head 9ca1e42 as ef55b8d |
| The prod build | Cloud Build trigger cma-web-main, build cbc49775, `SUCCESS` |
| Prod | cma-web moved from revision cma-web-00176-ts8 (image 3760015) to cma-web-00177-kq6 (image ef55b8d) |

The rollback target, should ef55b8d have to leave prod, is cma-web-00176-ts8; after the fix forward, traffic goes back
with `--to-latest` (RUNBOOK 10).

## Prod's Browser check

| Check | Version | Result |
|---|---|---|
| Live board | ef55b8d | polls (the board and the messages) answered 200 every 10 s |
| Messages | ef55b8d | a message sent at 06:38 and read without an error |
| Roster, next week | ef55b8d | at 06:40 a cell saved ("Saved") and cleared |
| Clock in, a status change, End workday, Remove day | 3760015 (07:00) | all OK, but on the pinned revision (next section), so not a check of #325 |
| Clock in, a status change, End workday, Remove day | ef55b8d (07:05 to 07:06) | in a fresh tab: clocked in at 07:05, status Available - Operations, End workday at 07:06, Team hours → Correct → Remove day with a reason; all saved without an error, and the day's history shows each correction with "Self-corrected" |

With the second clock-in check, #325 is verified in prod.

## Traffic pinned to 3760015 (06:56:51 to about 07:04)

At 06:56:51 Martin (`<operator>` in the audit log) ran `gcloud run services update-traffic cma-web … --to-revisions=
cma-web-00176-ts8=100` by mistake: the standby rollback command was copied along with a step. From then prod served
3760015 with its traffic pinned to that revision, so the clock-in check at 07:00 ran on 3760015. Found at 07:03 in the
audit log; restored about 07:04 with `update-traffic --to-latest`: traffic `latestRevision` 100 % on cma-web-00177-kq6
(ef55b8d). A rollback by revision pins the traffic, and every later deploy gets 0 % until `--to-latest`; RUNBOOK 10
says so since the pull request that adds this record.

## npm audit on main

Martin: `npm audit` on main expects 1 critical, `cross-spawn` (Windows only), until Dependabot's
`Pulse4all-com/cma#350` is merged. Claude Code's `npm ci` and `npm audit` in `web/` on 2 December 2026, on a branch
whose `web/` equals main ef55b8d's but for `web/verify/theme.mjs`, answered the same: 1 critical, `cross-spawn`
7.0.0 to 7.0.6 (the lock holds 7.0.6). #325 had brought `npm audit` to zero on 27 November 2026; this advisory came after.
