# Cloud SQL maintenance: dev on the canary update track, 4 December 2026

On 4 December 2026 the Cloud SQL console showed a banner: mandatory maintenance for instances with a maintenance
window starts on 11 December 2026, and the window can be changed until 10 December 2026 23:59 PST. Martin read both
instances' settings and put dev back on an earlier update track than prod, as docs/architecture/infrastructure.md
intends (dev receives an update a week before prod).

This note was written down by Claude Code on 4 December 2026 at Martin's request, from his report, and the facts are his.
His terminal output is not in this folder. No key, no secret, no personal data.

| Time | Step | Result |
|---|---|---|
| 10:02 | `gcloud sql instances describe` of both instances | `cma-prod-pg`: `maintenanceWindow` day 7, hour 2, `updateTrack` stable. `cma-dev-pg`: day 7, hour 2, no `updateTrack`. Neither showed `scheduledMaintenance` or `denyMaintenancePeriods` |
| 10:04 | `gcloud sql instances patch cma-dev-pg --project p4a-cma-dev --maintenance-release-channel=preview` | patch body `{"settings":{"maintenanceWindow":{"updateTrack":"canary"}}}`; `Patching Cloud SQL instance...done.`; no restart |
| after | `gcloud sql instances describe cma-dev-pg` | day 7, hour 2, `updateTrack` canary |
| | `cma-prod-pg` | unchanged |

Day 7, hour 2 is Sunday 02:00 UTC (03:00 Amsterdam in winter, 04:00 in summer). gcloud's `preview` channel is the
API's `canary` track, gcloud's `production` the API's `stable`.

`RESULT` OK.
