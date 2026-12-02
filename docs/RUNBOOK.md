# CMA runbook

How to work on the CMA alone, from Martin's own Linux terminal: the Linux environment of his
Chromebook (Debian trixie, user `datadriversdev`) or his Linux machine, with the repository in `~/cma`.
Every shell command runs there (**Terminal**); the console is for Cloud SQL Studio and looking around.
A query that returns customer rows (names, emails, phones, addresses, order contents) runs in Cloud SQL
Studio only, never through the Auth Proxy in the terminal (README, Where a command runs).
README.md explains *why*; this file is *how*. Commands carry `--project` themselves, so it does not
matter which project gcloud is set to. This way of working dates from 16 October 2026 (README, Decision log).

Rules for every step (CLAUDE.md, Instructions for Martin; 25 November 2026). `tools/runners/lib.sh` is the
frame that does them: a runner sources it and uses `step`, `run_finish`, `no_run_proxy`, `psql_cma` and `psql_val`.
- **Visible progress.** A command or script that can take longer than about 30 seconds shows live
  progress: the tool's own output is never hidden behind `| tail` or `| grep` while it runs (it streams,
  and `tee` saves it); each phase prints a header with the time (`== HH:MM:SS  n/m what`); a heartbeat
  prints `… still running, n s` every 15 seconds; each phase ends with its time and exit code
  (`✓ done in n s, exit n`, `✗` when the exit is not 0; lib.sh's `step` prints `done in n s` and
  `-- <label>: exit n, <verdict>`); every gcloud, psql and node call runs under `timeout`; the step states
  the expected duration per phase. Summaries and greps of saved output come after the run, never instead
  of it.
- **A gcloud write runs under `timeout`, without the proxy, and is checked with a read.** A gcloud write
  (`gcloud run services update`, `gcloud run deploy`, a job's deploy or execute) can hang for minutes on
  this machine, often after the change has been applied, and also without a proxy (25 November 2026).
  Stop any `gcloud run services proxy` first (`pkill -f "run services proxy"`, lib.sh's `no_run_proxy`),
  run the write under `timeout`, then check its result with a read (`describe`) whatever its exit code
  said, and start the proxy again after.
- **Wait for the proxy's port.** `gcloud run services proxy` can take more than 30 s to listen: wait for
  its port, up to 120 s, before using it (section 4).
- **`set role cma_owner;` first.** Any query on schema cma outside the db/ scripts starts with
  `set role cma_owner;` and ends with `reset role;`: the IAM login has no direct rights on it (lib.sh's
  `psql_cma` and `psql_val` do this).
- **Merge from the Terminal** with `bash tools/runners/pr-merge.sh <n> <head sha>`, not in the GitHub web
  UI: it squash-merges only that head, checks the merge with a read and follows the prod build it starts.

## Setup (once per machine)

The toolset of README (Working on the code), in place on Martin's Chromebook since 16 October 2026.
On a new machine, one step at a time:

1. **Browser** (ChromeOS): Settings → About ChromeOS → Developers → Linux development environment, set it
   up with the user name `datadriversdev`. Expected: the Terminal app opens `datadriversdev@penguin:~$`.
   On the Linux machine this step falls away.

2. **Terminal**: the gcloud CLI from Google's apt repository.

   ```bash
   sudo apt-get update && sudo apt-get install -y apt-transport-https ca-certificates gnupg curl
   curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg
   echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee /etc/apt/sources.list.d/google-cloud-sdk.list
   sudo apt-get update && sudo apt-get install -y google-cloud-cli && gcloud --version | head -1
   ```

   Expected: `Google Cloud SDK <version>`.

3. **Terminal**: log in and set the default project (dev, so a command that forgets `--project` lands in dev).

   ```bash
   gcloud auth login
   gcloud config set project p4a-cma-dev
   gcloud config list --format="value(core.account,core.project)"
   ```

   Sign in as `martin@pulse4all.com` in the tab it opens. Expected last line: `martin@pulse4all.com`
   and `p4a-cma-dev`. Once Application Default Credentials exist (step 4, or when you repeat this step
   later), `gcloud config set project` warns that the active project does not match the quota project
   in the ADC file (`p4a-cma-prod`, step 4): expected and harmless.

4. **Terminal**: Application Default Credentials, which `cloud-sql-proxy --auto-iam-authn` signs in with.

   ```bash
   gcloud auth application-default login
   gcloud auth application-default set-quota-project p4a-cma-prod
   ```

   Sign in as `martin@pulse4all.com` again. Expected as the last lines: `Credentials saved to file:
   [/home/datadriversdev/.config/gcloud/application_default_credentials.json]` and
   `Quota project "p4a-cma-prod" was added to ADC …`.

5. **Terminal**: the rest of the toolset. Node 22 from NodeSource's apt repository (source
   `/etc/apt/sources.list.d/nodesource.sources`):

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
   ```

   The GitHub CLI (`gh`) from GitHub's apt repository (source `/etc/apt/sources.list.d/github-cli.list`):
   follow the apt instructions at https://github.com/cli/cli/blob/trunk/docs/install_linux.md.
   The PostgreSQL client from PGDG (source `/etc/apt/sources.list.d/pgdg.list`): follow the apt
   instructions at https://www.postgresql.org/download/linux/debian/ and install the package
   `postgresql-client`. `cloud-sql-proxy` v2 and the HubSpot CLI `hs`: install source to be confirmed
   by Martin; the check below only. Then check all five:

   ```bash
   node -v; gh --version | head -1; psql --version; cloud-sql-proxy --version; hs accounts list
   ```

   Expected: `v22.x` (as the Docker image), `gh version <version>`, `psql (PostgreSQL) <version>`,
   `cloud-sql-proxy version 2.x`, and one HubSpot account, the test account `149511908`. The production
   portal is never added to `hs` on this device.

6. **Terminal**: GitHub as Pulse4all-DEV, also for `git`.

   ```bash
   gh auth login --hostname github.com --git-protocol https --web
   gh auth setup-git
   gh auth status 2>&1 | head -3
   ```

   Copy the one-time code it prints, press Enter, and enter the code in the Chrome tab
   (https://github.com/login/device), signed in as Pulse4all-DEV. Expected: `Logged in to github.com
   account Pulse4all-DEV (/home/datadriversdev/.config/gh/hosts.yml)`. The ChromeOS Linux environment
   has no keyring, so the token sits in that file in plain text (README, Access rules, Credentials on the
   local terminal).

   Then the identity `git` writes into every commit, the same as the GitHub account:

   ```bash
   git config --global user.name "Pulse4all-DEV" && git config --global user.email "martin@pulse4all.com"
   git config --global --get user.name; git config --global --get user.email
   ```

   Expected: `Pulse4all-DEV` and `martin@pulse4all.com`.

7. **Terminal**: the repository.

   ```bash
   gh repo clone Pulse4all-com/cma ~/cma && cd ~/cma && git log --oneline -1
   ```

   Expected: the latest commit on `main`.

8. **Terminal**: the helpers `cma_db` (starts the Auth Proxy once and sets `PGCONN`) and `run_migration`
   (a migration and its verify, normal and provoked, into `records/`) in `~/.cma_helpers.sh`, sourced
   from `~/.bashrc`, so every new terminal tab has them. They are the Helpers block of the morning
   runbooks (since `docs/night-2026-10-16/MORNING_RUNBOOK.md`); a runbook's block then needs no pasting,
   unless it differs from the file.

   ```bash
   cat > ~/.cma_helpers.sh <<'EOF'
   cma_db () {  # usage: cma_db dev|prod  → starts the proxy once and sets PGCONN
     local env=$1 port; [ "$env" = dev ] && port=5433 || port=5434
     pgrep -f "cloud-sql-proxy.*cma-$env-pg" >/dev/null || \
       (cloud-sql-proxy --auto-iam-authn --port $port "p4a-cma-$env:europe-west4:cma-$env-pg" >/tmp/proxy-$env.log 2>&1 &)
     sleep 3
     export PGCONN="host=127.0.0.1 port=$port dbname=cma user=$(gcloud config get-value account 2>/dev/null) sslmode=disable"
     psql "$PGCONN" -Atc "select 'connected to ' || current_database() || ' as ' || current_user"
   }
   run_migration () {  # usage: run_migration <env> <nn_migration.sql> <nn_verify.sql> <records dir> [earlier verify files...]
     local env=$1 mig=$2 ver=$3 rec=$4; shift 4
     cd ~/cma && mkdir -p "records/$rec" && cma_db "$env" || return 1
     psql "$PGCONN" -v ON_ERROR_STOP=1 -f "db/$mig" > "records/$rec/${mig%%_*}.txt" 2>&1 && tail -3 "records/$rec/${mig%%_*}.txt"
     psql "$PGCONN" -v ON_ERROR_STOP=1 -f "db/$ver" > "records/$rec/${ver%%_*}.txt" 2>&1; tail -6 "records/$rec/${ver%%_*}.txt"
     sed "s/select set_config('verify.provoke', 'false', false);/select set_config('verify.provoke', 'true', false);/" "db/$ver" > /tmp/provoke.sql
     psql "$PGCONN" -v ON_ERROR_STOP=0 -f /tmp/provoke.sql > "records/$rec/${ver%%_*}-provoked.txt" 2>&1
     grep -cE "FAIL" "records/$rec/${ver%%_*}-provoked.txt" | sed 's/^/provoked FAIL lines: /'; grep -E "PROVOKED" "records/$rec/${ver%%_*}-provoked.txt" | tail -2
     for f in "$@"; do psql "$PGCONN" -v ON_ERROR_STOP=1 -f "db/$f" > "records/$rec/${f%%_*}-rerun.txt" 2>&1; echo "$f: $(grep -cE '\| PASS' "records/$rec/${f%%_*}-rerun.txt") PASS rows"; done
     node tools/check-records.mjs --login "$(gcloud config get-value account 2>/dev/null)" "records/$rec"
   }
   EOF
   grep -q 'cma_helpers.sh' ~/.bashrc || echo '[ -f ~/.cma_helpers.sh ] && . ~/.cma_helpers.sh' >> ~/.bashrc
   bash -ic 'type -t cma_db run_migration'
   ```

   Expected: `function` twice. A tab opened before this step sources the file with `. ~/.cma_helpers.sh`.

   `cma_db: command not found` in a new terminal window: `. ~/.cma_helpers.sh` gets that window going.
   The Chromebook's terminal opens a login shell, which reads the first of `~/.bash_profile`,
   `~/.bash_login` and `~/.profile` that exists, never `~/.bashrc` itself. On Martin's machine none of
   the three existed (19 October 2026); the fix was `cp -n /etc/skel/.profile ~/.profile`, whose bash
   block sources `~/.bashrc`. Where a `~/.bash_profile` exists, add `[ -f ~/.bashrc ] && . ~/.bashrc`
   to it instead. Check in a new window: `type cma_db run_migration` prints `function` twice.

   A provoking old-style verify (`07`, whose expected errors halt a stop-on-error run at the first) is
   not rerun through `run_migration`'s loop: run it with `psql "$PGCONN" -v ON_ERROR_STOP=0 -f
   db/07_verify_time_model.sql` and compare its error lines with its last record, apart from ids. Its
   blocks E, H and K use the dev fixture and run in dev only (`verify.is_dev`, 07's header): in prod each
   prints one line saying it was skipped.

   Raw outputs from prod are never committed or pushed before `node tools/check-records.mjs
   records/<dir>` passes (`records clean: <n> files`; add `--login "$(gcloud config get-value account
   2>/dev/null)"` to look for your login in every form too). A prod output that fails it is masked first
   (the operator's login as `<operator>`), or its rows are left out with one line saying why, as
   `records/0009g-prod-2026-11-09`'s 07 did. `run_migration` runs the check on its own folder last. The
   check guards new output: records committed before 9 Nov 2026 are not re-checked and are not altered.
   The repository is public until launch.

   The data map's schema snapshot (`tools/datamap/schema.sql`) runs with `psql -X -qAt`: `-X` skips
   `~/.psqlrc`, `-q` keeps the `SET` of its `set role cma_owner` out of the output, `-At` prints the one
   line of JSON bare, so `docs/datamap/schema.json` holds that line alone:

   ```bash
   cd ~/cma && cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json && head -c 60 docs/datamap/schema.json; echo
   ```

   Expected: `connected to cma as martin@pulse4all.com`, then `{"generated_at" : "…`. Run it only on a
   branch whose migration has run in dev (CLAUDE.md, Database); on `main` it is a check, and
   `git checkout docs/datamap/schema.json` puts the file back.

9. **Terminal**: the gcloud component behind `gcloud run services proxy` (section 4, and the runbooks'
   service proxy on port 8080), from the apt repository of step 2. A gcloud installed through apt cannot
   install components itself, so without this package the proxy command stops at the missing
   `cloud-run-proxy` component.

   ```bash
   sudo apt-get install -y google-cloud-cli-cloud-run-proxy
   ```

   Expected: `Setting up google-cloud-cli-cloud-run-proxy …`, or `… is already the newest version` where
   it is installed.

10. **Terminal**: the browser the Playwright verifiers launch (`theme`, `layout`, `hints`; section 5),
    in `web/` after its `npm ci`. Rerun it after every Playwright update (a `web/package-lock.json` that
    moves `playwright`): each Playwright version expects its own browser build, and the verifiers stop
    with `Executable doesn't exist` until it is there.

    ```bash
    cd ~/cma/web && npm ci --no-audit --no-fund 2>&1 | tail -1 && npx playwright install chromium; ls ~/.cache/ms-playwright; cd ~/cma
    ```

    Expected: the download lines, then among the folders `chromium-<build>` and
    `chromium_headless_shell-<build>` (build 1243 for Playwright 1.63, the version `web/package-lock.json`
    holds on 17 October 2026; `records/b17d-prod-2026-10-17`).

## 0. Start of every session

```bash
cd ~/cma && git switch main -q && git pull -q && git log --oneline -3
```

The logins stay until they expire or are revoked. If gcloud asks you to reauthenticate, repeat setup
step 3; if `cloud-sql-proxy` fails on its credentials, step 4; if `gh` says you are not logged in, step 6.

## 1. Make a change (code, SQL, docs)

```bash
cd ~/cma && git switch -c <short-branch-name>
# edit in any editor of the Linux environment, or download a zip into the Linux files folder (~) and:
#   unzip -o ~/<file>.zip -d ~/cma
cd ~/cma/web && npm ci --no-audit --no-fund 2>&1 | tail -1     # only when package.json changed
npm run build 2>&1 | tail -15; echo "build exit: ${PIPESTATUS[0]}"   # must be 0
```

`npm run build` uses the repository's own TypeScript settings, exactly like Cloud Build. Red here means
red in Cloud Build: fix before committing.

## 2. Commit, pull request, merge

```bash
cd ~/cma && git add -A && git status --short          # check: only what you meant to change
git commit -m "<what and why, one line>" && git push -u origin HEAD
gh pr create --fill && gh pr view --web=false
gh pr merge --squash --delete-branch && git log --oneline -1
```

A merge to `main` that touches `cloudbuild.yaml`, or a file under `web/**` outside `web/verify/**`, builds and deploys
**prod** automatically. The trigger `cma-web-main` ignores `web/verify/**` (the verifiers and their fixtures,
docs/architecture/infrastructure.md), so a merge whose only `web/` files are there builds nothing and prod keeps its
image. README, `db/`, `docs/` and `records/` changes do not build.

## 2a. A pull request from Claude Code

Claude Code on the web (claude.ai/code) works on a branch and opens a pull request; it never merges.
It has already run the build, typecheck, lint and the pure verifiers; you run the rest and merge.
Before it opens the pull request, the project subagents run: cma-reviewer with the specialised reviewers that apply (cma-db-reviewer, cma-security-reviewer, cma-performance), then cma-docs-keeper; cma-migration-impact runs before a migration and cma-advisor at the start of a brief (CLAUDE.md, Subagents).

```bash
cd ~/cma && gh pr checkout <number>
cd ~/cma/web && npm ci --no-audit --no-fund 2>&1 | tail -1     # only when package.json changed
npm run build 2>&1 | tail -15; echo "build exit: ${PIPESTATUS[0]}"   # must be 0
```

When `web/` or `db/` changed, run the verifiers that need a server or a database (section 5: `api`,
`theme`, `layout`, `hints`, `iap-token`, `scheduler`, `round-trips`, `refresh-follow-up`) and every `db/` script the pull request adds, as in section 7.
Then merge:

```bash
gh pr merge <number> --squash --delete-branch && git log --oneline -1
```

A merge to `main` that touches `cloudbuild.yaml`, or a file under `web/**` outside `web/verify/**`, builds and deploys
**prod** automatically; one whose only `web/` files are under `web/verify/**` builds nothing (section 2).

## 3. Watch the prod build

```bash
gcloud builds list --project=p4a-cma-prod --region=europe-west4 --limit=3 \
  --format="table(status,substitutions.SHORT_SHA,createTime.date('%H:%M'))"
```

QUEUED → WORKING → SUCCESS takes 2 to 4 minutes. The build itself appears 2 to 4 minutes after the
merge (3.5 minutes on 14 October 2026): look again at 4 minutes before you start the trigger by hand
(README, Release flow), because a manual run next to a late automatic one deploys the same image twice
(harmless). On FAILURE, read the cause:

```bash
id=$(gcloud builds list --project=p4a-cma-prod --region=europe-west4 --limit=1 --format="value(id)")
gcloud builds log "$id" --project=p4a-cma-prod --region=europe-west4 | grep -B2 -A8 -iE "error|failed" | head -40
```

A failed build deploys nothing; prod keeps the previous version.

## 4. Try a new image in dev first

Dev runs the image prod's build made, by its short SHA:

```bash
sha=<short sha from step 3>
pkill -f "run services proxy"; sleep 2                          # no gcloud write while a proxy runs
timeout 300 gcloud run services update cma-web --project=p4a-cma-dev --region=europe-west4 \
  --image=europe-west4-docker.pkg.dev/p4a-cma-prod/cma/web:$sha; echo "update exit $? (124: timed out; the read decides)"
```

About 1 minute, its output streams. Whatever its exit code, the read decides:

```bash
timeout 60 gcloud run services describe cma-web --project=p4a-cma-dev --region=europe-west4 \
  --format='value(spec.template.spec.containers[0].image,status.latestCreatedRevisionName,status.latestReadyRevisionName)'
```

Expected: the image ends in `:$sha` and the two revision names are equal (the new revision is ready). Then the proxy,
waiting for its port (up to 120 s):

```bash
gcloud run services proxy cma-web --project=p4a-cma-dev --region=europe-west4 --port=8080 >/tmp/proxy.log 2>&1 &
for i in $(seq 1 120); do curl -s -m 5 -o /dev/null localhost:8080 && { echo "proxy listening after $i s"; break; }; [ $((i % 15)) = 0 ] && echo "… waiting for the proxy, $i s"; sleep 1; done
timeout 20 curl -s localhost:8080/api/health; echo              # version = $sha, auth mock, data api
```

Look at it as a test user: `curl -s -H "x-cma-mock-subject: agent-two" localhost:8080/api/v1/me`, or in
Chrome at http://localhost:8080 (ChromeOS forwards the Linux environment's localhost) with
`/?as=supervisor` once to switch user.
Test users: `agent-two`, `supervisor`, `manager`, `admin`, `analyst` (one tenant each; the analyst has no clock; `admin` since the night build of 8 October 2026), `agent-one` (two tenants: refused on purpose).

## 5. Verifiers

Against dev, through the proxy from step 4:

```bash
cd ~/cma/web && node verify/api.mjs; echo "exit $?"              # ALL n PASS: 345 in dev, a note for each check dev lacks an identity or a connection for (invest-analyst and reader exist only in the mock and the local fixture)
node verify/api.mjs --provoke; echo "exit $?"                     # ALL n PROVOKED CHECKS FAILED, exit 0
```

The verifier clocks Agent Two in through the start route (a visit opens nothing since increment e) and
closes Agent Two's open past days itself (as the supervisor); no fixture runs first.
Keep outputs as evidence:
`node verify/api.mjs | tee ../records/<what>-dev-<date>/verify-api.txt`.

`verify:round-trips` against dev (**Terminal**): the database cost of every page and polled route per test user, one row per
request (the count grows with the budgets file),
against the budgets in `web/verify/round-trips.json`. The app reports that cost only with `CMA_DB_TRACE=1` and mock sign-in
(never in iap mode), so the variable is set on dev's `cma-web` for the run and removed right after it; each update makes a new
revision and keeps the image and the other variables. Dev must run an image with the trace (the speed fixes of the IT audit of
17 October 2026 or later) and be at `78` (0008r) for the System health row:

```bash
pkill -f "run services proxy"; sleep 2                          # no gcloud write while a proxy runs
timeout 300 gcloud run services update cma-web --project=p4a-cma-dev --region=europe-west4 \
  --update-env-vars=CMA_DB_TRACE=1; echo "update exit $? (124: timed out; the read decides)"
timeout 60 gcloud run services describe cma-web --project=p4a-cma-dev --region=europe-west4 \
  --format=json | grep -A1 '"CMA_DB_TRACE"'                       # after the run: "value": "1"
gcloud run services proxy cma-web --project=p4a-cma-dev --region=europe-west4 --port=8080 >/tmp/proxy.log 2>&1 &
for i in $(seq 1 120); do curl -s -m 5 -o /dev/null localhost:8080 && { echo "proxy listening after $i s"; break; }; [ $((i % 15)) = 0 ] && echo "… waiting for the proxy, $i s"; sleep 1; done
cd ~/cma/web && timeout 600 env BASE=http://localhost:8080 node verify/round-trips.mjs; echo "exit $?"   # round-trips: PASS (N requests, M not measured ...), exit 0
timeout 600 env BASE=http://localhost:8080 node verify/round-trips.mjs --provoke; echo "exit $?"         # round-trips: FAIL (n problems), exit 1
pkill -f "run services proxy"; sleep 2
timeout 300 gcloud run services update cma-web --project=p4a-cma-dev --region=europe-west4 \
  --remove-env-vars=CMA_DB_TRACE; echo "update exit $? (124: timed out; the read decides)"
timeout 60 gcloud run services describe cma-web --project=p4a-cma-dev --region=europe-west4 \
  --format=json | grep -c '"CMA_DB_TRACE"'                        # after the run: 0, off again
```

Each update takes about a minute and streams its output; each run of the verifier takes a few minutes and prints its rows
as it goes. The `describe` after each update decides whether the change is in place, whatever the update's exit code.

A FAIL names the page, the test user and the count over its budget. Dev's data differs from the seed in volume, not in the
number of reads per page; the documents route answers 404 while the image carries no documents, which the budget accepts.

The PASS summary reads "N not measured (notes above: a missing permission, or a day not open for a head start)", so the
count of measured requests varies with the run. A note is not a FAIL: a row that names a permission the subject lacks, or a
Welcome row whose head start is not measured because the subject's day is not open, gets one. The head start (the routes
Welcome asks Next to prefetch when idle) is given only for a time-keeping person's open day; on an ended day, where
`workday.clock_in_again` is off, Clock in leaves it ended and the head start is empty. The verifier reads the subject's day
first and, on a day that is not open, expects no head start. For a measured run of the head start's budgets, run it inside the
workday window (07:00-22:00 Amsterdam) on a day when the days of `agent-two` and `manager` are open or not yet started; where
Clock in again is off, an ended day stays ended. It waits for the marker and for each listed answer (at most 30 s), prints
when each route was asked and answered, and names the reason a route is missing (never asked, no answer, no `cma-db` meta).

The head start in a browser (**Browser**, prod): open Welcome (if you keep time, Clock in first), wait about 5 s, open
DevTools, and in the Console run:

```js
document.documentElement.dataset.headStart
```

Expected: for an agent with an open day `"/day /messages /schedule"`; for a supervisor or manager with an open day, or one who
keeps no time, `"/live/<contact center key> /team/hours"`; for a day that is not open `"none"`; `undefined` while Welcome's
blocks have not settled. The marker on `<html>` keeps the last head start of the tab across client navigations. Optionally,
the Network panel filtered on `_rsc` shows the matching requests.

`verify:scheduler` against dev (inside 07:00-22:00 Amsterdam): it writes a test day through `PGCONN` and runs the
job's code locally, which reads `CMA_DB_*`; both must point at dev:

```bash
cma_db dev
export CMA_DB_HOST=127.0.0.1 CMA_DB_PORT=5433 CMA_DB_NAME=cma CMA_DB_USER=martin@pulse4all.com CMA_DB_SET_ROLE=cma_app
node verify/scheduler.mjs; echo "exit $?"     # ALL 10 PASS
```

It refuses a database without the dev seed (exit 2). Without `CMA_DB_*` the job step exits 1 and every close check fails.

`verify:refresh-follow-up` against dev (addition 0008s): the same exports, then `node verify/refresh-follow-up.mjs`
(`ALL 10 PASS`). Once the job is deployed in dev, pause its schedule for the run and resume it after
(`gcloud scheduler jobs pause|resume cma-refresh-follow-up-minutely --project=p4a-cma-dev --location=europe-west4`),
so a scheduled refresh does not take the lock the verifier's second session holds (section 7a, step 3).

The other verifiers (`copy`, `corrections`, `csv`, `dashboard`, `live`, `team`, `roster`, `configuration`, `messages`, `import`, `datamap`, `reports`, `period`, `signed-out`, `invitations`, `preview`, `follow-up`, `health`, `boundaries`, `jobs`, `shell`, `theme`, `layout`, `hints`, `optimistic`, `iap-token`) run locally, `theme`, `layout`, `hints` and `optimistic` against a local mock server on port 8080 (`theme` and `layout` also run against dev's api data in `tools/runners/n07e-dev.sh`, where a check whose data the page does not hold and says why is left out as a printed `note`) and `iap-token` against a local server in iap mode that reads the script's test key set; see the header
of each script in `web/verify/` for its start command. Since B9a.1 `layout` clocks agent-two in, so it runs inside the mock's
workday window (07:00-22:00), as `verify:api` and `verify:scheduler` do. `layout` writes its screenshots to a new
temporary folder outside the repository and prints it; for evidence, `OUT_DIR=../records/<increment>-<env>-<date>` names
the records folder (backlog CMA-076). The mock's today holds a whole weekday's records at any date (from about 06:00), and
`web/verify/lib/fake-now.mjs` (`CMA_FAKE_NOW`) runs a verifier or the mock server on another date (backlog CMA-113;
`web/verify/README.md`).

## 6. Logs

```bash
gcloud run services logs read cma-web --project=p4a-cma-prod --region=europe-west4 --limit=50
gcloud run services logs read cma-web --project=p4a-cma-dev  --region=europe-west4 --limit=50
```

App messages start with `[cma-data]`, `[cma-db]` or `[cma-api]`. A 503 `database_unavailable` means the
service could not reach Cloud SQL; check the instance is running and the service account still has
Cloud SQL Client and Cloud SQL Instance User.

The request lines (**Terminal**): one JSON line per page request, RSC request and API request, with the route
pattern (`/api/v1/configuration/documents/[name]`, never the path; `null` when Next names none), the status,
the total and database milliseconds, and the transactions (`tx`) and statements (`rt`) the request cost.
Severity WARNING above 800 ms, ERROR on a 5xx. A request `proxy.ts` refuses itself (401) writes none.

```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="cma-web" AND jsonPayload.message="request"' \
  --project=p4a-cma-prod --freshness=1h --limit=50 \
  --format='table(timestamp, severity, jsonPayload.route, jsonPayload.status, jsonPayload.rsc, jsonPayload.totalMs, jsonPayload.dbMs, jsonPayload.tx, jsonPayload.rt)'
```

Expected: a row for every page, RSC refresh and API call of the last hour; a Live poll reads
`/live/board 200 True <totalMs> <dbMs> <tx> <rt>`. Add `AND severity>=WARNING` to the filter for the slow ones only.

## 7. Database work (Cloud SQL Studio)

Dev: `https://console.cloud.google.com/sql/instances/cma-dev-pg/studio?project=p4a-cma-dev`
Prod: `https://console.cloud.google.com/sql/instances/cma-prod-pg/studio?project=p4a-cma-prod`
Database `cma`, IAM database authentication. You log in as yourself (reader by default):

- read anything: start with `set role cma_owner;`, end with `reset role;`
- see exactly what the app sees: `set role cma_app;` plus `select set_config('app.tenant_id', '<uuid>', false);`
- a new migration: the next free number in `db/`, rerunnable, forward-only, with its verify script; run in
  dev, verify, records, then prod (README, Release flow)
  The usual order is prod's migration just before the merge, which assumes main's web runs unchanged on the new
  functions; the order flips (merge first, then the migration in prod once the build has deployed) when main's web does
  not (Decision log, 6 Nov 2026, addition 0008zy)

Four rules every addition's runbook follows (since 20 October 2026, `docs/attempts-2026-10/RUNBOOK-0008z.md`):
- **Whose user.** A block that acts as a person names the email next to it, with the reason. Dev blocks use the dev
  seed's admin, `admin@example.com`: dev's data is the seed's, and that admin holds every report permission in Pulse4all
  Subscriptions, while your own login need not be a user there. Prod blocks use `martin@pulse4all.com`: prod has no seed
  people, and your own user is the one with access.
- **Provoked runs.** Paste the verify script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that
  `false` to `true`. Run. Result 1 must read `true`. Never replace the editor's content with one line.
- **Long verifies run from the Terminal.** Studio stops a statement at 300 seconds, so `91` and any verify that may run
  longer go through the Auth Proxy (`<file>` the script, `<n>` its number; the last 22 lines hold the verdict table and
  the timing):
  ```bash
  cma_db dev && time psql "$PGCONN" -X -v ON_ERROR_STOP=1 -f db/<file> > /tmp/<n>.txt 2>&1; tail -22 /tmp/<n>.txt
  ```
- **Hash steps run outside every market's office hours** (before 09:00 or after 18:00 Amsterdam time, or at the
  weekend). Speed to lead's rows hold two figures that count up to now (an open deal's waiting business seconds,
  and whether a deal was called before the next business noon); both stand still outside office hours, so a block can
  hash every column. Identical hashes before and after prove the migration changed nothing there. A differing hash with
  an unchanged `newest_change` is the migration's: stop. A differing hash with a later `newest_change` means new data
  arrived between the runs.

### A concurrent index on a busy table

A new index on a busy table (CLAUDE.md, Performance) is built from the Terminal, never from Studio, which wraps a script in a transaction. Pattern as verified on a local database on 6 November 2026 (addition 0008zx): psql with separate `-c` commands, because several statements in one `-c` run as one transaction, which a concurrent build refuses ("CREATE INDEX CONCURRENTLY cannot run inside a transaction block"), and the build needs `set role cma_owner` (the table's owner builds its indexes; without it the build is refused).

**Terminal** (the pattern, with a made-up name)
```bash
cd ~/cma && cma_db dev && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set lock_timeout = '5s'" -c "set statement_timeout = '10min'" -c "create index concurrently if not exists <name> on cma.<table> (<columns>) where <predicate>" \
  -c "select c.relname, i.indisvalid from pg_index i join pg_class c on c.oid = i.indexrelid where c.relname = '<name>'"
```
Expected: `CREATE INDEX`, then one row `<name> | t`. An `f`: `drop index concurrently cma.<name>` and run it again. One index per statement; dev first, then prod (`cma_db prod`).

## 7b. Drift between dev and prod

`tools/drift/functions.sql` (addition 0008z) lists every function of `cma` and `cma_read` with an md5 of its definition,
one line each, sorted bytewise. Read only: signatures and hashes, no data. After both instances ran the same scripts the
two lists are equal; a line that differs names the function that drifted. Run it after a prod migration, or whenever
the two might have parted (**Terminal**, from the Chromebook):

```bash
cd ~/cma && cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/drift/functions.sql > /tmp/fn-dev.txt; wc -l < /tmp/fn-dev.txt
cma_db prod && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/drift/functions.sql > /tmp/fn-prod.txt; wc -l < /tmp/fn-prod.txt
diff /tmp/fn-dev.txt /tmp/fn-prod.txt && echo "no drift"
```

Expected: the same count twice (519 at 0008zc), then one known pair of lines and nothing else: `cma.setup_tenant_table`,
whose definitions differ by one code comment only (`-- from an earlier draft` in `db/01_foundation.sql`), because prod
was built from `01` before that comment existed. That pair is known and expected, not drift, so `no drift` does not
print. Any other line that differs: `<` lines are dev's, `>` prod's; send them to Claude Code; nothing is changed by
hand.

## 7a. Addition 0008s: the follow-up snapshot (18 October 2026)

Reports → Follow-up, the Live board's card and Welcome read a snapshot computed once a minute per tenant by
the job `cma-refresh-follow-up` (README, Data model: follow-up snapshot; The follow-up refresh). The job's
script ships in the web image, so it is deployed with the image of the merge that brings it. The order:
`80` in dev with its verifies, the data map and the job verifier from the branch, then `80` in prod just
before the merge, the merge, then the job in dev and prod. The web on `main` runs unchanged on the migrated
database (the same shapes; it ignores the new `computed_at`), but nothing refreshes the snapshot until the
job runs: keep the gap between the prod migration and the job's first run to the build's few minutes.

1. **Terminal** (dev, on the pull request's branch): the migration, its verify, provoked, and `73` and `79` again.

   ```bash
   cd ~/cma && git fetch origin && git checkout <branch> && git pull
   run_migration dev 80_follow_up_snapshot.sql 81_verify_follow_up_snapshot.sql 0008s-dev-2026-10-18 73_verify_follow_up.sql 79_verify_system_health.sql
   ```

   Expected: `INSERT 0 1`, `COMMIT`, `RESET` (a rerun says `INSERT 0 0`); the verdict `PASS | 19 PASS, 0 FAIL`;
   `provoked FAIL lines: 20` and `PROVOKED, NOT A PASS | 0 PASS, 19 FAIL`; `73_verify_follow_up.sql: 22 PASS rows`
   (21 checks and the verdict) and `79_verify_system_health.sql: 14 PASS rows` (13 and the verdict).

2. **Terminal** (dev, the same branch): the data map's schema snapshot and the page, committed to the branch.

   ```bash
   cd ~/cma && cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json && head -c 60 docs/datamap/schema.json; echo
   node tools/datamap/build.mjs && cd web && npm run verify:datamap; cd ~/cma
   git add docs/datamap/schema.json docs/datamap/index.html && git commit -m "Data map: schema snapshot from dev after 0008s" && git push
   ```

   Expected: `{"generated_at" : "…`, `datamap: wrote docs/datamap/index.html (… tables, … views)`, then
   `datamap: PASS (… tables, … views, all described; index.html current)`.

3. **Terminal** (dev, the same branch): the job, run from the branch against dev, proves the refresh and fills
   dev's snapshots (the job is not deployed in dev yet, so nothing else refreshes at the same time).

   ```bash
   cma_db dev
   export CMA_DB_HOST=127.0.0.1 CMA_DB_PORT=5433 CMA_DB_NAME=cma CMA_DB_USER=martin@pulse4all.com CMA_DB_SET_ROLE=cma_app
   cd ~/cma/web && node verify/refresh-follow-up.mjs; echo "exit $?"
   node verify/refresh-follow-up.mjs --provoke; echo "exit $?"
   ```

   Expected: `ALL 10 PASS`, exit 0; then `ALL 10 PROVOKED CHECKS FAILED, as they must`, exit 0. It refuses a
   database without the dev seed (exit 2).

4. **Studio** (cma-dev-pg): every tenant's snapshot, its age and size (ids, times and counts only).

   ```sql
   set role cma_owner;
   select t.slug, s.computed_at, s.duration_ms, (select count(*) from cma.follow_up_item i where i.tenant_id = s.tenant_id) as items
   from cma.follow_up_snapshot s join cma.tenant t on t.id = s.tenant_id order by 1;
   reset role;
   ```

   Expected: one row per tenant with a scheduler user, `computed_at` from step 3, `duration_ms` in the
   hundreds or low thousands.

5. **Terminal** (prod, just before the merge): the migration alone; `81`, `73` and `79` are dev only.

   ```bash
   cd ~/cma && mkdir -p records/0008s-prod-2026-10-18 && cma_db prod
   psql "$PGCONN" -v ON_ERROR_STOP=1 -f db/80_follow_up_snapshot.sql > records/0008s-prod-2026-10-18/80.txt 2>&1; tail -3 records/0008s-prod-2026-10-18/80.txt
   ```

   Expected: `INSERT 0 1`, `COMMIT`, `RESET`.

6. **Browser**: merge the pull request (squash); the build deploys the web to prod (section 3). Note its short
   SHA.

7. **Terminal**: the job and its schedule, dev first, with the merge's image; then its first run in each.

   ```bash
   cd ~/cma && bash docs/scheduler/deploy-follow-up.sh dev <short sha>
   gcloud run jobs execute cma-refresh-follow-up --project=p4a-cma-dev --region=europe-west4 --wait 2>&1 | tail -2
   bash docs/scheduler/deploy-follow-up.sh prod <short sha>
   gcloud run jobs execute cma-refresh-follow-up --project=p4a-cma-prod --region=europe-west4 --wait 2>&1 | tail -2
   ```

   Expected per environment: `job cma-refresh-follow-up on …:<short sha>, schedule cma-refresh-follow-up-minutely
   every minute (UTC) in p4a-cma-…`, then gcloud's line that the execution has successfully completed (a
   scheduled run in the same minute may make it skip a tenant: harmless).

8. **Terminal** (prod): the job's lines, one per tenant: the tenant's id, rows and `duration_ms`.

   ```bash
   gcloud logging read 'resource.type=cloud_run_job AND resource.labels.job_name=cma-refresh-follow-up AND jsonPayload.message="refresh-follow-up"' \
     --project=p4a-cma-prod --freshness=10m --limit=10 \
     --format='table(timestamp, severity, jsonPayload.tenant_id, jsonPayload.rows, jsonPayload.duration_ms, jsonPayload.refreshed)'
   ```

   Expected: INFO rows, `refreshed` True, one per tenant per minute; a WARNING with `refreshed` False means a
   run overlapped the next one and skipped that tenant (harmless once; every minute means the refresh takes
   longer than a minute).

9. **Browser** (prod): Configuration → System health lists Refresh follow-up with a run in the last minute;
   Reports → Follow-up shows "Updated now" or "Updated … seconds ago" under the title and "Showing n of total"
   under each list; the request lines (section 6) show `/reports/follow-up` well under a second.

To pause the refresh (the figures then stand still and "Updated …" turns grey after three minutes):
`gcloud scheduler jobs pause cma-refresh-follow-up-minutely --project=p4a-cma-prod --location=europe-west4`
(**Terminal**); `resume` in place of `pause` starts it again.

## 7c. Addition 0009l: the stored take of Customers → Active

Customers → Active reads its history from a take that the job `cma-refresh-active-customers` refreshes, the sibling of
`cma-refresh-follow-up` and of the data-quality refresh `cma-refresh-data-quality` (decision D13). The job's script
ships in the web image, so it is deployed with the image of the merge that brings it, after `172` ran in that database.
The web of `main` runs unchanged on the migrated database; the page of this change says "History is being prepared"
(never zeros) until the job's first run has made a take.

1. **Terminal**: the job and its schedule, dev first, with the merge's image; then its first run in each.

   ```bash
   cd ~/cma && bash docs/scheduler/deploy-active-customers.sh dev <short sha>
   gcloud run jobs execute cma-refresh-active-customers --project=p4a-cma-dev --region=europe-west4 --wait 2>&1 | tail -2
   bash docs/scheduler/deploy-active-customers.sh prod <short sha>
   gcloud run jobs execute cma-refresh-active-customers --project=p4a-cma-prod --region=europe-west4 --wait 2>&1 | tail -2
   ```

   Expected per environment: the job `cma-refresh-active-customers` on the image `<short sha>` and the schedule
   `cma-refresh-active-customers-minutely` every minute (UTC), then gcloud's line that the execution has successfully
   completed.

2. **Browser**: Configuration → System health lists Refresh active customers (job `refresh_active_customers`) with a
   run in the last minute; Customers → Active shows "History as of hh:mm" under the title.

To pause the refresh (the page then keeps its last take and says so once it is older than
`customers.history_notice_minutes`): `gcloud scheduler jobs pause cma-refresh-active-customers-minutely
--project=p4a-cma-prod --location=europe-west4` (**Terminal**); `resume` in place of `pause` starts it again. Pause it
as the other minutely jobs when a verifier holds a lock in dev.

## 8. Add a person to prod

Since the night build of 8 October 2026 this is a screen, not a script (`db/people_add_prod.template.sql` is retired).

1. The person runs, in **their own** terminal with the gcloud CLI signed in as themselves (Cloud Shell also
   works for them, but its weekly quota applies):
   `curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" https://www.googleapis.com/oauth2/v3/userinfo`
   and sends you the `sub` (digits only). The id travels once; it is never committed anywhere.
2. In the Workspace as an admin (or a manager, for a non-managing role): Team → People → Add a person (A):
   name, email, employer, role, sign-in provider `google` (prefilled behind IAP), the digits as the account id,
   the zone empty unless the person needs their own. Save. The person appears in the table at once.
3. They also need to pass the IAP gate: during the build only members of the `cma@pulse4all.com` group; an agent
   gets an IAP-only grant on `cma-web-backend` instead (README, Open decisions).
4. Teams and skills: Edit on their row. The roster shows them on their teams' weeks from then on.

## 9. Change prod configuration

The service's environment comes only from `cloudbuild.yaml` plus the trigger's substitutions; never edit
env vars on the Cloud Run service by hand (the next build undoes it).

```bash
gcloud beta builds triggers export cma-web-main --project=p4a-cma-prod --region=europe-west4 --destination=/tmp/trigger.yaml
cp /tmp/trigger.yaml /tmp/trigger.before.yaml
# edit the substitutions in /tmp/trigger.yaml (any editor, or python), then check:
diff /tmp/trigger.before.yaml /tmp/trigger.yaml
gcloud beta builds triggers import --project=p4a-cma-prod --region=europe-west4 --source=/tmp/trigger.yaml
gcloud builds triggers run cma-web-main --project=p4a-cma-prod --region=europe-west4 --branch=main
```

(`gcloud builds triggers update github` refuses this 2nd-gen trigger with INVALID_ARGUMENT.)

## 10. Something is wrong in prod: roll back

Fastest: send all traffic to the previous revision (seconds, no build):

```bash
gcloud run revisions list --service=cma-web --project=p4a-cma-prod --region=europe-west4 --limit=5 \
  --format="table(metadata.name,metadata.creationTimestamp.date('%d %b %H:%M'),status.conditions[0].status)"
gcloud run services update-traffic cma-web --project=p4a-cma-prod --region=europe-west4 --to-revisions=<previous revision>=100
```

A rollback with `--to-revisions` pins the traffic to that revision: every later deploy, the next build's included,
creates its revision with 0 % of the traffic, so prod keeps serving the pinned one until the traffic is sent back to the
latest revision. Restoring means `--to-latest`, never a revision name:

**Terminal**
```bash
timeout 120 gcloud run services update-traffic cma-web --project=p4a-cma-prod --region=europe-west4 --to-latest
```

Then check with a read, never the exit code: `gcloud run services describe cma-web --project=p4a-cma-prod
--region=europe-west4 --format="value(status.traffic)"` shows `latestRevision` true at 100 on the newest revision.
Fix forward with a new commit, and after its build check the same read: a deploy onto pinned traffic leaves it pinned.

Back to mock data in prod (screens keep working, nothing is saved): set `_DATA_MODE` to `mock` with
section 9 and run the trigger. Data already in Postgres stays where it is.

## 10a. Rotating the postgres password

In **Terminal**, with `INSTANCE` (`cma-dev-pg` or `cma-prod-pg`), `PROJECT` and `ENV` (`dev` or `prod`) replaced:

```bash
NEWPW="$(openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-36)-Ka7" && gcloud sql users set-password postgres --instance=INSTANCE --project=PROJECT --password="$NEWPW" && printf '%s' "$NEWPW" | gcloud secrets versions add cma-ENV-postgres-password --project=PROJECT --data-file=- ; unset NEWPW
```

Then disable the older versions of the secret (`gcloud secrets versions list cma-ENV-postgres-password --project=PROJECT`, then `gcloud secrets versions disable VERSION --secret=cma-ENV-postgres-password --project=PROJECT` for each one except the newest).

- Cloud SQL's password policy needs a lowercase letter, an uppercase letter, a digit and a non-alphanumeric character; the `-Ka7` suffix guarantees all four.
- The commands are chained with `&&` so the secret is only updated if `set-password` succeeds; `unset` runs either way.
- After `gcloud secrets versions access`, always run `clear`, and never share the terminal output (a screenshot counts).
- Rotated: `cma-prod-pg` on 9 October 2026 (secret version 4), after the value appeared in a screenshot.

## 11. Before you finish

- `git status` in `~/cma` is clean, `main` is up to date, open branches are merged or deleted
- records for anything verified are in `records/<what>-<env>-<date>`
- a decision or a change in how things work goes into docs/decisions.md, docs/open-decisions.md, the
  section concerned (README, Documentation map) and a dated line in CHANGELOG.md
