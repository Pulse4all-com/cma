#!/usr/bin/env bash
# tools/runners/ingest-deploy.sh: cma-ingest (the service and the jobs) from main's HEAD, dev first, then prod
# (2 December 2026; n07f-ingest.sh's frame, docs/ingest/README.md Deploy, OPERATIONS 2 and 3.2).
#
#   cd ~/cma && git switch -q main && git pull -q --ff-only && bash tools/runners/ingest-deploy.sh --dry-run
#   cd ~/cma && git switch -q main && git pull -q --ff-only && bash tools/runners/ingest-deploy.sh
#
# The image is ingest:<the last commit under ingest/> (deploy.sh's tag), built in p4a-cma-prod by the dev deploy when it
# does not exist; prod then runs the bytes dev ran ("no build").
#
# Before any write, both environments are read and compared with what deploy.sh would set (tools/runners/ingest-state.mjs,
# which parses deploy.sh): the service (every environment variable by name, its value compared and never shown; secret
# references and secret volumes, which deploy.sh never sets; ingress, invoker check, service account, scaling, concurrency,
# timeout, cpu, memory, cpu boost, port; traffic on the latest revision), every job (variables, command, args, account,
# timeout, retries, tasks, cpu, memory) and every ingest schedule (cron, zone; the outbox not enabled). Anything but the
# image and INGEST_VERSION that would change stops the run before the first deploy, and prod is read again right before
# its own deploy. --tenant and --secret are read from the environment itself: one per secret on which cma-ingest holds the
# accessor now (ingest-hash-pepper-<slug> is --tenant <slug>), names only, no value read, so deploy.sh grants nothing new
# and creates no pepper. Prod's service carries --front ingest.pulse4all.app (records/ingest-front-incident-2026-10-16).
#
# Each deploy.sh call's exit is reported, never trusted (a gcloud write can hang after it applied): reads decide. Dev: the
# service on the image with its latest revision ready and 100 % of the traffic, health's version; every job on the image;
# the schedules as before. Prod: the same, health through https://ingest.pulse4all.app, and the run.app address answering
# 404. A job left on the old image gets one more --jobs deploy, as n07f-ingest.sh did.
#
# --dry-run: every read, the comparisons, and every deploy.sh call printed as it would run; no deploy.sh call, no write,
# no proxy stopped.
#
# Expected durations: the reads about 2 to 4 minutes (each secret's policy is one read); dev's service 2 to 5 minutes
# (a build adds 1 to 3); dev's jobs 3 to 6 (eleven job deploys and eight schedules); prod's the same without a build;
# about 20 minutes in all. Log and records check: records/ingest-deploy-<date>/ (ingest-deploy.log, or
# ingest-deploy-dry.log for a dry run).
source "$(dirname "$0")/lib.sh"
DRY=0
case "${1:-}" in
  "") ;;
  --dry-run) DRY=1 ;;
  *) echo "usage: bash tools/runners/ingest-deploy.sh [--dry-run]"; exit 2 ;;
esac
if [ "$DRY" = 1 ]; then run_init ingest-deploy-dry "ingest-deploy-$(date +%F)"; else run_init ingest-deploy "ingest-deploy-$(date +%F)"; fi
FRONT=ingest.pulse4all.app
export FRONT DRY
[ "$DRY" = 0 ] || note "DRY RUN: reads and comparisons only; every deploy.sh call is printed, none runs"

on_main
JOBS="$(ingest_jobs | tr '\n' ' ')"
export JOBS
note "the jobs deploy.sh deploys: ${JOBS}"
STATE=tools/runners/ingest-state.mjs

step "ingest-state.mjs --self-test (deploy.sh parsed, the comparisons proven on invented state)" 60 rc "node $STATE --self-test" \
  || stop_run "the comparison helper does not pass its self-test: nothing was deployed"

step "what ships: prod's service and reconcile images now, and the ingest commits since" 180 rc '
  for what in "service cma-ingest" "job ingest-reconcile"; do
    set -- $what
    if [ "$1" = service ]; then f="spec.template.spec.containers[0].image"; else f="spec.template.spec.template.spec.containers[0].image"; fi
    old="$(timeout 60 gcloud run "${1}s" describe "$2" --project=p4a-cma-prod --region="$REGION" --format="value(${f})")"
    echo "prod $2: ${old:-unknown}"
    tag="${old##*:}"
    if git cat-file -e "${tag}^{commit}" 2>/dev/null; then git log --oneline "${tag}..HEAD" -- ingest/ | sed "s/^/  /"; else echo "  (tag ${tag:-?} is not a commit here)"; fi
  done
  echo "this run: ${IMAGE}"'

step "the image exists? (read; when it does not, the dev deploy builds it in p4a-cma-prod)" 90 info '
  d="$(timeout 60 gcloud artifacts docker images describe "$IMAGE" --format="value(image_summary.digest)" 2>/dev/null)"
  if [ -n "$d" ]; then echo "exists: ${d}"; else echo "missing: deploy.sh dev builds it"; fi'

# grants_of <project>: one flag per secret on which cma-ingest holds the accessor (names only; no value is read)
grants_of () {
  local project=$1 sa="cma-ingest@$1.iam.gserviceaccount.com" names s roles
  names="$(timeout 120 gcloud secrets list --project="$project" --format='value(name.basename())')" || { echo "cannot list the secrets of ${project}" >&2; return 1; }
  for s in $names; do
    roles="$(timeout 60 gcloud secrets get-iam-policy "$s" --project="$project" --flatten='bindings[].members' \
      --filter="bindings.members:serviceAccount:${sa}" --format='value(bindings.role)')" || { echo "cannot read the policy of ${s}" >&2; return 1; }
    grep -qx 'roles/secretmanager.secretAccessor' <<<"$roles" || continue
    case "$s" in
      ingest-hash-pepper-*) echo "--tenant ${s#ingest-hash-pepper-}" ;;
      *) echo "--secret ${s}" ;;
    esac
  done
}

# read_state <env>: the service, every job and the schedules as JSON under $RUN_TMP/<env>/<tag>/
read_state () {
  local env=$1 tag=$2 project="p4a-cma-$1" dir="$RUN_TMP/$1/$2" job
  mkdir -p "$dir/jobs"
  timeout 60 gcloud run services describe cma-ingest --project="$project" --region="$REGION" --format=json > "$dir/service.json" \
    || { echo "cannot read ${project}'s cma-ingest" >&2; return 1; }
  for job in $JOBS; do
    if ! timeout 60 gcloud run jobs describe "$job" --project="$project" --region="$REGION" --format=json > "$dir/jobs/$job.json" 2> "$dir/err"; then
      rm -f "$dir/jobs/$job.json"
      grep -qiE 'not.?found|cannot find|could not be found' "$dir/err" || { echo "cannot read ${project}'s ${job}: $(head -1 "$dir/err")" >&2; return 1; }
      echo "${job}: not found (the deploy creates it)"
    fi
  done
  timeout 60 gcloud scheduler jobs list --project="$project" --location="$REGION" --format=json > "$dir/schedules.json" \
    || { echo "cannot list ${project}'s schedules" >&2; return 1; }
  echo "read: the service, $(ls "$dir/jobs" | wc -l) jobs, $(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).length)' "$dir/schedules.json") schedules"
}
export -f grants_of read_state

# compare <env> <tag>: the three comparisons of the state read under <tag>, all three run (so one dry run shows every
# difference), gating together; exit 2 from the helper is a parse or JSON error, said as such in its own output
compare () {
  local env=$1 tag=$2 front="" bad=0
  [ "$env" = prod ] && front="$FRONT"
  export CMP_DIR="$RUN_TMP/$env/$tag" CMP_ENV="$env" CMP_FRONT="$front"
  step "${env}: the service now against what deploy.sh sets (variables by name only; seconds)" 60 rc \
    'node tools/runners/ingest-state.mjs service "$CMP_ENV" "$CMP_DIR/service.json" "$INGEST_SHA" "$CMP_FRONT"' || bad=1
  step "${env}: the jobs now against what deploy.sh sets (seconds)" 60 rc \
    'node tools/runners/ingest-state.mjs jobs "$CMP_ENV" "$CMP_DIR/jobs" "$INGEST_SHA"' || bad=1
  step "${env}: the schedules now against what deploy.sh sets (seconds)" 60 rc \
    'node tools/runners/ingest-state.mjs schedules "$CMP_ENV" "$CMP_DIR/schedules.json"' || bad=1
  return $bad
}

for env in dev prod; do
  step "${env}: the accessor grants of cma-ingest → --tenant and --secret (names only; one read per secret, about 1 min)" 900 rc \
    "grants_of p4a-cma-${env} | tee \"\$RUN_TMP/${env}.flags\"" || stop_run "cannot read ${env}'s grants: nothing was deployed"
  grep -q '^--tenant ' "$RUN_TMP/${env}.flags" || stop_run "${env}: cma-ingest holds no pepper (ingest-hash-pepper-<slug>): nothing was deployed; look before deploying"
  step "${env}: read the service, the jobs and the schedules (about 30 s)" 900 rc "read_state ${env} before" || stop_run "cannot read ${env}: nothing was deployed"
  compare "$env" before || stop_run "${env}: the deploy would change more than the image and INGEST_VERSION (the lines marked CHANGE or STOP), or a read could not be compared (exit 2): nothing was deployed"
done

DEV_FLAGS="$(tr '\n' ' ' < "$RUN_TMP/dev.flags" | sed 's/ $//')"
PROD_FLAGS="$(tr '\n' ' ' < "$RUN_TMP/prod.flags" | sed 's/ $//')"
CALL_DEV_SERVICE="bash docs/ingest/deploy.sh dev ${DEV_FLAGS}"
CALL_DEV_JOBS="bash docs/ingest/deploy.sh dev --jobs"
CALL_PROD_SERVICE="bash docs/ingest/deploy.sh prod --front ${FRONT} ${PROD_FLAGS}"
CALL_PROD_JOBS="bash docs/ingest/deploy.sh prod --jobs"
say ""
say "== $(date +%T)  the deploy.sh calls, in order"
for c in "$CALL_DEV_SERVICE" "$CALL_DEV_JOBS" "$CALL_PROD_SERVICE" "$CALL_PROD_JOBS"; do note "call: ${c}"; done

if [ "$DRY" = 1 ]; then
  note "dry run: no deploy.sh call ran, nothing was written; compare the calls above with the flags confirmed in the pull request"
  run_finish
  exit $?
fi

# ready <env>: the service on the image, its latest created revision ready, 100 % on it (polled up to 10 minutes)
ready () {
  local project="p4a-cma-$1" i
  for i in $(seq 1 40); do
    timeout 60 gcloud run services describe cma-ingest --project="$project" --region="$REGION" --format=json > "$RUN_TMP/ready.json" 2>/dev/null \
      && node tools/runners/ingest-state.mjs ready "$RUN_TMP/ready.json" "$IMAGE" && return 0
    echo "not yet (${i} of 40)"; sleep 15
  done
  return 1
}
# health <url>: {"ok":true,"version":"<INGEST_SHA>"}
health () {
  local h
  h="$(timeout 30 curl -s --max-time 20 "$1/health")"
  echo "$1/health: ${h:-no answer}"
  [ "$(node -e 'try { const h = JSON.parse(process.argv[1]); console.log(h.ok === true ? h.version : "not ok") } catch { console.log("not JSON") }' "$h")" = "$INGEST_SHA" ]
}
export -f ready health

# last_exit: the exit code of the latest step, from its summary line (an info step returns 0 whatever its command did)
last_exit () { grep -oE 'exit [0-9]+' <<<"${RUN_SUMMARY[-1]}" | head -1 | awk '{print $2}'; }

# ---- dev ------------------------------------------------------------------------------------------------------------
no_run_proxy
export CALL="$CALL_DEV_SERVICE"
step "deploy.sh dev, the service (builds the image if it is missing; 2 to 5 min, a build adds 1 to 3; the reads decide)" 1500 info '$CALL' \
  || note "the dev service deploy's exit is not trusted: the reads below decide"
# deploy.sh builds synchronously: only a deploy ended by the timeout (124) can leave a build running, worth 20 minutes'
# polling; any other exit gets one minute
IMAGE_TRIES=4
[ "$(last_exit)" = 124 ] && IMAGE_TRIES=80
export IMAGE_TRIES
step "the image exists (read)" 1500 rc '
  for i in $(seq 1 "$IMAGE_TRIES"); do
    d="$(timeout 60 gcloud artifacts docker images describe "$IMAGE" --format="value(image_summary.digest)" 2>/dev/null)"
    [ -n "$d" ] && { echo "$IMAGE $d"; exit 0; }
    echo "not there yet (${i} of ${IMAGE_TRIES})"; sleep 15
  done; exit 1' || stop_run "no image ${IMAGE}"
step "dev: the service on the image, its revision ready, 100 % on it (read, polled up to 10 minutes)" 660 rc 'ready dev' \
  || stop_run "dev's cma-ingest is not on ${IMAGE} with its revision ready and serving: prod not touched"
step "dev: health answers ${INGEST_SHA} (read)" 60 rc \
  'health "$(timeout 60 gcloud run services describe cma-ingest --project=p4a-cma-dev --region="$REGION" --format="value(status.url)")"' \
  || stop_run "dev's health does not answer ${INGEST_SHA}: prod not touched"

no_run_proxy
export CALL="$CALL_DEV_JOBS"
step "deploy.sh dev --jobs (3 to 6 min; the reads decide)" 1500 info '$CALL' || note "the dev jobs deploy's exit is not trusted: the reads below decide"
# a job left on the old image: one more --jobs deploy, and the read after it decides (the first read's FAIL stays in
# the summary, it does not decide the result)
prev_failed=$RUN_FAILED
if ! step "dev: every job on the image (read)" 900 rc 'jobs_on_image p4a-cma-dev "$IMAGE"'; then
  RUN_FAILED=$prev_failed
  note "dev: a job was still on the old image: one more --jobs deploy"
  no_run_proxy
  step "deploy.sh dev --jobs, once more" 1500 info '$CALL' || note "the second dev jobs deploy's exit is not trusted either"
  step "dev: every job on the image (read), again" 900 rc 'jobs_on_image p4a-cma-dev "$IMAGE"' || stop_run "dev's jobs are not on ${IMAGE}: prod not touched"
fi
step "dev: the schedules as before the deploy (read)" 120 rc '
  timeout 60 gcloud scheduler jobs list --project=p4a-cma-dev --location="$REGION" --format=json > "$RUN_TMP/dev/after-schedules.json" &&
  node tools/runners/ingest-state.mjs schedules-same "$RUN_TMP/dev/before/schedules.json" "$RUN_TMP/dev/after-schedules.json"' \
  || stop_run "dev's schedules changed: prod not touched"

# ---- prod -----------------------------------------------------------------------------------------------------------
step "prod: read the service, the jobs and the schedules again, right before its deploy" 900 rc "read_state prod again" \
  || stop_run "cannot read prod: prod not touched"
compare prod again || stop_run "prod changed since the first read and the deploy would change more than the image and INGEST_VERSION: prod not touched"

no_run_proxy
export CALL="$CALL_PROD_SERVICE"
step "deploy.sh prod --front ${FRONT}, the service (no build: dev's image; 2 to 4 min; the reads decide)" 1200 info '$CALL' \
  || note "the prod service deploy's exit is not trusted: the reads below decide"
step "prod: the service on the image, its revision ready, 100 % on it (read, polled up to 10 minutes)" 660 rc 'ready prod' \
  || stop_run "prod's cma-ingest is not on ${IMAGE} with its revision ready and serving: roll back per OPERATIONS 3.2 if it misbehaves; the jobs not touched"
step "prod: the service's settings after the deploy (variables by name only)" 120 rc '
  node tools/runners/ingest-state.mjs service prod "$RUN_TMP/ready.json" "$INGEST_SHA" "$FRONT"' \
  || stop_run "prod's service differs from what deploy.sh sets: the jobs not touched"
step "prod: health through https://${FRONT} answers ${INGEST_SHA} (read)" 60 rc 'health "https://${FRONT}"' \
  || stop_run "prod's health does not answer ${INGEST_SHA}: the jobs not touched"
step "prod: the run.app address refuses (404; OPERATIONS 2 step 6)" 60 rc '
  u="$(timeout 60 gcloud run services describe cma-ingest --project=p4a-cma-prod --region="$REGION" --format="value(status.url)")"
  [ -n "$u" ] || { echo "no run.app address read (the describe failed)"; exit 1; }
  c="$(timeout 30 curl -s -o /dev/null -w "%{http_code}" --max-time 20 "${u}/health")"
  echo "run.app: ${c:-no answer}"; [ "$c" = 404 ]' \
  || stop_run "prod's run.app address did not answer 404 (read above: open ingress, or no address read) (records/ingest-front-incident-2026-10-16); the jobs not touched"

no_run_proxy
export CALL="$CALL_PROD_JOBS"
step "deploy.sh prod --jobs (3 to 6 min; the reads decide)" 1500 info '$CALL' || note "the prod jobs deploy's exit is not trusted: the reads below decide"
# a job left on the old image: one more --jobs deploy, and the read after it decides (the first read's FAIL stays in
# the summary, it does not decide the result)
prev_failed=$RUN_FAILED
if ! step "prod: every job on the image (read)" 900 rc 'jobs_on_image p4a-cma-prod "$IMAGE"'; then
  RUN_FAILED=$prev_failed
  note "prod: a job was still on the old image: one more --jobs deploy"
  no_run_proxy
  step "deploy.sh prod --jobs, once more" 1500 info '$CALL' || note "the second prod jobs deploy's exit is not trusted either"
  step "prod: every job on the image (read), again" 900 rc 'jobs_on_image p4a-cma-prod "$IMAGE"' || stop_run "prod's jobs are not on ${IMAGE}"
fi
step "prod: the schedules as before the deploy (read)" 120 rc '
  timeout 60 gcloud scheduler jobs list --project=p4a-cma-prod --location="$REGION" --format=json > "$RUN_TMP/prod/after-schedules.json" &&
  node tools/runners/ingest-state.mjs schedules-same "$RUN_TMP/prod/again/schedules.json" "$RUN_TMP/prod/after-schedules.json"'
note "then OPERATIONS 2 (System health: the version card, every source Working, no job Failed) and step 10 (the sweep's lines)"
run_finish
