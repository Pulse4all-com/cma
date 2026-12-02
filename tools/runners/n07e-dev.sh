#!/usr/bin/env bash
# tools/runners/n07e-dev.sh: N07e (#324, the Content-Security-Policy's step 2, decision D11) on dev, after its merge.
#
#   cd ~/cma && git switch -q main && git pull -q --ff-only && bash tools/runners/n07e-dev.sh [<short sha>]
#
# The short sha is Cloud Build's SHORT_SHA of the merge, 7 characters (main's HEAD when none is given). As RUNBOOK 4 and 5:
# the image exists in prod's registry (polled while the build may still run); no "gcloud run services proxy" during the
# write; dev's cma-web onto the image under timeout 300, then a describe decides (the image :sha, the latest created
# revision ready), whatever the update's exit said; only then the proxy, its port waited for up to 120 s; the health
# answer's version; verify:csp (14 checks) and verify:theme against dev, gating; verify:layout reported (its known
# problems are compared by hand: main had 11 locally on 26 November 2026, among them End workday outside 07:00 to 22:00);
# the proxy stopped at the end, also when the runner stops. Log and records check: records/n07e-dev-<date>/.
#
# What it needs from dev's data: no telephony, only what dev holds now: theme still wants a header hint on at least 5
# report pages (the HubSpot ones). verify:theme and verify:layout are written for mock data; dev answers api data
# (health "data": "api"), and its Newco has no telephony connection (verify:api's dev runs recorded from 14 October to
# 13 November 2026 note it), so the Live board has no outbound panel and Calls per agent says "No telephony connected".
# On api data theme leaves out a check whose data the page does not hold (a row to open, a table, a header hint) when
# the page says why (the no-access or not-found page, a not-connected or empty state by its test id, or a paragraph in
# main that is a page's empty state, copy key empty, "No deals in this period"), each as a "note  left out on api data: ..."
# line counted in its PASS line, and any other absence is a problem; it opens the mock connections' pages at dev's own
# connection of each kind (a kind dev lacks is a note). Layout checks a board without telephony as its not-connected
# state, with a note, and a part that stops is a problem of that part, the run going on to its end. Read the notes. The
# run of 1 December 2026 on 3760015 failed on the missing telephony (records/n07e-dev-2026-12-01/README.md), the run of
# 2 December 2026 on theme's 19 empty states and 2 mock connection ids (records/n07e-dev-2026-12-02/README.md). Layout
# writes to dev (Speed to lead's goals set and emptied as the admin, among others): see that record's pull request.
source "$(dirname "$0")/lib.sh"
run_init n07e-dev "n07e-dev-$(date +%F)"

[ -f web/verify/csp.mjs ] || stop_run "web/verify/csp.mjs is not in this checkout: switch to main after #324's merge"
[ -d web/node_modules ] || stop_run "web/node_modules is missing: cd web && npm ci, then rerun"
# verify:theme reads src/lib/copy.ts's empty states on api data, which needs Node to strip types (22.18 or later)
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' \
  || stop_run "Node $(node --version) cannot load src/lib/copy.ts for verify:theme on api data: Node 22.18 or later"
timeout 60 git fetch -q origin main || stop_run "git fetch origin main did not answer"
SHA="${1:-$(git rev-parse --short=7 origin/main)}"
[[ "$SHA" =~ ^[0-9a-f]{7}$ ]] || stop_run "the short sha is 7 hex characters (Cloud Build's SHORT_SHA), not ${SHA}"
IMAGE="${REGION}-docker.pkg.dev/p4a-cma-prod/cma/web:${SHA}"
PORT=8080
export SHA IMAGE PORT
note "dev's cma-web onto ${IMAGE}"

# the dev proxy this runner started, and no other (a prod proxy in another terminal stays); also on a stop or a closed
# terminal (lib.sh's traps: INT, TERM, HUP)
DEV_PROXY='gcloud(\.py)? run services proxy cma-web --project=p4a-cma-dev'
stop_proxy () {
  if pgrep -f "$DEV_PROXY" >/dev/null; then
    pkill -f "$DEV_PROXY"; sleep 2
    pgrep -f "$DEV_PROXY" >/dev/null && pkill -KILL -f "$DEV_PROXY"
    say "-- the dev proxy is stopped"
  fi
}
RUN_ON_FINISH=stop_proxy

step "the image exists in prod's registry (polled while the build may still run)" 1500 rc '
  for i in $(seq 1 80); do
    d="$(timeout 60 gcloud artifacts docker images describe "$IMAGE" --format="value(image_summary.digest)" 2>/dev/null)"
    [ -n "$d" ] && { echo "$IMAGE $d"; exit 0; }
    echo "not there yet (${i} of 80)"; sleep 15
  done; exit 1' || stop_run "no image ${IMAGE}: is the cma-web-main build of the merge done?"

no_run_proxy
# the write's exit is reported, never gating (a gcloud write can hang or fail after it applied): the describe decides
step "dev: cma-web onto the image (a gcloud write, timeout 300; the describe decides)" 330 info \
  'timeout 300 gcloud run services update cma-web --project=p4a-cma-dev --region="$REGION" --image="$IMAGE"'
step "dev: the image and the revision ready (describe, polled up to 10 minutes)" 660 rc '
  for i in $(seq 1 40); do
    IFS=, read -r img created ready <<<"$(timeout 60 gcloud run services describe cma-web --project=p4a-cma-dev --region="$REGION" \
      --format="csv[no-heading](spec.template.spec.containers[0].image,status.latestCreatedRevisionName,status.latestReadyRevisionName)" 2>/dev/null)"
    echo "image ${img:-?}, created ${created:-?}, ready ${ready:-?}"
    [ "$img" = "$IMAGE" ] && [ -n "$created" ] && [ "$created" = "$ready" ] && exit 0
    sleep 15
  done; exit 1' || stop_run "dev's cma-web is not on ${IMAGE} with its revision ready"

curl -s -m 3 -o /dev/null "localhost:${PORT}" && stop_run "something already answers on port ${PORT}: stop it (a local server?), then rerun"
say ""
say "== $(date +%T)  the proxy on port ${PORT} (it stays up for the verifiers, stopped at the end)"
gcloud run services proxy cma-web --project=p4a-cma-dev --region="$REGION" --port="$PORT" > "$RUN_TMP/proxy.log" 2>&1 &
step "the proxy's port (up to 120 s)" 130 rc '
  for i in $(seq 1 120); do
    curl -s -m 5 -o /dev/null "localhost:${PORT}" && { echo "proxy listening after ${i} s"; exit 0; }
    sleep 1
  done; tail -5 "$RUN_TMP/proxy.log"; exit 1' || stop_run "the proxy did not listen within 120 s"
step "health: the version is the sha, mock sign-in" 60 rc '
  h="$(timeout 20 curl -s "localhost:${PORT}/api/health")"; echo "$h"
  [ "$(node -e "const h=JSON.parse(process.argv[1]); console.log(h.version + \" \" + h.auth)" "$h")" = "${SHA} mock" ]' \
  || stop_run "dev does not answer with version ${SHA}"

step "verify:csp against dev (14 checks)" 900 rc 'cd web && BASE="http://localhost:${PORT}" npm run -s verify:csp'
step "verify:theme against dev" 1500 rc 'cd web && BASE="http://localhost:${PORT}" npm run -s verify:theme'
step "verify:layout against dev (reported; compare its problems with main's; it runs to its end, up to an hour)" 3600 info 'cd web && BASE="http://localhost:${PORT}" npm run -s verify:layout'
run_finish
