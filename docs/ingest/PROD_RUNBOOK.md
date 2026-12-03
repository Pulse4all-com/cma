# Prod runbook: HubSpot, Aircall and Shopify into cma-ingest in prod

The prod phase for HubSpot (Pulse4all Subscriptions, the live portal `147946837`), then Aircall (phase 8), Shopify (phase 9), the email poll (phase 10, brief B17b, 15 October 2026), the Trusted Shops reviews (phase 13, brief B18, 25 October 2026), the asset register's API sync (phase 14, addition 0008zj, 27 October 2026), Juo subscriptions (phase 15, addition 0008zl, 28 October 2026; the other 11 live stores with Juo, the store customers from each store's start and Flash's coverage per market in 15.10 to 15.12, addition 0008zq, 5 November 2026) and Flash (phase 16, addition 0008zm, 1 November 2026). Sections 7.1 to 7.9 replace step 3 of Phase 7 in `docs/night-2026-10-10/MORNING_RUNBOOK.md` (12 October 2026); phases 8 and 9 replace its steps 4 (the Aircall half), 5, 6 and 7 (13 October 2026). Order for HubSpot: the front and the service, the jobs, the connection, the app, the first events, the owners, the assignment rule, the backfill, day one. Every block says where it runs and ends with what you should see (the convention of `docs/night-2026-10-11/GO_LIVE_RUNBOOK.md`). SQL and shell never share a block.

Before you start:
- The gates of Phase 7 (the Yordi heads-up sent; NocoDB's visibility of the new views).
- Every command below runs from `~/cma`. Every new Cloud Shell session (a reconnect starts one) needs `put_secret` defined again before a secret is stored; it is the function of `MORNING_RUNBOOK.md` (Helpers), unchanged:

**Terminal** (paste once per Cloud Shell session)
```bash
cd ~/cma
put_secret () {  # usage: put_secret <project> <name>   → hidden prompt, never echoed, never in history
  gcloud secrets describe "$2" --project="$1" >/dev/null 2>&1 || \
    gcloud secrets create "$2" --project="$1" --replication-policy=user-managed --locations=europe-west4 >/dev/null
  read -rsp "Paste value for $2 (hidden), then Enter: " v; echo
  printf %s "$v" | gcloud secrets versions add "$2" --project="$1" --data-file=- >/dev/null && echo "stored $2 (version added)"; unset v
}
```
Expected: no output. `type put_secret` prints the function.
- `~/cma` on a clean, current `main`. `deploy.sh` tags the image with the last commit that touched `ingest/` (`git log -1 --format=%h -- ingest/`), not HEAD, so a `main` that moved on with docs or README only deploys the image dev tested (`no build`); when the two differ the script prints `image tag <sha>: the last commit under ingest/; HEAD is <sha>`.
- Every prod service deploy carries `--front ingest.pulse4all.app` (7.1, 7.4, 8.4, 9.3; `--jobs` takes none): `deploy.sh` refuses a prod service deploy without it since 16 October 2026 (`prod service deploy needs --front <host> …`, exit 2, before any gcloud call), because without it the ingress goes to `all` and every HubSpot signature fails (`records/ingest-front-incident-2026-10-16`). A change to `cma-ingest` in the Console is an emergency fix only, and sets exactly what `deploy.sh` sets (README, Decision log, 16 October 2026).
- The tenant is `pulse4all-subscriptions` (seed `db/02_seed_pulse4all.sql`).

**The Studio context block** (every Studio session below that calls a configuration function; prod uses you):

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select t.slug, t.id as tenant_id, u.id as user_id, u.email
from cma.tenant t join cma.app_user u on u.tenant_id = t.id
where t.slug = 'pulse4all-subscriptions' and u.email = 'martin@pulse4all.com';
reset role;
```
Then, with the two ids from that row:
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
```
Expected: one row, then one row of three values. **Each Run in Studio is a fresh session** (found in the walk-through of phase 9, 14 October 2026): the role and the `set_config` values of an earlier Run are gone, so the second part (from `set role cma_app;`) goes into the same Run as the statement it serves. "After the context block" and "(same tab)" below mean exactly that: paste the second part above the statement, run both together, with `reset role;` at the end. A block written as `set role cma_owner; … reset role;` stands alone.

---

## 7.1 The service and its public front

The two HubSpot secrets normally exist only after 7.4 (the client secret before the install, the token after it). Pass them anyway: for a secret that does not exist yet the script prints `secret … does not exist yet: create it (runbook put_secret), then rerun with --secret …` and carries on; 7.4 reruns this line.

**Terminal** (in `~/cma`, on main)
```bash
git switch -q main && git pull -q --ff-only && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-hubspot-subs-signing --secret ingest-hubspot-subs-token
```
Expected: `== cma-ingest <sha> → p4a-cma-prod` with the image tag (and the `image tag … HEAD is …` line when `main` moved on outside `ingest/`), the APIs, the service account `cma-ingest@p4a-cma-prod` and its database user (first time), `created ingest-hash-pepper-pulse4all-subscriptions (value generated, not shown)` the first time and `accessor on ingest-hash-pepper-pulse4all-subscriptions`, per HubSpot secret `accessor on …` or `does not exist yet`, `image … exists (sha256:…); no build`, the Cloud Run deploy, then the block with one Studio statement, `ingress: internal-and-cloud-load-balancing (front https://ingest.pulse4all.app: …)`, `public URLs (signed by HubSpot): https://ingest.pulse4all.app,https://cma-ingest-…run.app,…`, `health: no answer yet (…)` (the front does not exist yet) and `webhook address per connection: https://ingest.pulse4all.app/hubspot/<connection key>`.

**Studio (cma-prod-pg)**: paste the printed statement as is, once:
```sql
grant cma_app to "cma-ingest@p4a-cma-prod.iam";
```
Expected: `GRANT ROLE` (a notice that the role is already a member on a rerun).

**Terminal**
```bash
bash docs/ingest/front.sh prod --host ingest.pulse4all.app
```
Expected: `a. NEG cma-ingest-neg created`, `b. backend cma-ingest-backend created (EXTERNAL_MANAGED, logging off)` (the scheme is read from `cma-web-backend`; no `--protocol`, so gcloud sets HTTP with port name `http`, which the serverless NEG accepts: with `--protocol=HTTPS` the next step was refused on 12 October with "Port name is not supported for a backend service with Serverless network endpoint groups"), `b. cma-ingest-neg added to cma-ingest-backend`, `c. policy cma-ingest-armor created`, `c. rule 1000 (create): 600 requests per 60 s per IP, then 429`, `c. cma-ingest-armor attached to cma-ingest-backend`, `d. certificate cma-ingest-cert created for ingest.pulse4all.app`, `d. cma-web-proxy now holds cma-web-cert,cma-ingest-cert`, `e. path matcher cma-ingest added to cma-web-urlmap: ingest.pulse4all.app → cma-ingest-backend`, then the A record with the address of `cma-web-ip` (34.54.22.146), `certificate cma-ingest-cert: PROVISIONING …` and the two checks. On a rerun every line says `exists` or `holds`.

**Browser:** IONOS → pulse4all.app → DNS → Add record → type A, host `ingest`, points to the printed address. The `workspace` record and the mail records stay as they are.

Expected: the record listed next to `workspace`.

**Terminal** (repeat every ten minutes until `ACTIVE`; up to an hour after the record)
```bash
gcloud compute ssl-certificates describe cma-ingest-cert --project=p4a-cma-prod --global --format="value(managed.status,managed.domainStatus)"
```
Expected: `ACTIVE	ingest.pulse4all.app=ACTIVE` (before that `PROVISIONING` with `FAILED_NOT_VISIBLE` while the record propagates).

**Terminal**
```bash
curl -sS -o /dev/null -w "%{http_code}\n" https://ingest.pulse4all.app/health
curl -sS -o /dev/null -w "%{http_code}\n" "$(gcloud run services describe cma-ingest --project=p4a-cma-prod --region=europe-west4 --format='value(status.url)')/health"
```
Expected: `200`, then `404` (the `run.app` address refused by the ingress setting; seen in prod on 12 October, `deploy.sh` prints `run.app: 404 (refused)`). A `200` on the second line means the ingress is `all`, from a Console change or a deploy without `--front` before 16 October 2026 (`deploy.sh` refuses one since then, and prints a `FAIL run.app: 200` line when it finds the address open): rerun the first block.

## 7.2 The jobs

**Terminal** (same commit, so the image exists)
```bash
bash docs/ingest/deploy.sh prod --jobs
```
Expected: `image … exists (sha256:…); no build`, four `gcloud run jobs deploy` results, `schedule ingest-sweep: * * * * * (Europe/Amsterdam)`, `schedule ingest-poll-forms: * * * * * (Europe/Amsterdam)`, `schedule ingest-reconcile: 30 3 * * * (Europe/Amsterdam)`, the same Studio grant (already done in 7.1) and the backfill command. The first time it creates `cma-ingest-scheduler`.

**Terminal** (the four jobs, the three schedules, and who may start which job)
```bash
gcloud run jobs list --project=p4a-cma-prod --region=europe-west4 --format='value(metadata.name)'
gcloud scheduler jobs list --project=p4a-cma-prod --location=europe-west4 --format='table(name.basename(),schedule,timeZone,state)'
for j in ingest-sweep ingest-poll-forms ingest-reconcile ingest-backfill; do echo "$j: $(gcloud run jobs get-iam-policy "$j" --project=p4a-cma-prod --region=europe-west4 --flatten='bindings[].members' --filter='bindings.role:roles/run.invoker' --format='value(bindings.members)' | paste -sd' ')"; done
gcloud projects get-iam-policy p4a-cma-prod --flatten='bindings[].members' --filter='bindings.members:cma-ingest-scheduler@' --format='value(bindings.role)'
```
Expected: `ingest-backfill`, `ingest-poll-forms`, `ingest-reconcile`, `ingest-sweep`; three schedules (`* * * * *`, `* * * * *`, `30 3 * * *`, `Europe/Amsterdam`, `ENABLED`); `serviceAccount:cma-ingest-scheduler@p4a-cma-prod.iam.gserviceaccount.com` after the three scheduled jobs and nothing after `ingest-backfill:`; the last command prints nothing (no project role for the scheduler account). Until 7.3 the jobs find no connection and exit 0.

## 7.3 Configuration and the connection

**Studio (cma-prod-pg)** after the context block: the first block of `MORNING_RUNBOOK.md` 1.4 unchanged (twelve `cma.upsert_market`, the 26 aliases, the office hours, the language skill keys). Every statement is an upsert, so a rerun on a prod that already has them changes nothing.

Expected: as in 1.4: twelve empty results, 26 rows of `set_market_alias`, five of `set_business_hours`, the tenant's language skill keys.

The language skill keys of the Pulse4all seed equal the language codes (`en`, `nl`, …), so the market-to-skill links are one statement instead of 1.4's block per language (minimum level 3, Fluent):

**Studio (cma-prod-pg)** (same tab)
```sql
select cma.upsert_market(code, name, time_zone, language_code, currency, language_code, 3::smallint, sort_order)
from cma.market where language_code in (select key from cma.skill where dimension = 'language');
reset role;
```
Expected: one row per market whose language has a skill. A market whose language has no skill keeps no link: market ES (Spain, Europe/Madrid, EUR), added in prod on 12 October because the live portal has ES forms, has none until a Spanish skill exists (Open decisions).

**Studio (cma-prod-pg)** after the context block (the live portal):
```sql
select * from cma.upsert_connection('hubspot', 'HubSpot Subscriptions', '147946837',
                                    'ingest-hubspot-subs-signing', 'ingest-hubspot-subs-token');
```
Expected: one row with `connection_id` and `key`. Keep both in the tab: the key goes into the webhook URL (an identifier, not a secret: the signature is the proof), the id is `<conn>` below.

**Studio (cma-prod-pg)** (same tab):
```sql
select cma.set_connection_settings('<conn>', '{"app_host":"app-eu1.hubspot.com"}'::jsonb);
select cma.set_connection_field('<conn>', 'contact', 'country',  '', 'contact_country');
select cma.set_connection_field('<conn>', 'contact', 'language', '', 'contact_language');
select cma.set_connection_field('<conn>', 'contact', 'currency', '', 'contact_currency');
select cma.set_connection_field('<conn>', 'contact', 'store',    '', 'contact_shopify_store');
select cma.set_connection_field('<conn>', 'contact', 'ref', 'shopify', 'contact_shopify_id_1', 1::smallint);
select cma.set_connection_field('<conn>', 'contact', 'ref', 'shopify', 'contact_shopify_id_2', 2::smallint);
select cma.set_connection_field('<conn>', 'contact', 'ref', 'netsuite', 'contact_netsuite_id');
select cma.set_connection_field('<conn>', 'deal',   'market',         '', 'deal_country');
select cma.set_connection_field('<conn>', 'deal',   'amount',         '', 'amount');
select cma.set_connection_field('<conn>', 'deal',   'currency',       '', 'deal_currency_code');
select cma.set_connection_field('<conn>', 'deal',   'source_channel', '', 'hs_analytics_source');
select cma.set_connection_field('<conn>', 'ticket', 'category',       '', 'hs_ticket_category');
select cma.connection_config('<conn>');
reset role;
```
Expected: empty results, then the connection's configuration as JSON with the account `147946837`, `app_host` `app-eu1.hubspot.com` and twelve fields. That JSON is the proof for the records.

## 7.4 The prod app: render, upload, install, secrets

The click paths of `hubspot/README.md` (Render, upload, install) and `VENDOR_SETUP.md` §1.2 and §1.3, as corrected on 11 October 2026. The HubSpot CLI and its login (a personal access key of the live portal) are the ones of `MORNING_RUNBOOK.md` 2.3; in a new Cloud Shell the `PATH` line in `~/.bashrc` is enough.

**Terminal** (in `~/cma`; `<key>` from 7.3)
```bash
node hubspot/render.mjs prod --target-url "https://ingest.pulse4all.app/hubspot/<key>" && cd hubspot/build/prod && hs project upload --force && cd ~/cma
```
Expected: `rendered prod: hubspot/build/prod`; the upload names the live portal (`147946837`) and ends with a successful build and deploy of project **CMA ingest prod** with both components (the app and the webhooks). On the first upload the project does not exist yet: `--force` creates it without the prompt (`--forceCreate` is deprecated). If the upload names a test account, stop it (Ctrl+C) and switch the CLI's account first.

**Browser:** live portal → Development → Projects → CMA ingest prod → the app → **Auth** tab: copy the client secret. Then type this line on its own, not inside a pasted block:

**Terminal**
```bash
put_secret p4a-cma-prod ingest-hubspot-subs-signing
```
Expected: the hidden prompt; paste, Enter; `stored ingest-hubspot-subs-signing (version added)`.

**Browser:** the app → Distribution → **Standard install** → install into the live portal `147946837` itself (not a test install) → review the scopes on the consent screen (the read scopes, ticket read among them and no ticket write, and write on contacts) → install.

Expected: the install listed under Standard install. Webhooks start now: every deal, ticket, call and listed contact change in the live portal is delivered to `https://ingest.pulse4all.app/hubspot/<key>`, and until the token exists the read-backs finish `failed` with `token_unavailable` (the sweep reads them again after the token is in).

**Browser:** the app → **Distribution** tab → the Standard install's row → **Show**: copy the static access token (it is on the install row, not on the Auth tab). Then on its own line:

**Terminal**
```bash
put_secret p4a-cma-prod ingest-hubspot-subs-token
```
Expected: `stored ingest-hubspot-subs-token (version added)`.

**Terminal** (the token checked without showing it)
```bash
gcloud secrets versions access latest --secret=ingest-hubspot-subs-token --project=p4a-cma-prod | sed 's/^/Authorization: Bearer /' \
  | curl -s -H @- https://api.hubapi.com/account-info/v3/details | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("portalId"), d.get("accountType"), d.get("dataHostingLocation"))'
```
Expected: `147946837`, the live portal's account type and `eu1`. A test account's id or `DEVELOPER_TEST` means the wrong install's token.

**Terminal** (the accessor grants, when the secrets were created after 7.1; always with `--front`, without which `deploy.sh` refuses)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-hubspot-subs-signing --secret ingest-hubspot-subs-token
```
Expected: `accessor on ingest-hubspot-subs-signing`, `accessor on ingest-hubspot-subs-token`, a new revision, `health: {"ok":true,"version":"<short sha>"}` through the host.

## 7.5 The first events

**Browser:** live portal → Contacts → Create contact: a clearly named test contact (first name `CMA`, last name `Test`, an `@example.com` email, Contact-Country `United Kingdom`). Then on it: Create deal, named `CMA test deal (delete)`, in a test pipeline if the portal has one, else any pipeline, with the deal's country set to the United Kingdom as the portal spells it. Note the deal id from the address bar (the digits after `/record/0-3/`).

**Terminal**
```bash
gcloud run services logs read cma-ingest --project=p4a-cma-prod --region=europe-west4 --limit=30 | grep -E "webhook|authentication" | tail -10
```
Expected: `webhook` lines with `new` above 0; no `authentication failed` (a 401 means the signing secret is not this app's client secret).

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select object_type, kind, status, error, count(*) from cma.ingest_event
where recorded_at > now() - interval '1 hour' group by 1, 2, 3, 4 order by 1, 2;
select r.record_type, r.source_id, r.pipeline_id, r.stage_id, r.owner_ref, r.contact_source_id,
       r.raw ->> 'deal_country' as deal_country_raw, r.market as market_stored,
       (cma.record_market_of(r.tenant_id, r.connection_id, r.market, r.contact_source_id)).*
from cma.crm_record r where r.record_type = 'deal' and r.source_id = '<deal id>';
reset role;
```
Expected: events `processed` (deal created, contact and association events; `ignored` for objects the CMA does not keep); one deal row with its pipeline and stage, the contact's id, `deal_country_raw` as the portal spells it, `code` `GB` and `source` `record` (the market from `deal_country` through the aliases; an NL test gives `NL`).

If `code` is not `GB` for a GB deal (`source` `contact` with the contact's country, or `unknown`), the portal's spelling is not an alias yet. Add it with the exact text of `deal_country_raw`:

**Studio (cma-prod-pg)** after the context block
```sql
select cma.set_market_alias('<spelling seen in deal_country_raw>', 'GB');
reset role;
```
Expected: an empty result. Rerun the query above: `code` `GB`, `source` `record`. `market_stored` keeps the old spelling until the deal's next read; the reports resolve the alias when they read, so nothing else needs to change.

**Studio (cma-prod-pg)** after the context block (speed to lead for today)
```sql
select deal_source_id, market, market_source, status, first_attempt_at, business_seconds
from cma.speed_to_lead_rows(current_date, current_date) where deal_source_id = '<deal id>';
reset role;
```
Expected: one row with market `GB`, `market_source` `record`, no call yet. Log an outbound call on the test contact (outcome Connected) and rerun: `first_attempt_at` filled (an outbound telephony call linked to the deal or its contact).

In the live portal on 12 October `deal_country` was filled: `United Kingdom` resolved to `GB` with `source` `record`, so no alias was needed.

**Browser:** delete the test deal and the test contact in the live portal. Expected: within seconds the deletion events (`deal` `deleted`, `processed`) and the rows' `source_deleted_at` set.

### 7.5b Pipelines, forms and call outcomes (carried over from Phase 7 step 3)

The first read-back loaded the pipeline and call outcome catalogs; the forms poll loads the form catalog within the hour. A form is counted by default, so set the form rule below before the forms poll has run for long: until then every form's submissions, cancellations included, are read as leads.

**Studio (cma-prod-pg)** after the context block
```sql
select record_type, source_pipeline_id, label, is_counted, is_routed from cma.connection_pipeline where connection_id = '<conn>' order by 1, 3;
select outcome_ref, label, is_connected from cma.connection_call_outcome where connection_id = '<conn>' order by 2;
select source_form_id, name, is_counted, lead_source, market from cma.connection_form where connection_id = '<conn>' order by 2;
```
Then per pipeline (the values from the first list):
```sql
select cma.set_connection_pipeline('<conn>', 'deal', '<test pipeline id>', false, false, null);
select cma.set_pipeline_lead('<conn>', 'deal', '<lead pipeline id>', true);
```
Expected: an empty result per statement.

**The call outcome rule** (Martin, 12 October 2026; Decision log): an outcome is connected unless its label matches not reached, voicemail, no answer, busy, wrong number, incorrect data or email only; `Left live message` is not connected either (the customer was not reached), `Do Not Call Or Email` is (they were). One statement over the catalog:

**Studio (cma-prod-pg)** (same tab)
```sql
select o.label, cma.set_call_outcome(o.connection_id, o.outcome_ref,
         o.label !~* '(not reached|voicemail|no answer|busy|wrong number|incorrect data|email only|left live message)')
from cma.connection_call_outcome o where o.connection_id = '<conn>' order by o.label;
select label, is_connected from cma.connection_call_outcome where connection_id = '<conn>' order by is_connected desc, label;
```
Expected: one row per outcome, then the list with `is_connected` as the rule says.

**The form rule** (Martin, 12 October 2026; Decision log): a form is counted when its name matches quote, contact or info and not cancellation, replacement or support; its `lead_source` is `quote`, `contact` or `info`, whichever of the three comes first in the name; its market is the name's two-letter prefix, `UK` read as `GB`, when that is a market of the tenant. `set_form` replaces `kept_fields`, so the statement passes the form's current ones. The prefix pattern `'^\s*([A-Za-z]{2})\M'` is written with single backslashes: Studio's `standard_conforming_strings` is on, so a backslash in a plain string literal stays one character, and a doubled backslash matches a literal backslash, which no form name has, so no form would get a market (B17d's prod run, 17 October 2026, `records/b17d-prod-2026-10-17`):

**Studio (cma-prod-pg)** (same tab)
```sql
select f.name, cma.set_form(f.connection_id, f.source_form_id, x.counted,
         case when x.counted then substring(lower(f.name) from '(quote|contact|info)') end,
         (select m.code from cma.market m where m.code = x.prefix), f.kept_fields)
from cma.connection_form f
cross join lateral (select f.name ~* '(quote|contact|info)' and f.name !~* '(cancellation|replacement|support)' as counted,
                           case upper(substring(f.name from '^\s*([A-Za-z]{2})\M')) when 'UK' then 'GB'
                                else upper(substring(f.name from '^\s*([A-Za-z]{2})\M')) end as prefix) x
where f.connection_id = '<conn>' order by f.name;
select name, is_counted, lead_source, market from cma.connection_form where connection_id = '<conn>' order by is_counted desc, name;
reset role;
```
Expected: one row per form, then the list: the Quote, Contact and Info forms counted with their lead source and market, the cancellation, replacement and support forms not counted. A counted form without a market (a prefix that is no market, ES before the market existed) reads its market from the contact; add the market and rerun.

## 7.6 People: HubSpot owners on CMA persons

**Terminal** (in `~/cma`; the token is read with your own login and never printed)
```bash
node docs/ingest/hubspot-owners.mjs --project p4a-cma-prod --token-secret ingest-hubspot-subs-token --also-domain newcogroup.com=pulse4all.com
```
Expected: one `select cma.set_user_external_id(…)` per active owner, then `-- n statement(s) for m active owner(s)` on stderr; a `@newcogroup.com` owner's line matches `u.email in ('<local>@newcogroup.com', '<local>@pulse4all.com')` (Newco agents sign in to the CMA as `@pulse4all.com`). The output stays in the terminal. An agent whose local part differs between the two addresses is mapped by hand (`GO_LIVE_RUNBOOK.md` 3b gives the line).

**Studio (cma-prod-pg)** after the context block (you hold `users.manage_all`): paste the printed lines, then:
```sql
reset role;
```
Expected: one row per owner who is a CMA person; an owner without one matches no row (`GO_LIVE_RUNBOOK.md` 3b).

## 7.7 The assignment rule and the record links

Now that `cma-ingest` runs in prod, the parts of `GO_LIVE_RUNBOOK.md` step 2 that waited for it.

**Studio (cma-prod-pg)** after the context block (what exists already; step 2 may have written the rules on 12 October)
```sql
select name, trigger, record_type, urgency, enabled from cma.message_rule order by name;
```
Expected: `New deal` (`record_created`, `normal`) if step 2 ran; `Assigned deal` if its rule was written then too.

**Studio (cma-prod-pg)** (same tab; an upsert, so a rerun keeps one rule)
```sql
select cma.upsert_assignment_rule('Assigned deal', 'deal', '{}'::text[], 'urgent', null);
select c.id, c.name, c.settings from cma.integration_connection c where c.adapter = 'hubspot';
```
Expected: one uuid (urgent: the agent hears the chime and gets the pop-up), then the live connection with `{"app_host": "app-eu1.hubspot.com"}`.

**Studio (cma-prod-pg)** (same tab; `set_connection_settings` replaces all settings, so repeat every key the row already has)
```sql
select cma.set_connection_settings('<conn>', '{"app_host":"app-eu1.hubspot.com","record_url_deal":"https://{app_host}/contacts/{account}/record/0-3/{id}","record_url_ticket":"https://{app_host}/contacts/{account}/record/0-5/{id}"}'::jsonb);
reset role;
```
Expected: an empty result.

Optional: an automation connection for Make as in `GO_LIVE_RUNBOOK.md` 2b, with `<ingest host>` = `ingest.pulse4all.app`.

## 7.8 Backfill from 1 October

One object type at a time; the next only after the count of the previous. `<conn>` from 7.3 (or `select connection_id, adapter, name from cma.connections_all();` in Studio after the context block). The backfill selects by last modification since `--from`, so records created before 1 October but touched since then come along: the earliest `source_created_at` below can lie before 1 October. The reports count a record by its `source_created_at`, so such a record counts on the day it was created, not on the day of the backfill.

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<conn>,--object,deal,--from,2026-10-01
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` A failed execution is run again with the same arguments: it continues where it stopped.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select record_type, count(*), min(source_created_at), max(source_created_at) from cma.crm_record where connection_id = '<conn>' group by 1;
select job, stream, status, counts, error, started_at, finished_at from cma.sync_run where connection_id = '<conn>' and job = 'backfill' order by started_at desc limit 5;
reset role;
```
Expected: deals modified since 1 October (the earliest created before it); one `backfill` row `succeeded` for stream `deal`.

Then the same execution with `ticket` (count: the `ticket` row of the first query), `crm_call` and `form_submission`, with these counts:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select count(*), min(occurred_at), max(occurred_at) from cma.crm_call where connection_id = '<conn>';
select count(*), min(submitted_at), max(submitted_at) from cma.form_submission where connection_id = '<conn>';
reset role;
```
Expected: calls and submissions from 1 October onward (submissions of counted forms only, so 7.5b first), and a `backfill` row `succeeded` per stream.

## 7.9 Day one

- **The first real new deal** with an owner who is a CMA person: that person gets the urgent "New deal assigned to you" pop-up with the record link. **Studio (cma-prod-pg)**, as `cma_owner`: `select title, ref_id, created_at from cma_read.message order by created_at desc limit 5;`
- **Browser:** live portal → Development → Projects → CMA ingest prod → the app → its monitoring page for webhooks: the delivery count rises and failures stay at zero.
- **Terminal**, the status codes of the public endpoint over the last day (the request log of Decision log 12 October 2026):
```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="cma-ingest" AND httpRequest.status>0' --project=p4a-cma-prod --freshness=1d --format='value(httpRequest.status)' | sort | uniq -c
```
Expected: mostly `200`; a few `401` or `404` are strangers; many `429` would come from Cloud Armor (then the rate-limit Open decision); `500` points at the database or a secret.
- **Records:** the outputs of 7.1 to 7.8 (the checks, the counts, `cma.connection_config`) into `records/intake-prod-<date>/`, committed as a records PR afterwards.

---

# Phase 8. Aircall in prod

Written on 13 October 2026 from `VENDOR_SETUP.md` §2 (`docs/night-2026-10-10/`), step 5 of Phase 7 in `docs/night-2026-10-10/MORNING_RUNBOOK.md` and what 12 October taught for HubSpot. The Aircall click paths of VENDOR_SETUP were written from Aircall's documentation and have not been walked through in Pulse4all's Aircall account; a step that depends on one says so. The connection's lines, tags and kind are set on **Configuration → Sources** (addition 0008e), each agent's Aircall user id on **Team → People → Linked accounts**; the SQL next to them is the fallback.

**The gate.** The Aircall adapter (brief B9, `Pulse4all-com/cma#111`) brings `ingest/src/adapters/aircall/`, the scripts this phase calls (`docs/ingest/aircall-webhook.mjs`, `docs/ingest/aircall-users.mjs`) and the backfill object `telephony_call`; how they work is `docs/ingest/README.md`, section Aircall. B9 is on `main` once that pull request is merged. Until it is merged and its image deployed (the service in 8.4 and the jobs with `deploy.sh prod --jobs`), run 8.1 and 8.2 only (they touch nothing the CMA reads) and stop there.

**Terminal** (in `~/cma`, on a current `main`)
```bash
git switch -q main && git pull -q --ff-only && ls ingest/src/adapters docs/ingest/aircall-webhook.mjs docs/ingest/aircall-users.mjs
```
Expected after B9: `aircall automation hubspot` and the two script paths. `No such file or directory` for a script means B9 is not merged: 8.1 and 8.2 only.

Also before 8.3: addition 0008e run in prod (`docs/night-2026-10-13/MORNING_RUNBOOK.md`), so the Sources page and the Linked accounts exist; the HubSpot phase done (7.1 to 7.8), because speed to lead pairs Aircall calls with the HubSpot call engagements the Aircall–HubSpot integration logs.

**Data prerequisites** (Aircall side; the counts mean nothing without them):
- Tagging on for every line, and agents tagging every call. The CMA counts tags as Aircall reports them; an untagged line counts as untagged calls, not as a gap.
- Every agent who calls has their own Aircall user (a shared user cannot be linked to one person).
- Each line's market known (the line's country is not read as its market; you set it in 8.6).
- The Aircall–HubSpot integration on and logging every call on the contact (`VENDOR_SETUP.md` §2, last paragraph). It is not changed by this phase.
- The Open decision "Aircall tags as a refinement of connected" stays open: this phase counts tags as tags, not as outcomes.

## 8.1 The plan check

**Browser:** Aircall Dashboard → **Integrations & API** → **API Keys** (`VENDOR_SETUP.md` §2.1; not walked through).

Expected: the API Keys page with a button to generate a key. If the menu is missing, the plan has no API access: stop phase 8 and write down the plan's name (Open decisions).

## 8.2 The API key into Secret Manager

**Browser:** API Keys → **Generate an API key**, description `CMA ingest (prod)`. Aircall shows the API ID and the API token once. Keep the page open until the next step is done.

**Terminal** (type it on its own line; the value is one line of JSON, `{"api_id":"<API ID>","api_token":"<API token>"}`)
```bash
put_secret p4a-cma-prod ingest-aircall-subs-token
```
Expected: the hidden prompt; paste, Enter; `stored ingest-aircall-subs-token (version added)`. Then close the Aircall page.

**Terminal** (the key checked without showing it; Aircall's API takes the pair as basic authentication)
```bash
gcloud secrets versions access latest --secret=ingest-aircall-subs-token --project=p4a-cma-prod \
  | python3 -c 'import json,sys,base64; d=json.load(sys.stdin); print("Authorization: Basic " + base64.b64encode((d["api_id"]+":"+d["api_token"]).encode()).decode())' \
  | curl -s -o /dev/null -w "%{http_code}\n" -H @- https://api.aircall.io/v1/company
```
Expected: `200`. `401` means the pair is wrong or pasted with spaces; a Python error means the value is not the JSON line: run `put_secret` again (it adds a version).

Done on 13 October 2026: `ingest-aircall-subs-token` version 1 exists in `p4a-cma-prod` and `GET /v1/ping` answered `200` with it (Martin). Rerun 8.2 only to rotate the key.

## 8.3 The connection

**The account id is the company's name: `Pulse4all`.** `upsert_connection` takes the account the connection pins (the live portal's `147946837` for HubSpot). An Aircall event names no company and `GET /v1/company` exposes no company id: on 13 October 2026 Pulse4all's account answered `company.name` `Pulse4all` and `company.id` null. So the account id is the company's `name` exactly as `GET /v1/company` gives it (`docs/ingest/README.md`, section Aircall): `aircall-webhook.mjs` (8.4) refuses to run when the API key answers for another name, and the reconcile and the backfill check it before they list anything. To see the name yourself:

**Terminal** (the key read without showing it)
```bash
gcloud secrets versions access latest --secret=ingest-aircall-subs-token --project=p4a-cma-prod \
  | python3 -c 'import json,sys,base64; d=json.load(sys.stdin); print("Authorization: Basic " + base64.b64encode((d["api_id"]+":"+d["api_token"]).encode()).decode())' \
  | curl -s -H @- https://api.aircall.io/v1/company
```
Expected: `{"company":{"name":"Pulse4all",…,"id":null,…}}` (with the user and line counts).

**Studio (cma-prod-pg)** after the context block
```sql
select * from cma.upsert_connection('aircall', 'Aircall Subscriptions', 'Pulse4all',
                                    'ingest-aircall-subs-signing', 'ingest-aircall-subs-token');
```
Expected: one row with `connection_id` and `key`. Keep both in the tab: the key goes into the webhook address, the id is `<aircall conn>` below.

**Studio (cma-prod-pg)** (same tab; the kind decides the Sources page's sections and that People offers an Aircall user id)
```sql
select cma.set_connection_kind('<aircall conn>', 'telephony');
select name, adapter, external_account_id, kind, status, signing_secret_name, token_secret_name
from cma.sources() where connection_id = '<aircall conn>';
reset role;
```
Expected: an empty result, then one row: `Aircall Subscriptions`, `aircall`, `Pulse4all`, `telephony`, `active`, `ingest-aircall-subs-signing`, `ingest-aircall-subs-token`.

**Browser:** `https://workspace.pulse4all.app/configuration/sources` → **Aircall Subscriptions**.

Expected: the connection with kind Telephony, the two secret names (names only), and the Lines and Tags sections, both empty (`No tags received yet`). The kind can also be set here (Choose the kind → Telephony → Set kind) instead of the Studio statement; the page never creates a connection, because a connection names its secrets.

## 8.4 The webhook and the service's access to it

The webhook's token is the signing secret: Aircall puts it in every event, and only the API response that creates the webhook shows it (`VENDOR_SETUP.md` §2.3), which is why the script creates the webhook and stores the token. The secret is created empty first, so the service can read it from the first event on.

**Terminal**
```bash
gcloud secrets create ingest-aircall-subs-signing --project=p4a-cma-prod --replication-policy=user-managed --locations=europe-west4
```
Expected: `Created secret [ingest-aircall-subs-signing].` (on a rerun: `already exists`, which is fine).

**Terminal** (the accessor grants; always with `--front`, without which `deploy.sh` refuses)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-aircall-subs-token --secret ingest-aircall-subs-signing
```
Expected: `accessor on ingest-aircall-subs-token`, `accessor on ingest-aircall-subs-signing`, `image … exists (sha256:…); no build` when B9's image was deployed already (else the build), a new revision, `health: {"ok":true,"version":"<short sha>"}` through the host, and `webhook address per connection: https://ingest.pulse4all.app/<adapter>/<connection key>`.

**Terminal** (`<key>` from 8.3)
```bash
node docs/ingest/aircall-webhook.mjs --project p4a-cma-prod --url "https://ingest.pulse4all.app/aircall/<key>" --api-secret ingest-aircall-subs-token --token-secret ingest-aircall-subs-signing --account Pulse4all
```
Expected: `webhook <webhook id>` and `events  call.created, call.answered, call.ended, call.tagged, call.untagged, call.archived`, then on stderr `-- token stored as a new version of ingest-aircall-subs-signing (not shown). Next: the connection setting webhook_id = <webhook id> …`. The token is never printed. Keep the webhook id for the next step.

The script refuses, and creates nothing, when:
- `--account` is not the name the key answers for: `refused: the API key in ingest-aircall-subs-token belongs to the Aircall company "<name>", not "Pulse4all"` (check 8.2 and 8.3);
- `ingest-aircall-subs-signing` does not exist yet: `refused: the secret … does not exist yet` (the first block of this step);
- a webhook for this URL exists already: it prints that webhook (`<id>  active true  events …  <url>`) and `refused: a webhook for this URL exists already`, so a second run never makes a second webhook (both would deliver every event). To start again on purpose: `--delete <id>`, then run it again. `--list` shows every webhook of the company (ids, active, events, URLs; never a token).

If it prints `the webhook <id> exists, but its token could not be stored`, run it with `--delete <id>` and then again.

**Browser:** `https://workspace.pulse4all.app/configuration/sources` → **Aircall Subscriptions** → **Settings** → Add setting: key `webhook_id`, value the webhook id from the script → Save settings.

Expected: the setting listed after a reload. The nightly reconcile (03:30) checks this webhook: its `reconcile` run for stream `telephony_call` fails with `webhook_id_not_set` without the setting, `webhook_missing` when Aircall has no webhook with that id, `webhook_token_mismatch` when its token is not the one in `ingest-aircall-subs-signing`, and `webhook_reactivated` when Aircall had disabled it after failed deliveries and the job switched it on again (look at why the deliveries failed). The same page takes `aircall_max_per_minute` (default 60, the adapter's own limit on Aircall's API, shared with nothing else of the CMA): lower it if the other integrations on Pulse4all's Aircall account meet Aircall's limit of 120 per minute.

The fallback in **Studio (cma-prod-pg)** after the context block (keeps the settings already there):
```sql
select cma.set_connection_settings('<aircall conn>',
  coalesce((select settings from cma.integration_connection where id = '<aircall conn>'), '{}'::jsonb) || '{"webhook_id": "<webhook id>"}'::jsonb);
reset role;
```
Expected: an empty result.

## 8.5 The first events

**Browser / phone:** from the Aircall app, call your own mobile on a Pulse4all line, answer, talk ten seconds, hang up; tag the call with any tag. Your own number is staff data; it is stored only as a keyed hash.

**Terminal**
```bash
gcloud run services logs read cma-ingest --project=p4a-cma-prod --region=europe-west4 --limit=30 | grep -E "webhook|authentication" | tail -10
```
Expected: `webhook` lines for the Aircall route with `new` above 0; no `authentication failed` (that means the token in `ingest-aircall-subs-signing` is not this webhook's: the script's run did not store it, or a second webhook exists).

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select object_type, kind, status, error, count(*) from cma.ingest_event
where connection_id = '<aircall conn>' and recorded_at > now() - interval '1 hour' group by 1, 2, 3, 4 order by 1, 2;
select source_id, direction, status, started_at, answered_at, ended_at, talk_seconds, user_ref, number_ref,
       counterpart_hash is not null as hashed
from cma.telephony_call where connection_id = '<aircall conn>' order by started_at desc limit 3;
select call_source_id, tag_ref, tagged_at, untagged_at from cma.telephony_call_tag
where connection_id = '<aircall conn>' order by tagged_at desc limit 3;
reset role;
```
Expected: events `processed`; one call `outbound` with its times, about ten seconds of talk, your Aircall user id in `user_ref`, the line in `number_ref`, `hashed` true; one tag row with `untagged_at` empty. `failed` with `pepper_unavailable` means the deploy in 8.4 ran without `--tenant`.

## 8.6 Lines and tags

The adapter reads Aircall's lines and tags with the first event of the connection (its line catalog is empty) and then from the sweep at most hourly (`VENDOR_SETUP.md` §2.4; `docs/ingest/README.md`, section Aircall). Calls count only on counted lines, for the line's market; a line's market is also the default region of the call hash for numbers in national format. Pulse4all's account has 54 lines on 13 October 2026, each to be set by hand: there is no rule for lines yet.

**Browser:** Configuration → Sources → Aircall Subscriptions → **Lines**: per line choose its market and switch **Counted** off for internal and test lines, and for every line of another business line (on Pulse4all's account: the Invest lines). **Tags**: every tag counts until switched off; switch off tags that are not about the customer conversation, if any.

**Before the backfill (8.8), mark every other business line's line not counted** (addition 0008f, `db/54_uncounted_lines.sql`; Decision log, 13 October 2026). A connection stores calls on its counted lines only: a call on a line that does not count is not stored, and switching a line off removes the calls already stored on it, with their tags and links (the CRM calls stay), after a confirmation. A line still counted when the backfill runs fills this tenant with that business line's calls until it is switched off. Switching a line off by mistake is undone by switching it back on, but its earlier calls do not come back with a later backfill: the backfill does not take a call it listed before as new (README, Open decisions). So check the list before 8.8. A line added later in Aircall arrives counted: switch it off as soon as it appears if it is another business line's.

Expected: each change saved without a message and still there after a reload; switching **Counted** off asks first (`Stop counting this line`) and saves on confirmation. Intake (Reports → Intake) no longer shows `No telephony connected` from the first call or line on (the CMA counts telephony as connected once an active telephony connection holds a line or a call).

The fallback in **Studio (cma-prod-pg)** after the context block, one line per statement (a line not yet read is added with its id as name; `false` as the last value switches it off and removes its stored calls):
```sql
select number_ref, name, market, is_counted from cma.telephony_number where connection_id = '<aircall conn>' order by name;
select cma.set_telephony_number('<aircall conn>', '<number_ref>', '<market code>', true);
reset role;
```
Expected: the lines, then an empty result per statement.

The check before 8.8 in **Studio (cma-prod-pg)**: the lines not counted, and no stored call on any of them.
```sql
set role cma_owner;
select n.number_ref, n.name, (select count(*) from cma.telephony_call t where t.tenant_id = n.tenant_id and t.connection_id = n.connection_id and t.number_ref = n.number_ref) as stored_calls
from cma.telephony_number n where n.connection_id = '<aircall conn>' and not n.is_counted order by n.name;
reset role;
```
Expected: one row per line that does not count (the other business line's, internal and test lines), each with `stored_calls` 0.

## 8.7 People: each agent's Aircall user id

**Terminal** (the Aircall key and the HubSpot token read with your own login and never printed; after 7.6, which put the HubSpot owner ids on the persons)
```bash
node docs/ingest/aircall-users.mjs --project p4a-cma-prod --api-secret ingest-aircall-subs-token --via-owners ingest-hubspot-subs-token
```
Expected: per Aircall user whose email is a HubSpot owner's email, one line `select cma.set_user_external_id(x.user_id, 'aircall_user', '<Aircall user id>') from cma.app_user_external_id x where x.system = 'hubspot_owner' and x.external_id = '<owner id>';` (no email in the output), then on stderr `-- <n> Aircall user(s) matched to a HubSpot owner, of <m>` and `-- not matched (link by hand on Team → People → Linked accounts): <ids>`. Paste the lines in **Studio (cma-prod-pg)** after the context block, then `reset role;`. Expected: one row per statement; a statement whose owner id is on no person returns no row and changes nothing. `--also-domain newcogroup.com=pulse4all.com` also matches an address on the other domain, as in 7.6. Without `--via-owners` the script prints one statement per user by email instead.

Or by hand, one person at a time: **Browser:** Aircall Dashboard → Users → the user: the id is the number in the page's address (`VENDOR_SETUP.md` §2.5; not walked through). Then `https://workspace.pulse4all.app/team/people` → the person → **Linked accounts** → `User id in Aircall Subscriptions` → the id → Save.

Expected: the People list's **Linked** column shows `2 of 2` for a person with their HubSpot owner id and their Aircall user id. An id already linked to someone else is refused with `This id is already linked to someone else`; nothing changes until it is unlinked there. A manager links the agents they may edit; an admin links everyone; nobody links their own ids on this page.

**Browser:** Reports → **Data quality**. Expected: `Telephony users without a person` at 0 after the calls of every linked agent; a count above 0 lists Aircall users who called without a CMA person (a new agent, or an id typed wrong), with the link to People.

## 8.8 Backfill from 1 October

**Terminal** (`<aircall conn>` from 8.3)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<aircall conn>,--object,telephony_call,--from,2026-10-01
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` It lists the calls a day at a time, 50 per request, at `aircall_max_per_minute` (default 60) and takes each call from the listing (no second read), so two weeks of calls take minutes. A failed execution is run again with the same arguments: it continues at the last finished day. It fails at once with `account_mismatch` when the connection's account id is not the key's company name (8.3).

The sweep links calls of the last two hours only (`link_calls(now() − 2 h)`), so the backfilled calls are linked once, by hand:

**Studio (cma-prod-pg)** after the context block
```sql
select cma.link_calls('2026-10-01 00:00 Europe/Amsterdam'::timestamptz);
reset role;
```
Expected: the number of links made.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select count(*), min(started_at), max(started_at), count(*) filter (where user_ref is null) as without_user
from cma.telephony_call where connection_id = '<aircall conn>';
select count(*) from cma.call_link l join cma.telephony_call t on t.tenant_id = l.tenant_id and t.id = l.telephony_call_id
where t.connection_id = '<aircall conn>' and l.unlinked_at is null;
select job, stream, status, counts, error, started_at, finished_at from cma.sync_run
where connection_id = '<aircall conn>' order by started_at desc limit 5;
reset role;
```
Expected: calls from 1 October onward; links for most calls agents logged in HubSpot; a `backfill` row `succeeded` for stream `telephony_call`. Few links next to many calls means the Aircall–HubSpot integration does not log every call (data prerequisite) or the HubSpot calls carry no number (the `counterpart_hash` on `cma.crm_call` is empty).

**Note: the start moved back to 1 September 2026 (prod, 25 October 2026, Pulse4all Subscriptions).** So the courtesy figures can read the Aircall calls from September (the legacy call import of addition 0008zg covers what came before, `docs/import/legacy-calls.md`), the same three steps ran again with `2026-09-01`: the HubSpot calls, the Aircall calls, then the links by hand. The outcome is in CHANGELOG.md (25 October 2026).

**Terminal** (`<hubspot conn>` the HubSpot connection, `<aircall conn>` from 8.3)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<hubspot conn>,--object,crm_call,--from,2026-09-01
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<aircall conn>,--object,telephony_call,--from,2026-09-01
```

**Studio (cma-prod-pg)** after the context block
```sql
select cma.link_calls('2026-09-01 00:00 Europe/Amsterdam'::timestamptz);
reset role;
```
Expected: each execution `has successfully completed`, then the number of links made.

## 8.9 Day one

- **The end-to-end check** of Phase 7 step 7 on the first real new deal: the Aircall call, its HubSpot call engagement, the `call_link` within two hours, the deal in `speed_to_lead_rows`. Compare the engagement's `occurred_at` with the Aircall call's `started_at` for the same call: equal within seconds means HubSpot's time is the start; minutes apart means the effective start comes from the link (DESIGN §4.4 does that already).
- **Browser:** Reports → Intake: the calls column per day and market; Reports → Data quality: `Telephony calls without a logged call` after 24 hours.
- **The first reconcile** (03:30): `select job, stream, status, error, counts from cma.sync_run where connection_id = '<aircall conn>' order by started_at desc limit 3;` as `cma_owner` in Studio. Expected: `reconcile`, `telephony_call`, `succeeded` with the calls of the last 26 hours fetched; an `error` is one of the webhook codes of 8.4 or `account_mismatch`.
- **Records:** the outputs of 8.2 to 8.8 into `records/intake-prod-<date>/`, with the HubSpot ones.

---

# Phase 9. Shopify in prod

Written on 13 October 2026 from `VENDOR_SETUP.md` §3 and §4 and step 6 of Phase 7; brought in line with the Shopify adapter (brief B10) the same day, and with B10.1 after it: the CMA writes nothing back to HubSpot for Shopify and keeps each customer's matched contact in its own database (addition 0008h; README Decision log, 13 October 2026). Walked through for the NL store on 14 October 2026 (`records/intake-prod-2026-10-14`); 9.2, 9.3 and 9.6 to 9.9 were corrected the same day where the walk-through differed (the Dev Dashboard's click paths had followed Shopify's documentation as of 13 October). The other 13 stores followed the same day, all at once (9.6, Several stores at once; same record), and Juo's renewal source names were corrected then (9.6). Per store: one connection, one store row with its renewal settings, one set of subscriptions, one backfill, two read-only checks. What each step relies on is in `docs/ingest/README.md`, section Shopify.

**The gate.** Briefs B10 and B10.1 bring `ingest/src/adapters/shopify`, `docs/ingest/shopify-subscribe.mjs` and the backfill objects `commerce_customer` and `commerce_order`, and need additions 0008g (`db/56_commerce_phone_hash.sql`) and 0008h (`db/58_commerce_contact_link.sql`) in the database first: the adapter sends the phone hash, which the 0007b functions would drop, and keeps each customer's contact link with the function of 0008h. Until B10.1 is merged, 0008g and 0008h have run in prod (their morning runbooks) and the service and jobs are deployed from it, run 9.1 to 9.3 only (Shopify-side setup and the secret) and stop there. The outbox worker job `ingest-outbox` of B10 stays deployed but has no schedule: nothing enqueues a write-back since 0008h.

**Terminal** (in `~/cma`, on a current `main`)
```bash
git switch -q main && git pull -q --ff-only && ls ingest/src/adapters docs/ingest/shopify-subscribe.mjs ingest/jobs
```
Expected after B10.1: `aircall automation hubspot shopify`, the script path, and `outbox.mjs` among the jobs (generic and unscheduled).

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select version from cma.schema_migration where version in ('0008f', '0008g', '0008h') order by 1;
reset role;
```
Expected: `0008f`, `0008g` and `0008h`.

**Data prerequisites:**
- Every Pulse4all store installed (9.3) and subscribed (9.7). A store left out is missing from first orders and lead to order without any error.
- Email and Phone: a custom-distribution app gets every customer field automatically (9.2; README Decision log, 14 October 2026), so the email match and the phone hash need no request. Shopify still withholds the order's own phone (9.7), so an order's hash is its customer's phone's; an order whose phone sits only in the shipping address carries no hash, because the adapter never reads addresses (about a third of the NL store's orders on 14 October 2026; README Open decisions, Indirect sales). Nothing fails either way.
- The HubSpot connection's contact ref fields for `shopify` (7.3: Contact-Shopify ID-1 and ID-2) name the properties in which the HubSpot–Shopify app writes the Shopify customer id; if the app writes it elsewhere, point the refs there. Without them the match has no fallback for a customer without an email, and Reports → Data quality and lead to order find no customer of a contact: on 14 October 2026 the NL store's 1,874 customers all counted as without a contact and lead to order found no order (9.9), because the app does not fill them yet.
- The renewal source names or app ids of each store's subscription app (9.6), or every renewal counts as a repeat order.
- Nothing on the HubSpot side is the CMA's: the HubSpot–Shopify app writes the Shopify contact properties of `VENDOR_SETUP.md` §1.1 and creates a Self Serve deal per new order, and the CMA writes none of them (one writer per property).

## 9.1 The organisation check

**Browser:** Shopify admin of any Pulse4all store → Settings → Apps → Develop apps → **Build apps in Dev Dashboard** → **Stores** (`VENDOR_SETUP.md` §3.1).

Expected: the list of the organisation's stores. Every Pulse4all store in it → one app (9.2 once). A store in another organisation → one app per organisation, each with its own client secret: repeat 9.2 and 9.3 per organisation with the secret name `ingest-shopify-<organisation>-signing` instead of `ingest-shopify-app-signing`. Write the store handles down (the part before `.myshopify.com`).

## 9.2 The app and its version

Walked through on 14 October 2026; `VENDOR_SETUP.md` §3.2 still holds the earlier, documentation-based path.

**Browser:** Dev Dashboard → Apps → Create app → **Create app manually** → name **CMA ingest** → Versions → Create a version:
- Scopes, one comma-separated line: `read_customers,read_orders` (not the `customer_read_*` scopes). `read_all_orders` was not offered: Shopify serves the last 60 days of orders, and first versus repeat comes from the customer's lifetime order count (README Open decisions).
- Embedded in Shopify admin: off. The form still needs an app URL: type the placeholder `https://example.com` (the CMA has no app page).
- No extensions, no webhooks in the version (the CMA subscribes per store in 9.7).
- There is no API access requests step and no distribution picker: a custom-distribution app gets every customer field (name, email, phone, address, device data) and the store owner's staff data automatically (README Decision log, 14 October 2026). Minimisation rests on the adapter, which reads email and phone only, in memory, and stores the keyed phone hash and nothing personal, and on guarding the client secret (9.3).
- Release the version.

Expected: version 1 released with `read_customers` and `read_orders`.

## 9.3 Install per store and the client secret

**Browser:** the app → Home → **Install app** → each Pulse4all store from 9.1, one by one. Then Settings → Credentials: note the **Client ID** (not a secret; it goes into each store connection's settings) and copy the **Client secret**.

**Terminal** (on its own line)
```bash
put_secret p4a-cma-prod ingest-shopify-app-signing
```
Expected: `stored ingest-shopify-app-signing (version added)`. Every store connection of this app names this one secret: Shopify signs each store's webhooks with the app's client secret.

The secret may also be created in the console instead (Security → Secret Manager → Create secret, name `ingest-shopify-app-signing`, replication user-managed in `europe-west4` as `put_secret` does, the client secret as its value). Either way `deploy.sh` below grants the service's accessor on it.

Rotation (README Decision log, 13 October 2026, sixth Gemini audit FIND-02): the client secret is rotated in the Dev Dashboard (the app → Settings → Credentials), then the new value is added as a new version of `ingest-shopify-app-signing` with the `put_secret` line above; no Secret Manager rotation schedule (the service reads the latest version within five minutes, and Shopify retries a delivery refused meanwhile).

**Terminal** (after B10 is deployed; always with `--front`)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-shopify-app-signing
```
Expected: `accessor on ingest-shopify-app-signing`, a new revision, `health: {"ok":true,…}`.

**Terminal** (the jobs on the same image)
```bash
bash docs/ingest/deploy.sh prod --jobs
```
Expected: the four jobs of 7.2 plus `ingest-outbox`, and `schedule ingest-outbox: none (the job runs only when executed)`, or `schedule ingest-outbox: paused (nothing to deliver since 0008h)` where an earlier deploy had scheduled it; `no build`. The service deploy above also sets `INGEST_SHOPIFY_READBACK_BUDGET_MS=1500` (the Shopify route answers within 1.5 seconds of read-back and leaves the rest to the sweep; Shopify waits five seconds in all).

## 9.4 Removed: Make switched off for the nine properties

Removed on 13 October 2026 (B10.1; README Decision log, 13 October 2026). The CMA writes nothing back to HubSpot for Shopify, so it takes no contact property over from Make: the HubSpot–Shopify app writes the Shopify contact fields and creates a Self Serve deal per new order (Martin, 13 October 2026), and every property has one writer. Which of Make and the app writes a property is outside the CMA. The number stays so the references to 9.5 to 9.9 hold.

## 9.5 Removed: the write-back fields

Removed on 13 October 2026 with 9.4: no `cma.writeback_field` rows in any step. The CMA keeps each customer's matched contact in its own database (`cma.commerce_customer.crm_contact_source_id`, 0008h) and enqueues no outbox action; the outbox (0007c) and the job `ingest-outbox` stay, generic and unscheduled. The renewal lists are set per store in 9.6.

A read-only check that nothing was configured before this change:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select connection_id, field, slot, target_property, mode, enabled from cma.writeback_field order by 1, 2, 3;
reset role;
```
Expected: no rows. A row means the earlier 9.5 ran: harmless (nothing enqueues), but disable each row so Configuration → Sources does not list a write-back that does not happen, in Studio after the context block: `select cma.set_writeback_field('<hubspot conn>', '<field>', '<target_property>', '<mode>', false, <slot>::smallint);` per row, then `reset role;`.

## 9.6 Per store: the connection, its settings and the store

Repeat 9.6 to 9.8 per store, or for several stores at once (the end of 9.6). **Do the three in one sitting**: the store row makes Intake count the shop as connected (the `No shop connected` text disappears), so a store row without subscriptions and backfill shows zero orders as if the shop sold nothing. The store row, its settings and its renewal settings come first, so the first order read is already classified.

The Studio blocks of 9.6 and 9.9 that call a function carry the context block's second part themselves (each Run is a fresh session; `<tenant_id>` and `<user_id>` from its first part).

**Studio (cma-prod-pg)** in one Run (`<handle>` from 9.1)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select * from cma.upsert_connection('shopify', 'Shopify <store name>', '<handle>.myshopify.com',
                                    'ingest-shopify-app-signing', null);
reset role;
```
Expected: one row of three values, then one row with `connection_id` (`<shop conn>`) and `key`.

**Studio (cma-prod-pg)** in one Run
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select cma.set_connection_kind('<shop conn>', 'commerce');
select cma.set_connection_settings('<shop conn>', '{"client_id":"<client id from 9.3>","api_version":"2026-10","shop_handle":"<handle>","crm_connection_id":"<hubspot conn>"}'::jsonb);
reset role;
```
Expected: one row of three values, then two empty results. `crm_connection_id` names the HubSpot connection whose contacts the store's customers are matched to; the match stays in the CMA (nothing is written to HubSpot). The settings can also be typed on the Sources page (Settings → Add setting, one key per row → Save settings); the page refuses a key that names a secret.

**Browser:** Configuration → Sources → Shopify <store name> → **Store** → **Add store**: the handle, the name, the store's market, its currency (three capital letters) and its time zone (for example `Europe/Amsterdam`) → Save.

Expected: the store listed with its market. The fallback in Studio, in one Run below the context block's second part: `select cma.upsert_commerce_store('<shop conn>', '<handle>', '<store name>', '<market>', '<currency>', '<time zone>');` (answers the store's id). A handle another store holds is refused (`Another store already has this handle`).

**The store's renewal settings.** Which of the store's orders are renewals is named by the subscription app's sales channel (`source_name`) or app id (`app_ref`). Look them up before the backfill (read-only; no customer data):

**Terminal** (in `~/cma`)
```bash
node docs/ingest/shopify-subscribe.mjs --project p4a-cma-prod --shop <handle>.myshopify.com --client-id <client id from 9.3> --secret-name ingest-shopify-app-signing --source-names --days 60
```
Expected: a header `orders	source name	app id	app name`, then one line per sales channel and app with its order count, the most frequent first; Shopify's own checkout is `web`, the point of sale `pos`. Juo shows two lines with its app id, both renewals (README Decision log, 14 October 2026): the line whose source name is the app id, `9548333057` (in the NL store `876	9548333057	9548333057	Juo Subscriptions`), Juo's draft-order renewals paid through Mollie; and the line `…	subscription_contract_checkout_one	9548333057	…`, Juo's renewals paid through Shopify (card or PayPal billing attempts). New Juo subscriptions come in as `web`. **Name the sources, not the app id**: an app id in `commerce.renewal_app_ids` makes every order of that app a renewal, whatever its source name. Write the lines into the records.

**Studio (cma-prod-pg)** in one Run. The lists are the tenant's, comma-separated (empty entries are ignored), and hold every store's values: first read what is there, then set the source names with this store's renewal sources added. Leave `commerce.renewal_app_ids` as it is (Pulse4all keeps it empty: Juo's two source names name its renewals)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select key, value, is_default from cma.tenant_settings() where key in ('commerce.renewal_source_names', 'commerce.renewal_app_ids');
select cma.set_tenant_setting('commerce.renewal_source_names', '<the values already there>,<this store''s renewal source names>');
reset role;
```
Expected: one row of three values, the two rows as they were, then one row with the new value and `is_default` false. Since 14 October 2026, for every Pulse4all store: `commerce.renewal_source_names` = `9548333057,subscription_contract_checkout_one`, `commerce.renewal_app_ids` empty (the NL pilot had set `9548333057` alone; corrected the same day). A store whose lines show only these two Juo sources adds nothing. A change reclassifies the tenant's orders in the same transaction (0007b), so a second store's value never undoes the first's.

**Several stores at once** (the other 13 stores, 14 October 2026). The same steps in two runs: one Studio Run for every store's connection, settings and store row, then one Cloud Shell script for the subscriptions (9.7) and backfills (9.8). Look up each store's source names first, as above; the renewal lists are the tenant's, so they are set once.

**Studio (cma-prod-pg)** in one Run (the temporary table lives only in this Run; one `values` row per store)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
create temp table new_store as
select v.handle, v.name, v.market, v.currency, v.time_zone, c.connection_id, c.key
from (values ('<handle>', '<store name>', '<market>', '<currency>', '<time zone>'),
             ('<handle>', '<store name>', '<market>', '<currency>', '<time zone>')) v(handle, name, market, currency, time_zone)
cross join lateral cma.upsert_connection('shopify', 'Shopify ' || v.name, v.handle || '.myshopify.com',
                                         'ingest-shopify-app-signing', null) c;
select cma.set_connection_kind(connection_id, 'commerce') from new_store;
select cma.set_connection_settings(connection_id, jsonb_build_object('client_id', '<client id from 9.3>',
         'api_version', '2026-10', 'shop_handle', handle, 'crm_connection_id', '<hubspot conn>')) from new_store;
select cma.upsert_commerce_store(connection_id, handle, name, market, currency, time_zone) from new_store;
select n.handle, n.market,
       c.kind = 'commerce' and c.settings->>'shop_handle' = n.handle and c.store_handle = n.handle as ok,
       concat_ws(' ', n.handle, n.connection_id, n.key) as line,
       c::text as read_back
from new_store n
left join cma.sources() c on c.connection_id = n.connection_id and c.key = n.key
order by n.handle;
reset role;
```
Expected: one row of three values; one empty result per store from `set_connection_kind` and from `set_connection_settings`, then the stores' ids; then one row per store with `ok` true, `line` (the handle, `<shop conn>` and `<key>`) and `read_back`, the connection as the Sources page reads it, matched on its id and key (`c::text`: id and key first, `commerce`, the settings, the handle last). An empty `ok` means no connection matched that id and key. A rerun is safe: the same ids and keys come back. The table keeps `c.connection_id` and `c.key`, not the row `c`, which a table cannot hold (`column "c" has pseudo-type record`).

**Terminal** (in `~/cma`): paste the `line` column, one store per line, then Ctrl-D
```bash
cat > ~/shopify-stores.txt
```
Expected: no output.

**Terminal** (in `~/cma`; the client id of 9.3 in place of its placeholder before pasting)
```bash
cat > ~/shopify-rollout.sh <<'EOF'
# One line per store in ~/shopify-stores.txt: <handle> <shop conn> <key>
client_id='<client id from 9.3>'
cd ~/cma || exit 1
while read -r handle conn key <&3; do
  [ -n "$key" ] || continue
  echo "== $handle $(date -u +%T)"
  node docs/ingest/shopify-subscribe.mjs --project p4a-cma-prod --shop "$handle.myshopify.com" --client-id "$client_id" --secret-name ingest-shopify-app-signing --url "https://ingest.pulse4all.app/shopify/$key"
  for object in commerce_customer commerce_order; do
    gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,"$conn",--object,"$object",--from,2026-10-01
  done
done 3< ~/shopify-stores.txt
echo "== done $(date -u +%T)"
EOF
nohup bash ~/shopify-rollout.sh > ~/shopify-rollout.log 2>&1 &
tail -f ~/shopify-rollout.log
```
Expected: after `nohup: ignoring input`, per store `== <handle>`, the seven subscriptions of 9.7 (or listed as existing on a rerun) and two `has successfully completed` lines of 9.8, customers first; `== done` at the end (Ctrl-C stops `tail` only). The stores run one after the other; keep the Cloud Shell tab open until `== done`. If the shell drops, the backfill that was running keeps running server-side (the job's task timeout is 86400 s), but the script stops: run it again with the stores not yet done in `~/shopify-stores.txt`. Then 9.7's and 9.8's Studio checks per store (the bridge check covers every store in one query) and 9.9.

## 9.7 Per store: the subscriptions and the first events

**Terminal** (`<key>` of this store's connection)
```bash
node docs/ingest/shopify-subscribe.mjs --project p4a-cma-prod --shop <handle>.myshopify.com --client-id <client id from 9.3> --secret-name ingest-shopify-app-signing --url "https://ingest.pulse4all.app/shopify/<key>"
```
Expected (`VENDOR_SETUP.md` §3.4): seven subscriptions created (`CUSTOMERS_CREATE`, `CUSTOMERS_UPDATE`, `CUSTOMERS_DELETE`, `ORDERS_CREATE`, `ORDERS_UPDATED`, `ORDERS_CANCELLED`, `ORDERS_DELETE`) or listed as existing on a rerun. The nightly reconcile recreates a subscription Shopify removed after failed deliveries.

The first real order or customer change of the store arrives within a minute; a store with few orders may take hours. No test order in a live store: it would be a real order in Shopify's books.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select object_type, kind, status, error, count(*) from cma.ingest_event
where connection_id = '<shop conn>' and recorded_at > now() - interval '1 day' group by 1, 2, 3, 4 order by 1, 2;
select count(*) as customers, count(crm_contact_source_id) as with_contact, max(matched_at) as last_match
from cma.commerce_customer where connection_id = '<shop conn>';
reset role;
```
Expected: events `processed`; `with_contact` grows as customers match exactly one HubSpot contact (the link is the CMA's own; nothing is written to HubSpot). A `401` in the service log for the Shopify route means the secret is not this app's client secret (or the store belongs to another organisation's app). Events `failed` with `throttled` or `paced` are read by the sweep within minutes (a burst of renewals is answered at once and read by the sweep within Shopify's cost limit); `crm_paced` or another `crm_` code means the HubSpot lookup was paced or failed and the sweep tries again (`crm_<call>_<status>[_<category>]` names the call, `batch_read`, `search_email` or `search_ref`, and HubSpot's error category; `crm_property_read_…` the check that a ref property exists in the portal, `docs/ingest/README.md`, The match; events parked after the attempts are sent back with `cma.ingest_event_requeue`, `docs/OPERATIONS.md` 10); `store_not_configured` means the store row of 9.6 is missing; `client_id_not_set` the setting; `token_http_400` a client id or secret of another app, or a store outside the app's organisation.

The app's error rate in the Dev Dashboard (about 51% for the NL store on 14 October 2026) is cosmetic: Shopify withholds the order's own phone and answers `CmaOrders` with a partial `ACCESS_DENIED`, which the adapter reads as an empty field; the orders are complete and their hash comes from the customer's phone (README Decision log, 14 October 2026). Events `failed` with `graphql_error` would be something else.

## 9.8 Per store: backfill from 1 October

**Terminal** (customers first, then orders)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<shop conn>,--object,commerce_customer,--from,2026-10-01
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<shop conn>,--object,commerce_order,--from,2026-10-01
```
Expected: two `has successfully completed` lines. A failed execution is run again with the same arguments.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select count(*), min(source_created_at), max(source_created_at) from cma.commerce_customer where connection_id = '<shop conn>';
select order_kind, count(*), min(source_created_at), max(source_created_at) from cma.commerce_order
where connection_id = '<shop conn>' group by 1 order by 1;
select source_name, app_ref, count(*) from cma.commerce_order where connection_id = '<shop conn>' group by 1, 2 order by 3 desc;
select job, stream, status, counts, error, started_at, finished_at from cma.sync_run
where connection_id = '<shop conn>' order by started_at desc limit 5;
reset role;
```
Expected: customers and orders since 1 October; `order_kind` mostly `first` and `repeat` (`renewal` stays 0 until the lists are set); the source names and app ids with their counts (no customer data); two `backfill` rows `succeeded`.

The source names and app ids should match what 9.6 found: the subscription app's line with many orders and `renewal` filled. A `source_name` or `app_ref` with many orders that the lists do not name is a renewal channel 9.6 missed: add it as in 9.6 (the settings change reclassifies the orders).

**The orders per kind per day (read-only, per store)**

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select (o.source_created_at at time zone s.time_zone)::date as day, o.order_kind, count(*) as orders
from cma.commerce_order o
join cma.commerce_store s on s.tenant_id = o.tenant_id and s.connection_id = o.connection_id
where o.connection_id = '<shop conn>' and not o.is_test and o.source_deleted_at is null
  and o.source_created_at >= now() - interval '14 days'
group by 1, 2 order by 1, 2;
reset role;
```
Expected: per day `first` and `repeat` orders spread over the days, and `renewal` orders clustered on the subscription app's billing days (many on a few days, few or none on the others); `unknown` only for orders without a customer (guest checkout) and for a new order whose count Shopify's search did not hold yet (it turns `first` or `repeat` at its next read, at the latest after the nightly reconcile). Renewals spread like web orders, or none at all, mean the renewal settings do not name the subscription app: back to 9.6. Write the result into the records.

**The bridge check (read-only, per store):** the share of the store's customers whose HubSpot contact the CMA holds, read from the local link (0008h): a customer is bridged when its last read found exactly one contact, by email, by a contact the CMA holds with the customer id among its refs, or by the Contact-Shopify ID properties.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select s.handle, count(*) as customers,
       count(cu.crm_contact_source_id) as with_contact,
       round(100.0 * count(cu.crm_contact_source_id) / nullif(count(*), 0), 1) as with_contact_pct,
       min(cu.matched_at) as first_match, max(cu.matched_at) as last_match
from cma.commerce_customer cu
join cma.commerce_store s on s.tenant_id = cu.tenant_id and s.connection_id = cu.connection_id
where cu.source_deleted_at is null
group by s.handle order by s.handle;
select count(*) as outbox_actions from cma.outbox_action;
reset role;
```
Expected: one row per store with `customers` the store's customers since the backfill's start and `with_contact` at most that, filled by the backfill's own reads (one HubSpot search per customer not yet linked, one per 400 ms: about seven minutes per thousand customers); `outbox_actions` 0. The share is the customers whose email found exactly one HubSpot contact; a share far below what you expect from how many buyers have a HubSpot contact means the email match is not happening (`crm_connection_id` missing in 9.6, or `crm_` codes in 9.7). Customers with no contact or with several are counted in the service's `processed` log lines (`match_none`, `match_several`, no ids), not stored. NL store, 14 October 2026: 1,830 of 1,874 customers linked, `outbox_actions` 0. Write both results into the records.

This bridge check is the only place the link shows today: Reports → Data quality (`Shop customers without a contact`) and lead to order (9.9) read the contacts' Contact-Shopify ID-1/2 instead (README Open decisions), so on the same day they showed 1,874 customers without a contact and 0 matched orders. They stay there until the HubSpot–Shopify app fills those properties.

**Browser:** Reports → Intake (and Dashboard, the intake row): the `No shop connected` text is gone; first orders appear per day for the store's market.

## 9.9 Day one

- **Lead to order**: **Studio (cma-prod-pg)** in one Run:
  ```sql
  set role cma_app;
  select set_config('app.tenant_id', '<tenant_id>', false),
         set_config('app.user_id', '<user_id>', false),
         set_config('app.actor_label', 'studio:martin', false);
  select * from cma.lead_to_order_rows(current_date - 7, current_date) limit 20;
  reset role;
  ```
  Expected: one row of three values, then deals followed by a first order of the same contact within the window. It joins deals to orders through the contacts' Contact-Shopify ID-1/2, not the link of 0008h, so it finds no order until the HubSpot–Shopify app fills those properties (NL store, 14 October 2026: 189 deals, none with an order).
- **Browser:** Reports → Data quality: `Shop customers without a contact` and the ambiguous count. These still read the contacts' Contact-Shopify ID-1/2 refs, not the link of 0008h (README Open decisions): until the HubSpot–Shopify app fills those properties every customer counts as without a contact (NL store, 14 October 2026: 1,874, while the bridge check of 9.8 had 1,830 linked). Once the app fills them, customers without a deal still count as unmatched (the CMA holds a contact only while a record points to it), so a high number is expected; a number that does not fall as deals come in means the app is not filling the ID properties or 7.3's ref fields are not set.
- **One real match, by hand:** Shopify admin → Customers → a customer with a recent order → the customer id (the number at the end of the address); live portal → the contact with that customer's email → its record id (in the address bar). In Studio, `set role cma_owner; select crm_contact_source_id, matched_at from cma.commerce_customer where connection_id = '<shop conn>' and source_id = '<customer id>'; reset role;`. Expected: the contact's record id. Ids only: nothing else of the customer goes into the records.
- **Records:** the outputs of 9.2 to 9.8 per store (the source names of 9.6, the orders per kind and the bridge check of 9.8), the check of 9.5 and the renewal values into `records/intake-prod-<date>/`.

---

# Phase 10. The email poll in prod (brief B17b)

The CRM's email engagements and the inbox conversations of the live portal into the tables of addition 0008m (run in prod on 15 October 2026, `records/0008m-prod-2026-10-15`), metadata only (`docs/ingest/README.md`, section Email). Written to run after dev passed `docs/b17b-email-ingest/MORNING_RUNBOOK.md` steps 1 to 8; Yordi agreed to the email metadata, the scopes `sales-email-read` and `conversations.read` and the held contacts on 15 October 2026 (README Decision log), so there is no other gate. The same steps as in dev, against prod. Run in prod on 16 October 2026 (`records/b17b-prod-2026-10-16`, written from Martin's report; dev in `records/b17b-dev-2026-10-16`); 10.7, day one, is not in that record. `<conn>` is the live portal's HubSpot connection (7.3), `<tenant_id>` and `<user_id>` the context block's.

Before you start:
- `main` holds the merge of B17b, and dev runs it (the same image: `deploy.sh` says `no build`).
- `country_dropdown` exists in the live portal (it is HubSpot's own country dropdown there); nothing to create.
- **Tell Kira first:** once the contacts are read again with slot 2 (10.5), 0007d's deal market falls back to more primary contacts' countries, so speed to lead and intake per market shift and show fewer unknown markets (README Open decisions).

## 10.1 The prod app: the two read scopes and the subscription

**Terminal** (in `~/cma`, on `main`)
```bash
node hubspot/render.mjs prod --target-url "https://ingest.pulse4all.app/hubspot/<key>" && cd hubspot/build/prod && hs project upload && cd ~/cma
```
Expected: `rendered prod: hubspot/build/prod`, the upload naming the live portal, build and deploy of **CMA ingest prod** succeeding with both components.

**Browser:** live portal → Development → Projects → CMA ingest prod → the app → Distribution → the Standard install → accept the update; the consent screen adds `sales-email-read` and `conversations.read`, read only.

Expected: the install active with the two scopes on the Auth tab. The token stays; if HubSpot shows a new one, `put_secret p4a-cma-prod ingest-hubspot-subs-token` (on its own line).

**Terminal** (the HTTP status only, as in the dev runbook's step 2d)
```bash
for p in "/crm/v3/objects/emails?limit=1" "/conversations/v3/conversations/inboxes?limit=1"; do gcloud secrets versions access latest --secret=ingest-hubspot-subs-token --project=p4a-cma-prod | sed 's/^/Authorization: Bearer /' | curl -s -o /dev/null -w "%{http_code}  ${p%%\?*}\n" -H @- "https://api.hubapi.com$p"; done
```
Expected: `200  /crm/v3/objects/emails` and `200  /conversations/v3/conversations/inboxes`; a `403` means the update of the install is not accepted yet.

## 10.2 What the live portal holds

**Terminal**
```bash
node docs/ingest/hubspot-email-check.mjs --project p4a-cma-prod --token-secret ingest-hubspot-subs-token --days 30
```
Expected: the four blocks as in dev (runbook step 3a): the eight properties present with the `hs_email_status` options, the candidates for the two settings (the same names as dev's when the property is HubSpot's own; otherwise pick again), the actor prefixes, the live inboxes and channels with their ids. Send me blocks 1 to 3; keep block 4 for 10.4.

## 10.3 The settings, country slot 2, the aliases

**Studio (cma-prod-pg)** after the context block (the current settings merged in, as `app_host` stays; leave out a property 10.2 gave none for)
```sql
select cma.set_connection_settings('<conn>', (select c.settings from cma.integration_connection c where c.id = '<conn>')
  || '{"email_poll": true, "email_thread_property": "<thread property>", "email_origin_property": "<origin property>", "email_automated_origins": "<automated values>"}'::jsonb);
select cma.set_connection_field('<conn>', 'contact', 'country', '', 'country_dropdown', 2::smallint);
select cma.connection_config('<conn>') -> 'settings';
reset role;
```
Expected: two empty results, then the settings with `app_host`, `email_poll: true` and the properties.

The aliases: the option values as one list (runbook step 3c's Terminal command with `--secret=ingest-hubspot-subs-token --project=p4a-cma-prod`), then the read of step 3c on `cma-prod-pg`, then `cma.set_market_alias('<option value>', '<market code>')` (or Configuration → Markets → Aliases in the Workspace) for every value naming a catalog market that has none.

Expected: every option value of a catalog market's country shows its market; the others stay empty.

## 10.4 Inboxes and channels

With block 4 of 10.2: per inbox whether it counts, its market, work type and channel; per channel its tenant channel and whether it counts (runbook step 3d's statements on `cma-prod-pg`). Defaults when nothing is set: a new inbox counts and takes the channel `email`; a new channel counts only when its kind is `email`. Which inboxes count and which market each serves is Arno's and Kira's call; set the ones they named.

Expected: `cma.connection_config('<conn>') -> 'inboxes'` as configured.

## 10.5 The jobs, then the backfill

**Terminal** (on `main`)
```bash
bash docs/ingest/deploy.sh prod --jobs
```
Expected: `image … exists (sha256:…); no build`, six job deploys, `schedule ingest-poll-email: * * * * * (Europe/Amsterdam)` next to the others. Two minutes later the Studio read of runbook step 4 on `cma-prod-pg`: `email_poll` runs `succeeded`, the `email:` cursors.

**Terminal** (contacts first, then emails and threads; `<conn>` the live portal's connection)
```bash
for o in contact crm_email inbox_thread; do gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<conn>,--object,$o; done
```
Expected: three successful executions. `crm_email` and `inbox_thread` start at `cma.email_start_date_of` (`email.start_date` is empty, so `intake.start_date`, 1 October 2026). A failed execution is run again with the same arguments: it continues where it stopped.

## 10.6 Read-only counts

The Studio reads of runbook step 8 on `cma-prod-pg` (counts only), and the fallback check:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select country_source, count(*) from cma.crm_contact group by 1 order by 1;
select t.slug, (select count(*) from cma.data_quality_of(t.id) q where q.check_key = 'contact_country_fallback') as fallback_findings,
       (select count(*) from cma.data_quality_of(t.id) q where q.check_key = 'market_not_in_catalog' and q.object_type = 'contact') as contact_not_in_catalog
from cma.tenant t order by 1;
reset role;
```
Expected: most held contacts with `country_source` 2 (Contact-Country is filled on almost none, README KPIs 11); `fallback_findings` the same count for `pulse4all-subscriptions`, 0 for Invest; `contact_not_in_catalog` the values without an alias (add aliases for those that name a market, 10.3).

## 10.7 Day one

- **Runs:** `select status, error, count(*) from cma.sync_run where job = 'email_poll' and started_at > now() - interval '1 day' group by 1, 2;` (after `set role cma_owner;`, then `reset role;`): about 1,440 `succeeded`; a `failed` with `rate_limited` makes the execution exit 1, so the alert `Cloud Run job failed (any job)` fires (OPERATIONS 9); one now and then needs no action (the next run reads again); a run of `http_403` means a scope.
- **The nightly reconcile** after 03:30: `reconcile` rows with streams `crm_email` and `inbox_thread`, `succeeded`.
- **No content anywhere:** `select count(*) from cma.email_message where raw::text like '%@%';` and the same for `cma.email_thread`: 0 (counts only).
- **Records:** the outputs of 10.2 (blocks 1 to 3), 10.5 and 10.6 into `records/b17b-prod-<date>/` in a separate pull request, written from your report (ids, counts, dates and times only).

---

# 11. Tasks and the follow-up layer (additions 0008n and 0008o, night run N16-B)

Written in the night of 15 to 16 October 2026, before anything ran in dev or prod; the order corrected the morning after. Run in dev and prod on 16 October 2026 (`records/0008n-dev-2026-10-16`, `records/0008n-prod-2026-10-16`, `records/0008o-dev-2026-10-16` and `records/0008o-prod-2026-10-16`, written from Martin's report): 11.1's `70` twice, `72` and `02`, the merge as `c7a3cab`, the first half of 11.2 (the ingest at `c7a3cab`, its front intact, the `run.app` address 404) and 11.3 (14,689 tasks of 23 owners, the raw keys metadata only); 11.4 item 4 is not possible (HubSpot has no task page), and 11.1's read-only check, the rest of 11.4 and 11.5 are not in that record. Order: dev first (the morning runbook `docs/night-2026-10-16/MORNING_RUNBOOK.md` steps 2 to 5 and 7: the migrations with their verifies, the data map, the ingest from the branch, the backfill of tasks); then 11.1 in prod **before N16-B is merged**; then the merge and the `cma-web-main` build; then the dev hand check on the merge's image (morning runbook steps 8 and 9) and 11.2 to 11.5 from `main`. **Deferred until the upload route exists (backlog CMA-067; README, Decision log, 16 October 2026):** only the app versions and their test tasks (morning runbook step 6, the second half of 11.2). The backfill of tasks (11.3) needs only the new ingest image and the install's existing token and runs after 11.2's deploy. Until the app version a change to a task appears the next morning (the nightly reconcile, 03:30 since 17 October 2026) and a task deleted in HubSpot never arrives, so the task figures are incomplete; accepted (README, Open decisions: the task webhooks as a data prerequisite). The Terminal blocks of this phase run from the Chromebook (README, Access rules, Credentials on the local terminal). Why 11.1 comes before the merge: merging deploys `cma-web` to prod and Welcome calls 0008o's functions on every load, so a merge before `70` and `72` would show Welcome with an error until they ran (as 0008l did). Nothing here touches cloudbuild.yaml, an environment variable or a job schedule.

## 11.1 The two migrations and their verifies (before the merge)

**Terminal** (from the Chromebook; point-in-time recovery on, as before every prod migration)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg)**, `70_crm_tasks.sql` as one script, as your own login.

Expected: `INSERT 0 1` near the end and `COMMIT`; a second run ends with `INSERT 0 0` and changes nothing.

**Studio (cma-prod-pg)**, `72_follow_up.sql` the same way, then `02_seed_pulse4all.sql` again (the four follow-up settings as seed values for both tenants).

Expected: `INSERT 0 1`, `COMMIT`; `02` ends without an error and its notices name nothing new but the settings.

`71` and `73` are dev only (they refuse a database without the dev seed), so prod gets the read-only check instead:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select version, description from cma.schema_migration where version in ('0008n', '0008o') order by version;
select to_regclass('cma.crm_task') is not null as tasks, to_regprocedure('cma.open_tickets_of(uuid)') is not null as follow_up,
       (select string_agg(check_key, ',' order by sort_order) from cma.data_quality_follow_up_checks()) as checks;
select t.slug, s.key, s.value from cma.tenant_setting s join cma.tenant t on t.id = s.tenant_id where s.key like 'tickets.%' or s.key like 'leads.%' or s.key like 'tasks.%' order by 1, 2;
reset role;
```
Expected: two rows `0008n`, `0008o`; `true`, `true`, `ticket_no_owner,ticket_no_market,crm_task_owner_unlinked`; eight setting rows, four per tenant (`1,2,5`, `240`, `240`, `75`).

Then write `records/0008n-prod-<date>/` and `records/0008o-prod-<date>/` from what Studio showed (ids, counts, times; nothing else), as the earlier records.

## 11.2 The prod ingest from `main`, then the app with the task subscriptions (the app deferred, backlog CMA-067)

After the merge and the `cma-web-main` build. The ingest first: the task webhooks and the backfill's `--object task` need an ingest that knows tasks. `--front` stays on every prod service deploy and never goes with `--jobs`: since 16 October 2026 `deploy.sh` refuses a prod service deploy without it (exit 2, before any gcloud call), because without it the ingress would go to `all`.

**Terminal** (from the Chromebook, in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; the jobs on the same image (`no build`), the schedules unchanged.

**Deferred until the upload route exists (backlog CMA-067): the rest of 11.2.** The ingest deploy above runs now; the app version, its install and the test task below wait for CMA-067's workflow, which uploads the app (README, Decision log, 16 October 2026). Its own runbook then replaces the upload; the install and the test task stay as written.

The project template gained nine task subscriptions (creation, deletion, `hs_task_status`, `hs_timestamp`, `hubspot_owner_id`, `hs_task_completion_date`, `hs_task_type`, `hs_task_priority`, association changes; 46 in all) and no new scope. A new app version is uploaded; the install is updated or reinstalled only when HubSpot asks or the subscriptions do not arrive. The upload runs through CMA-067's workflow from `main`, never with `hs project upload` on Martin's own terminal, whose `hs` holds the test account only (README, Access rules, Credentials on the local terminal).

Expected of the upload: build and deploy of **CMA ingest prod** succeeding, its render checked (`hubspot/verify/render.mjs`, `ALL 33 PASS`).

**Browser:** live portal → Development → Projects → CMA ingest prod → the app → Distribution → the Standard install. If HubSpot offers an update, accept it (no new scope is asked; the task subscriptions appear on the webhooks tab). If it offers no update or reinstall for this webhooks-only change, the upload is enough.

Expected: 46 subscriptions on the webhooks tab, nine of them for `task`.

**Browser:** in the live portal, create a test task on a test contact (a title only, no body); complete or delete it afterwards.

**Studio (cma-prod-pg)**, a few minutes later
```sql
set role cma_owner;
select object_type, kind, status, count(*) from cma.ingest_event where object_type = 'task' and recorded_at > now() - interval '15 minutes' group by 1, 2, 3 order by 1, 2, 3;
reset role;
```
Expected: at least one `task | created` row (`received`, or `processed` once the sweep ran; it runs every minute). If no task event arrives within minutes, the subscriptions did not reach the install: reinstall through the **Reinstall URL** on the Distribution tab, as 15 October showed for the scopes, then create another test task. Check the token afterwards: it stays; if HubSpot shows a new one on the install's row → Show, store it with `put_secret p4a-cma-prod ingest-hubspot-subs-token` (on its own line).

## 11.3 The backfill of tasks

After 11.2's ingest deploy, without its app version. The backfill needs only the new ingest image and the install's existing token: the CRM search lists the tasks and the read-back takes them with their first contact, deal and ticket, with the tasks API's `crm.objects.contacts.read` and the read scopes the app already holds (`hubspot/README.md`, no extra scope). Until the app version (CMA-067), a change to a backfilled task arrives with the nightly reconcile (03:30 since 17 October 2026), the next morning, and a task deleted in HubSpot stays (README, Open decisions).

The backfill takes the connection's id (a uuid), not its key, and `--from` with a date (without it, `intake.start_date`).

**Studio (cma-prod-pg)**
```sql
select c.id from cma.integration_connection c join cma.tenant t on t.id = c.tenant_id where t.slug = 'pulse4all-subscriptions' and c.adapter = 'hubspot' and c.status = 'active';
```
Expected: one uuid, the live portal's connection.

**Terminal** (from the Chromebook, in `~/cma`, the ingest job as in 9.8, the object `task` alone)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --args=--connection,<connection id>,--object,task,--from,2026-09-01 --wait
```
Expected: the job finishing with the stream `task` counted in its log; nothing about a body or a subject.

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select count(*) as tasks, count(*) filter (where source_deleted_at is null) as live, min(source_created_at)::date as first_task, count(distinct owner_ref) as owners from cma.crm_task;
select status_ref, label, is_done, count(*) over () as statuses from cma.connection_task_status order by 1;
select type_ref, label, is_callback, is_counted from cma.connection_task_type order by 1;
select string_agg(k, ', ') as raw_keys from (select distinct jsonb_object_keys(raw) as k from cma.crm_task) x;
reset role;
```
Expected: counts; every status and type the portal uses, each `is_done` false and `is_counted` true until 11.4; `raw_keys` without any body, subject, note or text key (the check on the column refuses them, so a key of that kind cannot be there).

## 11.4 The Sources settings

Items 1 and 2 need 11.3's task rows: set them after it.

**Browser:** Workspace → Configuration → Sources → the HubSpot connection:
1. Task statuses (after 11.3): tick Done for every status that means finished (HubSpot's `COMPLETED`; `DEFERRED` if the team treats it so).
2. Task types (after 11.3): tick Callback for the type the agents use for a promised call (HubSpot's `CALL` if that is the convention, or the custom type); untick Counted for internal types.
3. Pipelines: a response time for a ticket pipeline that differs from the default of 240 business minutes; leave empty for the default.
4. Settings: no `record_url_task`. Not possible (16 October 2026): HubSpot has no record page for a task (`/contacts/<portal id>/record/0-27/<task id>` answers 404; a task opens only as a preview on the task list), so Follow-up's task rows stay without a link (README, Open decisions).
5. The telephony connection: Unlinked calls check stays at its default (skip outbound calls never connected and never tagged) unless Arno wants every call checked.

**Browser:** Configuration → Exports → Follow-up: the response time, the warning share, the age groups and the callback window as Arno and Kira want them (defaults 240, 75, `1,2,5`, 240).

Expected: Reports → Follow-up shows the tickets with their response time in force, the tasks with their types and the Callback badge, and the links of leads and tickets open the records (a task row has none); Data quality lists `ticket_no_owner` and `ticket_no_market` once a response time is set.

## 11.5 Day one

**Browser:** Welcome as a supervisor (Needs attention with its five lines), as an agent (Waiting for you), the Live board (Follow-up now under the inbound tiles), Reports → Follow-up with the three filters.

**Studio (cma-prod-pg)**, the next morning
```sql
set role cma_owner;
select * from cma.follow_up_summary_of((select id from cma.tenant where slug = 'pulse4all-subscriptions'));
select check_key, count(*) from cma.data_quality_of((select id from cma.tenant where slug = 'pulse4all-subscriptions')) where check_key in ('ticket_no_owner', 'ticket_no_market', 'crm_task_owner_unlinked', 'telephony_call_unlinked') group by 1 order by 1;
reset role;
```
Expected: the eight counts as the Live board shows them (the task counts include a task deleted in HubSpot until the task webhooks, CMA-067); the four checks' counts, `telephony_call_unlinked` lower than before 0008o (the skipped outbound calls).

---

# 12. API budget (CMA-069)

Written on 18 October 2026 for night run N19-B, before anything ran in prod. On 18 October 2026 the app CMA ingest prod made 173,444 HubSpot calls in 24 hours, 17% of the portal's daily limit, which Juo, the Shopify connection and the other private apps share; almost all of it polling. After this deploy: counted forms every minute, polled-only forms every 5 minutes, the email poll's open check every 15 minutes, an idle threads walk one call, the nightly reconcile reading the polled forms' submissions as well (the safety net under both cadences), a backfill or reconcile pausing below 25% of the daily limit (never a poll; insurance, as the portal's Enterprise limit leaves ample headroom), and every job run logging its calls per endpoint (`docs/ingest/README.md`, section API budget). No migration, no schema change (the data map's descriptions of `form_submission` and `email_thread` only), no environment variable, no schedule change. N19-A's prod re-reads (contacts, `crm_email`, `inbox_thread`) wait until this runs in prod. The Terminal blocks run from the Chromebook in `~/cma`.

## 12.1 Deploy the ingest from `main`

After the merge. `--front` goes with the service deploy and never with `--jobs` (as 11.2).

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; the jobs on the same image (`no build`), the schedules unchanged (sweep, poll-forms and poll-email every minute, reconcile at 03:30).

**Browser:** Workspace → Configuration → Sources → the HubSpot connection → Settings.

Expected: "How often this connection is read" with "Forms that count in Intake are read every minute", polled-only forms every 5 minutes, inbox conversations every 15 minutes, backfills and the nightly reconcile pausing below 25%, and the search-first box unticked. Nothing to save: these are the defaults.

## 12.2 After one hour: the calls per endpoint

**Terminal** (the jobs' log lines of the last hour; they hold counts, endpoint templates and ids of connections only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND jsonPayload.apiCalls>0' --project=p4a-cma-prod --freshness=1h --limit=20000 --format=json | node -e 'let s="";process.stdin.on("data",(d)=>{s+=d}).on("end",()=>{const e=JSON.parse(s).map((x)=>x.jsonPayload);const per={},job={};let t=0;for(const p of e){t+=p.apiCalls;job[p.message]=(job[p.message]??0)+p.apiCalls;for(const [k,v] of Object.entries(p.api??{}))per[k]=(per[k]??0)+v}console.log("lines",e.length,"calls",t,"per minute",(t/60).toFixed(1));console.log(job);console.table(Object.entries(per).sort((a,b)=>b[1]-a[1]));console.log("daily, newest line:",JSON.stringify(e[0]?.daily))})'
```
Expected: about 60 lines each of `poll-forms: connection` and `poll-email: connection`, plus `sweep: connection` lines; about 34 calls a minute when idle (28 counted forms, 4 or 5 polled-only forms, one engagements search, one threads call) plus the sweep's read-backs of webhook events; the endpoint table led by `GET /form-integrations/v1/submissions/forms/{id}`, with `GET /conversations/v3/conversations/threads` near 60 in the hour. The last line answers the headers question: `{"limit":…,"remaining":…}` means HubSpot sends its daily-limit headers to the app and the floor guard works; `"not_received"` means it does not and the guard never pauses. Either way nothing else changes: the guard is insurance (README, Decision log, 18 October 2026); report which it is.

## 12.3 The next day: HubSpot's own count

**Browser:** live portal → Development → Monitoring → the app **CMA ingest prod** → API calls, the last 24 hours.

Expected: under 60,000 a day (the polls about 50,000 at about 34 a minute; the rest the webhooks' read-backs, the hourly catalogs and the nightly reconcile, which now reads the polled forms too, about 50 calls), against 173,444 on 18 October 2026. If it is higher, 12.2's endpoint table shows where the calls go.

## 12.4 The morning after the first night: the same result

The proof that the slower cadences miss nothing. The nightly reconcile reads every polled form's submissions and every email engagement and inbox thread of the last 26 hours and writes only what the polls did not (a form's submissions since 18 October 2026, backlog CMA-069), so its written count is what the polls missed.

**Studio (cma-prod-pg)** (the last night's reconcile of the three objects next to their polls over the same 26 hours; counts only)
```sql
set role cma_owner;
with rec as (
  select r.tenant_id, r.connection_id, r.stream, r.status, r.error, r.from_at, r.to_at, r.counts,
         case when r.stream = 'form_submission' then 'forms_poll' else 'email_poll' end as poll_job
  from cma.sync_run r join cma.tenant t on t.id = r.tenant_id
  where t.slug = 'pulse4all-subscriptions' and r.job = 'reconcile' and r.stream in ('form_submission', 'crm_email', 'inbox_thread')
    and r.started_at > now() - interval '20 hours')
select rec.stream, rec.status, rec.error, rec.from_at, rec.to_at,
       rec.counts ->> 'fetched' as reconcile_fetched, rec.counts ->> 'upserted' as reconcile_written, rec.counts ->> 'skipped' as reconcile_unchanged,
       rec.poll_job,
       (select count(*) from cma.sync_run p where p.tenant_id = rec.tenant_id and p.connection_id = rec.connection_id and p.job = rec.poll_job
          and p.started_at between rec.from_at and rec.to_at) as poll_runs,
       (select coalesce(sum((p.counts ->> 'upserted')::int), 0) from cma.sync_run p where p.tenant_id = rec.tenant_id and p.connection_id = rec.connection_id
          and p.job = rec.poll_job and p.started_at between rec.from_at and rec.to_at) as poll_written
from rec order by rec.stream;
reset role;
```
Expected: three rows, `crm_email`, `form_submission` and `inbox_thread`, each `succeeded` with no error (or `daily_floor`: the floor paused it, see 12.2's reading); `reconcile_written` 0, or at most a handful (a submission, message or change that arrived during the reconcile itself); for `form_submission` `reconcile_unchanged` equal to `reconcile_fetched` less what it wrote (every submission of the window it already held); `poll_runs` about 1,560 (26 hours of minutes); `poll_written` the polls' own writes over the window, the same on the two email rows (one email poll serves both objects), in the hundreds or more.

## 12.5 When 12.4 is higher

**Browser:** Workspace → Configuration → Sources → the HubSpot connection → Settings → How often this connection is read: set "Forms that don't count in Intake are read every" to `1` and "Inbox conversations closed or reassigned without a new message are checked every" to `1`, each saved with Enter. No deploy: the jobs read the settings every minute.

Expected: "Saved" after each; the settings table below lists `forms_poll_interval_minutes` 1 and `email_open_check_minutes` 1; from the next minute every polled form is read every minute again and the open check runs every minute. Report 12.4's counts (the rows as Studio showed them, no ids) for the follow-up.

---

# 13. Trusted Shops reviews in prod (brief B18, addition 0008ze)

The brief asked for "phase 10", but phase 10 is the email poll: the Trusted Shops reviews are phase 13, after phase 12. Written on 25 October 2026 (PR #192), before anything ran in dev or prod. The reviews of Pulse4all Subscriptions' Trusted Shops account, read through the eTrusted API into `cma.review_channel` and `cma.review` (`docs/ingest/README.md`, section Trusted Shops; `docs/architecture/data-model/0008.md`, Data model: reviews): read only, metadata only, never the reviewer's name, email or phone, nor a review's title or text. Order: the migration in dev with its verifies, the data map's snapshot and the migration in prod, all three before the merge (13.1 to 13.3); then the merge, the existing API client's secret, the ingest from `main` with its jobs, the connection and its settings, the first poll, the channels' markets, the backfill with its check against the Control Centre, day one (13.4 to 13.11). The ingest is deployed before the connection exists, so no job of an older image meets a connection of an adapter it does not know. The Studio blocks that call a function carry the context block's second part (as 9.6); `<tenant_id>` and `<user_id>` come from its first part. `<hubspot conn>` is the live portal's HubSpot connection (7.3), `<reviews conn>` the connection of 13.7. The Terminal blocks of this phase run from the Chromebook, in `~/cma`. 13.12 (brief B18.1, addition 0008zf) is the reference guard: dev and prod before the merge of its own pull request, the new ingest image straight after it.

**To confirm on the live account.** The adapter follows the prod discovery of 25 October 2026 and the developer reference as far as it could be read. The page size 100 (`count`) and the cursor field of the reviews' paging (`after`: the answer's cursor, else the last review's id) are confirmed in practice on 25 October 2026 (845 reviews, 7 channels, 60 requests a minute, no 429). Still to confirm: `ignoreStatements=false` (asks for the star-only reviews; setting `etrusted_include_statements`) and the rate limits (not documented: the adapter paces itself at `etrusted_max_per_minute`, default 60). A first poll or backfill that fails with `http_<status>` on `/reviews` points at one of them: report the code, never a body.

**Data prerequisites** (the counts mean nothing without them):
- The reviews' transaction reference names the shop's order (an order name, else the order's id) for the order link. A review without one links to a CRM contact by the reviewer's email, else to nothing.
- The HubSpot connection is the CRM the contacts are looked up in (`crm_connection_id`). Its daily floor (`api_daily_floor_pct`, default 25) pauses the reconcile and the backfill's lookups, never the poll.
- Every channel is given its market and switched on (13.9); a channel that is not switched on does not count.
- The alert rule Negative review stays off until Kira decides (13.11).

## 13.1 The migration in dev and its verifies (before the merge)

**File:** `db/104_reviews.sql`: open it and copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error. Studio lists only the results that return rows, so `104` ends with two `setup_tenant_table` results and no error. A second run ends the same and changes nothing. `addition 0008zd (102_tag_meaning_incorrect_data.sql) must run before 0008ze` means dev lacks 0008zd: run `docs/definitions-2026-10/RUNBOOK-0008zd.md` first.

**File:** `db/02_seed_pulse4all.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run (the seed adds the alert rule Negative review, which needs `104`).

Expected: no error. Studio shows no notices, so the next block checks the rule.

**Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version = '0008ze';
select t.slug, r.name, r.trigger, r.enabled, r.max_rating, r.audience_permission, r.max_age_minutes
from cma.message_rule r join cma.tenant t on t.id = r.tenant_id
where r.trigger = 'review_submitted' order by 1;
reset role;
```
Expected: `0008ze`, then one rule: `pulse4all-subscriptions | Negative review | review_submitted | false | 2.00 | performance.team | 1440`.

**File:** `db/105_verify_reviews.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run. Open the results dropdown at the verdict table.

Expected: rows `A1` to `A8`, `B1` to `B18` and `C1`, each `PASS`, and `verdict | PASS | 105_verify_reviews: 27 PASS, 0 FAIL` (locally, on PostgreSQL 16 built from `00` to `105` with the seeds, the same). `REFUSED: not dev` means the instance is not dev's. C1 names the page's milliseconds, under 1000; dev's shared core may fail C1 on time alone: report the row. Any other `FAIL`: report the row.

**Studio (cma-dev-pg):** `105` again, provoked: paste the script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that `false` to `true`. Run. Result 1 in the dropdown must read `true`.

Expected: every row `FAIL`, `verdict | PROVOKED, NOT A PASS | 105_verify_reviews: 0 PASS, 27 FAIL`. Blocks B and C roll back.

**Studio (cma-dev-pg):** the earlier verifies again, each pasted whole and Run: `103`, `101`, `79`, `75` and `41`.

Expected, each as it passed before this change: `103` 12 PASS, `101` 18 PASS, `79` 13 PASS, `75` 24 PASS, `41` both tenant rows PASS.

`99` builds a volume tenant, so it runs from the Terminal:

**Terminal** (in `~/cma`, on the branch)
```bash
cma_db dev && time psql "$PGCONN" -X -v ON_ERROR_STOP=1 -f db/99_verify_funnel.sql > /tmp/99.txt 2>&1; grep -E "^ *(A|B|C)[0-9]+ |verdict" /tmp/99.txt | cut -c1-160
```
Expected: rows `A1` to `A8`, `B1` to `B23` and `C1` to `C2`, each `PASS`; `verdict | PASS | 33 PASS, 0 FAIL`.

## 13.2 The data map (before the merge)

`docs/datamap/catalog.json` describes the two new tables, the five computed views and the flow `trustedshops`; `verify:datamap` fails on this branch until the snapshot is refreshed from dev, as `docs/datamap/README.md` (Refreshing the snapshot) says. Martin refreshes `docs/datamap/schema.json` from dev on this branch after running the migration there (13.1), before merging.

**Terminal** (in `~/cma`, on this branch; the `cma_db` route works without the proxy)
```bash
cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json
```
Expected: nothing printed; `docs/datamap/schema.json` holds `"latest_migration" : "0008ze"` (spaces around the colon).

**Terminal** (`~/cma`)
```bash
node tools/datamap/build.mjs && node tools/datamap/build.mjs --check
```
Expected: `datamap: wrote docs/datamap/index.html (<n> tables, <m> views)`, then `datamap: <n> tables, <m> views, all described; index.html current`. A problem list instead names what the catalog lacks.

**Terminal** (`~/cma`)
```bash
git add docs/datamap && git commit -m "Data map: snapshot after 0008ze" && git push origin HEAD:<branch>
```
Expected: the push of the local branch names `<branch>`; the PR now passes `verify:datamap`. After the merge: in the Claude project, say "republish the data map".

## 13.3 The migration in prod (before the merge)

`main`'s web before this change reads nothing `104` adds, so prod runs it before the merge; the web of this change needs it. `105` refuses a database without the dev seed, so prod gets a read-only check instead.

**Terminal** (point-in-time recovery on, as before every prod migration)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zc' order by 1;
reset role;
```
Expected: `0008zc` and `0008zd`. Without `0008zd`, run `docs/definitions-2026-10/RUNBOOK-0008zd.md` first; with `0008ze` already there, stop and report it.

**Studio (cma-prod-pg):** `db/104_reviews.sql` as one script, as your own login.

Expected: no error. Studio lists only the results that return rows, so `104` ends with two `setup_tenant_table` results and no error. A second run ends the same and changes nothing.

**Studio (cma-prod-pg):** `db/02_seed_pulse4all.sql` again (the rule Negative review, switched off, only where missing).

Expected: no error, and nothing else changes.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version = '0008ze';
select to_regclass('cma.review') is not null as reviews, to_regclass('cma.review_channel') is not null as channels,
       to_regprocedure('cma.reviews_page(date,date,text,text)') is not null as page;
select t.slug, r.name, r.trigger, r.enabled from cma.message_rule r join cma.tenant t on t.id = r.tenant_id
where r.trigger = 'review_submitted' order by 1;
reset role;
```
Expected: `0008ze`; `true | true | true`; one rule `pulse4all-subscriptions | Negative review | review_submitted | false`.

## 13.4 The merge

**Browser:** Martin reviews and squash-merges PR #192 on GitHub (13.1 to 13.3 done). The merge touches `web/`, so Cloud Build trigger `cma-web-main` builds and deploys the web to prod.

Expected: the build ends `SUCCESS`; Workspace → Reports → **Reviews** opens and says `No review platform is set up yet, so there are no reviews to show.`

## 13.5 The API client and its secret

The API client exists: Martin created it on 25 October 2026 during the discovery, in the eTrusted Control Centre → Settings → SSO-clientbeheer (the Dutch interface's name for API client management): name `CMA prod ingest`, identifier `CMAprodIngest`, client id `<prefix>__CMAprodIngest`. It took the account's last free client slot (5 of 5): do not create another one. An eTrusted API client has no scopes, so this one can read and write (invites, replies, vetoes); the adapter only reads, and only `cma-ingest` can read the secret from Secret Manager (the accessor of 13.6). The client id is not a secret: it goes into the connection's settings in 13.7, never into the repository.

**Browser:** eTrusted Control Centre → Settings → SSO-clientbeheer → the row `CMA prod ingest` → the arrow → **Tonen**. Keep the page open until the next block is done. Note the client id for 13.7; the account id is its prefix before `__`, because eTrusted shows no separate account id (13.7).

Expected: the row with identifier `CMAprodIngest` and client id `<prefix>__CMAprodIngest`; **Tonen** shows the secret (it can be shown again at any time, not only once).

`put_secret` must be defined first: it is the function block under Before you start, at the top of this runbook before 7.1 (`type put_secret` prints it; a new terminal session needs it defined again). The secret is pasted only at its hidden prompt, never as an argument of a command.

**Terminal** (on its own line; the value is the client's secret)
```bash
put_secret p4a-cma-prod ingest-trustedshops-subs-token
```
Expected: the hidden prompt; paste, Enter; `stored ingest-trustedshops-subs-token (version added)`. Then close the Control Centre page. The client id is not a secret: it goes into the connection's settings (13.7). A connection setting never holds the secret, and the connection's settings refuse a key that contains "secret": the connection reaches it only by its name, the access secret name of 13.7.

**Rotating the secret** when it was exposed, for example typed into a terminal command (the first one of the prod run was). The ingest reads the secret's `latest` version, so no redeploy is needed.

**Browser:** eTrusted Control Centre → Settings → SSO-clientbeheer → the row `CMA prod ingest`: a new secret on the client's row. Keep the page open until the next block is done.

Expected: **Tonen** shows the new secret.

**Terminal** (on its own line)
```bash
put_secret p4a-cma-prod ingest-trustedshops-subs-token
```
Expected: the hidden prompt; paste the new secret, Enter; `stored ingest-trustedshops-subs-token (version added)`: a new version is added (version 2 at the first rotation).

**Terminal**
```bash
gcloud secrets versions list ingest-trustedshops-subs-token --project=p4a-cma-prod
```
Expected: the new version and the old one, both `enabled`; the old one is the number before the new (1 at the first rotation).

**Terminal**
```bash
gcloud secrets versions destroy <old version> --secret=ingest-trustedshops-subs-token --project=p4a-cma-prod
```
Expected: a `Y/n` prompt; after `Y`, `Destroyed version [<old version>] of the secret [ingest-trustedshops-subs-token].` The list of the previous block now shows the old version `destroyed` and the new one `enabled`.

## 13.6 The ingest from `main`: the service and the jobs

`--front` goes with the service deploy and never with `--jobs` (as 11.2 and 12.1). The service deploy grants the accessor on the new secret and answers `404` on `/trustedshops/<key>` (the adapter has no route); the jobs deploy adds `ingest-poll-reviews`.

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-trustedshops-subs-token && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `accessor on ingest-trustedshops-subs-token`; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`): seven job deploys, `schedule ingest-poll-reviews: 7 * * * * (Europe/Amsterdam)` next to the others, the sweep, `ingest-poll-forms` and `ingest-poll-email` every minute, `ingest-reconcile` at 03:30.

## 13.7 The connection and its settings

**Studio (cma-prod-pg)** in one Run (`<eTrusted account id>`: the client id's prefix, before `__`; eTrusted shows no separate account id, and prod used `9b3bfe12ca88`, as the record says)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select * from cma.upsert_connection('trustedshops', 'Trusted Shops Subscriptions', '<eTrusted account id>',
                                    null, 'ingest-trustedshops-subs-token');
reset role;
```
Expected: one row of three values, then one row with `connection_id` (`<reviews conn>`) and `key`. There is no signing secret (the adapter has no route), so the fourth argument is null; the fifth is the connection's access secret name. The key is not used.

**Studio (cma-prod-pg)** in one Run (the kind and the settings; the client id `<prefix>__CMAprodIngest` from 13.5)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select cma.set_connection_kind('<reviews conn>', 'reviews');
select cma.set_connection_settings('<reviews conn>',
  coalesce((select settings from cma.integration_connection where id = '<reviews conn>'), '{}'::jsonb)
  || '{"client_id": "<client id from 13.5>", "crm_connection_id": "<hubspot conn>"}'::jsonb);
select name, adapter, external_account_id, kind, status, signing_secret_name, token_secret_name
from cma.sources() where connection_id = '<reviews conn>';
reset role;
```
Expected: one row of three values, two empty results, then one row: `Trusted Shops Subscriptions`, `trustedshops`, the account id, `reviews`, `active`, an empty signing secret name, `ingest-trustedshops-subs-token`. `crm_connection_id` names the HubSpot connection whose contacts a review's email is looked up in; the match stays in the CMA (nothing is written to HubSpot or to eTrusted).

The other connection settings keep their defaults (`reviews_poll_interval_minutes` 60, `reviews_reconcile_days` 30, `etrusted_max_per_minute` 60, `etrusted_include_statements` true; `docs/ingest/README.md`, section Trusted Shops). They can be changed without a deploy.

**Browser:** `https://workspace.pulse4all.app/configuration/sources` → **Trusted Shops Subscriptions**.

Expected: the connection with kind Reviews, the secret name (name only) and the Review channels section saying `No channels read yet. They arrive with the next hourly read.` Setting `record_url_review` (Settings → Add setting; `{id}` is a review's id, `{account}` the account id, and the page previews the link) is for later, when the address of a review in the Control Centre is confirmed: until then an alert holds no link.

## 13.8 The first poll

**Terminal** (now, or wait for minute 7 of the next hour; an execution that finds one running logs `poll-reviews skipped` and exits 0)
```bash
gcloud run jobs execute ingest-poll-reviews --project=p4a-cma-prod --region=europe-west4 --wait
```
Expected: `Execution [ingest-poll-reviews-…] has successfully completed.`

**Studio (cma-prod-pg)** (read only; counts and ids only)
```sql
set role cma_owner;
select job, stream, status, counts, error, started_at, finished_at from cma.sync_run
where connection_id = '<reviews conn>' order by started_at desc limit 5;
select source_id, name, locale, market, is_counted, source_deleted_at from cma.review_channel
where connection_id = '<reviews conn>' order by name;
select count(*) as reviews, count(*) filter (where is_published) as published, min(submitted_at), max(submitted_at)
from cma.review where connection_id = '<reviews conn>';
select link_level, count(*) from cma.review where connection_id = '<reviews conn>' group by 1 order by 1;
reset role;
```
Expected: a `reviews_poll` row `succeeded`, stream `reviews`, with `fetched` and `upserted` counts (the first poll reads the last 30 days of every channel); the account's channels (seven in the discovery of 25 October 2026), each with an empty `market`, `is_counted` false and no `source_deleted_at`; reviews stored with `submitted_at` inside the last 30 days; link levels `order`, `contact` and `none` (a contact only where the reviewer's email found exactly one HubSpot contact). No alert is raised: no channel counts yet and the rule is off. A `failed` row names the cause: `client_id_not_set` (13.7's setting), `client_secret_unavailable` (the secret or its accessor, 13.5 and 13.6), `token_http_<status>` (a client id or secret of another client), `rate_limited` (resolves on the next run), `http_<status>` on the reviews call (the parameters to confirm, above).

**Browser:** Workspace → Reports → **Data quality**.

Expected: `Review channels without a market` lists the channels with the reviews held of each, and `Active markets without a review channel` lists every active market: both checks appear once the tenant has a reviews connection.

## 13.9 The channels: market and counted

**Browser:** Configuration → Sources → **Trusted Shops Subscriptions** → Review channels: per channel choose the market its reviews count for and switch **Counted** on. Leave off the channels of another business line and test channels (their reviews stay stored either way). Below, the review settings: the threshold for a negative review (default: rated 2 or lower) and the history start date (default empty: the backfill reads all history; leave it empty for 13.10).

Expected: each change saved and still there after a reload; the `New, choose a market` badge gone from every channel you mapped. A channel switched on without a market counts under the market `unknown`: give every counted channel its market. Reports → Data quality: `Review channels without a market` at 0 for the mapped channels; a market with no Trusted Shops channel stays listed under `Active markets without a review channel` (a decision for Kira, not a fault). The catalog has channels for DE, FR, NL, AT, SE and GB only (prod, 4 November 2026), so the other markets have no reviews by design, not by a gap in the poll.

The fallback in **Studio (cma-prod-pg)**, one statement per channel:
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select cma.set_review_channel('<reviews conn>', '<channel id>', '<market code>', true);
reset role;
```
Expected: one row of three values, then an empty result. An unknown channel id is refused (`no review channel … in connection …`).

## 13.10 The backfill and the check against the Control Centre

After the channels are mapped: one full backfill without `--from`, then check Reports → Reviews against the totals per channel in the eTrusted Control Centre.

**Terminal** (`<reviews conn>` from 13.7)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<reviews conn>,--object,review
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` Without `--from` and with `reviews.history_start_date` empty the run reads all history: per channel in id order, a year at a time from 1 January 2000, at `etrusted_max_per_minute` (default 60 requests a minute), so at least one request per channel and year (about 190 for seven channels, three minutes at the default pace) plus one per hundred reviews. The HubSpot contact lookups dominate the time: about 9 minutes for 845 reviews in prod. A failed execution is run again with the same arguments: it continues from the cursor `backfill:review`. A run that paused below the CRM's daily floor finishes as succeeded with the error `daily_floor`: run the same command later. A finished backfill with the same start reads nothing again; `--again` walks it again and stores nothing new.

**Terminal** (the summary line per channel; ids, counts and times only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill: review channel"' --project=p4a-cma-prod --freshness=3h --limit=20 --format='value(jsonPayload.channel,jsonPayload.read,jsonPayload.stored,jsonPayload.held,jsonPayload.linkedOrder,jsonPayload.linkedContact,jsonPayload.unlinked,jsonPayload.oldestSubmittedAt,jsonPayload.newestSubmittedAt)'
```
Expected: one line per channel: the reviews read and stored in this run, what it holds, its link levels and its oldest and newest submission.

**Studio (cma-prod-pg)** (read only; per channel)
```sql
set role cma_owner;
select ch.name, ch.market, ch.is_counted, count(r.id) as reviews, count(r.id) filter (where r.is_published) as published,
       min(r.submitted_at)::date as oldest, max(r.submitted_at)::date as newest
from cma.review_channel ch
left join cma.review r on r.tenant_id = ch.tenant_id and r.review_channel_id = ch.id
where ch.connection_id = '<reviews conn>'
group by ch.name, ch.market, ch.is_counted order by ch.name;
reset role;
```
Expected: per channel `reviews` and `published`, `oldest` the channel's first review.

**Browser:** the eTrusted Control Centre: per channel, the number of reviews (the total, and the same for the last 92 days); then Workspace → Reports → **Reviews**, period the last 92 days, the card Per review channel.

Expected: per channel the Control Centre's total counts the states APPROVED and MODERATION and leaves out REJECTED (`docs/ingest/README.md`, Trusted Shops), so it is the Studio row's `published` plus the reviews in moderation, not its `reviews` (which holds the rejected ones too), and its last 92 days equal the report's count for the channel plus the reviews in moderation; the report counts published reviews of counted channels only, by the day they were submitted in the Amsterdam zone. A channel that differs is the finding of this step: report the channel, both numbers and the oldest date of each (a missing statements-only review points at `ignoreStatements`, still to confirm, above; a missing tail at the paging). The pages of the whole history are Studio's: a report page covers at most 92 days.

## 13.11 Day one

- **Runs:** **Studio (cma-prod-pg)**, after `set role cma_owner;` and then `reset role;`: `select status, error, count(*) from cma.sync_run where job = 'reviews_poll' and started_at > now() - interval '1 day' group by 1, 2;`. Expected: about 24 `succeeded` (hourly at minute 7); a `failed` with `rate_limited` makes the execution exit 1, so the alert `Cloud Run job failed (any job)` fires (OPERATIONS 9); one now and then needs no action (the next run carries on); a run of `token_http_<status>` or `http_403` means the client.
- **The nightly reconcile** after 03:30: `reconcile` rows with stream `review`, `succeeded` (or `daily_floor`: the CRM's floor paused the contact lookups; the next night's run reads the window again).
- **Reports → Reviews** as Kira and Arno will read it: the period bar, the market filter, the per market and per channel cards, the link levels, the invite events and the card Markets and review channels.
- **No personal data:** **Studio (cma-prod-pg)**, after `set role cma_owner;` and then `reset role;`: `select count(*) from cma.review where raw::text like '%@%';`. Expected: 0 (counts only).
- **Reports → Data quality:** `Review channels without a market` at 0; `Active markets without a review channel` lists the markets Trusted Shops does not serve.
- **The alert rule:** **Browser:** Configuration → Alert rules: `Negative review` is listed and switched off. It stays off until Kira decides the threshold (the review settings on Configuration → Sources: rated 2 or lower by default) and the audience (seeded: the holders of `performance.team`, no language or clocked-in condition, no fallback, reviews at most a day old; `docs/open-decisions.md`). A rule's name and trigger cannot be changed once it exists. Once it is on, a published review of a counted channel at or below the threshold alerts within the hour (title `New review`: market, channel, rating, time, and the link when `record_url_review` is set; never the review's text or the reviewer).
- **Records:** the outputs of 13.3 and 13.5 to 13.10 into `records/reviews-prod-<date>/`, in a separate pull request, written from your report (ids, counts, dates and times only; no key, secret or personal data), and the eTrusted parameters confirmed or corrected (page size, cursor field, `ignoreStatements`, rate limits).

## 13.12 The reference guard (addition 0008zf, brief B18.1)

In prod one of the 845 reviews of the first backfill held an email address as its transaction reference (a manual invite without an event type). `db/106_review_reference_guard.sql` removes it from the review and from that review's audit rows, and has the database refuse an @ from now on; the new ingest image keeps a reference only when it fits the connection's pattern and holds no @ (`docs/ingest/README.md`, section Trusted Shops; `docs/architecture/data-model/0008.md`, Data model: review reference guard). Order: dev and the data map's snapshot, then prod, all before the merge; then the merge and, straight after it, the new ingest image. Prod runs `106` before the merge because the new image finishes runs with the count `ref_dropped`, which only `106`'s `cma.ingest_sync_run_finish()` accepts. The image follows the merge at once because until then the old image fails a run whose batch holds an @ reference (nothing of that batch is stored): a new review with one in the hourly poll, or the 2024 review read again by a backfill or by a long reconcile.

**(a) Dev, before the merge**

**File:** `db/106_review_reference_guard.sql`: open it and copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error and one result row `reviews_cleared 0 | audit_rows_scrubbed 0` in dev. A second run ends the same. `addition 0008ze (104_reviews.sql) must run before 0008zf` means dev lacks 0008ze: run 13.1 first.

**File:** `db/107_verify_review_reference_guard.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run. Open the results dropdown at the verdict table.

Expected: rows `A1` to `A4` and `B1` to `B6`, each `PASS`, and `verdict | PASS | 107_verify_review_reference_guard: 10 PASS, 0 FAIL`. `REFUSED: the connected database is not dev` means the instance is not dev's. Any `FAIL`: report the row.

**Studio (cma-dev-pg):** `107` again, provoked: paste the script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that `false` to `true`. Run.

Expected: every row `FAIL`, `verdict | PROVOKED, NOT A PASS | 107_verify_review_reference_guard: 0 PASS, 10 FAIL`.

**Studio (cma-dev-pg):** the earlier verifies again, each pasted whole and Run: `105`, `77`, `75`, `67` and `33`.

Expected, each as it passed before this change: `105` 27 PASS, `75` 24 PASS, `77`, `67` and `33` passing.

**(b) The data map, before the merge**

No table, view or column changes, so `docs/datamap/schema.json` only moves its `latest_migration`; `verify:datamap` fails on this branch until Martin refreshes it from dev after running the migration there, as in 13.2.

**Terminal** (in `~/cma`, on this branch)
```bash
cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json
```
Expected: nothing printed; `docs/datamap/schema.json` holds `"latest_migration" : "0008zf"` (spaces around the colon).

**Terminal** (`~/cma`)
```bash
node tools/datamap/build.mjs && node tools/datamap/build.mjs --check
```
Expected: `datamap: wrote docs/datamap/index.html (<n> tables, <m> views)`, then `datamap: <n> tables, <m> views, all described; index.html current`.

**Terminal** (`~/cma`)
```bash
git add docs/datamap && git commit -m "Data map: snapshot after 0008zf" && git push origin HEAD:<branch>
```
Expected: the push of the local branch names `<branch>`; the PR now passes `verify:datamap`. After merge: in the Claude project, say "republish the data map" (when `docs/datamap/index.html` changed).

**(c) Prod, before the merge**

**Terminal** (point-in-time recovery on, as 13.3)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg):** `db/106_review_reference_guard.sql` as one script, as your own login.

Expected on the first run: no error and one result row `reviews_cleared 1 | audit_rows_scrubbed <n>`, where `<n>` is the number of that review's audit rows (at least 1). A second run: `reviews_cleared 0 | audit_rows_scrubbed 0`.

**Studio (cma-prod-pg)** (read only; counts only)
```sql
set role cma_owner;
select count(*) from cma.review where raw::text like '%@%' or coalesce(transaction_ref, '') like '%@%';
select count(*) from cma.audit_log where table_name = 'review' and (coalesce(old_row::text, '') like '%@%' or coalesce(new_row::text, '') like '%@%');
select version from cma.schema_migration where version = '0008zf';
reset role;
```
Expected: `0`, then `0`, then `0008zf`.

**(d) The merge**

**Browser:** Martin reviews and squash-merges PR #193 on GitHub ((a) to (c) done). A merge that touches `web/` or `cloudbuild.yaml` builds and deploys prod's web through Cloud Build trigger `cma-web-main`; the ingest is not built by it, so the next step follows at once.

Expected: the PR shows merged.

**(e) The ingest from `main`, straight after the merge**

**Terminal** (in `~/cma`, on `main` after the merge; as 13.6)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-trustedshops-subs-token && bash docs/ingest/deploy.sh prod --jobs
```
Expected: as 13.6: `main`'s ingest tag first; the image built once under it; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`).

**(f) The next poll**

**Studio (cma-prod-pg)** (read only; after the next poll at minute 7; `<reviews conn>` from 13.7)
```sql
set role cma_owner;
select job, stream, status, counts, error, started_at, finished_at from cma.sync_run
where connection_id = '<reviews conn>' and job = 'reviews_poll' order by started_at desc limit 3;
reset role;
```
Expected: the latest `reviews_poll` run `succeeded`, with its `fetched` and `upserted` counts. `ref_dropped` appears among the counts only when a reference was left out; the reference itself is never stored or logged.

**Note.** Backups and point-in-time recovery keep the old value until their retention runs out, and an extract taken through `cma_read.review` between the backfill and `106` still holds it.

---

# 14. The asset register's API sync in prod (addition 0008zj)

Written on 27 October 2026 for 0008zj; Before 14.1 also carries 0008zk, written the same day and revised on 28 October (the mapping by field id, no view, the final step in slices). The ingest reads the asset register of Pulse4all Subscriptions (the Airtable base "Airtable 2.0", base `appsEV7MhflMLd2Xv`, table "2.0 Installed Base" `tblHVsCkAwJLqZOgu`) through the Airtable Web API: the records changed every 15 minutes (`ingest-poll-assets`) and a full snapshot nightly (`ingest-reconcile`), loaded through 0008zi's load into `cma.device` and `cma.device_component`, in chunks of `assets_load_chunk` rows since addition 0008zk (`docs/ingest/README.md`, section Airtable; `docs/architecture/data-model/0008.md`, Data model: asset sync and Data model: asset sync load). Read only: nothing is written to Airtable. The CSV import (`docs/import/devices.md`) stays as the fallback. Order: the migrations in dev with their verifies, the data map and the migrations in prod, all before the merge, then the merge (Before 14.1); then the service account and its token in Airtable, the secret and the ingest from `main` (14.1 to 14.3), the connection and its settings (14.4), its fields by id from a first dry run (14.5), the dry run and the first full read (14.6, 14.7), the schedule (14.8); then the token's rotation every 180 days (14.9). Do 14.4 to 14.7 in one sitting, before 03:30: from 14.4 on the nightly reconcile reads the register too. The Studio blocks that call a function carry the context block's second chunk (as 9.6); `<tenant_id>` and `<user_id>` come from its first chunk. `<assets conn>` is the register's connection of 0008zi (`records/0008zi-prod-2026-10-27`), whose id 14.4 shows again. The Terminal blocks run in `~/cma`.

**Data prerequisites:**
- An Airtable service account (Enterprise Scale) with read-only access to the one base, and its personal access token with the scopes `data.records:read` and `schema.bases:read` (14.1, 14.2).
- The map file's headers (`docs/import/devices-map.example.json`) named as the base names them on the day of 14.5: the mapping is generated from them once, by name, and held by field id from then on, so a later rename changes nothing; a deleted field (`unknown_field`) or a changed type (`field_type_changed`) fails every read, naming the field, until it is mapped again (14.8).
- The catalogs of 0008zi (seed `02`): models, component kinds, statuses, the market aliases.

## Before 14.1: the migrations, the data map, the merge

Two additions: 0008zj (`114`, the asset sync) and 0008zk (`116`, the load set-based, in chunks and slices, and the forecast at 50,000 devices; `117` its verify). `114` runs where `0008zj` is missing; 27 October 2026 it ran in dev and prod, and prod's `115` failed C1 on time alone (a one-call snapshot of 5,000 records), which `116` answers. The first `116` and `117` ran in dev on 27 October (`records/0008zk-dev-2026-10-27`): the load was about twice as fast, but `117` did its work in one transaction, failed C3 and C4, and its provoked rerun lost the server's connection. Both were edited in place (CLAUDE.md forbids editing a script that has run in prod; these ran in dev only) and run again in dev below. `117` now mirrors production: every chunk, slice and measurement its own transaction, its throwaway tenants removed at the start and the end. `117` runs in dev (and local databases) only, never in prod (Decision log, 28 October 2026): it removes its throwaway tenants with their audit rows, which the rule of 17 October 2026 allows in dev and local databases only, and prod's audit log stays append-only; it refuses a database without the dev seed. Prod's speed check is 14.7's first full read of the real register. Every step below says which database it reads.

**(a) Dev.** **Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zi' order by 1;
select pg_postmaster_start_time();
select count(*) as assets_with_view_id from cma.integration_connection c where c.settings ? 'view_id'
  and (c.kind = 'assets' or (c.kind is null and 'assets' = any (cma.connection_held_kinds_of(c.tenant_id, c.id))));
select slug from cma.tenant where slug like 'verify-0008zk-%' order by 1;
reset role;
```
Expected: `0008zi`, `0008zj` and `0008zk`, then the server's start time: note it; then `assets_with_view_id`, which `116` sets to 0 (report a number above 0: those connections are read whole from then on); then the throwaway tenants an earlier `117` left, if any (after 28 October `verify-0008zk-one` and `verify-0008zk-volume`), which `117`'s start cleanup removes. Without `0008zj`: **File:** `db/114_asset_sync.sql`, copy all of it; **Studio (cma-dev-pg):** paste and Run, as your own login (no error, no result rows).

**File:** `db/116_asset_sync_load.sql`: copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error and no result rows. A second run ends the same and changes nothing. It replaces the first `116`'s final step (the two-argument `cma.ingest_mark_devices_missing`) with the slices', adds two indexes, makes the forecast again and lets a run's counts carry the adaptive chunks (`chunk_size_min`, `chunk_halvings`).

**File:** `db/117_verify_asset_sync_load.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run, in a new tab. Open the results dropdown at the verdict table.

Expected, in some 5 to 10 minutes on dev's shared core: rows `A1` to `A6`, `B1` to `B8`, `C1` to `C5`, `Z1` and `Z2`, each `ok`, and `verdict | 0008zk verified | 117_verify_asset_sync_load: 21 ok, 0 FAIL`. `verdict | REFUSED: not dev or a local database` means the database lacks the dev seed: stop and report it.

The budgets follow the ingest's statement timeout, 15 seconds, not a machine (Decision log, 28 October 2026): every ingest call (`C1`, each chunk of `C4`, each slice of `C2`) under half of it, 7,500 ms; `C4` loads under the adapter's rule (from 1,000 rows, the next chunk half the size after a call slower than a third of the timeout, 5,000 ms, at least 100), and its detail names the calls, the sizes and the halvings; `C5` under 5,000 ms; `C3`, the one-call path, under 10,000 ms.

`Z2`'s detail starts with the start cleanup: `verify-0008zk-one removed` and `verify-0008zk-volume removed` are the two tenants the run of 28 October left (`absent` once they are gone), then the end cleanup, the cleanups tried again after a deadlock (usually 0), the tables with a `tenant_id` (92 locally), each with a foreign key to `cma.tenant`, and the foreign keys into a tenant's rows (220 locally), all from cma and paired on `tenant_id`. The cleanup locks the tenant and its people first, so dev's scheduler cannot add a run row while it deletes; a scheduler run that finishes during a cleanup can deadlock with it, and the cleanup then tries again (up to three attempts). A scheduler minute that falls in a cleanup may log one failure for that throwaway tenant's id (its run row is refused once the tenant is gone), and the next minute no longer lists it.

Locally (PostgreSQL 16 held to db-g1-small's memory, 1.5 GB with `shared_buffers` 560 MB and `work_mem` 4 MB, a database in Cloud SQL's collation `en_US.UTF-8`) the run gave C1 137 ms; C2's slowest slice 112 ms (all 50 together 256 ms); C3 2,337 ms (its staging insert 1,253); C4 50 calls of 1,000 with no halving, its first 490 ms, its slowest 604, the first five 489 and the last five 541 on average; C5's page 747 ms and list 827 ms; Z2's end cleanup 23 s. Dev's run of 28 October (`records/0008zk-dev-2026-10-28`) took five to six times as long for `C1`, `C2` and `C5`, and eight to sixteen times for `C4`'s calls (its slowest 9,768 ms); its chunks of 1,000 took about 5,000 ms, the line where the adapter halves, so halvings in `C4` are expected on dev. Copy the details of `C1` to `C5`, `Z1` and `Z2` into the report. Any `FAIL`: report the row.

**Studio (cma-dev-pg):** `117` again in the same tab, provoked: paste the script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that `false` to `true`. Run.

Expected: every row `FAIL`, `verdict | PROVOKED, NOT A PASS | 117_verify_asset_sync_load: 0 ok, 21 FAIL`, in about the same time: the provoked run does the same work and removes its throwaway tenants as well. Locally the two runs in a row in one session took 232 s, a backend's memory peaked at 117 MB, and the server stayed up.

**Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select pg_postmaster_start_time();
select count(*) as throwaway_tenants from cma.tenant where slug like 'verify-0008zk-%';
reset role;
```
Expected: the start time noted above (the server stayed up), then `0`.

**Studio (cma-dev-pg):** `db/115_verify_asset_sync.sql`, then `db/113_verify_assets.sql`, each pasted whole and Run, unchanged (the load and the forecast they prove are the ones `116` makes again).

Expected: `verdict | 0008zj verified | 115_verify_asset_sync: 14 ok, 0 FAIL` (C1 names its milliseconds, under 10,000; locally 2,035 to 2,439), then `verdict | 0008zi verified | 113_verify_assets: 25 ok, 0 FAIL` (C1 names the page's and the list's milliseconds; locally 135 and 77). Copy both C1 details into the report.

**Studio (cma-dev-pg):** the earlier verifies of what `116` makes again, each pasted whole and Run: `107` (the run's counts) and `53` (a connection's settings).

Expected, each as it passed before this change: `107` 10 PASS, `53` 16 PASS.

**(b) The data map.** No table, view or column changes (`116` adds functions, an aggregate and two indexes), so `docs/datamap/schema.json` moves its `latest_migration` only; `docs/datamap/catalog.json` says how the device tables are filled now and what an asset register's `connection_field` holds. Martin refreshes the snapshot from dev on this branch after (a), before merging.

**Terminal** (in `~/cma`, on this branch)
```bash
cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json
```
Expected: nothing printed; `docs/datamap/schema.json` holds `"latest_migration" : "0008zk"` (spaces around the colon).

**Terminal** (`~/cma`)
```bash
node tools/datamap/build.mjs && node tools/datamap/build.mjs --check
```
Expected: `datamap: wrote docs/datamap/index.html (96 tables, 144 views)`, then `datamap: 96 tables, 144 views, all described; index.html current`.

**Terminal** (`~/cma`)
```bash
git add docs/datamap && git commit -m "Data map: snapshot after 0008zk" && git push origin HEAD:<branch>
```
Expected: the push names `<branch>`; the PR passes `verify:datamap`.

**(c) Prod.** The ingest of this change loads in chunks and slices (`cma.ingest_load_device_chunk`, `cma.ingest_mark_devices_missing`), records the mapped fields' types (`cma.ingest_record_field_types`) and finishes runs with the load's counts, phase times and slowest calls, which only `116` provides, so prod runs `114` (where `0008zj` is missing) and `116` before the merge, then `115` and `113` (not `117`); `main`'s web and ingest read nothing they add, and the forecast `116` makes again gives the same results.

**Terminal** (point-in-time recovery on, as before every prod migration)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zh' order by 1;
select count(*) as assets_with_view_id from cma.integration_connection c where c.settings ? 'view_id'
  and (c.kind = 'assets' or (c.kind is null and 'assets' = any (cma.connection_held_kinds_of(c.tenant_id, c.id))));
reset role;
```
Expected: `0008zh`, `0008zi` and `0008zj`, then `assets_with_view_id` `0` (14.4 sets no view; a number above 0: report it, since `116` removes them and those connections are read whole from then on). Without `0008zj`: `db/114_asset_sync.sql` first, as one script, as your own login (no error, no result rows). With `0008zk` already there, stop and report it.

**Studio (cma-prod-pg):** `db/116_asset_sync_load.sql` as one script, as your own login.

Expected: no error and no result rows, in a few seconds (it builds two indexes on the device tables). A second run ends the same.

**Studio (cma-prod-pg):** `db/115_verify_asset_sync.sql`, then `db/113_verify_assets.sql`, each pasted whole and Run (both work on throwaway tenants inside subtransactions that roll back, so nothing stays).

Expected: `verdict | 0008zj verified | 115_verify_asset_sync: 14 ok, 0 FAIL`, then `verdict | 0008zi verified | 113_verify_assets: 25 ok, 0 FAIL`. Copy both C1 details (milliseconds) into the report. `115`'s C1 is expected to pass; `FAIL` on time alone with dev's `117` all `ok` retires that row (Decision log, 27 October 2026; report its milliseconds), and the merge goes ahead. `117` does not run in prod: the merge rests on dev's `117` and prod's `115` and `113`, and 14.7 measures prod's speed on the real register.

**(d) The merge.** **Browser:** Martin reviews and squash-merges the pull request on GitHub ((a) to (c) done, every verify green). The merge touches `web/` (the job's label on System health), so Cloud Build trigger `cma-web-main` builds and deploys the web to prod.

Expected: the build ends `SUCCESS`.

## 14.1 The service account in Airtable

**Gate:** the Gemini audit of this phase's new secret and IAM binding (the prompt is in the pull request's description) has answered, and every finding is checked as README, How we work, says. Martin runs it before 14.3.

**Browser:** Airtable → Admin Panel (Enterprise Scale) → Service accounts → Create a service account: name `CMA sync`, an email on pulse4all.com that Martin controls. Then the base "Airtable 2.0" → Share → add the service account with the permission **Read only**. (The Admin Panel's wording may differ slightly; what counts is the account and its access.)

Expected: `CMA sync` listed as an active service account; in the base's share list `CMA sync` with **Read only**, and no other base shared with it.

## 14.2 Its personal access token

**Browser:** Admin Panel → the service account `CMA sync` → Personal access tokens → Create token: name `CMA ingest prod`, scopes `data.records:read` and `schema.bases:read` only, access the base "Airtable 2.0" only. Keep the page open until 14.3's first block is done: the token is shown once.

Expected: the token is shown once (it starts with `pat`). It is pasted only at the hidden prompt of 14.3, never into a command, a chat or a file.

## 14.3 The secret, the ingest from `main` and the accessor

`put_secret` must be defined first (Before you start, at the top of this runbook; `type put_secret` prints it).

**Terminal** (on its own line; the value is the token of 14.2)
```bash
put_secret p4a-cma-prod airtable-assets-pulse4all-subscriptions
```
Expected: the hidden prompt; paste, Enter; `stored airtable-assets-pulse4all-subscriptions (version added)`. Then close the Airtable page.

**Terminal** (where the secret is held; Gemini audit of 28 October 2026, FIND-04)
```bash
gcloud secrets describe airtable-assets-pulse4all-subscriptions --project=p4a-cma-prod --format="yaml(replication)"
```
Expected, exactly:
```
replication:
  userManaged:
    replicas:
    - location: europe-west4
```
User-managed replication in europe-west4 only. An `automatic:` block or a second location: report it and stop before the deploy below.

`--front` goes with the service deploy and never with `--jobs` (as 13.6). The service deploy grants `cma-ingest` the accessor on the new secret (on that secret only) and answers `404` on `/airtable/<key>`; the jobs deploy adds `ingest-poll-assets`, its schedule created paused (14.8 resumes it).

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret airtable-assets-pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `accessor on airtable-assets-pulse4all-subscriptions`; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`): nine job deploys, `schedule ingest-poll-assets: */5 * * * * (Europe/Amsterdam), created paused` next to the others, `ingest-reconcile` at 03:30.

**Terminal** (who may read the secret, now that the service deploy granted the accessor; FIND-04)
```bash
gcloud secrets get-iam-policy airtable-assets-pulse4all-subscriptions --project=p4a-cma-prod --flatten='bindings[].members' --format='value(bindings.role,bindings.members)'
```
Expected: exactly one line, `roles/secretmanager.secretAccessor	serviceAccount:cma-ingest@p4a-cma-prod.iam.gserviceaccount.com`: the accessor for `cma-ingest@p4a-cma-prod` only. Another member or another role: report it and remove it before 14.4.

## 14.4 The connection and its settings

The register's connection exists since 0008zi (adapter `airtable`, kind `assets`, account id `appsEV7MhflMLd2Xv`). `cma.upsert_connection` with the same adapter and account id updates it, adding the token secret name; from now on the ingest reads it.

**Studio (cma-prod-pg)** in one Run (after the context block)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select * from cma.upsert_connection('airtable', 'Airtable 2.0 assets', 'appsEV7MhflMLd2Xv', null, 'airtable-assets-pulse4all-subscriptions');
reset role;
```
Expected: one row of three values, then one row with `connection_id` (the register's connection of 0008zi: `<assets conn>`) and `key`. A connection id you do not know means the account id differs from the stored one: stop and report it.

**Studio (cma-prod-pg)** in one Run (the settings; `set_connection_settings` replaces the whole object, so the current one is merged in)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select cma.set_connection_settings('<assets conn>',
  coalesce((select settings from cma.integration_connection where id = '<assets conn>'), '{}'::jsonb)
  || '{"table_id": "tblHVsCkAwJLqZOgu", "date_format": "dmy"}'::jsonb);
select name, adapter, external_account_id, kind, status, signing_secret_name, token_secret_name
from cma.sources() where connection_id = '<assets conn>';
select cma.connection_config('<assets conn>') -> 'settings' as settings;
reset role;
```
Expected: one row of three values, an empty result, then `Airtable 2.0 assets | airtable | appsEV7MhflMLd2Xv | assets | active | | airtable-assets-pulse4all-subscriptions`, then `{"table_id": "tblHVsCkAwJLqZOgu", "date_format": "dmy"}` (with any setting it held before). The other settings keep their defaults (`assets_poll_interval_minutes` 15, `assets_load_chunk` 1,000, `airtable_max_per_second` 2 for the poll and `airtable_full_max_per_second` 4 for a full read). There is no `view_id`: an asset register is read whole (the database refuses one, CMA04). The register's date fields arrive as ISO dates, so `date_format` matters only for a mapped date that arrives as text.

## 14.5 The register's fields, by field id

The mapping of `docs/import/devices-map.example.json` (the register's headers of 27 October 2026), carried over to the connection's fields by Airtable field id (`fld…`): 13 device columns, the pads' and the battery's serial and expiry, three named ids. The record id needs no field: it is the API's record id, the `RECORD_ID()` the export carried as `airtable_record _id`. The ids come from the live schema: a dry run without a mapping lists the table's fields (id, name, type), and `docs/ingest/airtable-fields.mjs` turns that list and the map file's headers into the Studio block. A field renamed in Airtable later keeps its id, so the mapping holds.

**Terminal** (the first dry run: the connection has no fields yet, so it lists the table's fields and reads no record)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<assets conn>;--object;device;--dry-run'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` within a minute (one schema read).

**Terminal** (in `~/cma` on `main`: the dry run's field list, names and types only, piped into the generator; nothing is written to a file)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run"' --project=p4a-cma-prod --freshness=1h --limit=1 --format=json | node docs/ingest/airtable-fields.mjs --connection <assets conn> --map docs/import/devices-map.example.json
```
Expected: a block of 27 lines: four context lines (`set role cma_app;` and the `set_config` lines with `<tenant_id>` and `<user_id>`), twenty `select cma.set_connection_field('<assets conn>', …, 'fld…');` lines, each ending in its field's name and type as a comment (`-- aed_sn (singleLineText)`), the read-back `select` over two lines and `reset role;`; then on its own line `20 fields mapped by id; the table holds 52` (52 on 27 October 2026). `no field of the table is named "…"` means the register renamed a header since 27 October: stop and report it (the map file is configuration and changes in its own pull request). `more than one field of the table is named "…"`: report it.

**Studio (cma-prod-pg)** in one Run: paste the printed block, replace `<tenant_id>` and `<user_id>` from the context block's first chunk, and Run.

Expected: one row of three values, twenty empty results, then 20 rows: `device` with `country`, `customer_ref`, `end_of_life_on`, `first_shipped_on`, `last_shipped_on`, `model`, `order_ref`, three `ref` rows (`ns_fam_id`, `ns_internal_id`, `ns_sales_order_id`), `serial`, `status`, `stock_received_on`, `subscription_ref`, `warehouse_ref`, `warranty_until`; `device_component` with `expires_on` and `serial` for `battery` and `pads`; every `source_property` a field id (`fld` and fourteen letters or digits). `no component kind …` means the catalog lacks the kind (seed `02`); `connection … is not an asset register connection` means the wrong connection id. **Browser:** Configuration → Sources → **Airtable 2.0 assets** lists the same fields read-only.

## 14.6 The dry run

The first read in prod with the mapping: the schema check and every record mapped, nothing written (no staging, no load, no run, no cursor, no recorded type). It is the API's equivalent of the staging tool's counts.

**Terminal** (`<assets conn>` from 14.4)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<assets conn>;--object;device;--dry-run'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` in under a minute (some 100 pages at four a second).

**Terminal** (the dry run's counts; counts and field names only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run"' --project=p4a-cma-prod --freshness=1h --limit=1 --format='value(jsonPayload.fetched,jsonPayload.mapped,jsonPayload.fields,jsonPayload.tableFields,jsonPayload.dateFailures,jsonPayload.valuesWithAt,jsonPayload.unreadable,jsonPayload.duplicates,jsonPayload.unknownFields,jsonPayload.typeChangedFields,jsonPayload.notFieldIds,jsonPayload.apiCalls)'
```
Expected: one line: `fetched` the register's records (9,677 in the export of 27 October 2026, `records/0008zi-prod-2026-10-27`, plus any added since), `mapped` the same, `fields` 20, `tableFields` the table's fields (52 on 27 October 2026; Grid view shows 35 of them), `dateFailures` 0, `valuesWithAt` 0 (the tool's counts of 27 October), `unreadable` 0, `duplicates` 0, `unknownFields` 0, `typeChangedFields` 0, `notFieldIds` 0, and the requests (one schema read and one per page). `unknownFields` above 0: the line `backfill dry run` names the ids in `unknownFieldNames`: a mapped field was deleted since 14.5; report it. A failed execution names its code in the log (`token_unavailable`: the secret or its accessor, 14.3; `http_401` or `http_403`: the token or its access, 14.1 and 14.2; `unknown_table`: 14.4's `table_id`; `date_format_not_set`: a mapped date arrives as text, the line names the field; `paging_expired`: Airtable let the paging expire, run it again).

## 14.7 The first full read

The same full snapshot, loaded: every record of the table in chunks of `assets_load_chunk` rows (default 1,000: about ten chunks; the adapter halves the next chunk after a call slower than a third of the statement timeout, 5,000 ms), then the final step in slices of the same size (about ten) that marks missing what the run did not read. The first read records the 20 mapped fields' types. A kind whose serial and expiry the register holds empty closes the device's current component of that kind (`components_closed`; its item due unknown).

This read is prod's speed check (Decision log, 28 October 2026; `117` runs in dev only): the run records its phase times summed over its chunks, its slowest calls, `chunk_max_ms` (the slowest chunk) and `slice_max_ms` (the slowest slice of the final step), in milliseconds as the ingest measures each call, and its adaptive chunks, `chunk_size_min` (the smallest chunk size in force) and `chunk_halvings`. The budget is `117`'s: every call under half the ingest's 15-second statement timeout, 7,500 ms; a call slower than a third of it, 5,000 ms, halves the next chunk and shows as a halving. A chunk the timeout cancels is sent again once at half its size; cancelled again, the run fails before its final step, so nothing is marked missing.

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<assets conn>;--object;device'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Studio (cma-prod-pg)** (read only; counts only)
```sql
set role cma_owner;
select job, stream, status, error, counts, started_at, finished_at from cma.sync_run
where connection_id = '<assets conn>' order by started_at desc limit 3;
select count(*) as devices, count(*) filter (where source_deleted_at is not null) as missing from cma.device where connection_id = '<assets conn>';
select count(*) as staged from cma.device_import_row;
select count(*) filter (where source_type is not null) as types_recorded from cma.connection_field where connection_id = '<assets conn>';
select counts ->> 'chunk_max_ms' as chunk_max_ms, counts ->> 'slice_max_ms' as slice_max_ms, counts ->> 'chunk_size_min' as chunk_size_min,
       counts ->> 'chunk_halvings' as chunk_halvings, counts ->> 'map_ms' as map_ms, counts ->> 'upsert_ms' as upsert_ms,
       counts ->> 'components_ms' as components_ms, counts ->> 'missing_ms' as missing_ms
from cma.sync_run where connection_id = '<assets conn>' and job = 'backfill' order by started_at desc limit 1;
reset role;
```
Expected: the newest row `backfill | device | succeeded` with `fetched` and `rows` as 14.6's `fetched`, `inserted` 0 (records added since the export of 27 October would show here), `missing_now` 0, `updated` up to 9,677 where a device's mapped row from the API differs from the CSV's (`unchanged` the rest), `components_replaced` 0 (a pads or battery swapped since 27 October would show here), `components_closed` 0 (a kind the register emptied since 27 October would show here), and `unmapped_market`, `customer_ref_invalid` and `refs_dropped` as the load of 27 October counted them (8, 32 and 2) unless the register changed; the phase times in milliseconds summed over the chunks (`stage_ms`, `map_ms`, `upsert_ms`, `components_ms`, `missing_ms`; `cleanup_ms` 0); below it the CSV load of 0008zi (`assets_import`). Then the devices (9,677) with 0 missing, 0 staged rows and `types_recorded` 20. Last, the speed check: `chunk_max_ms` and `slice_max_ms` each under 7,500, `chunk_size_min` 1000 and `chunk_halvings` 0, with the four phase times; copy the line into the report. A value at or over 7,500, or a halving: report the line before 14.8. A `failed` row names its code: report it (`db_57014`: a chunk the statement timeout cancelled twice, with nothing marked missing).

**Browser:** Reports → Maintenance and Reports → Data quality: the same figures as after the CSV load of 27 October (`records/0008zi-prod-2026-10-27`), unless the register changed since.

## 14.8 The schedule, the first run and System health

**Terminal**
```bash
gcloud scheduler jobs resume ingest-poll-assets --project=p4a-cma-prod --location=europe-west4 && gcloud scheduler jobs describe ingest-poll-assets --project=p4a-cma-prod --location=europe-west4 --format='value(state,schedule,timeZone)'
```
Expected: gcloud's confirmation that the job is resumed, then `ENABLED	*/5 * * * *	Europe/Amsterdam`. A later `deploy.sh prod --jobs` keeps the schedule as it is.

Wait for the next five minutes: the first scheduled run is due at once (it has no cadence yet) and reads the records changed since 14.7 less five minutes.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select job, stream, status, error, counts ->> 'fetched' as fetched, counts ->> 'updated' as updated, counts ->> 'inserted' as inserted, started_at
from cma.sync_run where connection_id = '<assets conn>' and job = 'assets_poll' order by started_at desc limit 3;
select stream, cursor from cma.sync_cursor where connection_id = '<assets conn>' order by stream;
reset role;
```
Expected: one `assets_poll | devices | succeeded` row with a small `fetched` (the records edited since 14.7, often 0); the cursors `assets:cadence` and `assets:modified` with that run's start as `at` (milliseconds). Then a run every 15 minutes: the job runs every 5, and a connection reads when its `assets_poll_interval_minutes` has passed.

**Browser:** Workspace → Configuration → System health.

Expected: the row **Asset register poll** with its last run succeeded, and the connection **Airtable 2.0 assets** OK. After 03:30 the next day: a **Nightly reconcile** run of the connection, stream `device`, succeeded, `missing_now` the records the register dropped that day (usually 0), `components_closed` the kinds the register emptied that day (their items show under `component_due_unknown`), `chunk_max_ms` and `slice_max_ms` under 7,500, and `chunk_size_min` 1000. System health's counts column shows only counts above 0, so `missing_now`, `components_closed` and `chunk_halvings` are absent on a day with none.

Day one: **Studio (cma-prod-pg)**, after `set role cma_owner;` and then `reset role;`: `select job, status, error, count(*) from cma.sync_run where connection_id = '<assets conn>' and started_at > now() - interval '1 day' group by 1, 2, 3 order by 1, 2;`. Expected: about 96 `assets_poll` `succeeded` and one `reconcile` `succeeded`; a `failed` with `rate_limited` or `paging_expired` makes the execution exit 1, so the alert `Cloud Run job failed (any job)` fires (OPERATIONS 9); one now and then needs no action (the next run carries on, or starts over). A renamed field changes nothing (its id stays). `unknown_field` means a mapped field was deleted in the register: the log line `airtable unknown field` names its id; map its replacement by id (14.5's two Terminal steps, then only that field's line in Studio). `field_type_changed` means a mapped field's type changed: the log line `airtable field type changed` names the field and both types; check its values with a dry run (14.6), then accept the new type by mapping the field again in one Run, `select cma.set_connection_field('<assets conn>', '<entity>', '<field>', '<ref_system>', '');` and then the same with its `fld…` id (after the context block); the next run records the new type. A failed poll does not move its cadence, so a lasting failure (`unknown_field`, `field_type_changed`, `token_unavailable`) writes one `failed` row every 5 minutes, about 288 a day, until it is fixed: fix it the same day. **Records:** the outputs of (a), (c) and 14.3 to 14.8 into `records/0008zj-prod-<date>/` in a separate pull request, written from your report (ids, counts and times only; no token or personal data).

## 14.9 Rotating the token (every 180 days; owner Martin)

The token of 14.2 lives until it is revoked: an Airtable personal access token does not expire on its own. Martin owns it and rotates it every 180 days (Decision log, 28 October 2026; Gemini audit of 28 October 2026, FIND-02), and at once when it may have been exposed. The ingest reads the secret's latest version and every job execution starts fresh, so the first poll after a new version uses the new token; the old one keeps working until it is revoked, so no run fails in between. `put_secret` must be defined first (14.3).

**Browser:** Airtable → Admin Panel → the service account `CMA sync` → Personal access tokens → Create token: name `CMA ingest prod <YYYY-MM-DD>` (today), the same scopes as 14.2 (`data.records:read` and `schema.bases:read` only) and the base "Airtable 2.0" only. Keep the page open: the token is shown once.

Expected: the new token shown once (it starts with `pat`); the old token still listed.

**Terminal** (on its own line; the value is the new token)
```bash
put_secret p4a-cma-prod airtable-assets-pulse4all-subscriptions
```
Expected: the hidden prompt; paste, Enter; `stored airtable-assets-pulse4all-subscriptions (version added)`. Then close the Airtable page.

**Terminal** (the secret's versions, as 13.5)
```bash
gcloud secrets versions list airtable-assets-pulse4all-subscriptions --project=p4a-cma-prod
```
Expected: the new version and the old one, both `enabled`; the old one is the number before the new (1 at the first rotation). Note both numbers.

Wait for the next poll, within 15 minutes (the connection's `assets_poll_interval_minutes`).

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select job, status, error, started_at from cma.sync_run
where connection_id = '<assets conn>' and job = 'assets_poll' and started_at > now() - interval '30 minutes' order by started_at desc limit 3;
reset role;
```
Expected: an `assets_poll | succeeded` row started after the new version's time; System health shows **Asset register poll** succeeded since then (or the day-one query of 14.8). A `failed` row with `http_401` or `http_403`: the new token is wrong (a typo, a scope or the base); revoke nothing, create it again (the first block) and store it again.

**Browser:** Admin Panel → `CMA sync` → Personal access tokens → revoke the old token (`CMA ingest prod`, or the previous date).

Expected: only the new token listed.

**Terminal** (the old version gone, as 13.5, so nothing can read the revoked token back)
```bash
gcloud secrets versions destroy <old version> --secret=airtable-assets-pulse4all-subscriptions --project=p4a-cma-prod
```
Expected: a `Y/n` prompt; after `Y`, `Destroyed version [<old version>] of the secret [airtable-assets-pulse4all-subscriptions].` The list of the earlier block now shows the old version `destroyed` and the new one `enabled`. The next poll succeeds again (the Studio block above, a run after the revoke). Report the date and the two version numbers; the next rotation is due 180 days from today.

# 15. Juo subscriptions in prod, the GB pilot (addition 0008zl, brief B20)

Written on 28 October 2026 for 0008zl. The ingest reads the subscriptions of the GB store (`pulse4all.myshopify.com`) and the events of its subscriptions from Juo's Admin API into `cma.subscription` and `cma.subscription_event`: the events since the cursor every 5 minutes (`ingest-poll-subscriptions`), with the subscriptions they touched, and every subscription nightly (`ingest-reconcile`); each subscription's payment state follows from both (`docs/ingest/README.md`, section Juo; `docs/architecture/data-model/0008.md`, Data model: subscriptions). Read only: nothing is written to Juo. HubSpot's own Juo events stay as they are. The GB pilot ran on 29 October 2026 (`records/0008zl-prod-2026-10-29`). The other 11 live stores with Juo follow in 15.10, one connection and one key each, in one sitting with the backfill's `--adapter juo` (addition 0008zq, 5 November 2026); the NO store has no Juo yet and the CH store is not live, so both stay out until they join (Decision log, 4 November 2026); 15.11 reads every store's customers from the store's start and 15.12 checks Flash's coverage per market. Order for the pilot: the migration in dev with its verify, the data map and the migration in prod, all before the merge, then the merge (Before 15.1); then the Gemini audit, the key and its secret, the ingest from `main` (15.1, 15.2), the store and the connection (15.3, 15.4), the dry runs (15.5, 15.6), the backfills (15.7), the checks (15.8) and the schedule (15.9). Do 15.4 to 15.7 in one sitting, before 03:30: from 15.4 on the nightly reconcile reads the store too. The Studio blocks that call a function carry the context block's second part (as 9.6); `<tenant_id>` and `<user_id>` come from its first part. The Terminal blocks run in `~/cma`.

**Data prerequisites:**
- The GB store's Juo Admin API key (the GB key answered 200 for `pulse4all.myshopify.com` and 401 for `pulse4all-nl.myshopify.com` on 28 October 2026); whether a key can be read-only is an Open decision (15.1).
- The GB store's commerce store row (phase 9: handle `pulse4all`, its Shopify connection). Without it every read fails `store_not_configured` (15.3).
- The store's customers in `cma.commerce_customer`: a subscription's customer joins them by id. Phase 9's backfill started at 1 October 2026, so a customer the store has not changed since then is not held, and such subscriptions count as `customers_unmatched` (15.5). Reports that need the customer read it from there; until a backfill of `commerce_customer` from the store's start, many will be unmatched.

## Before 15.1: the migration, the data map, the merge

One addition: 0008zl (`118`; `119` its verify). `119` runs in dev (and local databases) only, as `117` (Decision log, 28 October 2026): its Z1 reads every subscription and event row of the database for an email pattern after the flow verifier's fixtures; it refuses a database without the dev seed. Its block B works on throwaway tenants in a subtransaction that is always rolled back, so nothing stays.

**(a) Dev.** **Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zj' order by 1;
reset role;
```
Expected: `0008zj` and `0008zk`. Without `0008zk`: phase 14's (a) first.

**File:** `db/118_subscriptions.sql`: copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error and no result rows. A second run ends the same and changes nothing.

**File:** `db/119_verify_subscriptions.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run, in a new tab. Open the results dropdown at the verdict table.

Expected, in a few seconds: rows `A1` to `A7`, `B1` to `B15` and `Z1`, each `PASS`, and `verdict | PASS | 119_verify_subscriptions: 23 PASS, 0 FAIL`. `Z1`'s detail reads `0 of <n> subscriptions, 0 of <m> events` (in dev usually `0 of 0`: no Juo connection there). `verdict | REFUSED` means the database lacks the dev seed: stop and report it. Any `FAIL`: report the row and its detail.

**Studio (cma-dev-pg):** `119` again in the same tab, provoked: paste the script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that `false` to `true`. Run.

Expected: every row `FAIL`, `verdict | PROVOKED, NOT A PASS | 119_verify_subscriptions: 0 PASS, 23 FAIL`.

**Studio (cma-dev-pg):** the earlier verifies of what `118` makes again, each pasted whole and Run, unchanged: `115` (the run's counts and a connection's settings), `105` (the kinds), `107` (the run's counts) and `53` (the kinds and the settings).

Expected, each as it passed before this change: `115` `verdict | 0008zj verified | 115_verify_asset_sync: 14 ok, 0 FAIL`, `105` 27 PASS, `107` 10 PASS, `53` 16 PASS.

**(b) The data map.** Two tables (`cma.subscription`, `cma.subscription_event`) and three reader views are new; `docs/datamap/catalog.json` describes them and `template.html` has the Juo box. Martin refreshes the snapshot from dev on this branch after (a), before merging; until then `verify:datamap` fails on the branch, which is expected.

**Terminal** (in `~/cma`, on this branch)
```bash
cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json
```
Expected: nothing printed; `docs/datamap/schema.json` holds `"latest_migration" : "0008zl"` (spaces around the colon).

**Terminal** (`~/cma`)
```bash
node tools/datamap/build.mjs && node tools/datamap/build.mjs --check
```
Expected: `datamap: wrote docs/datamap/index.html (98 tables, 147 views)`, then `datamap: 98 tables, 147 views, all described; index.html current` (two tables and three views more than after 0008zk).

**Terminal** (`~/cma`)
```bash
git add docs/datamap && git commit -m "Data map: snapshot after 0008zl" && git push origin HEAD:<branch>
```
Expected: the push names `<branch>`; the PR passes `verify:datamap`.

**(c) Prod.** The ingest of this change writes subscriptions and events (`cma.ingest_upsert_subscriptions`, `cma.ingest_upsert_subscription_events`, `cma.ingest_mark_subscriptions_missing`) and finishes runs of job `subscriptions_poll` with its counts, which only `118` provides, so prod runs `118` before the merge, then `115` (not `119`, and not `105`: both refuse a database without the dev seed); `main`'s web and ingest read nothing it adds.

**Terminal** (point-in-time recovery on, as before every prod migration)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zj' order by 1;
reset role;
```
Expected: `0008zj` and `0008zk`. With `0008zl` already there, stop and report it.

**Studio (cma-prod-pg):** `db/118_subscriptions.sql` as one script, as your own login.

Expected: no error and no result rows, in a second or two. A second run ends the same.

**Studio (cma-prod-pg):** `db/115_verify_asset_sync.sql`, pasted whole and Run (it works on throwaway tenants inside subtransactions that roll back, so nothing stays).

Expected: `verdict | 0008zj verified | 115_verify_asset_sync: 14 ok, 0 FAIL` (its C1 on time as before).

**(d) The merge.** **Browser:** Martin reviews and squash-merges the pull request on GitHub ((a) to (c) done, every verify green). The merge touches `web/` (the kind's label, the job's label on System health), so Cloud Build trigger `cma-web-main` builds and deploys the web to prod.

Expected: the build ends `SUCCESS`.

## 15.1 The Gemini audit, then the GB store's key

**Gate:** the Gemini audit of this phase's new secret and IAM binding (the prompt is in the pull request's description) has answered, and every finding is checked as README, How we work, says. Martin runs it before this step.

**Browser:** Juo's admin of the GB store (`pulse4all.myshopify.com`) → Settings → API (Admin API keys): the key the CMA will use, named `CMA ingest prod` when a new one is made; read-only when Juo offers it (Open decisions: whether a store key can be read-only). Keep the page open until 15.2's first block is done.

Expected: the key shown once. It is pasted only at the hidden prompt of 15.2, never into a command, a chat or a file.

## 15.2 The secret, the ingest from `main` and the accessor

`put_secret` must be defined first (Before you start, at the top of this runbook; `type put_secret` prints it).

**Terminal** (on its own line; the value is the key of 15.1)
```bash
put_secret p4a-cma-prod ingest-juo-pulse4all-key
```
Expected: the hidden prompt; paste, Enter; `stored ingest-juo-pulse4all-key (version added)`. Then close Juo's page.

`--front` goes with the service deploy and never with `--jobs` (as 13.6). The service deploy grants `cma-ingest` the accessor on the new secret (on that secret only) and answers `404` on `/juo/<key>`; the jobs deploy adds `ingest-poll-subscriptions`, its schedule created paused (15.9 resumes it).

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions --secret ingest-juo-pulse4all-key && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `accessor on ingest-juo-pulse4all-key`; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`): ten job deploys, `schedule ingest-poll-subscriptions: */5 * * * * (Europe/Amsterdam), created paused` next to the others, `ingest-reconcile` at 03:30.

**Terminal** (who may read the secret)
```bash
gcloud secrets get-iam-policy ingest-juo-pulse4all-key --project=p4a-cma-prod --flatten='bindings[].members' --format='value(bindings.role,bindings.members)'
```
Expected: exactly one line, `roles/secretmanager.secretAccessor	serviceAccount:cma-ingest@p4a-cma-prod.iam.gserviceaccount.com`. Another member: report it and remove it before 15.4.

## 15.3 The GB store in the CMA

The Juo connection's handle, `pulse4all` (its account id up to the first dot), must be the handle of a commerce store of the tenant: that store's Shopify connection holds the customers the subscriptions join.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select s.handle, s.market, s.currency, s.connection_id, c.adapter, c.external_account_id, c.status,
       (select count(*) from cma.commerce_customer cu where cu.tenant_id = s.tenant_id and cu.connection_id = s.connection_id) as customers
from cma.commerce_store s join cma.integration_connection c on c.tenant_id = s.tenant_id and c.id = s.connection_id
where s.handle = 'pulse4all';
reset role;
```
Expected: one row: `pulse4all | GB | GBP | <shop conn> | shopify | pulse4all.myshopify.com | active | <customers>`. No row: stop and report it (phase 9.6 makes the store row).

## 15.4 The connection, its kind and its settings

**Studio (cma-prod-pg)** in one Run (after the context block)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select * from cma.upsert_connection('juo', 'Juo GB', 'pulse4all.myshopify.com', null, 'ingest-juo-pulse4all-key');
reset role;
```
Expected: one row of three values, then one row with `connection_id` (`<juo conn>`) and `key`.

**Studio (cma-prod-pg)** in one Run (the kind first: the settings are checked on a subscriptions connection)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
select cma.set_connection_kind('<juo conn>', 'subscriptions');
select cma.set_connection_settings('<juo conn>', '{"subscriptions_poll_interval_minutes": 5, "subscriptions_max_per_second": 2}'::jsonb);
select name, adapter, external_account_id, kind, status, signing_secret_name, token_secret_name
from cma.sources() where connection_id = '<juo conn>';
select x.handle, x.store_connection_id from cma.subscription_store_connection_of('<tenant_id>', '<juo conn>') x;
reset role;
```
Expected: one row of three values, two empty results, then `Juo GB | juo | pulse4all.myshopify.com | subscriptions | active | | ingest-juo-pulse4all-key`, then `pulse4all | <shop conn>` (15.3's connection). No row in the last result: the handle matches no store; stop and report it. **Browser:** Configuration → Sources lists **Juo GB** with the kind **Subscriptions**.

## 15.5 The dry run of the subscriptions

The first read in prod: every subscription of the store mapped and counted, nothing written (no upsert, no run, no cursor).

**Terminal** (`<juo conn>` from 15.4)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription;--dry-run'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` within a few minutes (100 subscriptions a page at two a second).

**Terminal** (the dry run's counts; counts and statuses only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run" AND jsonPayload.object="subscription"' --project=p4a-cma-prod --freshness=1h --limit=1 --format='value(jsonPayload.fetched,jsonPayload.mapped,jsonPayload.unreadable,jsonPayload.statuses,jsonPayload.instrumentKnown,jsonPayload.withoutCustomer,jsonPayload.customersUnmatched,jsonPayload.apiCalls)'
```
Expected: one line: `fetched` the store's subscriptions (Juo's admin shows the count), `mapped` the same, `unreadable` 0, `statuses` per status (Juo's own figures), `instrumentKnown` close to `mapped` (0 means Juo did not expand the payment method: report it, the instrument's type stays empty), `withoutCustomer` 0, `customersUnmatched` the customers the CMA does not hold (Data prerequisites: expected high while the store's customers are held from 1 October 2026 only), and the requests. A failed execution names its code in the log: `token_unavailable` (the secret or its accessor, 15.2), `key_rejected` (the key is not the GB store's, 15.1), `store_not_configured` (15.3), `tenant_id_invalid` (15.4's account id), `rate_limited` (run it again), `http_<status>` (report it: a path or a query form Juo does not take).

## 15.6 The dry run of the events

**Terminal** (`<from>`: the first day the reports need, as YYYY-MM-DD; Juo holds the store's history since its migration to Juo)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription_event;--from;<from>;--dry-run'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Terminal** (the event types seen, counts only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run" AND jsonPayload.object="subscription_event"' --project=p4a-cma-prod --freshness=1h --limit=1 --format='value(jsonPayload.from,jsonPayload.fetched,jsonPayload.mapped,jsonPayload.otherType,jsonPayload.unreadable,jsonPayload.eventTypes,jsonPayload.kept,jsonPayload.reasonDropped,jsonPayload.customersUnmatched,jsonPayload.apiCalls)'
```
Expected: one line: `from` 00:00 of `<from>` in London's time; `fetched` the events read; `mapped` the ones the CMA keeps; `otherType` the rest; `unreadable` 0; `eventTypes` Juo's types seen with counts (`subscription:renewed`, `subscription:renew-failed`, `subscription:updated`, `subscription:cancelled`, `subscription:paused`, … as `docs/ingest/README.md`, section Juo, names them); `kept` per CMA type (`renewed`, `renew_failed`, `status_changed`, `canceled`, `paused`, `resumed`, `reactivated`); `reasonDropped` the cancellations with a free-text reason (never stored); `customersUnmatched`; the requests. A type in `eventTypes` that the README's table does not name: copy it into the report (a later change may map it).

## 15.7 The backfills: the events, then the subscriptions

The events first: a paused subscription's `paused_at` comes from its pause event, and the events backfill moves the poll's cursor to its own start.

**Terminal** (the same `<from>` as 15.6)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription_event;--from;<from>'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

## 15.8 The checks

**Studio (cma-prod-pg)** (read only; counts only, no customer row)
```sql
set role cma_owner;
select job, stream, status, error, counts, started_at, finished_at from cma.sync_run
where connection_id = '<juo conn>' order by started_at desc limit 3;
select stream, cursor from cma.sync_cursor where connection_id = '<juo conn>' order by stream;
select status, count(*) as subscriptions, count(*) filter (where customer_source_id is null) as without_customer,
       count(*) filter (where payment_instrument_type is null) as instrument_unknown
from cma.subscription where connection_id = '<juo conn>' and source_deleted_at is null group by 1 order by 1;
select event_type, count(*) as events, min(occurred_at)::date as first, max(occurred_at)::date as last
from cma.subscription_event where connection_id = '<juo conn>' group by 1 order by 1;
select p.payment_state, count(*) from cma.subscription_payment_state_of('<tenant_id>') p
where p.connection_id = '<juo conn>' group by 1 order by 1;
select count(*) filter (where to_jsonb(s)::text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') as subscriptions_with_an_email
from cma.subscription s where s.connection_id = '<juo conn>';
select count(*) filter (where to_jsonb(e)::text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') as events_with_an_email
from cma.subscription_event e where e.connection_id = '<juo conn>';
reset role;
```
Expected:
- the runs: `backfill | subscription | succeeded` with `fetched` and `inserted` as 15.5's `mapped`, `customers_unmatched` as 15.5's subscriptions without a held customer, `missing_now` 0; below it `backfill | subscription_event | succeeded` with `events_new` as 15.6's `mapped`, `skipped` as its `otherType`, `reason_dropped` as its `reasonDropped`;
- the cursors: `backfill:subscription_event` with `done` true, `juo:events` with the events backfill's start as `at` (milliseconds);
- the subscriptions per status as 15.5's `statuses`, `without_customer` 0 and `instrument_unknown` small;
- the events per type as 15.6's `kept`, the first on or after `<from>`;
- the payment states: `canceled`, `failed`, `in_retry`, `paid`, `paused` (no row for a state no subscription is in); `paid` and `in_retry` together the active subscriptions;
- `subscriptions_with_an_email` 0 and `events_with_an_email` 0. Above 0: stop and report it before 15.9.

**Browser:** Juo's admin of the GB store: the active, paused and canceled counts against the statuses above (the same, give or take subscriptions changed since 15.7), and a subscription with a failed renewal now against `in_retry`. Copy the figures into the report.

## 15.9 The schedule, the first run and System health

**Terminal**
```bash
gcloud scheduler jobs resume ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 && gcloud scheduler jobs describe ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 --format='value(state,schedule,timeZone)'
```
Expected: gcloud's confirmation that the job is resumed, then `ENABLED	*/5 * * * *	Europe/Amsterdam`. A later `deploy.sh prod --jobs` keeps the schedule as it is.

Wait for the next five minutes: the first scheduled run is due at once (it has no cadence yet) and reads the events since the events backfill's start less five minutes.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select job, stream, status, error, counts ->> 'fetched' as fetched, counts ->> 'events_new' as events_new, counts ->> 'updated' as updated,
       counts ->> 'inserted' as inserted, counts ->> 'customers_unmatched' as customers_unmatched, started_at
from cma.sync_run where connection_id = '<juo conn>' and job = 'subscriptions_poll' order by started_at desc limit 3;
select stream, cursor from cma.sync_cursor where connection_id = '<juo conn>' order by stream;
reset role;
```
Expected: one `subscriptions_poll | subscriptions | succeeded` row with the events since 15.7 (`events_new`) and the subscriptions they touched (`updated`, `inserted`); the cursors `juo:cadence` and `juo:events` with that run's start as `at`. Then a run every 5 minutes.

**Browser:** Workspace → Configuration → System health.

Expected: the row **Subscriptions poll** with its last run succeeded, and the connection **Juo GB** OK. After 03:30 the next day: a **Nightly reconcile** run of the connection, stream `subscription`, succeeded, `missing_now` the subscriptions Juo no longer returns (usually 0). System health's counts column shows only counts above 0.

Day one: **Studio (cma-prod-pg)**, after `set role cma_owner;` and then `reset role;`: `select job, status, error, count(*) from cma.sync_run where connection_id = '<juo conn>' and started_at > now() - interval '1 day' group by 1, 2, 3 order by 1, 2;`. Expected: about 288 `subscriptions_poll` `succeeded` and one `reconcile` `succeeded`; a `failed` with `rate_limited` makes the execution exit 1, so the alert `Cloud Run job failed (any job)` fires (OPERATIONS 9); one now and then needs no action (the next run carries on); several a day: report them (Open decisions: Juo's rate limit). `key_rejected` means the key was revoked or replaced: 15.1 and 15.2 again. `empty_snapshot` on the reconcile means Juo answered no subscription: nothing was marked missing; report it. A failed poll does not move its cadence, so a lasting failure writes one `failed` row every 5 minutes until it is fixed: fix it the same day. **Records:** the outputs of (a), (c) and 15.2 to 15.9 into `records/0008zl-prod-<date>/` in a separate pull request, written from your report (ids, counts and times only; no key or personal data).

## 15.10 The other stores at once (addition 0008zq, 5 November 2026)

Written on 4 November 2026 for the morning of 5 November (`docs/night-2026-11-05/MORNING_RUNBOOK.md` orders the whole morning). The 11 live stores that run Juo get what the GB pilot got, in one sitting: one key per store in Secret Manager, stored on the evening of 4 November and checked here (a), one service deploy that grants the accessor on all eleven and one jobs deploy with the image that has `--adapter` (b), one Studio Run for the eleven connections (c), the poll paused for the backfills (d), one dry run over every store (e), the two backfills over every store (f), the checks grouped by store (g), the schedule resumed and the morning's checks (h). Two stores stay out (Decision log, 4 November 2026): the NO store (`pulse4all-no`) has no Juo yet, so it gets no key, no secret, no connection and no `--secret` flag, and joins with this section's blocks, one handle, the day Juo is installed there; the CH store (`pulse4all-ch`) is not live, its secret `ingest-juo-pulse4all-ch-key` exists in `p4a-cma-prod` since the evening of 4 November 2026 (stored with the eleven, one enabled version, no accessor, no connection; (a) checks it with them) and it joins the same way once it sells. Everything below is prefilled with the eleven handles; only `<tenant_id>`, `<user_id>` and the ids the Studio output gives are placeholders. Do (c) to (f) in one sitting, before 03:30: from (c) on the nightly reconcile reads every store too.

The eleven stores (the Sources page, 4 November 2026; the handle is the store's Shopify subdomain and must equal its commerce store's handle, or every read fails `store_not_configured`):

| Handle | Market | Connection name | Secret |
|---|---|---|---|
| `pulse4all-at` | AT | Juo AT | `ingest-juo-pulse4all-at-key` |
| `pulse4all-be` | BE | Juo BE | `ingest-juo-pulse4all-be-key` |
| `pulse4all-de` | DE | Juo DE | `ingest-juo-pulse4all-de-key` |
| `pulse4all-dk` | DK | Juo DK | `ingest-juo-pulse4all-dk-key` |
| `pulse4all-esp` | ES | Juo ES | `ingest-juo-pulse4all-esp-key` |
| `pulse4all-fi` | FI | Juo FI | `ingest-juo-pulse4all-fi-key` |
| `pulse4all-fr` | FR | Juo FR | `ingest-juo-pulse4all-fr-key` |
| `pulse4all-ie` | IE | Juo IE | `ingest-juo-pulse4all-ie-key` |
| `pulse4all-ita` | IT | Juo IT | `ingest-juo-pulse4all-ita-key` |
| `pulse4all-nl` | NL | Juo NL | `ingest-juo-pulse4all-nl-key` |
| `pulse4all-se` | SE | Juo SE | `ingest-juo-pulse4all-se-key` |

The GB store (`pulse4all`, **Juo GB**, `ingest-juo-pulse4all-key`) exists since 15.4 and is not in (a) to (c); `--adapter juo` in (e) and (f) includes it at no cost (a finished backfill with the same start reads nothing; the subscription read is the reconcile's full read).

Elapsed, hands-on and unattended: (a) 3 minutes (a check: the twelve secrets exist); (b) 10 minutes; (c) 5 minutes; (d) 1 minute; (e) 5 to 10 minutes; (f) unattended, the events 30 to 90 minutes and the subscriptions 5 to 15 minutes (the GB events took 20 minutes for 230k events at two requests a second, 100 events each; the eleven stores together hold from about the same to three times as many; the subscriptions a few hundred requests in all); (g) 5 minutes; (h) 10 minutes.

**(a) The twelve secrets exist.** Martin stored twelve keys on the evening of 4 November 2026 with `put_secret`, one per store from that store's Juo admin, pasted once at the hidden prompt: the eleven of the table and CH's (`ingest-juo-pulse4all-ch-key`, without a connection or an accessor until the CH store sells). Each of the twelve has one enabled version, nine of them an earlier version disabled, and none has an accessor yet ((b) grants it on the eleven). This block checks that, nothing else.

**Terminal** (the Juo secrets and their versions; names and version states only)
```bash
gcloud secrets list --project=p4a-cma-prod --filter='name~ingest-juo-' --format='value(name.basename())' | sort
for h in pulse4all-at pulse4all-be pulse4all-de pulse4all-dk pulse4all-esp pulse4all-fi pulse4all-fr pulse4all-ie pulse4all-ita pulse4all-nl pulse4all-se pulse4all-ch; do
  echo "== ingest-juo-$h-key: $(gcloud secrets versions list "ingest-juo-$h-key" --project=p4a-cma-prod --format='value(name.basename(),state)' | tr '\n\t' ' :')"
done
```
Expected: thirteen names, `ingest-juo-pulse4all-key` (GB, since 15.2) and `ingest-juo-pulse4all-<handle>-key` for the eleven handles of the table and for `ch`; no `ingest-juo-pulse4all-no-key`. Then twelve lines, the eleven of the table and CH's last, each with exactly one `ENABLED` version, nine of them also an older `DISABLED` one (the shape: `== ingest-juo-<handle>-key: 2:ENABLED 1:DISABLED`, or `1:ENABLED` alone; the numbers are Secret Manager's version numbers). A missing secret, or one without an enabled version: make the key in that store's Juo admin (Settings → API, Admin API keys, named `CMA ingest prod`, read-only when Juo offers it) and store it with the block below for that one handle; a secret with two enabled versions: disable the older one (OPERATIONS 7).

**Terminal** (a store that joins later: NO the day Juo is installed there; not for CH, whose secret exists since 4 November 2026 and is checked above, unless its key is replaced. `put_secret` defined first, the handle in place of `<handle>`; one hidden prompt)
```bash
for h in <handle>; do
  put_secret p4a-cma-prod "ingest-juo-$h-key"
done
```
Expected: the hidden prompt naming the secret, then `stored ingest-juo-<handle>-key (version added)`. The key is pasted only at that prompt, never into a command, a chat or a file; a key answers 200 for its own store and 401 for any other (15.1), so a key of the wrong store fails that store's read with `key_rejected` in (e). Then (b) with `--secret ingest-juo-<handle>-key`, (c) with that one `values` row, and (d) to (h) as written: the walk serves the new connection with the others. CH the day it sells starts at (b) with `--secret ingest-juo-pulse4all-ch-key`. A store without a secret is skipped by every job (`key_not_set`) and does not stop the others.

**(b) The ingest from `main`, the accessors.** `--front` goes with the service deploy and never with `--jobs` (13.6). The service deploy grants `cma-ingest` the accessor on each named secret (on those secrets only); the jobs deploy puts the image of `main` after the merge on the ten jobs, which has `--adapter`, and keeps the schedules as they are.

**Terminal** (in `~/cma`, on `main` after the merge of the morning's pull request)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions \
  --secret ingest-juo-pulse4all-at-key --secret ingest-juo-pulse4all-be-key --secret ingest-juo-pulse4all-de-key --secret ingest-juo-pulse4all-dk-key \
  --secret ingest-juo-pulse4all-esp-key --secret ingest-juo-pulse4all-fi-key --secret ingest-juo-pulse4all-fr-key --secret ingest-juo-pulse4all-ie-key \
  --secret ingest-juo-pulse4all-ita-key --secret ingest-juo-pulse4all-nl-key --secret ingest-juo-pulse4all-se-key \
  && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha; the image is built once under it, because the merge touched `ingest/`); eleven lines `accessor on ingest-juo-<handle>-key`; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`): ten job deploys, the schedules unchanged (`ingest-poll-subscriptions` `*/5 * * * *` as 15.9 left it). `secret ingest-juo-<handle>-key does not exist yet`: (a) found it missing; store it with (a)'s `put_secret` block and rerun this block (a rerun grants the rest again, harmlessly).

**Terminal** (who may read each secret)
```bash
for h in pulse4all-at pulse4all-be pulse4all-de pulse4all-dk pulse4all-esp pulse4all-fi pulse4all-fr pulse4all-ie pulse4all-ita pulse4all-nl pulse4all-se; do
  echo "== ingest-juo-$h-key"
  gcloud secrets get-iam-policy "ingest-juo-$h-key" --project=p4a-cma-prod --flatten='bindings[].members' --format='value(bindings.role,bindings.members)'
done
```
Expected: per secret its `==` line and exactly one line, `roles/secretmanager.secretAccessor	serviceAccount:cma-ingest@p4a-cma-prod.iam.gserviceaccount.com`. Another member on any secret: report it and remove it before (c). `ingest-juo-pulse4all-ch-key` keeps no binding until CH joins.

**(c) The eleven connections in one Run.** The shape of 9.6's "Several stores at once": a temporary table that lives only in this Run, one `values` row per store; the kind first (the settings are checked on a subscriptions connection); then one read-back row per store with `ok` true and `subscription_store_connection_of` resolving the store, exactly 15.4's expectation. A rerun is safe: the same ids and keys come back.

**Studio (cma-prod-pg)** in one Run (after the context block; `<tenant_id>` and `<user_id>` from its first part)
```sql
set role cma_app;
select set_config('app.tenant_id', '<tenant_id>', false),
       set_config('app.user_id', '<user_id>', false),
       set_config('app.actor_label', 'studio:martin', false);
create temp table new_juo as
select v.handle, v.cc, c.connection_id, c.key
from (values ('pulse4all-at', 'AT'), ('pulse4all-be', 'BE'), ('pulse4all-de', 'DE'), ('pulse4all-dk', 'DK'),
             ('pulse4all-esp', 'ES'), ('pulse4all-fi', 'FI'), ('pulse4all-fr', 'FR'), ('pulse4all-ie', 'IE'),
             ('pulse4all-ita', 'IT'), ('pulse4all-nl', 'NL'), ('pulse4all-se', 'SE')) v(handle, cc)
cross join lateral cma.upsert_connection('juo', 'Juo ' || v.cc, v.handle || '.myshopify.com', null, 'ingest-juo-' || v.handle || '-key') c;
select cma.set_connection_kind(connection_id, 'subscriptions') from new_juo;
select cma.set_connection_settings(connection_id, '{"subscriptions_poll_interval_minutes": 5, "subscriptions_max_per_second": 2}'::jsonb) from new_juo;
select n.handle, n.cc, n.connection_id as juo_conn, s.name,
       s.kind = 'subscriptions' and s.status = 'active' and s.external_account_id = n.handle || '.myshopify.com'
         and s.token_secret_name = 'ingest-juo-' || n.handle || '-key' and s.signing_secret_name is null as ok,
       x.handle as store_handle, x.store_connection_id as shop_conn
from new_juo n
left join cma.sources() s on s.connection_id = n.connection_id and s.key = n.key
left join cma.subscription_store_connection_of('<tenant_id>', n.connection_id) x on true
order by n.handle;
reset role;
```
Expected: one row of three values; `SELECT 11`; eleven empty results from `set_connection_kind` and eleven from `set_connection_settings`; then eleven rows, one per handle, with `name` `Juo <CC>`, `ok` true, `store_handle` the same handle and `shop_conn` the store's Shopify connection (9.6's `<shop conn>`). Copy the `juo_conn` column into the report (the ids are not secrets). An empty `ok`: no connection matched that id and key (the Run was cut in two: run it whole). An empty `store_handle`: no commerce store has that handle (phase 9's store row for that store; stop for that store and report it; the others go on). **Browser:** Configuration → Sources lists **Juo AT** to **Juo SE** with the kind **Subscriptions**, `0` events and, under Last read, `–` with no reads yet.

**(d) The poll paused for the backfills.** The scheduled poll would read the new stores from (c) on (their first poll takes the last 24 hours of events, with the subscriptions those events touched) while the backfills walk the same stores. It is paused for the duration and resumed in (h) (OPERATIONS 5; Night default N4). The nightly reconcile at 03:30 is not paused: do (c) to (f) before it.

**Terminal**
```bash
gcloud scheduler jobs pause ingest-poll-subscriptions --location=europe-west4 --project=p4a-cma-prod && gcloud scheduler jobs describe ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 --format='value(state)'
```
Expected: gcloud's confirmation, then `PAUSED`. An execution already running finishes on its own (task timeout 10 minutes); the Juo GB poll keeps its cursors, so nothing is lost.

**(e) The dry run of the subscriptions, every store in one execution.** One `backfill dry run` line per store (the GB store included: twelve), nothing written. The events dry run of 15.6 is not repeated for the other stores: the GB pilot confirmed Juo's paths, query forms and event types (Night default N3).

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription;--dry-run'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` within about ten minutes (100 subscriptions a page, two requests a second per store, the stores one after the other). `Execution [ingest-backfill-…] failed` means a store's read failed and the job exited 1: the others still ran; the next block names the store and its code.

**Terminal** (the twelve lines, counts and statuses only, oldest first; then the finished line's per-store results)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run" AND jsonPayload.object="subscription"' --project=p4a-cma-prod --freshness=1h --limit=12 --order=asc --format='value(jsonPayload.connection,jsonPayload.fetched,jsonPayload.mapped,jsonPayload.unreadable,jsonPayload.statuses,jsonPayload.instrumentKnown,jsonPayload.withoutCustomer,jsonPayload.customersUnmatched,jsonPayload.apiCalls)'
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill finished" AND jsonPayload.adapter="juo"' --project=p4a-cma-prod --freshness=1h --limit=1 --format='value(jsonPayload.connections,jsonPayload.served,jsonPayload.skipped,jsonPayload.failed,jsonPayload.results)'
```
Expected: twelve lines, one per Juo connection in id order (the GB one first, the oldest id), each with `fetched` the store's subscriptions (Juo's admin shows the count), `mapped` the same, `unreadable` 0, `statuses` per status, `instrumentKnown` close to `mapped`, `withoutCustomer` 0 and `customersUnmatched` the customers the CMA does not hold (high until 15.11: a store's customers are held from 1 October 2026 only); then `12 12 0 0` and `results` with a row per connection. A connection in `results` with `skipped: key_not_set` has no secret name (its (c) row); one with an `error`: `token_unavailable` (its secret or accessor, (a) and (b)), `key_rejected` (another store's key pasted at its prompt: (a) again for that store), `store_not_configured` ((c)'s `store_handle` was empty), `rate_limited` (run the dry run again), `http_<status>` (report it). Fix the store and run this block again: the others cost nothing but their reads. Write the twelve lines into the report.

**(f) The backfills: the events, then the subscriptions, every store in one execution.** The events first: a paused subscription's `paused_at` comes from its pause event, and the events backfill moves each store's poll cursor to its own start. Every store's events from 2024-01-01, as the GB store's (Night default N2; the log's `from` reads 23:00Z, midnight in Amsterdam). The GB store reads nothing again (its finished backfill has the same start) and its subscription read is the nightly full read brought forward.

**Terminal** (unattended; keep the tab open, or run it under `nohup` as 9.6 does)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription_event;--from;2024-01-01'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`, 30 to 90 minutes. A failed execution (`failed`, exit 1) is run again with the same arguments once the store's problem is fixed: every store continues from its cursor, and a finished store reads nothing.

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`, 5 to 15 minutes.

**Terminal** (the two finished lines: served, skipped, failed, the per-store results)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill finished" AND jsonPayload.adapter="juo"' --project=p4a-cma-prod --freshness=3h --limit=2 --format='value(timestamp,jsonPayload.connections,jsonPayload.served,jsonPayload.skipped,jsonPayload.failed,jsonPayload.results)'
```
Expected: two lines, each `12 12 0 0` and `results` with one row per connection: the events run with `object subscription_event`, `events_new`, `skipped` (the other types), `reason_dropped` and no `error`; the subscriptions run with `object subscription`, `fetched` and `inserted` as (e)'s `mapped` per store (the GB row `unchanged` instead), `customers_unmatched` as (e)'s, `missing_now` 0. A row with `error`: as (e); `skipped_after_failure` on a later object of the same connection means that connection stopped at its first failure.

**(g) The checks, grouped by store.** 15.8's checks for every Juo connection in one Run (read only; counts only, no customer row). The email pattern is written with a single backslash before the dot (`\.`): the doubled form never matches (Martin, 4 November 2026).

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
j as (select c.id, c.name from cma.integration_connection c where c.tenant_id = (select id from t) and c.adapter = 'juo' and c.status = 'active')
select j.name, r.job, r.stream, r.status, r.error, r.counts, r.started_at, r.finished_at
from j join cma.sync_run r on r.tenant_id = (select id from t) and r.connection_id = j.id
where r.job = 'backfill' and r.started_at > now() - interval '12 hours'
order by j.name, r.started_at;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
j as (select c.id, c.name from cma.integration_connection c where c.tenant_id = (select id from t) and c.adapter = 'juo' and c.status = 'active')
select j.name, s.status, count(*) as subscriptions, count(*) filter (where s.customer_source_id is null) as without_customer,
       count(*) filter (where s.payment_instrument_type is null) as instrument_unknown
from j join cma.subscription s on s.tenant_id = (select id from t) and s.connection_id = j.id and s.source_deleted_at is null
group by 1, 2 order by 1, 2;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
j as (select c.id, c.name from cma.integration_connection c where c.tenant_id = (select id from t) and c.adapter = 'juo' and c.status = 'active')
select j.name, e.event_type, count(*) as events, min(e.occurred_at)::date as first, max(e.occurred_at)::date as last
from j join cma.subscription_event e on e.tenant_id = (select id from t) and e.connection_id = j.id
group by 1, 2 order by 1, 2;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
j as (select c.id, c.name from cma.integration_connection c where c.tenant_id = (select id from t) and c.adapter = 'juo' and c.status = 'active')
select j.name, p.payment_state, count(*) as subscriptions
from cma.subscription_payment_state_of((select id from t)) p join j on j.id = p.connection_id
group by 1, 2 order by 1, 2;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select count(*) filter (where to_jsonb(s)::text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') as subscriptions_with_an_email,
       (select count(*) from cma.subscription_event e where e.tenant_id = (select id from t)
          and to_jsonb(e)::text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') as events_with_an_email
from cma.subscription s where s.tenant_id = (select id from t);
reset role;
```
Expected:
- the runs: per store `backfill | subscription_event | succeeded` with `events_new`, `skipped` and `reason_dropped`, then `backfill | subscription | succeeded` with `fetched` and `inserted` as (e)'s `mapped` for that store (the GB store's with `unchanged`), `customers_unmatched` as (e)'s, `missing_now` 0; no `failed`;
- the subscriptions per store and status as (e)'s `statuses`, `without_customer` 0 and `instrument_unknown` small; a store that sells nothing yet (ES, FI, IE, IT on 4 November 2026) has no rows here and zeros on Flash (15.12);
- the events per store and type (`renewed`, `renew_failed`, `status_changed`, `canceled`, `paused`, `resumed`, `reactivated`), the first on or after 1 January 2024;
- the payment states per store: `canceled`, `failed`, `in_retry`, `paid`, `paused` (no row for a state no subscription is in); `paid` and `in_retry` together the store's active subscriptions;
- `subscriptions_with_an_email` 0 and `events_with_an_email` 0. Above 0: stop and report it before (h).

**Browser:** Juo's admin of two or three stores (the largest, NL, and a small one): the active, paused and canceled counts against the statuses above (the same, give or take subscriptions changed since (f)). Copy the figures into the report.

**(h) The schedule, the next poll, System health, Sources.** The first scheduled run after the resume is due at once for the eleven new connections (no cadence yet) and reads each store's events since its events backfill's start less five minutes; the GB connection reads since its own cursor.

**Terminal**
```bash
gcloud scheduler jobs resume ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 && gcloud scheduler jobs describe ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 --format='value(state,schedule,timeZone)'
```
Expected: gcloud's confirmation, then `ENABLED	*/5 * * * *	Europe/Amsterdam`.

Wait for the next five minutes.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
j as (select c.id, c.name from cma.integration_connection c where c.tenant_id = (select id from t) and c.adapter = 'juo' and c.status = 'active')
select j.name, r.status, r.error, r.counts ->> 'fetched' as fetched, r.counts ->> 'events_new' as events_new, r.counts ->> 'updated' as updated,
       r.counts ->> 'inserted' as inserted, r.started_at
from j join cma.sync_run r on r.tenant_id = (select id from t) and r.connection_id = j.id
where r.job = 'subscriptions_poll' and r.started_at > now() - interval '15 minutes'
order by j.name, r.started_at;
reset role;
```
Expected: twelve rows `succeeded`, one per connection, each with the events since its backfill (`events_new`, small) and the subscriptions they touched; no `failed`. A connection without a row: its poll is not due yet (within five minutes it is), or it was skipped (`key_not_set`: its secret name) — the log line `poll-subscriptions: connection skipped` names it.

**Browser:** Workspace → Configuration → System health: the row **Subscriptions poll** with its last run succeeded, and every **Juo** connection OK. Configuration → Sources: every Juo row with a Last read of a few minutes ago, `Subscriptions poll` under it and `1 read in 24 hours` (or more), no warning badge; Juo GB with its reads of the day. Open **Juo NL**: its Reads panel lists the poll, the two backfills and, after 03:30, the reconcile, each with its counts. Reports → Flash: 15.12.

Expected: as written. Day one as 15.9: about 288 `subscriptions_poll` `succeeded` rows per connection, 12 × 288 in all, and one `reconcile` per connection after 03:30; a `failed` with `rate_limited` now and then needs no action; several a day: report them. **Records:** the outputs of (a) to (h) into `records/0008zq-prod-<date>/` in a separate pull request, written from your report (ids, counts and times only; no key or personal data).

**(i) A placeholder store goes live (Decision log, 20 Nov 2026).** The Juo connections of ES, FI and IT are placeholders for a later rollout: switched off on Configuration → Sources (status inactive) since 20 November 2026, holding no subscription. Every job serves active connections only (`--adapter juo`, the poll, the nightly reconcile), so they are not read and nothing fails for them; `--connection` refuses an inactive one (`no active connection with that id`). `empty_snapshot` stays the rule for every connection: switch a store on only once Juo holds its first subscription there, or its backfill and every nightly reconcile fail `empty_snapshot`. One store at a time, from the Switch on to the end of both backfills before the nightly reconcile at 03:30, as (d) says; ES's handle in the blocks below, `pulse4all-fi` or `pulse4all-ita` for the others.

**Studio (cma-prod-pg)** (read only; the connection's id)
```sql
set role cma_owner;
select c.id, c.name, c.status from cma.integration_connection c
where c.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions') and c.adapter = 'juo'
  and c.external_account_id = 'pulse4all-esp.myshopify.com';
reset role;
```
Expected: one row, `Juo ES`, `inactive`. Its `id` is `<juo conn>` below.

Pause `ingest-poll-subscriptions` with (d)'s block (expected `PAUSED`).

**Browser:** Workspace → Configuration → Sources → **Juo ES** → **Switch on**. Expected: its status active.

**Terminal** (the events and the billing events from the store's first event: `--again`, because 17.6 read this store's history once already with the same start)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription_event,billing_event;--again'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Terminal** (the subscriptions with their lines, then the catalog)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<juo conn>;--object;subscription,subscription_product'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` A failed execution with `empty_snapshot` means Juo holds no subscription there yet: Switch off the connection again on Sources and report it.

Resume the poll with (h)'s first block (expected `ENABLED	*/5 * * * *	Europe/Amsterdam`).

**Studio (cma-prod-pg)** (read only; 17.7's counts for that store, counts and codes only)
```sql
set role cma_owner;
select c.external_account_id as store,
       (select count(*) from cma.subscription s where s.tenant_id = c.tenant_id and s.connection_id = c.id and s.source_deleted_at is null) as subscriptions,
       (select count(*) from cma.subscription_line l where l.tenant_id = c.tenant_id and l.connection_id = c.id) as lines,
       (select count(*) from cma.subscription_product_variant v where v.tenant_id = c.tenant_id and v.connection_id = c.id and v.source_deleted_at is null) as variants,
       (select count(*) from cma.billing_event b where b.tenant_id = c.tenant_id and b.connection_id = c.id) as billing_events,
       (select count(*) from cma.subscription_event e where e.tenant_id = c.tenant_id and e.connection_id = c.id) as events,
       (select min(e.occurred_at)::date from cma.subscription_event e where e.tenant_id = c.tenant_id and e.connection_id = c.id) as first_event,
       (select count(*) from cma.subscription_change x where x.tenant_id = c.tenant_id and x.connection_id = c.id) as changes
from cma.integration_connection c
where c.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions') and c.adapter = 'juo' and c.status = 'active'
  and c.external_account_id = 'pulse4all-esp.myshopify.com';
reset role;
```
Expected: one row; `subscriptions` as Juo's admin counts for the store, `lines` about one to three per subscription, `variants` above 0, `first_event` the store's first event, `changes` 0 right after the first load. The next night's `ingest-reconcile` reads the store too (System health, Sources: its row with a reconcile of 03:30). **Records:** the outputs into `records/<addition>-prod-<date>/` in a separate pull request, written from your report (ids, counts and times only).

## 15.11 Store customers from each store's start (addition 0008zq)

Flash's Active customers and the Juo customer match need every store customer, not only those changed since 1 October 2026 (9.8's window): the GB store held 5,840 customers and matched every subscription (15.5, 0 unmatched), the NL store held 1,874 on 14 October 2026 and its subscriptions would mostly join nothing. One execution reads every store's customers from the store's start (Night default N5: `--from 2000-01-01`, before any store's first sale; a new start walks the customers anew, `created_at` ascending, paced by each shop's own cost bucket; the CH store is included and harmless, it has no customers). Orders stay as they are: Shopify's `read_orders` covers the last 60 days and `read_all_orders` is not granted (Open decisions, Shopify backfill window). Each customer not linked to a contact yet costs one HubSpot search at one per 400 ms (about seven minutes per thousand), within the CRM connection's daily floor: a paused run (`daily_floor`) is continued by the same command the next day, from its cursor. Unattended; 1 to 4 hours for the fourteen stores.

**Studio (cma-prod-pg)** (read only: the customers held per store, before)
```sql
set role cma_owner;
select s.handle, s.market, count(cu.id) as customers_held,
       count(cu.id) filter (where cu.orders_count >= 1) as with_an_order,
       count(cu.id) filter (where cu.crm_contact_source_id is not null) as linked_to_a_contact,
       min(cu.source_created_at)::date as oldest_created
from cma.commerce_store s
join cma.tenant t on t.id = s.tenant_id and t.slug = 'pulse4all-subscriptions'
left join cma.commerce_customer cu on cu.tenant_id = s.tenant_id and cu.connection_id = s.connection_id and cu.source_deleted_at is null
group by s.handle, s.market order by s.handle;
reset role;
```
Expected: fourteen rows; `pulse4all` near 5,840 with `oldest_created` years back; the others with `oldest_created` near October 2026 and far below their Shopify admin's customer count. Write them into the report.

**Terminal** (unattended; keep the tab open, or under `nohup` as 9.6)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;shopify;--object;commerce_customer;--from;2000-01-01'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` A `failed` execution: the finished line (the `backfill finished` read of 15.10 (f), with `jsonPayload.adapter="shopify"`) names the store and its code; the same command continues every store from its cursor. A store paused at the daily floor shows `backfill paused` with `daily_floor`: the same command tomorrow.

**Studio (cma-prod-pg)**: the customers block above again.

Expected: every store's `customers_held` close to the customer count in its Shopify admin (Customers), `oldest_created` near the store's first sales day and `linked_to_a_contact` grown (a customer without a contact in HubSpot stays unlinked, by design). Then 16.8's `linked_contact` backfill (its last block: the contacts the new links point to that the sweep's hourly window did not take in), and 15.10 (g)'s subscriptions block again: `without_customer` stays 0 and Data quality's `subscription_customer_unmatched` falls to the subscriptions whose customer the store itself no longer holds.

What stays open: the retention of the keyed phone hashes of customers older than a year (Open decisions, Indirect sales: no retention job exists for call data either), to settle with Yordi; the orders before 1 October 2026 (Open decisions, Order history before 1 October 2026).

## 15.12 Flash coverage per market (addition 0008zq)

16.8's coverage checks extended to every market, after 15.10 and 15.11. A market with a store and no subscriptions (ES, FI, IE, IT on 4 November 2026; NO until Juo is installed there) shows zeros on Flash, not "not set up": a source is set up for the tenant, not per market (`cma.flash_sources_of`: subscriptions set up when any subscriptions connection resolves to a store), the market list is the tenant's active markets (`cma.flash_page`), and a market filter without rows answers zero totals (`cma.flash_document_of`); verified against a local database with two stores, one empty (`docs/night-2026-11-05/local-records/db/flash-two-stores-one-empty.txt`), nothing to fix.

**Studio (cma-prod-pg)** (read only: subscriptions per store and status, the stores without a Juo connection, active customers per market, churn's ended statuses, payments)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select coalesce(s.handle, split_part(c.external_account_id, '.', 1)) as store, s.market, sb.status, count(*) as subscriptions,
       count(cu.id) as customer_held, min(sb.source_created_at)::date as oldest_created
from cma.subscription sb
join cma.integration_connection c on c.tenant_id = sb.tenant_id and c.id = sb.connection_id
left join cma.commerce_store s on s.tenant_id = sb.tenant_id and s.handle = split_part(c.external_account_id, '.', 1)
left join cma.commerce_customer cu on cu.tenant_id = sb.tenant_id and cu.connection_id = s.connection_id
     and cu.source_id = sb.customer_source_id and cu.source_deleted_at is null
where sb.tenant_id = (select id from t) and sb.source_deleted_at is null
group by 1, 2, 3 order by 1, 3;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select s.handle, s.market from cma.commerce_store s
where s.tenant_id = (select id from t)
  and not exists (select 1 from cma.integration_connection c
                  where c.tenant_id = s.tenant_id and c.adapter = 'juo' and c.status = 'active'
                    and split_part(c.external_account_id, '.', 1) = s.handle)
order by 1;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select s.market, count(distinct cu.id) as customers_held,
       count(distinct cu.id) filter (where exists (select 1 from cma.subscription sb
                                                   where sb.tenant_id = cu.tenant_id and sb.customer_source_id = cu.source_id and sb.source_deleted_at is null
                                                     and sb.status = any (cma.flash_active_statuses_of((select id from t))))) as with_an_active_subscription
from cma.commerce_store s
left join cma.commerce_customer cu on cu.tenant_id = s.tenant_id and cu.connection_id = s.connection_id and cu.source_deleted_at is null
where s.tenant_id = (select id from t)
group by 1 order by 1;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select cma.flash_ended_statuses_of((select id from t)) as churn_ended_statuses, cma.flash_active_statuses_of((select id from t)) as active_statuses;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select s.market, count(*) filter (where o.source_created_at >= now() - interval '30 days') as orders_30d,
       count(*) filter (where o.source_created_at >= now() - interval '30 days' and o.order_kind = 'renewal') as renewals_30d
from cma.commerce_store s
join cma.commerce_order o on o.tenant_id = s.tenant_id and o.connection_id = s.connection_id and o.source_deleted_at is null
where s.tenant_id = (select id from t)
group by 1 order by 1;
reset role;
```
Expected: the first result one row per store, status and market for the twelve Juo stores (no row for a store that sells nothing yet: rows for AT, BE, DE, DK, FR, GB, NL and SE on 4 November 2026), `customer_held` equal or close to `subscriptions` after 15.11; the second result `pulse4all-ch` (CH is not live) and `pulse4all-no` (no Juo yet); the third one row per market, `with_an_active_subscription` what Flash's Active customers shows per market (0 for a market without subscriptions); the fourth `{canceled,expired}` and the active statuses as Decision log 2 November 2026 left them; the fifth one row per market with orders in the last 30 days and the renewals among them (the stores without sales absent).

**Browser:** Reports → Flash with All markets: Active customers, Active subscriptions, Churn and Payments with figures (never "not set up"), the sources line with Subscriptions read a few minutes ago. Then each market that has subscriptions (AT, BE, DE, DK, FR, GB, NL, SE): the four overviews with that market's figures; open Active subscriptions → the breakdown per store, status and payment state against 15.10 (g). Then a market without subscriptions (ES, FI, IE, IT, and NO until Juo is installed there): zeros on Active subscriptions and Churn, Active customers 0 with the customers held in the breakdown, Payments with that store's orders (if any), no "not set up" card.

Expected: as written. After the next hourly take (`cma-snapshot-flash-hourly`): the watch's `source_stale` covers twelve subscriptions connections (0008zo: each connection's cadence from its own poll, five minutes, at least `flash.watch_stale_min_minutes`), so a store whose poll stops for a quarter of an hour raises one finding naming that connection and no other. **Records:** the outputs into `records/0008zq-prod-<date>/` with 15.10's.

# Phase 16. Flash in prod (addition 0008zn)

Written on 1 November 2026 for addition 0008zn and renumbered on 2 November 2026, after #209 took 0008zm (lead cohorts), before anything of Flash ran in dev or prod; changed on 3 November 2026 after the first dev run (`122` ran in dev on 2 November 2026; `123`'s block C could not finish on dev's shared core and its B3 failed on dev's collation alone, so block C now runs in local databases only and the speed is `124`'s, in prod). Two stacked pull requests carry it: #213 (brief B21a: `db/122_flash.sql`, `db/123_verify_flash.sql` and the read-only timing `db/124_time_flash.sql`, the snapshot job `cma-snapshot-flash`, the contact hold D2 in the ingest; branch `claude/sharp-newton-pxdg9t`) and #214 (brief B21b: Reports → Flash, its API and files; branch `claude/sharp-newton-pxdg9t-b21b`, stacked on #213, no migration). Flash reads the mirrors the CMA already holds (the stores, Juo, the asset register, HubSpot, the reviews) and stores one snapshot per tenant and business date from the first night on (`docs/architecture/data-model/0008.md`, Data model: Flash (addition 0008zn); `docs/architecture/flash-watch.md`). Read only towards every source: nothing is written to HubSpot, Shopify, Juo, Airtable or Trusted Shops. Order: dev on #213's branch (16.1 to 16.3); prod's migration before #213 is merged (16.4); the merge, the ingest and the take-in of linked contacts (16.5); the snapshot job (16.6); the gate and #214's merge with the on-screen checks (16.7); the coverage checks before the demo (16.8). 16.4 comes before the merge because the snapshot job and the ingest's contact hold need `122`, while `main`'s web and ingest read nothing it adds (122's header). 0008zm (lead cohorts, #209, `db/120_lead_cohorts.sql`) runs before 0008zn in each database: it ran in dev on 2 November 2026 (its verify `121_verify_lead_cohorts.sql` 22 PASS, then `113`, `95` and `41` again); 16.4 runs it in prod first when prod does not hold it yet. Every Studio block here is read only under `cma_owner` or a whole script run as your own login, so none needs the context block. The Terminal blocks run on your own terminal in `~/cma`.

**Data prerequisites** (each one limits what Flash shows, not whether it runs):
- Addition 0008zm in the database (lead cohorts, #209; it needs 0008zl, phase 15's (a) and (c)): `122` refuses to run without it (`addition 0008zm (120_lead_cohorts.sql) must run before 0008zn`).
- The NetSuite Customer ID on the HubSpot contact: the connection maps `contact_netsuite_id` as the contact's `netsuite` reference (7.3), and finance fills it. Once `commerce.required_contact_refs` names `netsuite`, a store customer with an order whose contact lacks it is a finding of `customer_required_ref_missing` (16.5 checks the mapping, 16.8 counts the gap).
- The NetSuite Internal ID on the register's record, the device's named id `ns_internal_id` (14.5 maps it). Once `assets.required_refs` names `ns_internal_id`, a device without it is a finding of `device_required_ref_missing`.
- Both requirements are empty for Pulse4all Subscriptions until NetSuite holds its customers and devices (Decision log, 3 Nov 2026): seed `02` writes them empty, Flash's Active customers shows "With every required reference" as not applicable, and neither check finds anything. On that day they are switched on through the Configuration API (`PUT /api/v1/configuration/settings`, `tenant.configure`; no Configuration page shows them yet) or Studio (`ns_internal_id`, `netsuite`); a rerun of the seed keeps the value set then. Expect the watch to open one `dq_rise` per check that day (a true rise: the records the checks now find).
- The store customers the CMA holds: phase 9's backfill read the customers changed since 1 October 2026, so Active customers and the NetSuite check are incomplete until each store's backfill from its start (Open decisions; 16.8).
- Juo's subscriptions per store: the GB store first (phase 15). Active subscriptions, Active customers and Churn cover only the stores whose subscriptions the CMA reads (Open decisions; 16.8).
- Orders from 1 October 2026 only (Open decisions, Order history before 1 October 2026), and test deals counted in Open deals until D25 (Open decisions).

## 16.1 Dev: the migration, its verify and the reruns

**Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zk' order by 1;
reset role;
```
Expected: `0008zk`, `0008zl` and `0008zm` (0008zm ran in dev on 2 November 2026). Without `0008zm`: `db/120_lead_cohorts.sql`, then `db/121_verify_lead_cohorts.sql` (`verdict | OK | 121_verify_lead_cohorts: 22 PASS, 0 FAIL`), then `113`, `95` and `41` again, as its header says, before going on. With `0008zn` already there (dev since 2 November 2026, about 18:18 UTC), run `122` again all the same: it changed on 3 November 2026 (a measure that does not apply is left out, never 0; Decision log, 3 Nov 2026), and it is rerunnable. `123`'s B27 needs the changed functions.

**File:** `db/122_flash.sql`: copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error. A second run ends the same and changes nothing.

**Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zm' order by 1;
reset role;
```
Expected: `0008zm` and `0008zn`.

**File:** `db/123_verify_flash.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run, in a new tab. Open the results dropdown at the verdict table.

Expected, in about ten seconds: rows `A1` to `A8` and the `B` rows (`B1` to `B27`) `ok`, `C1` to `C4` `skip` with `not run: volume off` (block C, the speed at a generated volume, runs in local databases only: dev's shared core cannot carry it), 43 rows, and `verdict | 0008zn verified | 123_verify_flash: 39 ok, 0 FAIL, 4 skip`. A `FAIL` row: report it with its detail rather than run it again.

**Studio (cma-dev-pg):** `123` again in the same tab, provoked: paste the script, press Ctrl+F, search `'verify.provoke', 'false'` and change only that `false` to `true`. Run.

Expected: every `A` and `B` row `FAIL`, `C1` to `C4` `skip`, `verdict | PROVOKED, NOT A PASS | 123_verify_flash: 0 ok, 39 FAIL, 4 skip`.

**File:** `db/124_time_flash.sql`: copy all of it. **Studio (cma-dev-pg):** paste and Run, in a new tab, unchanged. Read only (no addition, no write): per active tenant, as the application, it times every live overview and the landing and the first page of every list, the best of two. Whose user: the script picks it, the tenant's first active person holding `reports.view`, and its row `<tenant> acting as` names that user's id (never an email).

Expected, in under a minute: a first row `read only | info | a write in the timed part is refused (25006)`, then one row per read, `<tenant> overview <key>`, `<tenant> landing` and `<tenant> list <key> by <sort>` (23 per tenant whose people hold `reports.view`, after its `acting as` row; a tenant without one reads one `skip` row), each with its milliseconds against its budget, and a last row `verdict | PASS | 124_time_flash: <n> ok, 0 FAIL, <n> skip; worst <ms> ms (<read>)`. In dev this is for information only: dev is a shared core (as `91`'s B8), so a `FAIL` here is the tier, not Flash; prod decides (16.4). Copy the verdict row into the report.

**Studio (cma-dev-pg):** the earlier verifies of what `122` makes again (the settings trigger as 0008zm's with Flash's settings, the data-quality redefinition, the contact upsert, the scheduler's role), each pasted whole and Run, unchanged: `121_verify_lead_cohorts.sql`, `113_verify_assets.sql`, `95_verify_attempts_for_sales.sql`, `41_verify_lead_metrics.sql`, `119_verify_subscriptions.sql`, `105_verify_reviews.sql` and `81_verify_follow_up_snapshot.sql`.

Expected, each as it passed before this change: `verdict | OK | 121_verify_lead_cohorts: 22 PASS, 0 FAIL`, `verdict | 0008zi verified | 113_verify_assets: 25 ok, 0 FAIL`, `verdict | PASS | 36 PASS, 0 FAIL` (95), one row per tenant ending `PASS` (41), `verdict | PASS | 119_verify_subscriptions: 23 PASS, 0 FAIL`, `verdict | PASS | 105_verify_reviews: 27 PASS, 0 FAIL` and `verdict | PASS | 19 PASS, 0 FAIL` (81). Any `FAIL`: report the row and its detail.

**File:** `db/02_seed_pulse4all.sql`: copy all of it. **Studio (cma-dev-pg):** paste the whole script and Run, as your own login.

Expected: no error. It adds Pulse4all Subscriptions' Flash settings where the tenant has none yet, so a value changed on Configuration survives.

**Studio (cma-dev-pg)** (read only)
```sql
set role cma_owner;
select s.key, s.value from cma.tenant_setting s join cma.tenant t on t.id = s.tenant_id
where t.slug = 'pulse4all-subscriptions' and (s.key like 'flash.%' or s.key in ('assets.required_refs', 'commerce.required_contact_refs'))
order by 1;
reset role;
```
Expected, nine rows: `assets.required_refs | (empty)`, `commerce.required_contact_refs | (empty)`, `flash.active_subscription_statuses | active`, `flash.ended_subscription_statuses | canceled,expired`, `flash.file_max_rows | 50000`, `flash.id_list_retention_months | 84`, `flash.snapshot_local_time | 00:30`, `flash.watch_jump_min | 10`, `flash.watch_jump_pct | 20` (an empty value shows as an empty cell). A value other than these was set earlier and is kept: report it.

Only when the first two rows read `ns_internal_id` and `netsuite` (a run of the seed before 3 November 2026 wrote them): empty them, as the Decision log of 3 Nov 2026 asks until NetSuite holds the customers and devices.

**Studio (cma-dev-pg)**
```sql
set role cma_owner;
update cma.tenant_setting s set value = ''
from cma.tenant t
where t.id = s.tenant_id and t.slug = 'pulse4all-subscriptions'
  and s.key in ('assets.required_refs', 'commerce.required_contact_refs') and s.value <> '';
reset role;
```
Expected: `UPDATE 2`; then the block above again shows both rows empty.

## 16.2 Dev: the data map on #213's branch

Four tables (`cma.flash_snapshot_run`, `cma.flash_snapshot`, `cma.flash_snapshot_ids`, `cma.flash_watch_finding`) and ten reader views (the four tables' and six `dq_` views) are new; `docs/datamap/catalog.json` describes them on #213's branch. Until the snapshot is refreshed from dev, `verify:datamap` fails there, which is expected.

**Terminal** (in `~/cma`, after 16.1)
```bash
cd ~/cma && git fetch -q origin && git switch -q claude/sharp-newton-pxdg9t && git pull -q --ff-only && cma_db dev && psql "$PGCONN" -X -qAt -v ON_ERROR_STOP=1 -f tools/datamap/schema.sql > docs/datamap/schema.json && grep -o '"latest_migration" : "[^"]*"' docs/datamap/schema.json
```
Expected: `connected to cma as <your account>`, then `"latest_migration" : "0008zn"`.

**Terminal** (`~/cma`)
```bash
node tools/datamap/build.mjs && cd web && npm run verify:datamap; cd ~/cma
```
Expected: `datamap: wrote docs/datamap/index.html (102 tables, 158 views)`, then npm's two header lines and `datamap: PASS (102 tables, 158 views, all described; index.html current)` (four tables and ten views more than the 98 tables and 148 views after 0008zm).

**Terminal** (`~/cma`)
```bash
git add docs/datamap/schema.json docs/datamap/index.html && git commit -q -m "Data map: schema snapshot from dev after 0008zn" && git push -q origin HEAD:claude/sharp-newton-pxdg9t && git log -1 --format='%h %s'
```
Expected: `<short sha> Data map: schema snapshot from dev after 0008zn`; #213 now passes `verify:datamap`.

## 16.3 Dev: the ingest of #213, the HubSpot project, the linked contacts

The ingest of #213 reads a contact a store customer is linked to as a held contact (D2): the HubSpot read-back keeps its references fresh, the sweep's second read takes in the last hour's new links (newest first), the nightly reconcile those of its 26-hour look-back the sweep did not reach, and `ingest-backfill --object linked_contact` takes in once every contact linked before (`docs/ingest/README.md`, section Shopify, The linked contact is held).

**Terminal** (in `~/cma`, on #213's branch: dev only, with the branch warning)
```bash
cd ~/cma && git switch -q claude/sharp-newton-pxdg9t && git pull -q --ff-only && bash docs/ingest/deploy.sh dev --allow-branch
```
Expected: `WARNING: deploying dev from branch claude/sharp-newton-pxdg9t, not main (--allow-branch): image tag dea123f is a branch commit no review merged`, `== cma-ingest dea123f → p4a-cma-dev`, `image tag dea123f: the last commit under ingest/; HEAD is <16.2's sha>`, the image built once, a new revision and `health: {"ok":true,"version":"dea123f"}`. The line `note: no --tenant given` is harmless while dev's pepper secret exists. A later ingest commit on the branch changes the tag: the tag is the branch's last commit under `ingest/`.

**Terminal** (`~/cma`, the same branch)
```bash
bash docs/ingest/deploy.sh dev --jobs --allow-branch
```
Expected: the same warning, `== ingest jobs dea123f → p4a-cma-dev`, `image … exists (…); no build`, the job deploys and their schedules as before (#213 adds no ingest job).

**The HubSpot project: nothing to upload.** #213 changes nothing under `hubspot/`: `contact_netsuite_id` is among the contact properties the project subscribes to since its first version (11 October 2026; `VENDOR_SETUP.md` §1.3), and the D2 change is on the ingest's side only (its read-back now counts a linked contact as held, so the property's changes are read). An upload would go through CMA-067's workflow, which is not built (`hubspot/README.md`, Render, upload, install). The check:

**Browser:** live portal → Development → Projects → **CMA ingest dev** → the app → the webhooks tab.

Expected: among the contact subscriptions, `contact_netsuite_id` (property change), active. Missing: stop and report it (an app version would wait for CMA-067).

**Studio (cma-dev-pg)** (read only; counts only: the connection, how many contacts the store customers are linked to, and how many of them the CMA does not hold yet)
```sql
set role cma_owner;
select t.slug, c.id as hubspot_conn, c.name,
       count(distinct cu.crm_contact_source_id) as linked,
       count(distinct cu.crm_contact_source_id) filter (where k.id is null) as linked_not_held
from cma.integration_connection c
join cma.tenant t on t.id = c.tenant_id
left join cma.commerce_customer cu on cu.tenant_id = c.tenant_id and cu.crm_connection_id = c.id
     and cu.crm_contact_source_id is not null and cu.source_deleted_at is null
left join cma.crm_contact k on k.tenant_id = cu.tenant_id and k.connection_id = cu.crm_connection_id and k.source_id = cu.crm_contact_source_id
where c.adapter = 'hubspot' and c.status = 'active'
group by 1, 2, 3 order by 1;
reset role;
```
Expected: one row per active HubSpot connection in dev (the test portal's: `<hubspot conn>`), with `linked` and `linked_not_held` (small, or 0 where dev holds no linked store customers). Note `linked_not_held` (`<n>`).

**Terminal** (`<hubspot conn>` from the row above)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-dev --region=europe-west4 --wait --args=--connection,<hubspot conn>,--object,linked_contact
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Terminal** (the run's log line; counts and endpoint templates only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.object="linked_contact" AND (jsonPayload.message="backfill" OR jsonPayload.message="backfill paused")' --project=p4a-cma-dev --freshness=1h --limit=1 --format='value(jsonPayload.message,jsonPayload.fetched,jsonPayload.upserted,jsonPayload.skipped,jsonPayload.failed,jsonPayload.apiCalls,jsonPayload.api,jsonPayload.daily)'
```
Expected: one line (the job's own `backfill` line; the runner's later `backfill finished` line carries no `apiCalls`, `api` or `daily`, so the filter leaves it out): `backfill`, `fetched` `<n>`, `upserted` `<n>` less the contacts HubSpot no longer has (`skipped`), `failed` 0 (the run did not fail), `apiCalls` `<n>`/100 rounded up, `api` with `POST /crm/v3/objects/contacts/batch/read` (one batch read per 100 contacts), and `daily` (`{limit, remaining}`, or `not_received`). With `<n>` 0: `fetched` 0 and the last three fields empty. The same command again reads nothing (its cursor is done; `--again` walks it again). The Studio block above again: `linked_not_held` 0, or the `skipped` contacts.

## 16.4 Prod: the migration, its verify, the rerun and the seed (before #213 is merged)

0008zm (lead cohorts) runs in prod before 0008zn, then `122` runs in prod before #213's merge: `main`'s web and ingest run unchanged on it, and the merge's snapshot job and ingest need it. Of the reruns, `113` and `41` run in prod: `121`, `95`, `119`, `105` and `81` refuse a database without the dev seed (dev only; 16.1 ran them).

**Terminal** (point-in-time recovery on, as before every prod migration)
```bash
gcloud sql instances describe cma-prod-pg --project=p4a-cma-prod --format="value(settings.backupConfiguration.pointInTimeRecoveryEnabled,settings.backupConfiguration.transactionLogRetentionDays)"
```
Expected: `True	7`.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zk' order by 1;
reset role;
```
Expected: `0008zk`, `0008zl` and, when lead cohorts already ran in prod, `0008zm`. With `0008zn` already there, stop and report it. Without `0008zl`: phase 15's (c) first.

**0008zm first, when the row above lacks it.** **Studio (cma-prod-pg):** `db/120_lead_cohorts.sql` as one script, as your own login. Expected: no error. Its verify `121_verify_lead_cohorts.sql` and the rerun `95` are dev only (22 PASS and 36 PASS in dev on 2 November 2026); in prod `113` and `41` follow it, as below for `122`. Then the same block again: `0008zk`, `0008zl` and `0008zm`. Without `0008zm`, `122` stops with `addition 0008zm (120_lead_cohorts.sql) must run before 0008zn`.

**Studio (cma-prod-pg):** `db/122_flash.sql` as one script, as your own login.

Expected: no error. A second run ends the same.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select version from cma.schema_migration where version >= '0008zm' order by 1;
reset role;
```
Expected: `0008zm` and `0008zn`.

**Studio (cma-prod-pg):** `db/123_verify_flash.sql`, pasted whole and Run, unchanged (block B works on throwaway tenants inside subtransactions that roll back, so nothing stays; block C is off). Here the snapshot job does not exist yet. When `123` runs again in prod after 16.6, start it away from minute 20 of the hour, so that it does not overlap the job's hourly take.

Expected: rows `A1` to `A8` and the `B` rows (`B1` to `B27`) `ok`, `C1` to `C4` `skip` with `not run: volume off` (the speed on prod's own data is `124`'s, next), and `verdict | 0008zn verified | 123_verify_flash: 39 ok, 0 FAIL, 4 skip`.

**Studio (cma-prod-pg):** `db/124_time_flash.sql`, pasted whole and Run, unchanged: the speed proof on real data and the dedicated core. Read only (no addition, no write), so it can run again at any time, away from minute 20 once the job exists (16.6). Per active tenant it acts as the application and as the tenant's first active person holding `reports.view`; the row `<tenant> acting as` names that user's id (never an email). It stops starting reads at 240 seconds; a read already running is not cut, and a read that fails reads `FAIL` with its SQLSTATE while the others run. Studio runs it as one transaction: the reads run in a read-only part that the script rolls back, so nothing they do stays and the script ends read-write (`read only` row `FAIL`: a write was not refused; `the timed part` row `FAIL`: it ended early, the rows before it kept).

Expected, in under a minute: a first row `read only | info | a write in the timed part is refused (25006)`, then per tenant whose people hold `reports.view` an `acting as` row (`info`, the user's id) and 23 rows `ok` (11 overviews, the landing, 11 lists; the flows over the previous calendar month), each `<ms> ms (best of 2) against <budget> ms`, and `verdict | PASS | 124_time_flash: <n> ok, 0 FAIL, <n> skip; worst <ms> ms (<read>)`. The budgets (Decision log, 3 November 2026): 1,500 ms for an overview and the landing, 800 ms for a first page of a list, 2,500 ms for data quality's overview and list. **A `FAIL` on data quality alone** (its overview, its list or both) is a known exception until its figures are stored (backlog CMA-087): its live read runs every check and can exceed 2,500 ms under load. Record it with its milliseconds and do not rerun; the verdict then reads `FAIL | 124_time_flash: <n> ok, 1 FAIL, <n> skip` (or 2 FAIL), and the prod record names the exception. Any other `FAIL` names a read over its budget: report it with its milliseconds rather than run it again. **Records:** every row of `124` into the report.

**Studio (cma-prod-pg):** `db/113_verify_assets.sql`, then `db/41_verify_lead_metrics.sql`, each pasted whole and Run, unchanged.

Expected: `verdict | 0008zi verified | 113_verify_assets: 25 ok, 0 FAIL`, and for `41` one row per tenant ending `PASS`. Copy `113`'s C1 detail (the page's and the list's milliseconds) into the report.

**Studio (cma-prod-pg):** `db/02_seed_pulse4all.sql` as one script, as your own login.

Expected: no error.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select s.key, s.value from cma.tenant_setting s join cma.tenant t on t.id = s.tenant_id
where t.slug = 'pulse4all-subscriptions' and (s.key like 'flash.%' or s.key in ('assets.required_refs', 'commerce.required_contact_refs'))
order by 1;
reset role;
```
Expected: the nine rows of 16.1, the first two `assets.required_refs | (empty)` and `commerce.required_contact_refs | (empty)` (prod never ran the seed's Flash block before, so it writes them empty). **Records:** the outputs of 16.1 and 16.4 into the report.

## 16.5 Prod: the merge of #213, the ingest, the HubSpot project, the linked contacts

**Browser:** Martin reviews and squash-merges #213 on GitHub (16.1 to 16.4 done, every verify green). The merge touches `web/` (the snapshot job, the job's label on System health), so Cloud Build trigger `cma-web-main` builds and deploys the web to prod.

**Terminal** (`docs/RUNBOOK.md` 3; about four minutes after the merge)
```bash
gcloud builds list --project=p4a-cma-prod --region=europe-west4 --limit=3 --format="table(status,substitutions.SHORT_SHA,createTime.date('%H:%M'))"
```
Expected: `SUCCESS` with the merge's short sha on top. Note it: `<merge sha>` (16.6).

**Terminal** (in `~/cma`, on `main` after the merge; `--front` with the service, never with `--jobs`)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the jobs on the same image (`no build`), the schedules unchanged.

**The HubSpot project: nothing to upload** (as 16.3: no change under `hubspot/`; an upload would go through CMA-067).

**Browser:** live portal → Development → Projects → **CMA ingest prod** → the app → the webhooks tab.

Expected: among the contact subscriptions, `contact_netsuite_id` (property change), active. Missing: stop and report it.

**Studio (cma-prod-pg)** (read only; the contact references the connection maps, then the linked contacts, counts only)
```sql
set role cma_owner;
select c.id as hubspot_conn, f.ref_system, f.source_property, f.slot
from cma.integration_connection c
join cma.tenant t on t.id = c.tenant_id
join cma.connection_field f on f.tenant_id = c.tenant_id and f.connection_id = c.id and f.entity = 'contact' and f.field = 'ref'
where t.slug = 'pulse4all-subscriptions' and c.adapter = 'hubspot' and c.status = 'active'
order by 2, 4;
select t.slug, c.id as hubspot_conn, c.name,
       count(distinct cu.crm_contact_source_id) as linked,
       count(distinct cu.crm_contact_source_id) filter (where k.id is null) as linked_not_held
from cma.integration_connection c
join cma.tenant t on t.id = c.tenant_id
left join cma.commerce_customer cu on cu.tenant_id = c.tenant_id and cu.crm_connection_id = c.id
     and cu.crm_contact_source_id is not null and cu.source_deleted_at is null
left join cma.crm_contact k on k.tenant_id = cu.tenant_id and k.connection_id = cu.crm_connection_id and k.source_id = cu.crm_contact_source_id
where c.adapter = 'hubspot' and c.status = 'active'
group by 1, 2, 3 order by 1;
reset role;
```
Expected: three rows for the live portal's connection (`<hubspot conn>`): `netsuite | contact_netsuite_id`, `shopify | contact_shopify_id_1 | 1` and `shopify | contact_shopify_id_2 | 2` (7.3); on 3 December 2026 the live portal held `contact_shopify_id_1` but not `contact_shopify_id_2` although slot 2 is mapped, so the ref lookup names slot 1 only and logs `hubspot contact property missing` for slot 2 (open for Martin: create the property in HubSpot or drop slot 2 from the connection's ref fields). No `netsuite` row: report it. It is needed before `commerce.required_contact_refs` is switched on to `netsuite` (Decision log, 3 Nov 2026); while that setting is empty no customer is a finding of `customer_required_ref_missing`. Then one row per active HubSpot connection: for `pulse4all-subscriptions`, `linked` (the distinct contacts of 9.8's bridge check, over every store) and `linked_not_held` (`<n>`), the contacts the take-in reads. Note `<n>`.

**The API calls.** The take-in costs one batch read per 100 contacts: `<n>`/100 rounded up (30,000 linked contacts are 300 requests), paced at half of HubSpot's limits. The portal's daily limit is shared by every app of the portal; on 18 October 2026 the app's 173,444 calls in 24 hours were 17% of it (phase 12), so a few hundred requests do not move it. The backfill still watches the **daily floor** (`docs/ingest/README.md`, API budget): once the remaining daily calls fall below `api_daily_floor_pct` (25% by default) of the limit, it sends no further request, finishes its run as succeeded with error `daily_floor`, logs `backfill paused` and exits 0; the same command later continues from its cursor.

**Terminal** (`<hubspot conn>` from the row above)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<hubspot conn>,--object,linked_contact
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`

**Terminal** (the run's log line: its calls and the daily limit HubSpot stated; counts and endpoint templates only)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.object="linked_contact" AND (jsonPayload.message="backfill" OR jsonPayload.message="backfill paused")' --project=p4a-cma-prod --freshness=1h --limit=1 --format='value(jsonPayload.message,jsonPayload.fetched,jsonPayload.upserted,jsonPayload.skipped,jsonPayload.failed,jsonPayload.apiCalls,jsonPayload.api,jsonPayload.daily)'
```
Expected: one line (the job's own `backfill` line; the runner's later `backfill finished` line carries no `apiCalls`, `api` or `daily`, so the filter leaves it out): `backfill`, `fetched` `<n>`, `upserted` `<n>` less the contacts HubSpot no longer has (`skipped`), `failed` 0, `apiCalls` `<n>`/100 rounded up, `api` with `POST /crm/v3/objects/contacts/batch/read` and that count, and `daily` with `limit` and `remaining`, `remaining` above a quarter of `limit`. Copy `apiCalls` and `daily` into the report. `backfill paused` instead of `backfill`: the floor was reached; run the execution again the next day (it continues where it paused). `daily` `not_received`: HubSpot sent no daily headers and the floor cannot pause (12.2); the next day's count below shows the cost instead.

**Studio (cma-prod-pg)** (read only)
```sql
set role cma_owner;
select job, stream, status, error, counts, started_at, finished_at from cma.sync_run
where connection_id = '<hubspot conn>' and job = 'backfill' and stream = 'linked_contact' order by started_at desc limit 3;
reset role;
```
Expected: one row `backfill | linked_contact | succeeded` with no error (`daily_floor`: paused, as above) and `fetched` and `upserted` as the log line. The previous Studio block again: `linked_not_held` 0, or the `skipped` contacts. From now on the sweep's second read takes in each new link within the hour.

**Browser** (the next day): live portal → Development → Monitoring → the app **CMA ingest prod** → API calls, the last 24 hours.

Expected: the app's usual daily count (12.3) plus the take-in's `apiCalls`. Write both into the report.

## 16.6 Prod: the snapshot job, its first run and System health

The job `cma-snapshot-flash` runs on the web image, so it is deployed once the image of #213's merge exists (16.5's build `SUCCESS`): `docs/scheduler/deploy-flash.sh` creates or updates the job (pool of 1, `CMA_DB_POOL_MAX=1`, no task retries) and the Cloud Scheduler job `cma-snapshot-flash-hourly` (`20 * * * *`, UTC). Each run visits every tenant; the database takes a tenant's latest due date (a date is due the day after it at `flash.snapshot_local_time`, 00:30) once, and answers `taken` for a date it holds. The first run takes yesterday at once, marked `late` when it runs more than an hour after yesterday's due time (today 00:30), with the mirrors as they are at that run and its stock figures measured against yesterday; from the next night on the take runs at 01:20 Amsterdam time, on time. A date the job never reaches while it is the latest due one is recorded as `missed` by the next take and never taken. Dev first, then prod.

**Terminal** (in `~/cma`, on `main`; `<merge sha>` from 16.5)
```bash
git switch -q main && git pull -q --ff-only && bash docs/scheduler/deploy-flash.sh dev <merge sha>
```
Expected: gcloud's confirmations of the job, the invoker binding and the schedule, then `job cma-snapshot-flash on europe-west4-docker.pkg.dev/p4a-cma-prod/cma/web:<merge sha>, schedule cma-snapshot-flash-hourly hourly at minute 20 (UTC) in p4a-cma-dev` and the lines `run it now:`, `its log:` and `pause it:`. Dev takes its first date at the next minute 20.

Since addition 0009e (#250) the script runs the job every minute on the schedule `cma-snapshot-flash-minutely`, and deletes `cma-snapshot-flash-hourly` where it still exists: a rerun of this step prints `schedule cma-snapshot-flash-minutely every minute` (docs/scheduler/deploy-flash.sh).

**Terminal**
```bash
bash docs/scheduler/deploy-flash.sh prod <merge sha>
```
Expected: the same for `p4a-cma-prod`.

**Terminal** (the first run now, rather than at the next minute 20)
```bash
gcloud run jobs execute cma-snapshot-flash --project=p4a-cma-prod --region=europe-west4 --wait
```
Expected: `Execution [cma-snapshot-flash-…] has successfully completed.` A failed execution means a tenant failed: the next block names it.

**Terminal** (its log: one line per tenant, ids, dates and counts only)
```bash
gcloud logging read 'resource.type=cloud_run_job AND resource.labels.job_name=cma-snapshot-flash AND jsonPayload.message="snapshot-flash"' --project=p4a-cma-prod --freshness=1h --limit=10 --format='value(jsonPayload.tenant_id,jsonPayload.date,jsonPayload.taken,jsonPayload.reason,jsonPayload.rows,jsonPayload.ids,jsonPayload.watch_opened,jsonPayload.duration_ms,jsonPayload.error)'
```
Expected: one line per tenant with a scheduler user: its id, yesterday's date, `True`, no reason, `rows` above 0 for Pulse4all Subscriptions, `ids` above 0 only when yesterday was a month's last day, `watch_opened` usually 0, `duration_ms` (well under the job's 240,000 ms statement timeout), no error. An `ERROR` line names its code: report it.

**Studio (cma-prod-pg)** (read only; counts, codes and dates only)
```sql
set role cma_owner;
select t.slug, r.snapshot_date, r.status, r.due_at, r.late, r.error, r.watch_error, r.missed_before, r.finished_at - r.started_at as took, r.counts,
       (select string_agg(k || '=' || (r.sources -> k ->> 'set_up'), ' ' order by k) from jsonb_object_keys(r.sources) k) as set_up,
       r.settings ->> 'timezone' as zone
from cma.flash_snapshot_run r join cma.tenant t on t.id = r.tenant_id
order by r.started_at desc limit 4;
select t.slug, j.status, j.error, j.counts ->> 'taken' as taken, j.counts ->> 'rows' as rows, j.started_at
from cma.sync_run j join cma.tenant t on t.id = j.tenant_id
where j.job = 'flash_snapshot' order by j.started_at desc limit 4;
select t.slug, f.kind, f.overview, f.dims, f.measure, f.value, f.threshold
from cma.flash_watch_finding f join cma.tenant t on t.id = f.tenant_id
where f.state = 'open' order by 1, 2;
reset role;
```
Expected:
- the runs: per tenant one row with `snapshot_date` yesterday, `status` `succeeded`, `due_at` today 00:30 Amsterdam time (23:30 UTC the day before, in winter), `late` true when the run came after 01:30 and false for a scheduled 01:20 run, no error and no `watch_error`, `missed_before` 0 (the first take has no earlier one), `took` under a minute, `counts` with the eleven overviews (`churn`, `customers`, `data_quality`, `installed_base`, `open_deals`, `open_tasks`, `open_tickets`, `orders`, `payments`, `reviews`, `subscriptions`; the rows stored for each) and `ids_expired` 0, plus `ids_customer`, `ids_subscription` and `ids_device` when the date is a month's last day; for `pulse4all-subscriptions`, `set_up` `assets=true commerce=true crm=true reviews=true subscriptions=true` (`subscriptions=false` until phase 15's connection exists), every overview of a set-up source at least 1 (its totals row) and `zone` `Europe/Amsterdam`; for a tenant without a source, that source's overviews 0 (a source not set up gives no figures, never zeros);
- the job's rows: per tenant `succeeded`, no error, `taken` 1 and `rows` as the run's counts summed;
- the watch: no row, or a `source_stale` row for a source whose last successful read is older than three of its cadences (report it with its `dims`); `jump`, `flow_zero`, `snapshot_missing` and `dq_rise` need an earlier snapshot and cannot appear on the first take.

**Browser:** Workspace → Configuration → System health.

Expected: the row **Flash snapshot** with its last run succeeded (its counts `taken 1` and the rows, `late 1` for a first run after 01:30); a later hourly run that found its date held shows `already 1`, succeeded. System health's counts column shows only counts above 0. **Records:** the outputs of 16.5 and 16.6 into the report.

## 16.7 Gate, the merge of #214 and the on-screen checks

**Gate** (Martin confirms, before the merge): Yordi has had the heads-up on Flash downloads (Decision log and Open decisions, 1 November 2026): who may download (the page's permission, `reports.view` or `performance.team`), what a file holds (ids, statuses, amounts, codes and the CRM's links; never a name, email, phone or address), at most 50,000 records per file (`flash.file_max_rows`), and every download recorded in the audit log (who, which overview, which filters, how many rows; never a row). Write the date of the heads-up into the report. Not given: stop here. Merging #214 deploys the page to prod at once.

**Browser:** #214 on GitHub: its base is `main` (GitHub retargets it when #213's branch is deleted after the merge; otherwise Edit → base `main`). Martin reviews and squash-merges it. Its diff may list #213's files again; `main` already holds them, so the squash brings only what #214 adds.

Expected: merged; Cloud Build trigger `cma-web-main` starts (the merge touches `web/`).

**Terminal** (`docs/RUNBOOK.md` 3)
```bash
gcloud builds list --project=p4a-cma-prod --region=europe-west4 --limit=3 --format="table(status,substitutions.SHORT_SHA,createTime.date('%H:%M'))"
```
Expected: `SUCCESS` with #214's merge sha on top (`<web sha>`).

**Terminal** (dev on the merge's image; `docs/RUNBOOK.md` 4)
```bash
sha=<web sha> && gcloud run services update cma-web --project=p4a-cma-dev --region=europe-west4 --image=europe-west4-docker.pkg.dev/p4a-cma-prod/cma/web:$sha 2>&1 | tail -1
```
Expected: `Service URL: …`, dev's address.

**Terminal** (the proxy and the health check; `docs/RUNBOOK.md` 4)
```bash
pkill -f "run services proxy"; gcloud run services proxy cma-web --project=p4a-cma-dev --region=europe-west4 --port=8080 >/tmp/proxy.log 2>&1 & sleep 6; curl -s localhost:8080/api/health; echo
```
Expected: the health answer with `version` `<web sha>`, `auth` mock and `data` api.

**Browser** (dev): `http://localhost:8080/reports/flash?as=analyst`.

Expected:
- **The landing:** Flash first under Reports; the top line with **As of** (Now; key A), **Market** (All markets; key K) and **Last read** per source (Shop, Subscriptions, Asset register, Customer records, Reviews: a time for a read today, a weekday, date and time for an earlier day, `not read yet` or `not set up`); the **Watch** strip only while a finding is open; eleven cards, keys 1 to 9, 0 and Q (Active customers, Active subscriptions, Installed base, Churn, Orders, Payments, Open deals, Open tickets, Open tasks, Reviews, Data quality), each with its headline, the badge **Proposed** and its change line (`Nothing to compare with yet` until a second snapshot; a flow card, Churn, Orders, Payments or Reviews, says "So far; compared once the period is complete" for Today, This week and This month, and for Yesterday until every source feeding it was read after midnight: Orders and Payments from the stores' reconcile at 03:30).
- **Every overview** (each key in turn, back with **All overviews**): the **Totals**, **Per market** bars, each **Breakdown** with its **Total** row; **Records** below, 500 a page; a count cell opens its records (`Records for …`, **Show all records**); the period bar on Churn, Orders, Payments and Reviews only; X (**Download records**) gives `flash-<overview>-all-<YYYY-MM-DDTHHmm>.csv` with `as_of` and `filters` as its first two columns; **Download breakdown** gives the breakdown. A source dev has not set up says `<source> is not set up for this business line, so there are no figures here.` in place of figures, never zeros.
- **Data quality** (Q): every check with **Findings**, **Fixed in** and **Trend**; a check opens its records, with a link for a CRM record only.
- **As of:** dev's snapshot date (16.6) shows that day's figures; a date before it says `No snapshot for this date` or `Snapshots start on <date>`; a past date that is not a month end shows `Records of a past date are kept for month ends only. Choose Now or a month end to see them.`
- Nowhere a name, email, phone or address.

**Browser** (prod): `https://workspace.pulse4all.app/reports/flash`, signed in as yourself (`?as=` is dev only; IAP ignores it).

Expected: the same pages with prod's figures; As of offers 16.6's date; every set-up source shows its last read. Download one overview's records and one breakdown.

**Studio (cma-prod-pg)** (read only: the downloads just made, in the audit log)
```sql
set role cma_owner;
select changed_at, new_row ->> 'overview' as overview, new_row ->> 'part' as part, new_row ->> 'market' as market, new_row ->> 'rows' as rows
from cma.audit_log where table_name = 'flash_file' order by changed_at desc limit 3;
reset role;
```
Expected: one row per download you made, newest first, with its overview, part (`rows` or `breakdown`), market (empty for all markets) and the number of rows the file held.

## 16.8 Before the demo: the coverage checks

Flash shows what the mirrors hold. These counts say how much of each source that is; none returns a customer row. Run them in prod after 16.6 and compare with the owning systems' own counts.

**Studio (cma-prod-pg)** (read only: the store customers held per store)
```sql
set role cma_owner;
select s.handle, s.market, count(cu.id) as customers_held,
       count(cu.id) filter (where cu.orders_count >= 1) as with_an_order,
       count(cu.id) filter (where cu.crm_contact_source_id is not null) as linked_to_a_contact,
       min(cu.source_created_at)::date as oldest_created
from cma.commerce_store s
join cma.tenant t on t.id = s.tenant_id and t.slug = 'pulse4all-subscriptions'
left join cma.commerce_customer cu on cu.tenant_id = s.tenant_id and cu.connection_id = s.connection_id and cu.source_deleted_at is null
group by s.handle, s.market order by s.handle;
reset role;
```
Good result: one row per store (14), each `customers_held` close to the customer count in that store's Shopify admin (Customers) and `oldest_created` near the store's first sales day, years back. A store far below Shopify's count, or with `oldest_created` near October 2026, holds only the customers changed since 1 October (9.8's window): it needs the backfill from its start (the end of this section).

**Studio (cma-prod-pg)** (read only: Juo's subscriptions per store and status, then the stores without a Juo connection)
```sql
set role cma_owner;
select coalesce(s.handle, split_part(c.external_account_id, '.', 1)) as store, sb.status, count(*) as subscriptions,
       count(cu.id) as customer_held, min(sb.source_created_at)::date as oldest_created
from cma.subscription sb
join cma.tenant t on t.id = sb.tenant_id and t.slug = 'pulse4all-subscriptions'
join cma.integration_connection c on c.tenant_id = sb.tenant_id and c.id = sb.connection_id
left join cma.commerce_store s on s.tenant_id = sb.tenant_id and s.handle = split_part(c.external_account_id, '.', 1)
left join cma.commerce_customer cu on cu.tenant_id = sb.tenant_id and cu.connection_id = s.connection_id
     and cu.source_id = sb.customer_source_id and cu.source_deleted_at is null
where sb.source_deleted_at is null
group by 1, 2 order by 1, 2;
select s.handle from cma.commerce_store s
join cma.tenant t on t.id = s.tenant_id and t.slug = 'pulse4all-subscriptions'
where not exists (select 1 from cma.integration_connection c
                  where c.tenant_id = s.tenant_id and c.adapter = 'juo' and c.status = 'active'
                    and split_part(c.external_account_id, '.', 1) = s.handle)
order by 1;
reset role;
```
Good result: per store whose Juo connection exists (`pulse4all`, the GB store, after phase 15), one row per status with the counts Juo's admin shows, `customer_held` close to `subscriptions` (the gap is `subscription_customer_unmatched` on Data quality, high until that store's customers are held from its start) and `oldest_created` near the store's move to Juo. The second result lists the stores without a Juo connection (13 after the GB pilot): each is phase 15 for that store (below).

**Studio (cma-prod-pg)** (read only: the devices in the field per market, and whether their subscription and customer references join)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
sub as (select distinct sb.source_id from cma.subscription sb where sb.tenant_id = (select id from t) and sb.source_deleted_at is null),
cust as (select distinct cu.source_id from cma.commerce_customer cu where cu.tenant_id = (select id from t) and cu.source_deleted_at is null)
select coalesce(d.market, 'unknown') as market, count(*) as field_devices,
       count(d.subscription_ref) as with_subscription_ref, count(sub.source_id) as subscription_joins,
       count(d.customer_ref) as with_customer_ref, count(cust.source_id) as customer_joins,
       count(*) filter (where sub.source_id is not null and cust.source_id is not null) as both_join
from cma.device d
join cma.device_status st on st.tenant_id = d.tenant_id and st.key = d.device_status_key and st.is_in_field
left join sub on sub.source_id = d.subscription_ref
left join cust on cust.source_id = d.customer_ref
where d.tenant_id = (select id from t) and d.source_deleted_at is null
group by 1 order by 1;
reset role;
```
Good result: per market, `with_subscription_ref` close to `field_devices` (the rest is `field_device_without_subscription_ref`, fixed in the register); for GB, `subscription_joins` close to `with_subscription_ref` (the gap is `device_subscription_ref_unknown`), and 0 for a market whose store's subscriptions are not read yet (phase 15 per store); `customer_joins` close to `with_customer_ref` once the store's customers are held from its start; `both_join` the devices whose chain from device to subscription to customer Flash can follow.

**Studio (cma-prod-pg)** (read only: the contacts held and the store customers with an order, with the NetSuite Customer ID)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
ns as (select distinct r.contact_id from cma.crm_contact_ref r where r.tenant_id = (select id from t) and r.system = 'netsuite'),
held as (select k.id, k.connection_id, k.source_id from cma.crm_contact k where k.tenant_id = (select id from t) and k.source_deleted_at is null)
select 'contacts held' as scope, count(*) as records, count(ns.contact_id) as with_netsuite_ref
from held left join ns on ns.contact_id = held.id
union all
select 'store customers with an order, linked to a contact', count(*), count(ns.contact_id)
from cma.commerce_customer cu
left join held on held.connection_id = cu.crm_connection_id and held.source_id = cu.crm_contact_source_id
left join ns on ns.contact_id = held.id
where cu.tenant_id = (select id from t) and cu.source_deleted_at is null and cu.crm_contact_source_id is not null
  and coalesce(cu.orders_count, 0) >= 1;
reset role;
```
Good result, once NetSuite holds the customers: on the second row `with_netsuite_ref` close to `records`: finance has filled the NetSuite Customer ID on the HubSpot contact of every customer with an order. Until then `with_netsuite_ref` stays near 0 and `commerce.required_contact_refs` is empty (Decision log, 3 Nov 2026), so Data quality shows no `customer_required_ref_missing`. Once it is switched on to `netsuite`, `records` less `with_netsuite_ref` is the number of `customer_required_ref_missing` findings Flash's Data quality (Q) shows; its list names the records to fix in HubSpot (Fixed in: Customer records), and those whose value is `contact_not_held` are fixed in the Workspace (16.5's take-in). The first row is wider: contacts held for deals, tickets, emails and threads need no NetSuite ID.

**Studio (cma-prod-pg)** (read only: the open deals and tickets, as Flash counts them and as the CMA holds them)
```sql
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions')
select 'open deals in Flash' as scope, count(*) as records, min(d.created_at)::date as oldest_open
from cma.counted_deals_of((select id from t), null, null) d where not d.is_closed
union all
select 'open tickets in Flash', count(*), min(k.created_at)::date from cma.open_tickets_of((select id from t)) k
union all
select 'open ' || r.record_type || 's held', count(*), min(r.source_created_at)::date
from cma.crm_record r
where r.tenant_id = (select id from t) and r.record_type in ('deal', 'ticket') and not r.is_closed and r.source_deleted_at is null
group by r.record_type;
select cma.setting_of(id, 'intake.start_date') as intake_start_date from cma.tenant where slug = 'pulse4all-subscriptions';
reset role;
```
Good result: Flash's open deals at most the open deals held, with `oldest_open` on or after `intake_start_date` (Open deal counts the deals of counted pipelines created from that date, by definition), and close to HubSpot's own count of open deals in those pipelines created since that date. Flash's open tickets close to the open tickets held, `oldest_open` the oldest open ticket of the counted pipelines. HubSpot showing older open tickets than that: they were not changed since 7.8's backfill start, and 7.8's `ticket` backfill with an earlier `--from` takes them in.

**Per store, Juo** (a store in the second result of the subscriptions check, or a market with `subscription_joins` 0): phase 15 for that store, with its own key `ingest-juo-<handle>-key` and its own connection, the store's handle in place of `pulse4all` (Open decisions, Rolling out the other 13 stores). One sitting per store, 15.4 to 15.7, before 03:30.

**Per store, the customers from the store's start** (a store whose customers check falls short): 9.8's customer backfill with an earlier `--from`, the store's first sales day (the start date is an Open decision: A backfill of `commerce_customer` from each store's start). `<shop conn>` is the store's connection (9.6's `line`, or `connection_id` of `cma.commerce_store` for its handle).

**Terminal** (one store at a time)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<shop conn>,--object,commerce_customer,--from,<YYYY-MM-DD>
```
Expected: `Execution [ingest-backfill-…] has successfully completed.` A failed execution is run again with the same arguments: it continues from its cursor. Each customer not linked yet costs one HubSpot search, one per 400 ms (about seven minutes per thousand customers; 9.8), so run the stores one after the other and read the next day's HubSpot count (16.5's last block). Then the customers check again: that store's `customers_held` near Shopify's count and `oldest_created` near its start.

After the stores' backfills, the contacts the new links point to that the sweep's hourly window did not take in:

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args=--connection,<hubspot conn>,--object,linked_contact,--again
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`; 16.5's log line with `fetched` the linked contacts not held yet and `apiCalls` that number/100 rounded up. Then the NetSuite check again.

**Records:** the outputs of 16.1 to 16.8 into `records/0008zn-dev-<date>/` and `records/0008zn-prod-<date>/` in a separate pull request, written from your report (ids, counts and times only; no key or personal data).

# Phase 17. Juo as a full source, Part A (addition 0009za, brief B39a)

One step at a time; each says where it runs and what to expect. Run in dev and prod on 20 November 2026
(`records/0009za-dev-2026-11-20` and `records/0009za-prod-2026-11-20`, written from Martin's report); 17.2, 17.4, 17.5
and 17.6 were corrected afterwards where the run differed.

## 17.1 Browser: a read-only key per store, if Juo offers one
**Browser** (Juo admin, each store → Settings → Integrations → API keys): look whether a key can be limited to reading.
Expected: either a read-only option (then rotate each store's key to a read-only one, following phase 15's procedure for the secret `ingest-juo-<handle>-key`), or none (then nothing changes: the client's allow-list stays the guard). Report which.

## 17.2 Terminal: the branch, the migration and its verify in dev
**Terminal** (~/cma)
```bash
gh pr checkout <PR> && git log --oneline -1
```
Expected: the PR's last commit.

**Terminal**
```bash
run_migration dev 202_subscription_lines.sql 203_verify_subscription_lines.sql 0009za-dev-$(date +%F) 119_verify_subscriptions.sql 14_verify_tenant_settings.sql 27_verify_configuration.sql 33_verify_intake_core.sql 69_verify_email_activity.sql 73_verify_follow_up.sql 75_verify_forms_reporting.sql 79_verify_system_health.sql 101_verify_definitions_calls.sql 105_verify_reviews.sql 107_verify_review_reference_guard.sql 109_verify_legacy_call_outcome.sql 113_verify_assets.sql 115_verify_asset_sync.sql 121_verify_lead_cohorts.sql 123_verify_flash.sql 137_verify_flash_insights.sql 179_verify_job_reads.sql 185_verify_active_device_bands.sql
```
Expected: 202 ends with `COMMIT` and `RESET`; 203's last row `verdict | PASS | 203_verify_subscription_lines: 26 PASS, 0 FAIL`; provoked `PROVOKED, NOT A PASS | 203_verify_subscription_lines: 0 PASS, 26 FAIL`; each rerun as it passed before (119 `23 PASS`, the others their usual counts); `records clean`. 117 (heavy, 21 checks) is also named: run it on its own when dev is quiet.

117 runs as a loose `psql` call, outside `run_migration`, so the session needs its database first (`PGCONN` may be unset):

**Terminal**
```bash
cma_db dev
```
Expected: `connected to cma as <your login>`.

Its output goes to the records folder and its verdict is read from that file (the terminal's last lines cut the verdict
off):

**Terminal**
```bash
psql "$PGCONN" -f db/117_verify_asset_sync_load.sql > records/0009za-dev-$(date +%F)/117-rerun.txt 2>&1; awk -F'|' '/^ ([ABCZ][0-9]+ |verdict)/ {split($1,a," "); print a[1], $2, substr($3,1,100)}' records/0009za-dev-$(date +%F)/117-rerun.txt
```
Expected, in about 15 minutes: one line per row, A1 to A6, B1 to B8, C1 to C5, Z1 and Z2, then `verdict 0008zk verified 117_verify_asset_sync_load: 21 ok, 0 FAIL`. On dev's shared core C3, C4 or C5 may FAIL on speed alone (since 8 November 2026; C4 did on 20 November), and the verdict is then `FAIL` with that count: accepted, as long as every A, B and Z row is `ok`. Any other FAIL: report the row.

## 17.3 Terminal: the data map on the branch
No concurrent index step in this addition: `subscription_event` keeps 122's `subscription_event_type_occurred_idx`; `billing_event` is new and its indexes are in 202. Refresh `docs/datamap/schema.json` from dev as for earlier additions (and rebuild the page with `node tools/datamap/build.mjs`), then:

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: `datamap: PASS (… tables, … views, all described; index.html current)`. Until the refresh it fails on this branch (the four new tables are not in `schema.json`): expected.

## 17.4 Terminal: the migration in prod, then the merge
Pause `ingest-poll-subscriptions` first (as 15.10 (d)): 202's tail holds ACCESS EXCLUSIVE on `cma.subscription` and `cma.subscription_event` until the commit (a few thousand events before the backfill, so seconds).

**Terminal**
```bash
run_migration prod 202_subscription_lines.sql 203_verify_subscription_lines.sql 0009za-prod-$(date +%F) 119_verify_subscriptions.sql
```
Expected: 202 `COMMIT`; 203 refuses prod (no dev seed): `verdict | REFUSED`, expected in prod as 119 does. Then the prod-safe verifies as after 118 (105, 115) pass as before. Resume the poll.

Then merge the PR; `cma-web-main` builds and deploys the web app (`web/` changed only in the mock). The ingest does not deploy itself: deploy it from `main` before 17.5, the service with its front, then the jobs (`--front` with the service, never with `--jobs`):

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: `main`'s ingest tag first (the squash commit's short sha); the image built once under it; `health: {"ok":true,"version":"<that tag>"}` through `https://ingest.pulse4all.app/health` and `run.app: 404 (refused)`; then the ten jobs on the same image (`no build`), the schedules unchanged.

## 17.5 Terminal: the dry runs, one object per command (nothing written)
**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription;--dry-run'
```
**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription_product;--dry-run'
```
**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription_event;--dry-run'
```
**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;billing_event;--dry-run'
```
The log lines arrive about a minute after the execution ends: wait that minute before reading them. Expected: one `backfill dry run` line per command and active Juo connection (nine with ES, FI and IT switched off, Decision log, 20 Nov 2026); `unreadable` 0. Report into the chat per store: `lines`, `linesPerSubscription`, `minCyclesSet`, `maxCyclesSet`, `instrumentTypes` (subscription); `variants`, `top`, `variantsNotInCatalog` (subscription_product); `eventTypes`, `kept`, `duplicates`, `firstEventAt` (subscription_event; `eventTypes` never holds `renewal:notification-sent`, which no query asks for (Decision log, 19 Nov 2026); all history, since `subscriptions.history_start_date` is empty); `billingKinds`, `returnCodes`, `instrumentTypes`, `withSubscription`, `firstEventAt` (billing_event). The `--dry-run` takes one object (the runner refuses a list). The dry run also settles whether Juo accepts a grouped OR in a query (docs/open-decisions.md).

## 17.6 Terminal: the backfills from each store's first event
Pause `ingest-poll-subscriptions` as 15.10 (d), then:

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription_event,billing_event;--again'
```
**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription,subscription_product'
```
Then resume the poll. Expected: one succeeded run per store and object, both executions exit 0; the poll's next run small. `--adapter juo` serves the active Juo connections only: the placeholder stores ES, FI and IT are switched off since 20 November 2026 (Decision log, 20 Nov 2026), so they are not read and the nightly `ingest-reconcile` skips them too. Read the result from the `backfill finished` line (its `results` per connection and object); any failure now, `empty_snapshot` included: report it. A placeholder goes live with 15.10 (i).
Note: the events backfill now reads all of Juo's history (May 2025 for GB and NL): Flash's live figures for past dates gain events from before 29 October 2026, and Customers → Active's take recomputes once (its inputs key reads the events' `synced_at`); stored Flash snapshots stay as they were.

## 17.7 Studio (cma-prod-pg): the counts per store and table (counts and codes only)
**Studio** (cma-prod-pg)
```sql
set role cma_owner;
select c.external_account_id as store,
       (select count(*) from cma.subscription_line l where l.connection_id = c.id) as lines,
       (select count(*) from cma.subscription_product_variant v where v.connection_id = c.id and v.source_deleted_at is null) as variants,
       (select count(*) from cma.billing_event b where b.connection_id = c.id) as billing_events,
       (select count(*) from cma.subscription_event e where e.connection_id = c.id) as events,
       (select min(e.occurred_at)::date from cma.subscription_event e where e.connection_id = c.id) as first_event,
       (select count(*) from cma.subscription_change x where x.connection_id = c.id) as changes
from cma.integration_connection c
where c.adapter = 'juo' and c.status = 'active'
order by 1;
reset role;
```
Expected: one row per store; lines about one to three per subscription; `first_event` matching the dry run's `firstEventAt` (May 2025 for GB and NL); `changes` 0 right after the first load.

**File:** `db/131_time_all.sql`: copy all of it. **Studio (cma-prod-pg):** paste and Run, as your own login, after 17.6's backfill (read only, as always).

Expected: every row within its budget as before, in particular the rows that read `cma.subscription_event` (Flash's landing and churn headline, Installed base, part b's Active customers). This checks the decision of no new index on `subscription_event` (Decision log, 18 Nov 2026, confirmed 19 Nov 2026): a row over its budget reopens it, and the index goes in by a concurrent Terminal step in a later PR.

# Phase 18. The subscription audit and BACS direct debit (addition 0009zb, brief B39a2)

One step at a time; each says where it runs and what to expect. 18.1 to 18.5 ran on 20 November 2026 (`204` and `205` in dev and prod, the audit in prod). The audit is read only, run by hand as the owner and called by no page or job. Its prod output holds commercial volumes (subscriptions per status, chargebacks per market) and the repository is public, so it is never committed: it is written to `~/cma-audit/<addition>-prod-<date>-audit.txt`, outside the repository, and the record's README gives each check's verdict and cause only, a comparison with Juo's count as equal or "n apart" (Decision log, 20 Nov 2026).

## 18.1 Terminal: the branch, the migration and its verifies in dev
**Terminal** (~/cma)
```bash
gh pr checkout <PR> && git log --oneline -1
```
Expected: the PR's last commit.

**Terminal**
```bash
run_migration dev 204_subscription_audit.sql 205_verify_subscription_audit.sql 0009zb-dev-$(date +%F) 203_verify_subscription_lines.sql 119_verify_subscriptions.sql
```
Expected: 204 ends with `COMMIT` and `RESET`; 205's last row `verdict | PASS | 205_verify_subscription_audit: 15 PASS, 0 FAIL`; provoked `PROVOKED, NOT A PASS | 205_verify_subscription_audit: 0 PASS, 15 FAIL`; 203 `26 PASS`; 119 `23 PASS`; `records clean`.

## 18.2 Studio (cma-dev-pg): the audit in dev
Run the four statements together, in one tab and one Run: Studio does not keep `set role` across tabs or runs, and Studio's timer is the session's, so the first statement lengthens it for the call (a function's own setting cannot).

**Studio** (cma-dev-pg)
```sql
set statement_timeout = '120s';
set role cma_owner;
select * from cma.subscription_audit_of((select id from cma.tenant where slug = 'pulse4all-subscriptions'));
reset role;
```
Expected: 16 rows per active store (48 for dev's DE, GB and NL). Dev's seed is sparse, so `fail` on `no_lines` and on `events_by_month` is expected there (the seed has no lines and gaps in its months). Values are counts, codes and months only.

## 18.3 Terminal: the data map on the branch
No table, view or column changes in this addition, so `docs/datamap/schema.json` is not refreshed.

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: `datamap: PASS (… tables, … views, all described; index.html current)`.

## 18.4 Terminal: the migration in prod
No ingest pause is needed: the migration takes no table lock beyond SHARE UPDATE EXCLUSIVE from two comments.

**Terminal**
```bash
run_migration prod 204_subscription_audit.sql 205_verify_subscription_audit.sql 0009zb-prod-$(date +%F) 203_verify_subscription_lines.sql 119_verify_subscriptions.sql
```
Expected: 204 `COMMIT`; 205 `REFUSED` (A1 to A5 PASS, block B FAIL: no dev seed), as 203; 203 and 119 `REFUSED` as on 20 November 2026.

## 18.5 Terminal: the audit in prod, written outside the repository
The output holds counts, codes, months and store labels only, no customer rows, so a Terminal block is allowed. It holds commercial volumes (subscriptions per status, chargebacks per market), so it goes to `~/cma-audit`, never to `records/` (Decision log, 20 Nov 2026); the record's README gets each check's verdict and cause from your report.

**Terminal** (~/cma)
```bash
cma_db prod
```
Expected: `connected to cma as <your login>`.

**Terminal**
```bash
mkdir -p ~/cma-audit && psql "$PGCONN" -c "set statement_timeout = '120s'" -c "set role cma_owner" -c "select * from cma.subscription_audit_of((select id from cma.tenant where slug = 'pulse4all-subscriptions'))" > ~/cma-audit/0009zb-prod-$(date +%F)-audit.txt
```
Expected, in about 30 seconds: about 16 rows per active store (9 stores), then the file in `~/cma-audit`. Nothing is added to `records/`.

## 18.6 Claude chat: the audit against Juo
**Claude chat:** paste the audit's file from `~/cma-audit`. Each `status_mix` row is compared with Juo's own count per store (Juo's read tools); each `fail` is classified as a code defect or a Juo fact.

## 18.7 Claude Code: the fixes and the record's README
**Claude Code:** fixes for code defects on the same branch; the record's README with every check's outcome.

## 18.8 Terminal: 206 and 207 in dev (addition 0009zc)
`206` re-creates `cma.ingest_sync_run_finish` and `cma.subscription_audit_of` (the full read's guard counts and the audit's fixes); `205` is edited by it (its `billing_link` expected strings). It runs in each database before the ingest of this PR deploys there: a full read in a database without `206` fails at run finish (`CMA04`); a poll never depends on it.

**Terminal** (~/cma, on this branch)
```bash
run_migration dev 206_subscription_full_read_guard.sql 207_verify_subscription_full_read_guard.sql 0009zc-dev-$(date +%F) 205_verify_subscription_audit.sql 203_verify_subscription_lines.sql 119_verify_subscriptions.sql 33_verify_intake_core.sql 69_verify_email_activity.sql 75_verify_forms_reporting.sql 79_verify_system_health.sql 105_verify_reviews.sql 107_verify_review_reference_guard.sql 109_verify_legacy_call_outcome.sql 115_verify_asset_sync.sql
```
Then `117_verify_asset_sync_load.sql` on its own, as a loose `psql` call from the Terminal, as in 17.2 (`cma_db dev`, then 17.2's block with the folder `0009zc-dev-$(date +%F)`), not in Studio: Studio stops a statement after 300 seconds, and 117 takes about 15 minutes.

Expected: `206` ends with `COMMIT`; `207`'s last row `verdict | PASS | 207_verify_subscription_full_read_guard: 7 PASS, 0 FAIL`, provoked `0 PASS, 7 FAIL`; `205` `15 PASS`; `203` `26 PASS`; `119` `23 PASS`; the others as before; `records clean`.

## 18.9 Nothing to run: Juo takes `sort=id:asc` on its products list
Checked by Claude Code on 20 November 2026 through the app's read tools (a catalog read, no customer data): `GET /products` with `sort=id:asc` answers, and its `endCursor` then holds the product id alone, a unique key. A dry run in dev would not prove it: it runs the image deployed there, which is `main`'s until the merge.

## 18.10 Terminal: 206 in prod
No ingest pause is needed.

**Terminal**
```bash
run_migration prod 206_subscription_full_read_guard.sql 207_verify_subscription_full_read_guard.sql 0009zc-prod-$(date +%F) 205_verify_subscription_audit.sql 203_verify_subscription_lines.sql 119_verify_subscriptions.sql
```
Expected: `206` `COMMIT`; `207`, `205`, `203` and `119` `REFUSED` (no dev seed), as on 20 November 2026.

## 18.11 Terminal: the merge and the ingest deploy
Merge the PR. 204 and 206 must already be in prod (18.4, 18.10) before the ingest deploys, or every BACS subscription would fail its upsert with `CMA04` and every full read would fail at run finish.

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format=%h -- ingest/ && bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: as 17.4: `main`'s ingest tag, the image built once, `health: {"ok":true,"version":"<that tag>"}`, then the ten jobs on the same image.


## 18.12 Terminal: a full read of every active store, and the NL instrument's name
Read every active store's subscriptions now, without waiting for 03:30 (`--adapter juo` runs every active Juo connection, as 17.6):

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription'
```
Expected per store: one succeeded run, `missing_confirmed` near 0, `missing_reappeared` the number the list had skipped (about 130 for GB on its first run), `instrument_unknown` 0 for GB. A subscription marked missing before comes back (`source_deleted_at` cleared, its lines read again).

The NL instrument's name (log lines arrive about a minute after the run ends):

**Terminal**
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill: subscription full read"' --project=p4a-cma-prod --freshness=3h --limit=20 --format='value(jsonPayload.connection,jsonPayload.instrumentUnknownTypes)'
```
Expected: GB empty; NL one type name. Report it in the chat: it decides whether a code is added in a later PR (docs/open-decisions.md).

## 18.13 Terminal: the audit again
18.5's block (`cma_db prod`, the audit into `~/cma-audit`), with the file `~/cma-audit/0009zc-prod-$(date +%F)-audit.txt`; nothing is added to `records/`. Expected: GB and NL missing active near 0 (`status_mix`'s missing), `orphan_events` 0, `status_mix` within a few of Juo's own count per store, `events_by_month` ok for IE, `billing_link`'s unlinked lower in DE and NL.

## 18.14 Studio (cma-prod-pg): the audit's time, optional
**File:** `db/131_time_all.sql`: copy all of it, and in Studio's editor change the line `select set_config('verify.part', 'all', false);` to `select set_config('verify.part', 'audit', false);` (nothing is saved to the file). **Studio** (cma-prod-pg): run `set statement_timeout = '300s';` on its own first (every tenant's audit runs in one statement), then paste the edited script and Run, as your own login, once, for information.

Expected: the audit's row with verdict `INFO`, no budget.

# Phase 19. Juo's own figures (addition 0009zg, brief B39b)

One step at a time; each says where it runs and what to expect. The change adds one table (`cma.source_figure`), two readers in `cma_read`, one check on Data quality (`source_figure_gap`), the job `ingest-source-figures` and the backfill object `source_figure`. It runs after Phase 21's `212` (addition 0009zf) in the database. The figures include `exits` (the app's moves into canceled, failed or expired). The job is created paused (19.5) and resumed at 19.8, after one manual run (19.6) and the first look at the stored figures (19.7). Counts and dates only in the chat, the PR and the record: the amounts are commercial and the repository is public until launch. 19.2 to 19.11 ran on 21 November 2026 (`records/0009zg-dev-2026-11-21`, `records/0009zg-prod-2026-11-21`); 19.7's first query reads as corrected on 22 November (an ordinal with `collate` is refused: `collations are not supported by type integer`).

## 19.1 Terminal: the branch
**Terminal**
```bash
gh pr checkout <PR> && git log --oneline -1
```
Expected: the branch's last commit.

## 19.2 Terminal: the migration and its verifies in dev
**Terminal**
```bash
run_migration dev 214_source_figures.sql 215_verify_source_figures.sql 0009zg-dev-$(date +%F) 41_verify_lead_metrics.sql 69_verify_email_activity.sql 73_verify_follow_up.sql 75_verify_forms_reporting.sql 101_verify_definitions_calls.sql 105_verify_reviews.sql 113_verify_assets.sql 117_verify_asset_sync_load.sql 121_verify_lead_cohorts.sql 123_verify_flash.sql 133_verify_perf.sql 137_verify_flash_insights.sql 139_verify_flash_totals.sql 159_verify_flash_current_take.sql 161_verify_installed_base_now.sql 179_verify_job_reads.sql 211_verify_subscription_facts.sql
```
Expected: 214 ends with `COMMIT`; 215's last row `PASS | 215_verify_source_figures: 16 PASS, 0 FAIL` and provoked `PROVOKED, NOT A PASS | … 0 PASS, 16 FAIL`; every other verify as on 21 November (`123` and `137` are edited by this change: they expect `source_figure_gap`); `records clean`.

## 19.3 Terminal: the data map on the branch
Refresh `docs/datamap/schema.json` from dev after the migration ran there, then rebuild the page, as 20.2:

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: until the refresh it fails on this branch (the table `cma.source_figure` and the views `cma_read.source_figure` and `cma_read.dq_source_figure_gap` are not in `schema.json`): expected; after the refresh and `node tools/datamap/build.mjs`, `datamap: PASS (… all described; index.html current)`. After the merge: in the Claude project, say "republish the data map".

## 19.4 Terminal: the migration in prod, before the merge
Main's web and ingest run unchanged on `214`: nothing reads the new objects before the merge, and the only table is new.

**Terminal**
```bash
run_migration prod 214_source_figures.sql 215_verify_source_figures.sql 0009zg-prod-$(date +%F) 123_verify_flash.sql 137_verify_flash_insights.sql 139_verify_flash_totals.sql 159_verify_flash_current_take.sql 179_verify_job_reads.sql
```
Expected: 214 `COMMIT`; 215 refuses prod (no dev seed): `verdict | REFUSED`, expected in prod as 211; the prod-safe verifies pass as before.

## 19.5 Terminal: the merge and the deploys
Merge the PR first; `cma-web-main` builds and deploys the web app (the copy, System health's job label and the Flash watch). The ingest does not deploy itself: check that `main` holds the merge before deploying, as 20.4.

**Terminal** (in `~/cma`)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format='%h %s'
```
Expected: the merge's commit, its title ending in the PR's number. Any other commit: the merge is not in yet; do not deploy.

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: as 17.4, `health: {"ok":true,"version":"<that tag>"}`, then the eleven jobs on the same image; `ingest-source-figures` is created with its schedule `41 * * * *` paused (a redeploy keeps its state); the other schedules unchanged.

## 19.6 Terminal: one manual run
After 05:00 Amsterdam time (`source_figures.local_time`), so every store is due:

**Terminal**
```bash
gcloud run jobs execute ingest-source-figures --project=p4a-cma-prod --region=europe-west4 --wait
```
Expected: the execution succeeds; the log line `source-figures` shows `read` equal to the number of active Juo connections, `failed` 0 and per connection the counts, the skips by code and the requests; no value in it. Before 05:00 the same run reads nothing: `notDue` equal to the number of stores. A `failed` above 0 is read from its connection's line (`code`): a key refused, a timeout or a 5xx; the next hourly run repeats it while the day is due.

## 19.7 Studio (cma-prod-pg): the first stored figures
One Run, as your own IAM login. Counts and dates only: the amount figure is left out of the output, and no value of it goes into the chat, the PR or a record unless Martin decides.

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '60s';
set role cma_owner;
select coalesce(st.market, 'unknown') as store, f.figure_key, f.dims ->> 'status' as status, f.business_date,
       f.value, f.cma_value, f.fetched_at
from cma.source_figure f
left join cma.flash_subscription_stores_of(f.tenant_id) st on st.connection_id = f.connection_id
where f.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions')
  and f.figure_key <> 'recurring_amount_active' and f.figure_key <> 'renewal_survival'
  and f.business_date >= current_date - 2
order by coalesce(st.market, 'unknown') collate "C", f.figure_key collate "C", (f.dims ->> 'status') collate "C", f.business_date;
reset role;
```
The order names its expressions: Postgres reads `order by 1 collate "C"` as the number 1 with a collation, not as the first column, and refuses it ("collations are not supported by type integer").

Expected: per store the four status counts for today and the flows for yesterday and today, each with the app's value and the CMA's value of the same scope. A store with no rows had no read (19.6): look at its log line first.

The unit check: `recurring_amount_active` is stored in the currency's own unit as read (Martin, 21 Nov 2026). This shows ratios only, never an amount (amounts are commercial).

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '60s';
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
act as (
  -- Customers → Active's Monthly recurring amount now: the paying subscriptions of its present base, per store and currency
  select s.connection_id, p.currency, sum(p.monthly_amount) filter (where p.is_paying) as active_amount
  from cma.active_present_of((select id from t)) p
  join cma.subscription s on s.tenant_id = (select id from t) and s.id = p.subscription_id
  where p.currency is not null
  group by 1, 2
), app as (
  -- the app's latest recurring_amount_active per store
  select distinct on (f.connection_id) f.connection_id, f.business_date, f.value as app_amount, f.currency, f.cma_value
  from cma.source_figure f
  where f.tenant_id = (select id from t) and f.figure_key = 'recurring_amount_active'
  order by f.connection_id, f.business_date desc
)
select coalesce(sm.market, 'unknown') as store, a.currency, app.business_date,
       round(app.app_amount / nullif(a.active_amount, 0), 3) as app_over_active,
       round(app.cma_value / nullif(a.active_amount, 0), 3) as cma_over_active,
       case when app.app_amount is null then 'no figure'
            when app.currency is distinct from a.currency then 'other currency'
            when app.app_amount / nullif(a.active_amount, 0) not between 0.2 and 5 then 'FINDING: factor'
            else 'ok' end as check_unit
from act a
left join app on app.connection_id = a.connection_id
left join cma.flash_subscription_stores_of((select id from t)) sm on sm.connection_id = a.connection_id
order by coalesce(sm.market, 'unknown') collate "C", a.currency collate "C";
reset role;
```
Expected: one row per store and currency. `ok` where the app's amount and Active's are of one size (a ratio near 1: Active counts the paying subscriptions that hold a device, the app every active one, and the app leaves out one-time lines, so they differ by those causes). `FINDING: factor` (a ratio below 0.2 or above 5; a factor of 100 reads about 100 or 0.01) is a finding: Juo's unit is not the currency's own after all; record it and raise it before the schedule is resumed (19.8). `other currency` when the store's figure has a currency Active does not hold there; `no figure` for a store without a figure yet (its 19.6 log line). Only the ratios and `check_unit` go into the chat or the record, never an amount.

## 19.8 Terminal: resume the schedule
**Terminal**
```bash
gcloud scheduler jobs resume ingest-source-figures --project=p4a-cma-prod --location=europe-west4
```
Expected: the job's state `ENABLED`. Its next hourly run at :41 reads nothing for a store already read that day (`notDue`).

## 19.9 Terminal: the months before
The flows month by month, from each connection's earliest held event (resumable by its cursor `backfill:source_figure`; no dry run):

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;source_figure'
```
Expected: the execution succeeds; the log shows per connection the months read and the rows written, `failed` 0. The history's months compare flows only: no standing count, amount or survival is backfilled.

## 19.10 Browser: Reports → Data quality
Open Reports → Data quality and refresh it. Expected: the check `source_figure_gap` per store. Each gap is named with its cause in `records/0009zg-prod-<date>` (counts and dates only, written from Martin's report), or is a finding to fix in subscriptions. The causes known and documented are in docs/definitions.md (Source figure gap): the amount leaves out one-time and virtual lines, and a status count differs by the movement between the app's snapshot and the read. A gap is never closed by widening `source_figures.tolerance_pct` or `tolerance_min` without a documented cause (Decision log, 21 Nov 2026).

## 19.11 Studio or Terminal: the times
`131_time_all.sql` part a, as 20.8 runs it. Expected: the rows `<store> source figures due check` and `data quality: source figures compared today` end `ok`. Also the data-quality refresh's duration from before and after as information:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select computed_at, duration_ms from cma.data_quality_snapshot
where tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions');
reset role;
```
Expected: one row (the snapshot holds the latest refresh only). Run it once before 19.4 (the last refresh without the check) and once after the first refresh that follows 19.5 (with it) and note both durations in the record; no budget, information.

## 19.12 Terminal: 179 again (edited after 0009zg)
`179`'s E5 failed in prod after Phase 19 (the old copy of `cma.data_quality_of` knows none of the checks added since); the PR edits it to compare only the check keys the old copy names. Rerun it in dev, then in prod, from the branch (or `main` after the merge):

**Terminal**
```bash
cd ~/cma && cma_db dev && psql "$PGCONN" -f db/179_verify_job_reads.sql 2>&1 | grep -E '^ (E5|verdict)' | sed -E 's/ {3,}/  /g'
```
**Terminal**
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -f db/179_verify_job_reads.sql 2>&1 | grep -E '^ (E5|verdict)' | sed -E 's/ {3,}/  /g'
```
Expected in both: `0009o verified | 179_verify_job_reads: <n> ok, 0 FAIL`; E5's rows say they compared on 37 keys and name the three left out: `source_figure_gap`, `subscription_device_units_mismatch` and `subscription_variant_unmapped` (covered by `211` and `215`). Any FAIL: report its row.

## 19.13 Studio (cma-prod-pg): the exits and pauses as stored, before 0009zi
The first run (22 Nov 2026) found exits into canceled on 21 November double on the CMA's side (DE 22 against the app's 11, GB 2 against 1): one cancellation arrives as `canceled` and as `status_changed` into canceled, and `214` counted both. `218` (addition 0009zi) counts one move into a status once and recounts the stored rows. Before it, one Run, as your own IAM login; counts and dates only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '60s';
set role cma_owner;
select coalesce(st.market, 'unknown') as store, f.figure_key, f.dims ->> 'status' as status, f.business_date, f.value, f.cma_value
from cma.source_figure f
left join cma.flash_subscription_stores_of(f.tenant_id) st on st.connection_id = f.connection_id
where f.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions')
  and f.figure_key in ('exits', 'pauses') and f.cma_value is distinct from f.value
order by coalesce(st.market, 'unknown') collate "C", f.figure_key collate "C", (f.dims ->> 'status') collate "C", f.business_date;
reset role;
```
Expected: the rows where the CMA's value differs from the app's, at least DE and GB exits canceled on 2026-11-21 (11 against 22, 1 against 2); any later date read since (22 November's, and the months of 19.9 if that ran) may add rows. Keep the output for 19.16. The rows 218 recounts, for its size:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select f.figure_key, count(*) as stored_rows from cma.source_figure f where f.figure_key in ('exits', 'pauses') group by 1 order by 1;
reset role;
```
Expected: a few rows a store and day read (exits three statuses, pauses one); 218 counts each once, some milliseconds a row.

## 19.14 Terminal: 0009zi in dev
**Terminal**
```bash
run_migration dev 218_source_figure_moves.sql 219_verify_source_figure_moves.sql 0009zi-dev-$(date +%F) 215_verify_source_figures.sql
```
Expected: 218 ends with `COMMIT` (its NOTICE names the dev rows it recounted, likely `none changed`); 219's last row `PASS | 219_verify_source_figure_moves: 6 PASS, 0 FAIL` and provoked `PROVOKED, NOT A PASS | … 0 PASS, 6 FAIL`; 215 `16 PASS, 0 FAIL` as before (unchanged); `records clean`. No data map refresh: 0009zi adds a function and no table, view or column.

## 19.15 Terminal: 0009zi in prod
No page and no ingest code changes with it, so it runs before or after the merge; the next figures job uses the new rule at once. Run it away from the hourly figures job (`41 * * * *`), so the job's write never waits on the rows the recount holds until its commit.

**Terminal**
```bash
run_migration prod 218_source_figure_moves.sql 219_verify_source_figure_moves.sql 0009zi-prod-$(date +%F)
```
Expected: 218 `COMMIT`, its NOTICE `0009zi: the stored CMA values recounted: exits <n> row(s), <old> to <new>` (from 19.13: at least 2 rows, 24 to 12) and a pauses part only where a pause was reported twice; 219 in prod: A1 to A3 `PASS` (A3 `<n> rows, 0 differ`), B `REFUSED` (no dev seed, as 215), verdict `PASS, A ONLY | 219_verify_source_figure_moves: 3 PASS, 0 FAIL`.

## 19.16 Studio (cma-prod-pg): the exits and pauses after 0009zi
The query of 19.13 again. Expected: the rows where the CMA's value was exactly double the app's are gone (19.13 in prod, 23 November 2026: 49 rows from about 28 January 2026 on, among them DE and GB exits canceled on 2026-11-21). The rows where the CMA reads 0 and the app a number, on the days before 29 January 2026 (19.13: about 620, every store, exits canceled, failed and expired and pauses), remain: until then Juo sent a status move as `subscription:updated` with the new status at the payload's top level and no `input`, the adapter reads a move's new status from `input` only, so those moves were never stored, and 218 counts the moves the CMA holds. 28 January 2026 is the day of the change and is partly short (in GB the first update in the new shape is at about 13:00 UTC). A few rows also read 0 although the CMA holds events into the status on their day, which the rule counts as no move (after 218 on 23 November 2026: DE canceled 1 row, 2026-05-20, which 218 turned to 0; GB canceled 1, GB pauses 6, NL canceled 8): 19.24 names their days and likely cause. The zeros' fix is the adapter's and a backfill of the events (19.18), not 218. A row still listed outside those two patterns is a finding with its cause, named in `records/0009zi-prod-<date>`. Then 19.7's first query: expected the 108 figures of the first run all equal (106 before). The rule trusts the events' history: a move the app made without an event (the audit's status_chain) hides the next report into the same status, so a failed or pauses figure that matched before and differs now names that cause.

## 19.17 Browser: Reports → Data quality
Refresh it after the next data-quality refresh (`data_quality.refresh_minutes`). Expected: `source_figure_gap` lists no DE or GB exits canceled for 21 November. Flash's snapshot of 22 November keeps the finding it took that morning (a stored snapshot is not recomputed); the next morning's snapshot reads the corrected values.


## 19.18 Studio (cma-prod-pg): the CMA's churn history against the app's exits
19.13 shows the events of status moves before 29 January 2026 missing from `cma.subscription_event` (19.16). `cma.subscription_moves_of` then sees a subscription that moved before that day only through the last move it infers into the subscription's current status, so the Churn rate and the Failed rate of those months (`cma_read.subscription_churn_month`, B39c) may read low. This compares, per store and complete month since the store's rates start, the CMA's churned with the app's exits into canceled and expired, and its moved to failed with the app's exits into failed. One Run, as your own IAM login; months and ratios only (the CMA's count over the app's):

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '120s';
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.handle, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
c as (
  -- every complete month has its start row, so a month without churn still shows
  select m.connection_id, m.month,
         sum(m.subscriptions) filter (where m.kind = 'churned') as churned,
         sum(m.subscriptions) filter (where m.kind = 'moved_to_failed') as failed
  from cma.subscription_month_take m
  where m.tenant_id = (select id from t) and m.currency = '' and m.complete and m.kind in ('start', 'churned', 'moved_to_failed')
  group by 1, 2),
a as (
  select f.connection_id, date_trunc('month', f.business_date)::date as month,
         count(distinct f.business_date) as app_days,
         sum(f.value) filter (where f.dims ->> 'status' in ('canceled', 'expired')) as churned,
         sum(f.value) filter (where f.dims ->> 'status' = 'failed') as failed
  from cma.source_figure f
  where f.tenant_id = (select id from t) and f.figure_key = 'exits'
  group by 1, 2)
select coalesce(st.market, 'unknown') as market, st.handle as store, c.month, coalesce(a.app_days, 0) as app_days,
       case when c.month < date '2026-02-01' then 'before' else 'after' end as events,
       case when coalesce(a.churned, 0) = 0 then case when coalesce(c.churned, 0) = 0 then 'both 0' else 'app 0' end
            else round(coalesce(c.churned, 0) / a.churned, 2)::text end as churned_ratio,
       case when coalesce(a.failed, 0) = 0 then case when coalesce(c.failed, 0) = 0 then 'both 0' else 'app 0' end
            else round(coalesce(c.failed, 0) / a.failed, 2)::text end as failed_ratio
from c
left join a on a.connection_id = c.connection_id and a.month = c.month
left join st on st.connection_id = c.connection_id
order by coalesce(st.market, 'unknown') collate "C", st.handle collate "C", c.month;
reset role;
```
Expected: one row per store (market and handle) and complete month from the store's rate start, `app_days` the month's days (fewer where 19.9's backfill did not reach). `events` after (February 2026 on): both ratios near 1 (the app also counts a move from canceled into expired, which is no churn for the CMA, so churned may sit a little below). `events` before: failed well below 1 (a failed subscription that recovered or ended leaves no move), churned below 1 wherever a subscription ended and came back, or left an event after 28 January 2026 that names an ended status as its first previous one (it then enters ended, with no churn). Churned before at or above about 0.9 in every store keeps the history for B39c's rates; lower means the rates of those months wait for the fix (the adapter reads the legacy payload's top-level status, then a backfill of the subscription events with `--again` from the history start, then the facts' refresh and a recount of the stored exits and pauses), and B39d (#308) waits with them. Keep the output for `records/0009zi-prod-<date>` (months and ratios only).

## 19.19 Studio (cma-prod-pg): the CMA's status events per store and month
What the CMA holds behind 19.16 and 19.18: its status events per store, calendar month (UTC) and the status each sets, with the first and last day. One Run, as your own IAM login; counts and dates only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '120s';
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s)
select coalesce(st.market, 'unknown') as market, date_trunc('month', e.occurred_at at time zone 'UTC')::date as month, e.event_type,
       case e.event_type when 'status_changed' then e.status_to when 'canceled' then 'canceled' when 'paused' then 'paused' else 'active' end as status_to,
       count(*) as events, min(e.occurred_at)::date as first_day, max(e.occurred_at)::date as last_day
from cma.subscription_event e
left join st on st.connection_id = e.connection_id
where e.tenant_id = (select id from t)
  and e.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
  and e.occurred_at >= timestamptz '2025-05-01 00:00+00' and e.occurred_at < timestamptz '2026-07-01 00:00+00'
group by 1, 2, 3, 4
order by coalesce(st.market, 'unknown') collate "C", 2, e.event_type collate "C", 4;
reset role;
```
Expected: before February 2026 few or no `status_changed` rows in any store (the moves Juo wrote without `input`, 19.16), from February every store's moves into active, canceled, failed and paused. DE: `status_changed` into canceled from February to May 2026 present means 218's rule leaves them out (a finding on the rule, named with its rows' days); absent, while DE's moves into failed from February are present, means the events never reached the CMA (a finding on the sync, the cause to find before the backfill of 19.18's fix). Keep the output for `records/0009zi-prod-<date>`.

## 19.20 Studio (cma-prod-pg): the late events behind the differing exits and pauses, before 0009zj
218 counts a day's moves among the events the CMA held when the day's value was taken (`synced_at` up to `cma_at`), and a day's figure is written once. This shows, per store, figure and status, the differing rows and how many of their events the CMA stored after the value was taken. Run it before 19.22, which moves every row's `cma_at` to 220's moment. One Run, as your own IAM login; counts and dates only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '120s';
set role cma_owner;
with t as (select id, timezone from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
f as (
  select f.connection_id, f.figure_key, coalesce(f.dims ->> 'status', 'paused') as status, f.business_date, f.cma_at
  from cma.source_figure f
  where f.tenant_id = (select id from t) and f.figure_key in ('exits', 'pauses') and f.cma_value is distinct from f.value)
select coalesce(st.market, 'unknown') as market, f.figure_key, f.status,
       count(*) as rows_differ, min(f.business_date) as first_day, max(f.business_date) as last_day,
       count(*) filter (where x.late > 0) as rows_with_late_events,
       sum(x.held) as events_held_then, sum(x.late) as events_stored_after,
       min(x.first_late)::date as first_stored_after, max(x.last_late)::date as last_stored_after
from f
cross join lateral (
  select count(*) filter (where e.synced_at <= f.cma_at) as held, count(*) filter (where e.synced_at > f.cma_at) as late,
         min(e.synced_at) filter (where e.synced_at > f.cma_at) as first_late, max(e.synced_at) filter (where e.synced_at > f.cma_at) as last_late
  from cma.subscription_event e
  where e.tenant_id = (select id from t) and e.connection_id = f.connection_id
    and e.occurred_at >= f.business_date::timestamp at time zone (select timezone from t)
    and e.occurred_at < (f.business_date + 1)::timestamp at time zone (select timezone from t)
    and e.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
    and case e.event_type when 'status_changed' then e.status_to when 'canceled' then 'canceled' when 'paused' then 'paused' else 'active' end = f.status) x
left join st on st.connection_id = f.connection_id
group by 1, 2, 3
order by coalesce(st.market, 'unknown') collate "C", f.figure_key collate "C", f.status collate "C";
reset role;
```
Expected:
- `rows_with_late_events` 0 and `events_stored_after` 0 in every store, figure and status (prod, 23 November 2026): no value waits on a late event today, and 0009zj is a guard for the ones to come (#311's backfill among them).
- The rows before 29 January 2026: `events_held_then` 0 (the events are missing, 19.16; #311 stores them).
- A few rows with `events_held_then` above 0 (prod, 23 November 2026: DE canceled 1, GB canceled 1, GB pauses 6, NL canceled 8): the CMA holds the events and the rule counts them as no move; 19.24 names their days.
- Keep the output for `records/0009zj-prod-<date>`.

## 19.21 Terminal: 0009zj in dev
**Terminal**
```bash
run_migration dev 220_source_figure_late_events.sql 221_verify_source_figure_late_events.sql 0009zj-dev-$(date +%F) 215_verify_source_figures.sql 219_verify_source_figure_moves.sql
```
Expected:
- 220 ends with `COMMIT`. Its NOTICE reads `0009zj: the stored CMA values counted among the events held now: <n> row(s) taken again; values changed: …`, likely `exits 0 row(s); pauses 0 row(s)` in dev.
- 221's last row reads `PASS | 221_verify_source_figure_late_events: 7 PASS, 0 FAIL`; provoked, `PROVOKED, NOT A PASS | … 0 PASS, 7 FAIL`.
- 215 reads `16 PASS, 0 FAIL` and 219 `6 PASS, 0 FAIL`, as before: neither is edited, and a write without a late event answers as before.
- `records clean`. No data map refresh: 0009zj changes no table, view or column.

## 19.22 Terminal: 0009zj in prod
After 19.20. Run it away from the hourly figures job (`41 * * * *`). No page and no ingest code change with it, so it runs before or after the merge; the next write of each store uses the new rule at once.

**Terminal**
```bash
run_migration prod 220_source_figure_late_events.sql 221_verify_source_figure_late_events.sql 0009zj-prod-$(date +%F) 219_verify_source_figure_moves.sql
```
Expected:
- 220 `COMMIT`. Its NOTICE takes every stored exits and pauses row again (219's A3 counted 15,144) and names the values changed: none, or a few on today and yesterday where a sync landed after the morning read (19.20 found no late event).
- 221 in prod: A1 to A4 `PASS` (A3 `<n> rows, 0 differ at cma_at | 0 lag the events held now`), B `REFUSED` (no dev seed, as 215 and 219), verdict `PASS, A ONLY | 221_verify_source_figure_late_events: 4 PASS, 0 FAIL`.
- 219 in prod `PASS, A ONLY | … 3 PASS, 0 FAIL`. A4 reads right after 220; later, a day the minute job synced since a store's last write may lag until that store's next write. A single lagging row on today or yesterday right after 220 means a sync committed during it; the next write takes it.

## 19.23 Studio (cma-prod-pg): the exits and pauses after 0009zj
The query of 19.13 again. Expected, as after 218 (19.16):
- The rows before 29 January 2026, in every store (#311 stores their events; each store's next figures write then counts them through 0009zj).
- The rows whose events are held but count as no move (19.20: DE canceled 2026-05-20, GB canceled 1, GB pauses 6, NL canceled 8), named by 19.24.
- Today's rows (the tenant's zone) may be listed as well: the app's value was read in the morning, the CMA's is counted at 220's moment. They are no finding; data quality compares flows before today only, and the next day's read takes them again.
- Nothing else. A row outside these is a finding named in `records/0009zj-prod-<date>`. Data quality's `source_figure_gap` (19.17) follows at its next refresh.

## 19.24 Studio (cma-prod-pg): the days whose events are held but count as no move
Per differing row whose day holds events into the figure's status: the app's value and the CMA's, the events held, and why the rule (218) counts each as no move. `repeat_same_day` means its previous status event set that status the same day: one move reported twice, which the app counts per event and the CMA once. `repeat_earlier_day` means it set it on an earlier day, `earliest_prev_day`: the subscription left that status between without a status event the CMA holds. `kinds_between` gives the kinds of the other events held between, for example `renewed`, a renewal of a canceled subscription, which the app turned active again without a status event. `from_same_status` means the event says it came from that status already. One Run, as your own IAM login; counts, dates and the CMA's event kinds only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '120s';
set jit = off;
set role cma_owner;
with t as (select id, timezone from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
f as (
  -- the differing rows whose day holds events into the figure's status
  select f.connection_id, f.figure_key, coalesce(f.dims ->> 'status', 'paused') as status, f.business_date, f.value, f.cma_value
  from cma.source_figure f
  where f.tenant_id = (select id from t) and f.figure_key in ('exits', 'pauses') and f.cma_value is distinct from f.value),
e as (
  select f.connection_id, f.figure_key, f.status, f.business_date, f.value, f.cma_value,
         x.subscription_source_id, x.occurred_at, x.source_id, x.status_from
  from f
  join cma.subscription_event x
    on x.tenant_id = (select id from t) and x.connection_id = f.connection_id
   and x.occurred_at >= f.business_date::timestamp at time zone (select timezone from t)
   and x.occurred_at < (f.business_date + 1)::timestamp at time zone (select timezone from t)
   and x.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
   and case x.event_type when 'status_changed' then x.status_to when 'canceled' then 'canceled' when 'paused' then 'paused' else 'active' end = f.status),
p as (
  -- each held event's previous status event, in 218's order, and the events of other kinds between the two
  select e.*, pv.prev_status, pv.prev_at,
         (select string_agg(distinct b.event_type, ',' order by b.event_type)
          from cma.subscription_event b
          where b.tenant_id = (select id from t) and b.connection_id = e.connection_id and b.subscription_source_id = e.subscription_source_id
            and b.occurred_at > pv.prev_at and b.occurred_at < e.occurred_at
            and b.event_type not in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')) as between_types
  from e
  left join lateral (
    select case q.event_type when 'status_changed' then q.status_to when 'canceled' then 'canceled' when 'paused' then 'paused' else 'active' end as prev_status,
           q.occurred_at as prev_at
    from cma.subscription_event q
    where q.tenant_id = (select id from t) and q.connection_id = e.connection_id and q.subscription_source_id = e.subscription_source_id
      and q.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
      and (q.occurred_at < e.occurred_at or (q.occurred_at = e.occurred_at and q.source_id collate "C" < e.source_id collate "C"))
    order by q.occurred_at desc, q.source_id collate "C" desc
    limit 1) pv on true)
select coalesce(st.market, 'unknown') as market, p.figure_key, p.status, p.business_date, p.value as app, p.cma_value as cma,
       count(*) as held,
       count(*) filter (where p.prev_status = p.status and (p.prev_at at time zone (select timezone from t))::date = p.business_date) as repeat_same_day,
       count(*) filter (where p.prev_status = p.status and (p.prev_at at time zone (select timezone from t))::date < p.business_date) as repeat_earlier_day,
       min((p.prev_at at time zone (select timezone from t))::date) filter (where p.prev_status = p.status) as earliest_prev_day,
       count(*) filter (where p.prev_status is null and p.status_from = p.status) as from_same_status,
       string_agg(distinct p.between_types, ' | ') as kinds_between
from p
left join st on st.connection_id = p.connection_id
group by 1, 2, 3, 4, 5, 6
order by coalesce(st.market, 'unknown') collate "C", p.figure_key collate "C", p.status collate "C", p.business_date;
reset role;
```
Expected: one row per such day (DE canceled 2026-05-20, and GB's and NL's days), each named by its pattern:
- `repeat_earlier_day` with a kind between (`renewed`, `purchased`, `lines_changed` …): the app moved the subscription out of the status with no status event (the audit's `status_chain`, 218's data prerequisite). The app counts the second report as an exit, the CMA as no move: the CMA follows its definition (one move into a status from another).
- `repeat_same_day`: one move reported twice on its day. The app's Exit counts per event, the CMA per move.
- Neither: a finding of its own.

#311's backfill stores the moves Juo wrote before 28 January 2026. These rows' events and the ones before them in the same status were all written after it (the CMA holds no status event before 28 January), and Juo writes every status move since with `input`, so the backfill adds no move between them and leaves these rows as they are. Name each day with its pattern in `records/0009zj-prod-<date>`.
# Phase 20. The subscription facts (addition 0009ze, brief B39c)

One step at a time; each says where it runs and what to expect. The change adds six tables, the variant mapping and the facts' refresh (step 2 of the existing minute job), the purchase fill in the ingest and a panel on Configuration → Sources. Nothing here runs before Phase 18's `206` and `207` have run in the database. Customers → Active stays unchanged (its Customer start stays `created`). 20.0 to 20.5 and 20.8 ran on 21 November 2026 (`records/0009ze-dev-2026-11-21`, `records/0009ze-prod-2026-11-21`); 20.6 and 20.7 are open.

## 20.0 Studio (cma-prod-pg): the stores' migration months and when their rates start
Before anything else, and before 210 runs (it reads `cma.subscription_event` only). One Run in one tab of Cloud SQL Studio on
`cma-prod-pg`, as your own IAM login. Counts and months only: keep the output outside the repository (as the audit's,
~/cma-audit). The repository is public until launch, so paste into the PR's conversation only each store's
`migrated_month`s, their `kind` and its `rate_start_month` (not the counts or shares); the PR's description is then updated
with it. If the Run stops with an error, close the tab (it may still hold the role cma_owner).

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '60s';
set role cma_owner;
with t as (
  select id, timezone from cma.tenant where slug = 'pulse4all-subscriptions'
), st as (
  select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s
), fe as (
  select e.connection_id, date_trunc('month', min(e.occurred_at) at time zone (select timezone from t))::date as first_month
  from cma.subscription_event e where e.tenant_id = (select id from t) group by 1
), mm as (
  select e.connection_id, date_trunc('month', e.occurred_at at time zone (select timezone from t))::date as month, count(*) as n
  from cma.subscription_event e where e.tenant_id = (select id from t) and e.event_type = 'migrated' group by 1, 2
), mt as (
  select m.connection_id, m.month, m.n, 100.0 * m.n / sum(m.n) over (partition by m.connection_id) as share
  from mm m
), lb as (
  select connection_id,
         coalesce(max(month) filter (where share >= 5), (array_agg(month order by n desc, month desc))[1]) as last_month
  from mt group by 1
)
select coalesce(st.market, 'unknown') as store, to_char(fe.first_month, 'YYYY-MM') as first_event_month,
       coalesce(to_char(mt.month, 'YYYY-MM'), '-') as migrated_month, mt.n as migrated_events, round(mt.share, 1) as share_pct,
       case when mt.month is null then '-' when mt.share >= 5 then 'migration' when mt.month > lb.last_month then 'straggler' else 'before the bulk' end as kind,
       to_char((coalesce(lb.last_month, fe.first_month) + interval '1 month')::date, 'YYYY-MM') as rate_start_month
from fe
left join st on st.connection_id = fe.connection_id
left join mt on mt.connection_id = fe.connection_id
left join lb on lb.connection_id = fe.connection_id
order by coalesce(st.market, 'unknown') collate "C", fe.connection_id, mt.month nulls first;
reset role;
```

Expected: one row per store and month with migrated events (and one row with `-` for a store without any), its count,
its share of the store's migrated total, and per store the same `rate_start_month` (the rule of 210 with the default 5 %):
GB `2025-06` (April's 2 events `before the bulk`, May the migration, August's 1 a `straggler`); BE `2025-07` (September's 1 a
`straggler`); DE, FR and SE `2025-07`; NL `2025-07`, or `2025-06` if June's share is under 5 % (then June reads
`straggler`); AT `2026-06`; DK and IE `2026-07`. A store whose start month differs from this list, or a straggler with a
large share, is a point for the conversation before 20.3.

## 20.1 Terminal: the branch, the migrations and their verifies in dev
**Terminal**
```bash
gh pr checkout <PR> && git log --oneline -1
run_migration dev 210_subscription_facts.sql 211_verify_subscription_facts.sql 0009ze-dev-$(date +%F) 119_verify_subscriptions.sql 149_verify_installed_base_list.sql 161_verify_installed_base_now.sql 173_verify_active_customers.sql 175_verify_active_refresh_quiet.sql 177_verify_active_attribution_present.sql 185_verify_active_device_bands.sql 123_verify_flash.sql 137_verify_flash_insights.sql 139_verify_flash_totals.sql 143_verify_reviews_all_order_kinds.sql 147_verify_installed_base_models.sql 159_verify_flash_current_take.sql 181_verify_flash_stored_cards.sql 189_verify_fleet_management.sql 193_verify_fleet_page.sql 179_verify_job_reads.sql
```
Expected: 210 ends with `COMMIT` and `RESET`; 211's last row `PASS | 211_verify_subscription_facts: 23 PASS, 0 FAIL` and provoked `PROVOKED, NOT A PASS | … 0 PASS, 23 FAIL`; every other verify as before (`123`, `137`, `139`, `147`, `173` and `185` are edited by this change); `records clean`. The data-quality, settings and perf verifies 210's header names (`41`, `69`, `73`, `75`, `101`, `105`, `113`, `117`, `121`, `133`, `14`, `27`) are rerun the same way, in as many commands as you like.

## 20.2 Terminal: the data map on the branch
Refresh `docs/datamap/schema.json` from dev after the migration ran there, then rebuild the page, as 17.3:

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: until the refresh it fails on this branch (the six new tables and two new views are not in `schema.json`): expected; after the refresh and `node tools/datamap/build.mjs`, `datamap: PASS (… all described; index.html current)`. After the merge: in the Claude project, say "republish the data map".

## 20.3 Terminal: the migrations in prod, before the merge
First the baseline of the payment state's cost on Flash (Martin, 20 Nov 2026: 124 before and after 210): 20.8's
first two blocks (`cma_db prod`, then `124_time_flash.sql` with `psql`), with `124-before` in the file's name. Expected: its
usual rows, the output in `~/cma-audit`, outside the repository; the rows "list subscriptions …" and "overview
subscriptions" are compared after 20.8.

Main's web runs unchanged on `210` (the new payment-state columns come after the old ones and no page reads a new object before the merge).

**Terminal**
```bash
run_migration prod 210_subscription_facts.sql 211_verify_subscription_facts.sql 0009ze-prod-$(date +%F) 119_verify_subscriptions.sql 173_verify_active_customers.sql 185_verify_active_device_bands.sql
```
Expected: 210 `COMMIT`; 211 refuses prod (no dev seed): `verdict | REFUSED`, expected in prod as 207; the prod-safe verifies pass as before.

Then Pulse4all's propositions for the variant mapping (for Kira to confirm): the last block of
`db/02_seed_pulse4all.sql` (from "-- The subscription facts (after addition 0009ze"), as the owner. One Run in one tab:
Studio does not keep `set role` across tabs or runs, and without it the block is refused (`permission denied for schema
cma`). If the Run stops with an error, close the tab (it may still hold the role cma_owner).

**Studio** (cma-prod-pg)
```sql
set role cma_owner;
do $$
declare
  v_subs uuid := (select id from cma.tenant where slug = 'pulse4all-subscriptions');
begin
  if to_regclass('cma.setting') is null or not exists (select 1 from cma.setting where key = 'subscriptions.propositions') then
    raise notice 'The subscription facts do not exist yet (addition 0009ze): rerun this seed after 210_subscription_facts.sql';
    return;
  end if;
  insert into cma.tenant_setting (tenant_id, key, value) values
    (v_subs, 'subscriptions.propositions', 'hs1,frx,buurt_aed,outdoor')
  on conflict (tenant_id, key) do nothing;
end
$$;
select value from cma.tenant_setting
where key = 'subscriptions.propositions' and tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions');
reset role;
```
Expected: one row, `hs1,frx,buurt_aed,outdoor`.

## 20.4 Terminal: the merge and the deploys
Merge the PR first; `cma-web-main` builds and deploys the web app. The ingest does not deploy itself, and `deploy.sh` tags its image with the last commit that touched `ingest/`: run before the merge it redeploys the image `main` already has. So check that `main` holds the merge before deploying.

**Terminal** (in `~/cma`)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format='%h %s'
```
Expected: the merge's commit, its title ending in the PR's number, such as `(#303)`. Any other commit: the merge is not in yet; do not deploy.

Then the ingest from `main`, as 17.4 (the service with its front, then `--jobs`):

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: as 17.4, the image built once under the merge's tag, `health: {"ok":true,"version":"<that tag>"}`, then the ten jobs on the same image; the schedules unchanged.

Before 20.5, check that the jobs run the merge's image: a backfill job left on the earlier image does not know `purchase_order` and exits 2 with `backfill usage`.

**Terminal**
```bash
gcloud run jobs describe ingest-backfill --project=p4a-cma-prod --region=europe-west4 --format='value(spec.template.spec.template.spec.containers[0].image)'
```
Expected: the image `…/cma/ingest:<the merge's tag>`, the tag of the health line above. An earlier tag: run the `--jobs` deploy again, then this check again.

The job `cma-refresh-active-customers` runs the web image: redeploy it so it carries the facts' step. The web image's tag is Cloud Build's `SHORT_SHA`, seven characters (`fb704e3` for #303), not the eight of the ingest's tag: an eight-character tag names no web image.

**Terminal** (in `~/cma`, after the `cma-web-main` build of the merge succeeded)
```bash
bash docs/scheduler/deploy-active-customers.sh prod $(git rev-parse --short=7 HEAD)
```
`HEAD` is the merge's commit here (the check above); after a later merge that built no web image, give the seven characters of the last commit that did.

Expected: the job `cma-refresh-active-customers` on the image `…/cma/web:<seven characters>`, the schedule `cma-refresh-active-customers-minutely` unchanged. Its next run refreshes the subscription facts for the first time (`facts_refreshed` true in its log line); later runs within `subscriptions.take_refresh_minutes` say `reason=fresh`.

## 20.5 Terminal: the one-time fill of purchases' store orders
Run it once for every Juo store (resumable; it has no dry run):

**Terminal**
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;purchase_order'
```
Expected per store: one succeeded run, `counts.updated` the purchases filled (the log line `backfill: purchase orders` gives `purchasesRead`, `purchasesWithOrder`, `purchasesFilled`); a second run with the same start reads nothing. One store only: `--connection;<id>` instead of `--adapter;juo`.

## 20.6 Before the original start goes live: the hand check
Ten GB subscriptions from the 18 April 2025 created-date cluster are listed (ids only) in the chat for you to check by hand against the store's first orders (docs/open-decisions.md, Original start). The basis `migration_cycles` and the setting `customers.start_basis` come only after that check and Kira's confirmation.

## 20.7 Browser: the variant mapping per store
Configuration → Sources, open each subscriptions connection, panel "Variant mapping": for every variant set its kind (device, accessory, service, other), for a device the model and the devices per unit, and a proposition. Pulse4all's propositions (`hs1`, `frx`, `buurt_aed`, `outdoor`) are a seed for Kira to confirm. Expected: Reports → Flash → Data quality shows `subscription_variant_unmapped` at 0 once every variant on an active line is mapped; `subscription_device_units_mismatch` lists what to look at in Assets.

## 20.8 Terminal: the facts' refresh and the current takes' refresh
`124_time_flash.sql` and `131_time_all.sql` run with `psql` from the Terminal, their output into `~/cma-audit`, outside the repository: ids, codes and milliseconds only, no customer rows, so a Terminal block is allowed. Not in Studio, where a pasted run keeps no file (Martin, 21 Nov 2026).

**Terminal** (~/cma)
```bash
cma_db prod
```
Expected: `connected to cma as <your login>`.

**Terminal**
```bash
mkdir -p ~/cma-audit && psql "$PGCONN" -f db/124_time_flash.sql > ~/cma-audit/0009ze-prod-$(date +%F)-124-after.txt 2>&1; grep -E 'subscriptions|verdict' ~/cma-audit/0009ze-prod-$(date +%F)-124-after.txt | cut -c1-220
```
Expected, within a minute: the rows "overview subscriptions" and "list subscriptions …" and the verdict's row. For the baseline before 210 (20.3) the same block with `124-before` in the file's name.

131 takes over two minutes and loses its connection when the laptop sleeps: keep the laptop awake until the prompt returns.

**Terminal**
```bash
psql "$PGCONN" -f db/131_time_all.sql > ~/cma-audit/0009ze-prod-$(date +%F)-131.txt 2>&1; grep -E 'refresh|inputs markers|variants list|verdict|server closed|connection' ~/cma-audit/0009ze-prod-$(date +%F)-131.txt | cut -c1-220
```
Expected, in two to three minutes: the rows "current takes refresh", "active customers refresh", "active customers inputs markers", "subscription facts refresh" and "subscription variants list", then the verdict's row with its counts. A line about a closed or lost connection and no verdict: the run was cut off on the client's side; run the block again.

Compare: part b's row "subscription facts refresh" against its budget (10,000 ms, proposed since addition 0009zf: 21.7 and 21.9) and "subscription variants list" against its budget; the current takes' refresh against its 5,000 ms; `cma.active_inputs_key_of`'s time (the markers row, budget 300 ms); the rows of `124` (Flash's Subscriptions list) before and after the migration. Report the times in the chat; a record is written from your report.


After the first refresh, check where each store's rates start. **Studio** (cma-prod-pg):

```sql
select market, migration_months, straggler_months, rate_start_month from cma_read.subscription_store_start order by market;
```

Expected: GB June 2025 (April with 2 events and August with 1 noted); BE July 2025 with a September straggler; DE, FR and SE July 2025; NL June or July 2025, depending on the share of its 2 June batch; AT June 2026; DK and IE July 2026. Report the rows in the chat; a record is written from your report.

# Phase 21. The subscription facts after their first day in prod (addition 0009zf, the follow-up of brief B39c)

One step at a time; each says where it runs and what to expect. `212` changes no table, view or column and no answer: it makes three reads cheaper (the inputs' markers, the payment state, the facts' refresh), and `213` compares each with `210`'s definition row for row. It needs one index on `cma.subscription_event`, built first from the Terminal; a second index (on renewal orders) is built after prod has measured `212` alone. Nothing here runs before Phase 20's `210` has run in the database. Outputs of `124` and `131` go to `~/cma-audit`, never to `records/` (20.8), and a record written from them carries times and verdicts only.

The merge deploys nothing. Under `web/`, `#305` touches only `web/verify/perf-volume-fixture.sql`, and the trigger `cma-web-main` ignores `web/verify/**` (RUNBOOK 2), so no Cloud Build run starts. `cma-web` and the job `cma-refresh-active-customers` stay on `web:fb704e3`, which is right: `212` changes only the database. No ingest deploy either: `ingest/` is untouched.

## 21.1 Terminal: the branch
**Terminal** (~/cma)
```bash
gh pr checkout 305 && git log --oneline -1
```
Expected: the PR's last commit.

## 21.2 Terminal: the index on the events' write time, in dev
Concurrently (RUNBOOK, A concurrent index on a busy table). `212` refuses to run without it.

**Terminal**
```bash
cd ~/cma && cma_db dev && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set lock_timeout = '5s'" -c "set statement_timeout = '10min'" -c "create index concurrently if not exists subscription_event_synced_idx on cma.subscription_event (tenant_id, synced_at)" \
  -c "select c.relname, i.indisvalid from pg_index i join pg_class c on c.oid = i.indexrelid where c.relname = 'subscription_event_synced_idx'"
```
Expected: `CREATE INDEX`, then one row `subscription_event_synced_idx | t`. An `f`: `drop index concurrently cma.subscription_event_synced_idx` and run it again.

## 21.3 Terminal: the migration and its verifies in dev
**Terminal**
```bash
run_migration dev 212_subscription_facts_speed.sql 213_verify_subscription_facts_speed.sql 0009zf-dev-$(date +%F) 211_verify_subscription_facts.sql 119_verify_subscriptions.sql 123_verify_flash.sql 137_verify_flash_insights.sql 139_verify_flash_totals.sql 147_verify_installed_base_models.sql 149_verify_installed_base_list.sql 159_verify_flash_current_take.sql 161_verify_installed_base_now.sql 173_verify_active_customers.sql 175_verify_active_refresh_quiet.sql 177_verify_active_attribution_present.sql 181_verify_flash_stored_cards.sql 185_verify_active_device_bands.sql 189_verify_fleet_management.sql 193_verify_fleet_page.sql
```
Expected: 212 ends with `COMMIT` and `RESET`; 213's last row `verdict | PASS | 213_verify_subscription_facts_speed: 10 PASS, 0 FAIL, 2 info` and provoked `PROVOKED, NOT A PASS | … 0 PASS, 10 FAIL, 2 info`; `211` `23 PASS`; every other verify as on 21 November (`records/0009ze-dev-2026-11-21`); `records clean`. One of them is edited by this change, `185`: its rows R1, D1 and D2 read one `skip` row where the verify's forced refresh did not run (21.6). On the screen `run_migration` prints `185_verify_active_device_bands.sql: 15 PASS rows` for a complete run (14 checks and the verdict's row) and `12 PASS rows` for a run with the skip row: after a 12, 21.6's block for a rerun, with `cma_db dev` and the dev folder. 213's two info rows give the plans; on dev's small tables they may read `Seq Scan`, which is expected there.

## 21.4 Terminal: the data map on the branch
No table, view or column changes, and `docs/datamap/schema.json` holds no indexes, so nothing is refreshed.

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: `datamap: PASS (… all described; index.html current)`.

## 21.5 Terminal: the index in prod
Before or after the merge: the web reads nothing new. No ingest pause is needed: a concurrent build blocks no write.

**Terminal**
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set lock_timeout = '5s'" -c "set statement_timeout = '10min'" -c "create index concurrently if not exists subscription_event_synced_idx on cma.subscription_event (tenant_id, synced_at)" \
  -c "select c.relname, i.indisvalid from pg_index i join pg_class c on c.oid = i.indexrelid where c.relname = 'subscription_event_synced_idx'"
```
Expected, within a minute: `CREATE INDEX`, then `subscription_event_synced_idx | t`.

## 21.6 Terminal: the migration in prod
`212` re-creates functions only and takes no table lock.

**Terminal**
```bash
run_migration prod 212_subscription_facts_speed.sql 213_verify_subscription_facts_speed.sql 0009zf-prod-$(date +%F) 119_verify_subscriptions.sql 173_verify_active_customers.sql 185_verify_active_device_bands.sql
```
Expected: 212 `COMMIT`; 213 `verdict | REFUSED | … 5 PASS, 1 FAIL, 2 info`: A1 to A5 PASS on prod's own data (A3: every part of the markers and both digests equal to 210's; A4: the payment state of every subscription equal to 210's, its detail `…:0/0/0/subscriptions`), block B refused (no dev seed), as 211. `119` `REFUSED` as on 21 November; `173` `PASS`; `185` is edited by this change. Its D2 failed on 21 November because the minute job held the take's lock while the verify ran: the verify's own refresh then answered `running` and wrote nothing, and D2 read documents stored before 210 (`records/0009ze-prod-2026-11-21`; reproduced locally, a gap in the verify, no defect of 210). Where its forced refresh does not run, R1, D1 and D2 now read one row `R1 to D2 …: the take the forced refresh writes, compared | skip | the forced refresh did not run: 174's answered running, 184's running …: run again`.

What the screen shows for `185`, and what it means:
- `185_verify_active_device_bands.sql: 15 PASS rows`: the complete run, `14 PASS, 0 FAIL, 0 skip` and the verdict's row. Expected.
- `12 PASS rows`: the skip row. The three checks were not made, though the verdict's row reads `PASS` (`11 PASS, 0 FAIL, 1 skip`). This is an ordinary outcome here: `173` forces a refresh of the same take directly before `185`, so the minute job often catches up while `185` runs. Run the block below.
- `13 PASS rows` or fewer without a skip row: a FAIL, as on 21 November. Report the failing row from `records/0009zf-prod-<date>/185-rerun.txt`.

**Terminal** (only after `12 PASS rows`; half a minute later, so it does not meet the job's next minute)
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -f db/185_verify_active_device_bands.sql > records/0009zf-prod-$(date +%F)/185-rerun-2.txt 2>&1; grep -E '^ (R1|D1|D2|verdict)' records/0009zf-prod-$(date +%F)/185-rerun-2.txt | awk -F'|' '{print $1 "|" $2}' | sed -E 's/ {3,}/  /g'; node tools/check-records.mjs --login "$(gcloud config get-value account 2>/dev/null)" records/0009zf-prod-$(date +%F)
```
Expected: `connected to cma as <your login>`, then four lines, R1, D1 and D2 with `PASS` and `verdict | PASS`, then `records clean`. The file holds the whole output and is committed with the folder. A D2 that reads FAIL now is a finding: report its row from the file. A skip row again: report it and stop; a second one in a row at the job's cadence means something else holds the take's lock.

Before the folder is committed: an A3 or A4 that reads FAIL prints how many rows differ, which can be a volume. Report the row in the chat and leave `213.txt` out of the commit until it is masked (CLAUDE.md, Git and release).

213's info row I1 names the plan of the events' marker. Expected: `Index Only Scan using subscription_event_synced_idx …, heap fetches none` or `under 1 %` or `under 10 % of the rows read`. If it says `10 % of the rows read or more`, the table's pages are not marked all visible yet (20.5's fill wrote many events again) and the marker pays a visit to the table per row; a plain vacuum marks them and blocks no read or write:

**Terminal** (only in that case)
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set statement_timeout = '10min'" -c "vacuum (analyze) cma.subscription_event"
```
Expected: `VACUUM`, within a minute or two. Then read I1 again before 21.7:

**Terminal** (only after the vacuum)
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -f db/213_verify_subscription_facts_speed.sql 2>&1 | grep -E ' I1 |verdict' | sed -E 's/ {3,}/  /g' | cut -c1-360
```
Expected: I1 `… heap fetches none` (or under 1 %); the verdict `REFUSED` with `5 PASS, 1 FAIL, 2 info`, as before. In prod on 21 November 2026 the first read said `10 % of the rows read or more` and the read after the vacuum `none`. The output stays on the screen; `213.txt` in the record keeps the first read.

## 21.7 Terminal: the times after 212
20.8's blocks (`cma_db prod`, then `124_time_flash.sql` and `131_time_all.sql` with `psql`), with `0009zf-prod-$(date +%F)-124-after212.txt` and `…-131-after212.txt` as the files' names. Keep the laptop awake for 131.

Expected, against 21 November (`records/0009ze-prod-2026-11-21`):
- "active customers inputs markers" under its 300 ms (964.9 ms then; about 200 to 240 ms expected).
- "subscription facts refresh" under its 10,000 ms (10,156 ms then). Expected 7 to 9 s: locally the refresh gains a third, but most of that is the invoice renewals' join, of which prod seems to hold little, so prod's gain is mostly the writes. Its detail now ends in `steps_ms`, the milliseconds per step: report those six numbers, they say where the time goes. The budget stands until 21.9's numbers set it (Martin, 21 Nov 2026).
- "list subscriptions …" in `124` near 525 ms (684.5 ms then).

Read each beside a row 212 does not touch from the same run ("list open_tickets …": 644.5 ms before 210, 793.8 ms after, on a busier database): a run where that row is slow too says the database was busy, not that the change failed. From `131`, compare three untouched rows with the morning's file too: "follow-up lists open tickets", and "installed base records" first page and page of 50. Prod has one vCPU and the minute job's Active refresh (about 13 s) and facts refresh (about 11 s) overlap the reads: on 21 November 2026 after 212 those three rows took about twice the morning's time, and the facts refresh read 11,478 ms (FAIL) on that run (`records/0009zf-prod-2026-11-21`). A run that slow judges no change; 21.9's own run rows set the facts budget. Report in the chat: the rows named here, and from 131 the Customers → Active rows "active top (stored document)", "active now …" (both), "active rest (stored document)", the three "active list …" rows of the set and "active customers (set)", from this run and from the file of 21 November: the set and the stored rest read were slow on 21 November (830.1 and 56.7 ms), the earlier records do not pin that on 210, and these rows decide. A record is written from your report, with times only.

## 21.8 Terminal: the index on renewal orders
Only after 21.7, so the two runs of `124` show what the index adds to `212` (Decision log, 20 and 21 Nov 2026: optional, measured in prod and dropped if it brings nothing, agreed by Martin). Locally, with the table in memory, it adds nothing measurable; prod decides. Dev first (the same block after `cma_db dev`), then prod:

**Terminal**
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set lock_timeout = '5s'" -c "set statement_timeout = '10min'" -c "create index concurrently if not exists subscription_event_renewal_order_idx on cma.subscription_event (tenant_id, connection_id, subscription_source_id, cycle_index desc) include (occurred_at, order_source_id, source_id) where event_type = 'renewed' and cycle_index is not null" \
  -c "select c.relname, i.indisvalid from pg_index i join pg_class c on c.oid = i.indexrelid where c.relname = 'subscription_event_renewal_order_idx'"
```
Expected: `CREATE INDEX`, then `subscription_event_renewal_order_idx | t`.

Whether the planner takes it: 213 again (read only in prod). Its info row I2 runs the payment state's latest-renewal read as the application and names the index the plan used.

**Terminal**
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -f db/213_verify_subscription_facts_speed.sql 2>&1 | grep -E ' I[12] |verdict' | sed -E 's/ {3,}/  /g' | cut -c1-360
```
Expected: I2 `the index exists, valid true: Index Only Scan using subscription_event_renewal_order_idx on subscription_event e, heap fetches none` (or under 1 % or 10 %); the verdict `REFUSED` as in 21.6. An `Index Scan Backward using subscription_event_subscription_idx` instead: the planner did not choose the new index; report it, and the index is dropped again (`drop index concurrently cma.subscription_event_renewal_order_idx`). I2 shows that the plan uses the index for that read; what the index is worth is the next block.

Then `124` once more (20.8's second block, file `…-124-after-index.txt`). Expected: "list subscriptions …" at or below 21.7's value. Judge it against "list open_tickets …", which reads no subscription: the index gains only if the subscriptions list falls by more than open_tickets does. If not, say so in the chat; the index then earns no place and is dropped, in prod and in dev (the block below, then the same after `cma_db dev`). On 21 November 2026 the subscriptions list fell 11 % and open_tickets 29 %, so it was dropped in both (`records/0009zf-prod-2026-11-21`).

**Terminal** (only when the index brings no gain)
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set lock_timeout = '5s'" -c "set statement_timeout = '10min'" -c "drop index concurrently if exists cma.subscription_event_renewal_order_idx" \
  -c "select count(*) as left_over from pg_class where relname = 'subscription_event_renewal_order_idx'"
```
Expected: `DROP INDEX`, then `left_over` `0`.

## 21.9 Studio (cma-prod-pg): the refresh's real runs, a day after 212
`131` times a forced run on a fresh take: the computation with few writes. What the job's runs cost is in their run rows. Run counts and milliseconds only; one Run in one tab, as your own login.

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '60s';
set role cma_owner;
select count(*) as runs,
       count(*) filter (where (r.counts ->> 'facts_skipped')::integer = 0) as computed,
       round((percentile_cont(0.5) within group (order by (r.counts ->> 'facts_duration_ms')::numeric)
                filter (where (r.counts ->> 'facts_skipped')::integer = 0))::numeric) as p50_ms,
       round((percentile_cont(0.95) within group (order by (r.counts ->> 'facts_duration_ms')::numeric)
                filter (where (r.counts ->> 'facts_skipped')::integer = 0))::numeric) as p95_ms,
       max((r.counts ->> 'facts_duration_ms')::numeric) filter (where (r.counts ->> 'facts_skipped')::integer = 0) as max_ms,
       count(*) filter (where (r.counts ->> 'skipped')::integer = 0) as active_computed,
       round((percentile_cont(0.95) within group (order by (r.counts ->> 'duration_ms')::numeric)
                filter (where (r.counts ->> 'skipped')::integer = 0))::numeric) as active_p95_ms,
       count(*) filter (where (r.counts ->> 'skipped')::integer = 0 and (r.counts ->> 'facts_skipped')::integer = 0) as both_computed,
       round(sum(coalesce((r.counts ->> 'duration_ms')::numeric, 0) + coalesce((r.counts ->> 'facts_duration_ms')::numeric, 0)) / 1000) as busy_s
from cma.sync_run r
where r.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions')
  and r.job = 'refresh_active_customers' and r.status = 'succeeded' and r.started_at >= now() - interval '24 hours';
reset role;
```
Expected: one row; `runs` about 1,440, `computed` at most 96 (one per 15 minutes while the inputs change). Report the row in the chat: the budget `verify.max_facts_ms` is set from `p95_ms` plus a margin, and `computed` with `p50_ms` and 21.7's step times size the incremental refresh (docs/open-decisions.md, the facts refresh). `active_computed`, `active_p95_ms`, `both_computed` (runs that computed both) and `busy_s` (the seconds of a day the job's two refreshes hold the database's one vCPU) size the database load (docs/open-decisions.md, Database load).

# Phase 22. Customers → Subscriptions (addition 0009zh, brief B39d)

One step at a time; each says where it runs and what to expect. `216` changes no table, view or column: it adds ten functions that read the subscription facts' stored takes and, for the tiles' source lines, `cma.source_figure`, and `217` checks the page against the takes for every filter (on the dev seed, in a rolled-back block). It needs Phase 20's `210`, Phase 21's `212` and Phase 19's `214` (addition 0009zg, in prod) to have run in the database; `216` runs after `214` and re-creates none of its functions.

## 22.1 Terminal: the branch
**Terminal** (~/cma)
```bash
gh pr checkout <PR> && git log --oneline -1
```
Expected: the PR's last commit.

## 22.2 Terminal: the migration and its verify in dev
**Terminal**
```bash
run_migration dev 216_subscriptions_page.sql 217_verify_subscriptions_page.sql 0009zh-dev-$(date +%F)
```
Expected: 216 ends with `COMMIT`; 217's last row `verdict | PASS | 217_verify_subscriptions_page: 13 PASS, 0 FAIL` and, provoked, `PROVOKED, NOT A PASS | … 0 PASS, 13 FAIL`. No other verify reads what 216 adds, so none is rerun.

## 22.2b Terminal and Studio: the rates' start month in dev (addition 0009zl)
`224` adds the setting `subscriptions.rates_start_month` (YYYY-MM, empty by default: no floor). It re-creates the store starts, the facts' inputs key and the page so that Customers → Subscriptions' Churn rate, Failed rate and movements, and Customers → Active's Churn rate card start at that month for every store; a store's own later start still applies, and renewal survival is not floored (Martin, 23 November 2026). It edits `213` (its digest check holds the floor part) and `217` (its block B sets no floor), and reruns the verifies that read what it re-creates.

**Terminal**
```bash
run_migration dev 224_subscription_rates_start.sql 225_verify_subscription_rates_start.sql 0009zl-dev-$(date +%F) 211_verify_subscription_facts.sql 213_verify_subscription_facts_speed.sql 217_verify_subscriptions_page.sql 73_verify_follow_up.sql 101_verify_definitions_calls.sql 113_verify_assets.sql 121_verify_lead_cohorts.sql 123_verify_flash.sql 137_verify_flash_insights.sql 179_verify_job_reads.sql 215_verify_source_figures.sql
```
Expected:
- 224 ends with `COMMIT`.
- 225's last row reads `verdict | PASS | 225_verify_subscription_rates_start: 9 PASS, 0 FAIL`; provoked, `PROVOKED, NOT A PASS | … 0 PASS, 9 FAIL`. A5 reads `no tenant with a floor`.
- 211 `23 PASS`, 213 `10 PASS, 0 FAIL, 2 info`, 217 `13 PASS`.
- The settings' readers as on their last dev run. 179 as after #309's E5 fix (before it, E5's old copy fails on the checks added since 160, as in prod on 21 November).
- `records clean`.

Then the setting seeded, as `db/02_seed_pulse4all.sql`'s last section. One Run, as your own IAM login:

**Studio** (cma-dev-pg)
```sql
set role cma_owner;
do $$
declare
  v_subs uuid := (select id from cma.tenant where slug = 'pulse4all-subscriptions');
begin
  if to_regclass('cma.setting') is null or not exists (select 1 from cma.setting where key = 'subscriptions.rates_start_month') then
    raise notice 'The rates'' start month does not exist yet (addition 0009zl): rerun this seed after 224_subscription_rates_start.sql';
    return;
  end if;
  insert into cma.tenant_setting (tenant_id, key, value) values
    (v_subs, 'subscriptions.rates_start_month', '2026-06')
  on conflict (tenant_id, key) do nothing;
end
$$;
select value from cma.tenant_setting
where key = 'subscriptions.rates_start_month' and tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions');
reset role;
```
Expected: `2026-06`. The minute job computes the facts again within `subscriptions.take_refresh_minutes` (the setting is in their inputs); then `225` again reads A5 `pulse4all-subscriptions 2026-06: 0 starts and 0 complete rows before it`.

## 22.3 Terminal: the data map on the branch
No table, view or column changes, so `docs/datamap/schema.json` is not refreshed.

**Terminal**
```bash
cd web && npm run verify:datamap
```
Expected: `datamap: PASS (… all described; index.html current)`.

## 22.4 Terminal: the migration in prod, before the merge
The web that calls these functions comes with the merge; main's web calls none of them.

**Terminal**
```bash
run_migration prod 216_subscriptions_page.sql 217_verify_subscriptions_page.sql 0009zh-prod-$(date +%F)
```
Expected: 216 `COMMIT`; 217 `verdict | REFUSED | …`: A1 PASS and row 59 FAIL for want of the dev seed (block B refused), as 211.

## 22.4b Studio: the stores the source lines can cover
The tiles' source lines show a total only when every store counted has a figure for every holding status on its latest date of today or yesterday. The Juo adapter reads only active, paused, failed and canceled, so a holding status of another kind, or a store without a point, shows no total line.

**Studio** (instance cma-prod-pg; SQL only, aggregate counts per store connection id, no customer data)
```sql
with t as (select id, timezone from cma.tenant),
z as (select t.id as tenant_id, (now() at time zone t.timezone)::date as today,
             cma.flash_list_of(cma.setting_of(t.id, 'flash.device_holding_statuses')) as holding from t),
l as (select f.tenant_id, f.connection_id, max(f.business_date) as d
        from cma.source_figure f join z on z.tenant_id = f.tenant_id
       where f.figure_key = 'subscriptions_in_status' and f.business_date between z.today - 1 and z.today
       group by 1, 2)
select l.connection_id, l.d as business_date,
       count(distinct f.dims ->> 'status') filter (where f.dims ->> 'status' = any (z.holding)) as holding_statuses_found,
       (select count(distinct h) from unnest(z.holding) h) as holding_statuses_expected
  from l join z on z.tenant_id = l.tenant_id
  join cma.source_figure f on f.tenant_id = l.tenant_id and f.connection_id = l.connection_id
       and f.business_date = l.d and f.figure_key = 'subscriptions_in_status'
 group by l.connection_id, l.d, z.holding
having count(distinct f.dims ->> 'status') filter (where f.dims ->> 'status' = any (z.holding))
     < (select count(distinct h) from unnest(z.holding) h);
```
Expected: 0 rows. A row is a store whose total line will not show; say so before the browser step, and fix the cause (a holding status the adapter does not read, or a store not yet read) rather than the page. A store with no figure of today or yesterday at all is not counted here: the page leaves it out and names how many stores it covers.

## 22.4c Terminal and Studio: the rates' start month in prod (addition 0009zl)
After 22.4 and before the merge. With the setting empty, every answer and the facts' digest stay as they are, so main's web and the minute job (which call `cma.check_tenant_setting`, the store starts and the inputs key) see no change. Seeding it changes the stored take at the facts' next refresh: from then on the rates of `cma_read.subscription_churn_month` and the Churn rate card start at June 2026, on main's web as well.

**Terminal**
```bash
run_migration prod 224_subscription_rates_start.sql 225_verify_subscription_rates_start.sql 0009zl-prod-$(date +%F) 213_verify_subscription_facts_speed.sql 211_verify_subscription_facts.sql 217_verify_subscriptions_page.sql 123_verify_flash.sql 137_verify_flash_insights.sql 179_verify_job_reads.sql 215_verify_source_figures.sql
```
Expected:
- 224 `COMMIT`.
- 225 in prod: A1 to A5 `PASS` (A5 `no tenant with a floor`), B `REFUSED`, verdict `PASS, A ONLY | 225_verify_subscription_rates_start: 5 PASS, 0 FAIL`.
- 213 as on its last prod run (block A `PASS`, B refused); 211 and 217 `REFUSED` with block A `PASS`, as on their prod runs (no dev seed); 123 and 137 as on 21 November (`records/0009zg-prod-2026-11-21`); 215 `REFUSED` with A1 to A5 `PASS`, as 19.4; 179 as on its last prod run: E5 `FAIL` on its old copy's gap until #309's edit, every other row ok.

Then the setting seeded: 22.2b's Studio block on **cma-prod-pg**. Expected: `2026-06`. Wait until the facts were computed after it (the minute job, within 15 minutes):

**Studio** (cma-prod-pg)
```sql
set role cma_owner;
select x.computed_at > (select s.updated_at from cma.tenant_setting s where s.tenant_id = x.tenant_id and s.key = 'subscriptions.rates_start_month') as computed_after,
       (select string_agg(to_char(ss.rate_start_month, 'YYYY-MM'), ' ' order by ss.market collate "C", ss.rate_start_month) from cma.subscription_store_start ss where ss.tenant_id = x.tenant_id) as rate_starts
from cma.subscription_take_state x
where x.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions');
reset role;
```
Expected: `computed_after` true, and every store's start `2026-06` or later. `false`: wait 15 minutes and run it again. Then `225` and `213` again from the Terminal:

**Terminal**
```bash
cd ~/cma && cma_db prod && for f in 225_verify_subscription_rates_start 213_verify_subscription_facts_speed; do psql "$PGCONN" -f db/$f.sql 2>&1 | grep -E ' A5 | A3 |verdict' | sed -E 's/ {3,}/  /g' | cut -c1-300; done
```
Expected: 225's A5 `pulse4all-subscriptions 2026-06: 0 starts and 0 complete rows before it` and verdict `PASS, A ONLY`; 213's A3 `PASS` (its digest holds the floor part now) and its verdict as on its last prod run. A5 `FAIL` once, right after the seed, can be a refresh that started before the setting was saved and finished after it: wait for the next refresh and run it again.

#308 still waits for #311's acceptance (PROD_RUNBOOK 23.9, 19.18 after the backfill): the months from June 2026 also hold moves `cma.subscription_moves_of` infers until the backfill.

## 22.5 The merge deploys prod
The PR changes files under `web/**` outside `web/verify/**`, so the merge starts Cloud Build `cma-web-main` and deploys `cma-web`. No ingest deploy, no `cloudbuild.yaml` and no environment change.

## 22.6 Browser: the page and the card
**Browser**: `/reports/subscriptions?market=GB`, then `?market=NL`. Compare Total subscriptions and Paused with Flash's Subscriptions overview for the same market: equal as of the take's Refreshed at. Follow the churn count's link: it opens Flash → Churn on Custom range, from the first to the last day of the month the tile names, with the same churned count as the tile. Then open `/reports/active` for the same markets; its "Churned, last 30 days" link opens Flash → Churn on Custom range from the take's business date minus 29 days to that date, for the market filter, with the same count as of the take.

Then compare each tile's source line (Total subscriptions, Paused and the amounts) with Reports → Data quality's Source figure gaps: the "Source figure gaps: {n}" of a tile is a count among the figures Data quality lists, which also lists canceled and the flows, so a tile's n is never above the matching findings and the link opens that check for `reports.view` or `tenant.configure` (plain text for `performance.team`).

Expected: the six tiles, with "Subscription app: {n} on {date}" under Total subscriptions, Paused and each amount once the first day's figures exist, the movements from June 2026, the rates from June 2026 or a store's later start month ("For every store, the rates and the movements start in June 2026 at the earliest." under "Where each store's rates start"), Renewal survival, the mix and the list; Changes in the period and Who ended them as Pending parts; no name or email address anywhere. Customers → Active's Churn rate card shows the last complete month's Churn rate and Failed rate of the market filter, and under a segment or channel filter says the rate is per market.

## 22.7 Terminal: the times and the page verifiers on the merged build
20.8's block (`cma_db prod`, then `131_time_all.sql` with `psql`, the file `0009zh-prod-$(date +%F)-131.txt` in `~/cma-audit`).

**Terminal**
```bash
grep -E 'subscriptions|churn rate card|verdict' ~/cma-audit/0009zh-prod-$(date +%F)-131.txt | cut -c1-220
```
Expected: the subscriptions rows under their budgets (300 ms for the page reads, 500 ms for the file) and the churn rate card's row under its own. Then, on the merged build, `npm run verify:theme`, `verify:layout` and `verify:perf` in `web/` (each needs a server).

# Phase 23. Juo's legacy status moves (addition 0009zk)
One step at a time; each says where it runs and what to expect.

**Why.** PROD_RUNBOOK 19.18 and 19.19 (in `Pulse4all-com/cma#309`, 23 November 2026) found that the CMA holds no status event before 28 January 2026 in any store. B39c's failed reads 0.00 of the app's before February 2026 in every store, and its churned is wrong both ways. Juo wrote every update before that day in its legacy shape: the new status at the top level and no `input`. The adapter read the new shape only, so those moves were skipped at ingest.

**What it changes.**
- The adapter reads the legacy shape: an update's top-level status as `status_to`, `status_from` unknown (`ingest/src/adapters/juo/map.mjs`).
- `222` re-creates `cma.subscription_moves_of` so that a subscription's entry status is the one its first status event names as its previous, active when it names none. Without it, a legacy move followed by a new-shape move would enter in the later move's previous status.
- The events backfill with `--again` stores the skipped moves. The facts refresh at the minute job's next run, and each store's next figures write counts them (0009zj, #309).

**Order.**
- It needs 0009zj (#309) in prod for the stored figures: in prod since 23 November 2026.
- #308 (B39d) waits for this phase's acceptance (23.9).
- #308's 0009zl and its seed (`subscriptions.rates_start_month` 2026-06) may run before or after this phase: 23.9 reads the month take's counts, which the floor leaves as they are.
- The rows 19.24 named (events held but counted as no move) stay as they are: the backfill adds no move between their reports (23.11). Start 23.5 in the evening (Amsterdam time): the backfill takes 30 to 90 minutes, and while it writes, the minute job recomputes Customers → Active and the facts on prod's one vCPU, which slows pages (21.7). Then the backfill and the first full refresh end before the 05:00 figures write and before the agents' day.

## 23.1 Studio (cma-prod-pg): B39c's churn and failed moves that no event reports, before
The high months of 19.18 after February 2026 (GB Sep 2026 2.79, SE Sep 1.67, DE Sep 1.64, NL Sep 1.39 and Apr 1.33, SE May 2.00) are likely moves `cma.subscription_moves_of` infers where a subscription's events do not end in its current status. It dates such a move at the latest of the last event, the cancel or pause time and the subscription's last update at the source, so a move into canceled without an event lands in the month the app last touched the subscription. This lists, per store and month, the churned and moved to failed moves and how many of them no event reports (`inferred`). One Run, as your own IAM login; counts only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '300s';
set jit = off;
set role cma_owner;
with t as (select id, timezone from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
m as materialized (select m.* from t cross join lateral cma.subscription_moves_of(t.id, now()) m where m.kind in ('churned', 'moved_to_failed')),
x as (
  select m.connection_id, date_trunc('month', m.at at time zone (select timezone from t))::date as month, m.kind,
         exists (select 1
                 from cma.subscription s
                 join cma.subscription_event e on e.tenant_id = s.tenant_id and e.connection_id = s.connection_id and e.subscription_source_id = s.source_id
                 where s.id = m.subscription_id and e.occurred_at = m.at
                   and e.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
                   and case e.event_type when 'status_changed' then e.status_to when 'canceled' then 'canceled' when 'paused' then 'paused'
                                         else 'active' end = m.status_to) as reported
  from m)
select coalesce(st.market, 'unknown') as market, x.month, x.kind, count(*) as moves, count(*) filter (where not x.reported) as inferred
from x
left join st on st.connection_id = x.connection_id
group by 1, 2, 3
having count(*) filter (where not x.reported) > 0
order by coalesce(st.market, 'unknown') collate "C", x.month, x.kind collate "C";
reset role;
```
Expected: the high months' moves mostly `inferred`, which confirms the cause. A move counts as reported only when an event of its subscription at its moment sets its status, so a move inferred at its last event's time is still counted as inferred. If they are mostly reported by events, the cause is elsewhere (for example a bulk action that moved them): name it in `records/0009zk-prod-<date>`. Keep the output for `records/0009zk-prod-<date>` and compare it with 23.10.

## 23.2 Terminal: 0009zk in dev
**Terminal**
```bash
run_migration dev 222_subscription_moves_entry.sql 223_verify_subscription_moves_entry.sql 0009zk-dev-$(date +%F) 211_verify_subscription_facts.sql 213_verify_subscription_facts_speed.sql 219_verify_source_figure_moves.sql 217_verify_subscriptions_page.sql
```
`219` is on main with #309. `217` comes with #308: leave it out until #308 is merged, then rerun it in dev.
Expected:
- 222 ends with `COMMIT`.
- 223's last row reads `PASS | 223_verify_subscription_moves_entry: 4 PASS, 0 FAIL` (A3 `<n> moves, 0 subscriptions differ …` on dev's events); provoked, `PROVOKED, NOT A PASS | … 0 PASS, 4 FAIL`.
- 211 `23 PASS`, 213 `10 PASS, 0 FAIL, 2 info`, 219 `6 PASS`, 217 as on its own run: none is edited.
- `records clean`. No data map refresh: no table, view or column changes.

## 23.3 Terminal: 0009zk in prod
**Terminal**
```bash
run_migration prod 222_subscription_moves_entry.sql 223_verify_subscription_moves_entry.sql 0009zk-prod-$(date +%F)
```
Expected:
- 222 `COMMIT`.
- 223 in prod: A1 to A3 `PASS`. A3 reads `<n> moves, <k> subscriptions differ, 0 of them with a named first previous status`, with `<k>` the subscriptions whose first canceled or paused report Juo left without a previous status (likely few).
- B `REFUSED`, verdict `PASS, A ONLY | 223_verify_subscription_moves_entry: 3 PASS, 0 FAIL`.

It changes no stored row: the facts change at their next refresh, which 23.5's new events cause. No other verify reruns in prod: 211's block A checks the function's privileges and setting only, which 222 keeps, and 213 and 219 read the moves in their dev-only blocks.

## 23.4 Terminal: the merge and the ingest's deploy
Merge the PR first. The web app does not change. The ingest does not deploy itself, and `deploy.sh` tags its image with the last commit that touched `ingest/`, so check that `main` holds the merge first.

**Terminal** (in `~/cma`)
```bash
git switch -q main && git pull -q --ff-only && git log -1 --format='%h %s'
```
Expected: the merge's commit, its title ending in the PR's number.

**Terminal** (in `~/cma`, on `main` after the merge)
```bash
bash docs/ingest/deploy.sh prod --front ingest.pulse4all.app --tenant pulse4all-subscriptions && bash docs/ingest/deploy.sh prod --jobs
```
Expected: the service and the jobs on the new image (`cma-ingest-000NN-…`). From now on the poll stores a legacy-shape update too; Juo writes none since 28 January 2026, so nothing changes until 23.5.

## 23.5a Studio and Terminal: the size first, a dry run of GB's events
The events are append-only: what the backfill stores stays, and every later facts refresh, Customers → Active refresh and inputs read pays for it. So size it first on the store with the longest legacy period. The GB connection's id:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select s.connection_id,
       (select count(*) from cma.subscription_event e where e.tenant_id = t.id and e.connection_id = s.connection_id and e.event_type = 'status_changed') as status_changed_held
from cma.tenant t
cross join lateral cma.flash_subscription_stores_of(t.id) s
where t.slug = 'pulse4all-subscriptions' and s.market = 'GB';
reset role;
```
Expected: one row, the connection's id (an identifier, no customer data) and the `status_changed` events the CMA holds for GB (all from 28 January 2026 on).

**Terminal** (the dry run reads and counts, and writes nothing; `<GB conn>` from the row above)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--connection;<GB conn>;--object;subscription_event;--dry-run'
```
Expected: the execution succeeds; then its log line:

**Terminal**
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill dry run"' --project=p4a-cma-prod --freshness=3h --limit=1 --format='value(timestamp,jsonPayload)'
```
Expected: `kept` with `status_changed` above the count held, and `ms` the time GB's history took to read. The difference is the legacy moves the backfill will add for GB.

The evening step's duration, from that `ms`: the backfill reads every store's history as the dry run read GB's, page by page at the same pace, and writes each page as it goes. So it takes about GB's `ms` × (every store's events ÷ GB's events) × 1.2 (the writes). The events the CMA holds per store give the ratio:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select coalesce(s.market, 'unknown') as market, count(*) as events_held,
       round(count(*)::numeric / nullif(max(case when coalesce(s.market, 'unknown') = 'GB' then count(*) end) over (), 0), 2) as times_gb
from cma.subscription_event e
left join cma.flash_subscription_stores_of((select id from cma.tenant where slug = 'pulse4all-subscriptions')) s on s.connection_id = e.connection_id
where e.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions')
group by 1
order by coalesce(s.market, 'unknown') collate "C";
reset role;
```
Expected: one row per store, `times_gb` 1.00 on GB's. The evening step takes about GB's `ms` × the sum of `times_gb` × 1.2. Start it so that it ends well before 05:00 Amsterdam time; 17.6's full events backfill took 30 to 90 minutes. It should be of the order of the app's own moves before 28 January 2026: the exits and pauses of 19.13's rows, a few per subscription in the whole period at most. A difference of several per subscription per month means Juo's legacy update carried the status on updates that moved nothing: stop here and report the counts.

## 23.5 Terminal: the events again, every store, from the history start
Every Juo store's events read again from its start: the tenant's `subscriptions.history_start_date` (or all of the app's history when it is empty, as 17.6). `--again` because each store's backfill has finished with the same start. Events are append-only (`on conflict do nothing`), so only the legacy moves the earlier runs skipped are stored. Run it away from the hourly figures job (`41 * * * *`) if you can; it may overlap the minute job, as 17.6's did.

What else changes with the new events: Flash's Churn for the dates before 28 January 2026 grows (it counts moves into an ended status per date), Customers → Active's end time of a subscription without a cancel time may move to its legacy move, and Customers → Active's take is computed once again. Expected, and the point of the phase.

The poll paused first, as 15.10 (d) and 17.6 do, so it never moves a store's cursor while the backfill reads:

**Terminal**
```bash
gcloud scheduler jobs pause ingest-poll-subscriptions --location=europe-west4 --project=p4a-cma-prod && gcloud scheduler jobs describe ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 --format='value(state)'
```
Expected: gcloud's confirmation, then `PAUSED`. An execution already running finishes on its own; the stores keep their cursors.

**Terminal** (unattended; keep the tab open, or run it under `nohup` as 9.6 does)
```bash
gcloud run jobs execute ingest-backfill --project=p4a-cma-prod --region=europe-west4 --wait --args='^;^--adapter;juo;--object;subscription_event;--again'
```
Expected: `Execution [ingest-backfill-…] has successfully completed.`, 30 to 90 minutes as 17.6. A failed execution is run again with the same arguments: every store continues from its cursor.

**Terminal** (one `backfill` line per connection, with its counts and `failed`)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill" AND jsonPayload.object="subscription_event"' --project=p4a-cma-prod --freshness=12h --limit=20 --format='table(timestamp,jsonPayload.connection,jsonPayload.again,jsonPayload.events_new,jsonPayload.failed,jsonPayload.error,jsonPayload.ms)'
```
Expected: one row per Juo connection of the run (nine), `again` True, `failed` 0 and `error` empty. `events_new` is above 0 for a store with history before 28 January 2026 (GB, NL, DE, BE, FR, SE). AT, DK and IE, which started after January, read 0 or near it. Read it later than 12 hours after the run: widen `--freshness` (1d).

**Terminal** (per store, what the adapter read: `backfill: subscription events`)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message="backfill: subscription events"' --project=p4a-cma-prod --freshness=12h --limit=20 --format='table(timestamp,jsonPayload.connection,jsonPayload.eventsRead,jsonPayload.eventsKept,jsonPayload.eventsUnreadable)'
```
Expected: one row per connection that read events, `eventsUnreadable` 0.

**Terminal** (a connection skipped or failed is a line of its own)
```bash
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="ingest-backfill" AND jsonPayload.message=~"^backfill: connection (skipped|failed)"' --project=p4a-cma-prod --freshness=12h --limit=20 --format='value(timestamp,jsonPayload.message,jsonPayload.connection,jsonPayload.code)'
```
Expected: nothing.

The poll resumed:

**Terminal**
```bash
gcloud scheduler jobs resume ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 && gcloud scheduler jobs describe ingest-poll-subscriptions --project=p4a-cma-prod --location=europe-west4 --format='value(state,schedule,timeZone)'
```
Expected: `ENABLED` with its schedule; its next run reads the events since each store's cursor less five minutes.

The table vacuumed, so the minute job's markers read stays index-only on the new rows (as 21.6). From the Terminal, outside a transaction; it blocks no read or write:

**Terminal**
```bash
cd ~/cma && cma_db prod && psql "$PGCONN" -v ON_ERROR_STOP=1 -c "set role cma_owner" -c "set statement_timeout = '10min'" -c "vacuum (analyze) cma.subscription_event"
```
Expected: `VACUUM`, within a minute or two. Then 213's I1 as 21.6 reads it: `heap fetches none` (or under 1 %).

Note on 213 here and in 23.9: once 224 (#308's 0009zl) and its seed are in prod, **main's** `213_verify_subscription_facts_speed.sql` reads A3 FAIL with `:digests`. That is main's 213 lacking 224's floor part (#308 edits 213 for it), not a data fault. #308's 213 reads A3 PASS (verified in prod on 24 November 2026). Run 213 from #308's branch until #308 is merged.

## 23.6 Studio (cma-prod-pg): the status events per store and month, after
19.19's query again. Expected: `status_changed` rows in every month from each store's history start, with no gap before 28 January 2026; the months from February 2026 as before (the events were held already).

Then the moves the backfill stored without a previous status (Juo's legacy shape names none), and how many of them repeat the status the subscription's previous status event set already. A repeat is no move for B39c and the source figures (both read the previous event), but `cma.flash_churn_of` and the active customers' latest move into a status read `status_to` alone. One Run, as your own IAM login; counts and dates only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '300s';
set jit = off;
set role cma_owner;
with t as (select id, timezone from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
ev as (
  select e.connection_id, e.subscription_source_id, e.occurred_at, e.source_id, e.status_from,
         (e.occurred_at at time zone (select timezone from t))::date as day,
         case e.event_type when 'status_changed' then e.status_to when 'canceled' then 'canceled' when 'paused' then 'paused' else 'active' end as status_to
  from cma.subscription_event e
  where e.tenant_id = (select id from t) and e.event_type in ('status_changed', 'canceled', 'paused', 'resumed', 'reactivated')
    and (e.event_type <> 'status_changed' or e.status_to is not null)),
l as (
  select ev.*, lag(ev.status_to) over (partition by ev.connection_id, ev.subscription_source_id
                                       order by ev.occurred_at, (ev.status_from is null), ev.source_id collate "C") as previous,
         lag(ev.day) over (partition by ev.connection_id, ev.subscription_source_id
                           order by ev.occurred_at, (ev.status_from is null), ev.source_id collate "C") as previous_day
  from ev)
select coalesce(st.market, 'unknown') as market,
       count(*) filter (where l.status_from is null) as unnamed_moves,
       count(*) filter (where l.status_from is null and l.previous = l.status_to) as repeats,
       count(*) filter (where l.status_from is null and l.previous = l.status_to and l.previous_day < l.day) as repeats_other_day,
       (min(l.occurred_at) filter (where l.status_from is null))::date as first_day,
       (max(l.occurred_at) filter (where l.status_from is null))::date as last_day
from l
left join st on st.connection_id = l.connection_id
group by 1
order by coalesce(st.market, 'unknown') collate "C";
reset role;
```
Expected: `unnamed_moves` per store from its history start to 28 January 2026 (and the few canceled or paused reports Juo left without a previous status), `repeats_other_day` 0 or near it: Juo's legacy update carried the status only when it changed. `repeats` may be higher where one move was reported twice on its day (a `canceled` or `paused` event and a `status_changed`); those do no harm, since the readers count a subscription once per date. A `repeats_other_day` count well above 0 is a finding: those readers then need the previous event's rule before #308 goes on.

## 23.7 Terminal and Studio: the facts' refresh, before and after
The facts' refresh read 11,478 ms against its 10,000 ms budget in prod after 212 (`records/0009zf-prod-2026-11-21`). Of its steps, only `months` reads the moves, so the legacy moves make that step longer.
- **Before 23.5,** on a quiet database the same day: 131 as 20.8 runs it, into `~/cma-audit/0009zk-prod-$(date +%F)-131-before.txt`.
- **After the first refresh that follows the backfill** (wait for it as below): 131 again, into `…-131-after.txt`, the next morning on a quiet database.
- **Expected:** the row "subscription facts refresh" and its `steps_ms` before and after, and only `months` grows.
- **The day after:** 21.9's query over the job's own runs, for their p50 and p95. Those include the generic plan a pooled connection turns to after five calls, which one forced call in 131 never sees.
- **A refresh over budget because of `months` alone** comes from the data, not from 222. It brings forward the open decision on the facts' refresh (an incremental refresh); it is no reason to roll back.

The refresh comes after the backfill. The take is computed at most every `subscriptions.take_refresh_minutes` (15) once its inputs change, so wait until it was computed after the backfill finished:

**Studio (cma-prod-pg)**
```sql
set role cma_owner;
select x.computed_at from cma.subscription_take_state x where x.tenant_id = (select id from cma.tenant where slug = 'pulse4all-subscriptions');
reset role;
```
Expected: `computed_at` later than the latest timestamp of 23.5's `backfill` lines (one per connection). Earlier: wait 15 minutes and run it again. 23.8 and 23.9 read the stored take, so they come after this.

## 23.8 Studio (cma-prod-pg): when each store's rates start
20.8's query of `cma_read.subscription_store_start`. Expected: the same `rate_start_month` per store as before: the start follows the migrated events, which this does not touch.

## 23.9 Studio (cma-prod-pg): the acceptance, 19.18 again
19.18's comparison (the CMA's churned and moved to failed against the app's exits per store and month), over every month before the current one. 19.18 reads the month take's complete months; once #308's 0009zl and its seed (`subscriptions.rates_start_month` 2026-06) are in prod, no month before June 2026 is complete, so that form would show nothing before 2026. This form reads the month take's counts, which the floor leaves as they are, so it holds before and after #308. One Run, as your own IAM login; months and ratios only:

**Studio (cma-prod-pg)**
```sql
set statement_timeout = '120s';
set role cma_owner;
with t as (select id from cma.tenant where slug = 'pulse4all-subscriptions'),
st as materialized (select s.connection_id, s.handle, s.market from t cross join lateral cma.flash_subscription_stores_of(t.id) s),
c as (
  -- every month has its start row, so a month without churn still shows
  select m.connection_id, m.month,
         sum(m.subscriptions) filter (where m.kind = 'churned') as churned,
         sum(m.subscriptions) filter (where m.kind = 'moved_to_failed') as failed
  from cma.subscription_month_take m
  -- every month before the current one, complete or not: 0009zl's floor (#308) leaves the months before June 2026
  -- out of the rates, not out of the month take's counts
  where m.tenant_id = (select id from t) and m.currency = '' and m.kind in ('start', 'churned', 'moved_to_failed')
    and m.month < (select date_trunc('month', now() at time zone x.timezone)::date from cma.tenant x where x.id = m.tenant_id)
  group by 1, 2),
a as (
  select f.connection_id, date_trunc('month', f.business_date)::date as month,
         count(distinct f.business_date) as app_days,
         sum(f.value) filter (where f.dims ->> 'status' in ('canceled', 'expired')) as churned,
         sum(f.value) filter (where f.dims ->> 'status' = 'failed') as failed
  from cma.source_figure f
  where f.tenant_id = (select id from t) and f.figure_key = 'exits'
  group by 1, 2)
select coalesce(st.market, 'unknown') as market, st.handle as store, c.month, coalesce(a.app_days, 0) as app_days,
       case when c.month < date '2026-02-01' then 'before' else 'after' end as events,
       case when coalesce(a.churned, 0) = 0 then case when coalesce(c.churned, 0) = 0 then 'both 0' else 'app 0' end
            else round(coalesce(c.churned, 0) / a.churned, 2)::text end as churned_ratio,
       case when coalesce(a.failed, 0) = 0 then case when coalesce(c.failed, 0) = 0 then 'both 0' else 'app 0' end
            else round(coalesce(c.failed, 0) / a.failed, 2)::text end as failed_ratio
from c
left join a on a.connection_id = c.connection_id and a.month = c.month
left join st on st.connection_id = c.connection_id
order by coalesce(st.market, 'unknown') collate "C", st.handle collate "C", c.month;
reset role;
```
Expected:
- **Before February 2026:** failed and churned near 1 in every store and month.
  - Churned may sit a little below 1: the app counts a move from canceled into expired, which is no churn for the CMA.
  - A month above 1 is a move `cma.subscription_moves_of` infers (23.10).
- **From February 2026:** as before, or closer to 1.

- **A store's migration months** (before its own rate start) may read off 1: the app's migrated subscriptions enter without a move there. Judge the months after them.

213 here: as the note under 23.5, main's 213 reads A3 FAIL `:digests` until #308 is merged, and #308's reads PASS.

Keep the output for `records/0009zk-prod-<date>` (months and ratios only). With both near 1 before 2026, #308 (B39d) can go on; its rates then start at June 2026 (0009zl), and these months stay visible here and in `cma.subscription_month_take`, not on the page.

## 23.10 Studio (cma-prod-pg): the moves no event reports, after
23.1's query again. Expected: `inferred` falls in the months before 2026, and in the high months after February 2026 where those were moves into canceled from before 28 January dated at a later update. An `inferred` count that stays high in a month is a finding: the app moved those subscriptions without any event. Name it with its months in `records/0009zk-prod-<date>`.

## 23.11 Studio (cma-prod-pg): the stored exits and pauses, the next day
After each store's next figures write (05:00 Amsterdam time and the job's next :41), 19.13's query again. Expected: the zeros before 29 January 2026 are gone. 0009zj (#309) counts every stored day with new events again at the store's next write. The rows 19.24 named (the events are held but count as no move: DE canceled 2026-05-20, GB canceled, GB pauses, NL canceled) remain: both reports of each lie after 28 January 2026, Juo writes every status move since with `input`, so the backfill adds no move between them (#309's finding). Rows still listed name their cause in `records/0009zk-prod-<date>`.

## 23.12 Browser: Reports → Data quality
Refresh it after the data-quality refresh that follows 23.11. Expected: `source_figure_gap` lists no exits or pauses before 29 January 2026.
