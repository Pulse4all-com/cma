-- =============================================================================================
-- 264_lead_to_order_from_contacts.sql: addition 0010f, lead to order driven from the deal's contacts
-- =============================================================================================
-- Universal: no customer, tenant or vendor specifics; one function re-created. Runs unchanged in every database, after
-- 258_lead_cohorts_jit.sql (0010c) and 234_speed_to_lead_one.sql (0009zq, the definition of cma.contact_store_orders_of
-- whose filters this one keeps). The numbers: #343 holds 0010e (262/263) and #336 0010a (254/255), so this is 0010f with
-- 264/265 (Decision log, 25 Nov 2026: Martin checks again before the merge). Rerunnable, forward-only, in one transaction
-- with a lock timeout. Run as your own IAM login: dev first, then 265_verify_lead_to_order_from_contacts.sql there
-- (normal, then provoked), then the verifies that read cma.lead_to_order_of, each still PASS: 259 (dev and prod; it reads
-- cma.lead_cohorts_of, whose population and orders come from here), 41 (dev and prod), and 75, 95 and 121 (dev only);
-- 95 is edited by this change (its A5, below). Then 131_time_all.sql part b for the row 'lead cohorts'. Prod the same
-- after the merge, outside office hours: 264, 265 (its old side costs about 2 minutes per run there), 259, 41.
-- The proof in prod: Reports -> Lead cohorts loads, and the request log's dbMs for /reports/lead-cohorts is well under
-- 15,000 (the application's statement timeout, which every navigation hit before).
--
-- Why (Martin, 1 December 2026; records/0010c-prod-2026-12-01): 0010c took JIT off the cohorts' statement (about 140 s
-- in prod) and the page still timed out. Martin's EXPLAIN (ANALYZE, BUFFERS, SETTINGS) in prod of cma.lead_cohorts_of for
-- pulse4all-subscriptions over the page's default span: execution 114,166.7 ms, of which 112.9 s is one lateral per lead
-- deal (loops=1514): Limit -> Sort (co.source_created_at, co.id) -> Nested Loop driven by commerce_order_created_idx
-- (estimated 70 rows, actual 5,278.09 per loop), then crm_contact_ref_external_idx 7,991,022 loops and crm_contact_pkey
-- 7,493,868 loops, filtered to the deal's contacts (0.09 rows left). That is 94's lateral over
-- cma.contact_store_orders_of, inlined: for each deal the planner reads every order of the tenant in the deal's window
-- and looks up each order's customer among the contacts, instead of reading the deal's few contacts and their orders.
-- It costs the window by a default share of the tenant's orders (half a percent, the window's bounds being the deal's
-- columns) and the contacts' side by a guess of ten contacts in d.contacts (an array of the row): at prod's volume the
-- window side looks cheaper. Per deal the lateral can only choose its access path, so a wrong choice is paid 1,514 times.
--
-- What it changes
--   cma.lead_to_order_of(uuid, timestamptz, timestamptz)   (based on 94) the same signature, columns and rows; driven
--                      from the deal's contacts: the lead deals once (cma.lead_deals_of), their contacts one row each
--                      (unnested, so a contact is found by crm_contact's unique key, never by = any of an array), each
--                      contact's references (crm_contact_ref by its primary key) materialized once, and the commerce
--                      ids' count from them as before; then per reference a lateral of one order: commerce_order through
--                      commerce_order_customer_idx (tenant_id, connection_id = any of the connections whose adapter is
--                      the reference's system, customer_source_id = the reference's external id), source_system = the
--                      system, not a test, not cancelled, not deleted (cma.contact_store_orders_of's filters, as 234
--                      wrote them), at or after the deal's creation and within lead_to_order.max_days, the first by
--                      (created_at, order_id); per deal the first of those by (created_at, order_id), the store handle
--                      joined to that order alone (commerce_store is unique per connection, so the handle is the one 94
--                      joined). Rows come in (created_at, deal_id) order: 94 had no order by (its rows came in its plan's
--                      order), and every caller sorts them itself (cma.lead_cohort_rows_of by created_at and deal_id,
--                      cma.lead_to_order_rows by created_at and the deal's source id); still sql, stable, without a
--                      setting, so cma.lead_cohorts_of keeps inlining it into the statement that 0010c runs without JIT.
--
-- Set-based against a lateral per reference (the brief asked for whichever measures better). Locally (below) a set-based
-- form over cma.contact_store_orders_of (the deals' contacts joined to it at once, the first order per deal by distinct
-- on) gave the same rows in 114 to 123 ms (invest) and 169 to 235 ms (subscriptions): its plan hashes every order of the
-- tenant once, so it grows with the tenant's whole order history. The lateral per reference, as written here, gave 19 to
-- 21 ms and 65 to 79 ms: it reads only the deals' references and their customers' orders, so it grows with the period's
-- lead deals. Each probe is an equality on the customer's id, which the planner estimates at one row, against the
-- window's default share; nothing in it can drive from the window again. A first lateral per reference that matched the
-- contacts with = any (d.contacts) over the materialized deals took 14.7 s on the subscriptions tenant (the contacts read
-- for every deal); unnesting the contacts removed that.
--
-- The store-order filters are now written in two places: cma.contact_store_orders_of (unchanged; cma.sales_deals_of
-- reads it) and here, because the probe needs the reference's system and external id, which that function does not
-- return. 265's S2 reads every predicate of that function's join on the orders from its body and requires each in this
-- probe too (seven today), so a filter added there later fails 265 until it is added here; 95's A5 (edited by this
-- change) checks the same instead of 'lead to order reads cma.contact_store_orders_of'. One inlinable function holding
-- the probe, read by both, would put the rule back in one place: a later addition, not this one. Readers left unchanged: cma.contact_store_orders_of
-- (234) and its per-deal join in cma.sales_deals_of (94; read by cma.attempts_per_deal_of and cma.attempts_of_deal (100),
-- the funnel (98), cma.lead_cohorts_of (120) and cma.speed_to_lead_of (242)): a join of all the deals' contacts at once,
-- not a lateral per deal, and outside this measurement. The callers of this function, unchanged: cma.lead_cohorts_of
-- (120; cma.lead_cohort_rows_of, cma.lead_cohorts_report_of, cma.lead_cohorts_report, cma_read.lead_cohort_rows()),
-- cma.lead_to_order_rows (40) and cma_read.lead_to_order_rows() (40). cma.lead_cohort_rows_of keeps 0010c's jit = off.
--
-- Measured locally on web/verify/perf-volume-fixture.sql with its new block (0010f: pulse4all-invest at prod's own
-- scale: 1,427 lead deals in the default span, 16,000 store orders over 120 days, 10,446 in that span, contacts with
-- three store references and one more each), PostgreSQL 16 with a uuidv7() shim, en_US.UTF-8, Postgres held to one CPU
-- (taskset on the postmaster), as cma_owner, jit off:
--                                                         before (94)                   after (this script)
--   cma.lead_to_order_of, default span    invest           39,047 ms (prod's plan)       19 to 21 ms
--     (as a copy with literals, three calls)  subscriptions   395 ms (contacts' path)    65 to 79 ms
--   the same inside 265 (E1, parameters)  invest           39,975 to 40,856 ms           70 to 82 ms
--                                          subscriptions     263 to 315 ms              167 to 197 ms
--   cma.lead_to_order_of, a year (265 E2) invest           57,334 to 58,187 ms          122 to 144 ms
--                                          subscriptions     312 to 348 ms              193 to 203 ms
--   cma.lead_to_order_of, unbounded       invest           55,700 ms                    121 to 126 ms
--     (cma_read.lead_to_order_rows()'s)    subscriptions     216 ms                     218 to 224 ms
--   the default span as a prepared statement with plan_cache_mode = force_generic_plan (cma.lead_to_order_rows passes
--   parameters and may go generic): invest 76 to 89 ms, subscriptions 220 to 242 ms, the probe through
--   commerce_order_customer_idx as in the custom plan (the page's own path is an execute, planned at every call)
--   cma.lead_cohorts_report_of, default   invest           40,432 to 42,084 ms (3)      168 to 231 ms (7; the 7th 170)
--     span, calls in one session           subscriptions     905 to 1,060 ms (3)        713 to 892 ms (7; the 7th 782)
--   131's row 'lead cohorts' (subscriptions; invest has no reader of reports): 615.5 ms (previous month) and 865.7 ms
--   (92 days) against its overview budget of 500 ms: still FAIL, as 258 found (the attempts and the sales deals, not lead
--   to order; not this addition's). 265's E4 gives the page's read its own budget, 5,000 ms, which 94's 114 s fails.
-- On the fixture's subscriptions tenant (store orders at three times prod's) the planner keeps the contacts' path on the
-- old definition, which is why 258 measured 1.1 s here while prod took 114 s; the new block reproduces prod's plan.
--
-- No index (both indexes this reads exist: crm_contact_ref's primary key, commerce_order_customer_idx); no table, view or
-- column changes (the data map is unchanged); no web change. SQLSTATEs as before.
--
-- Guard: scripts run under a personal IAM login so the audit trail names a person. postgres is
-- for emergencies only; to use it deliberately, run first:  set cma.emergency = 'on';
do $$
begin
  if session_user = 'postgres' and coalesce(current_setting('cma.emergency', true), '') <> 'on' then
    raise exception 'Run this script under your personal IAM login, not postgres (emergency override: set cma.emergency = ''on'')';
  end if;
end
$$;

begin;
set local lock_timeout = '5s';
set role cma_owner;

do $$
begin
  if not exists (select 1 from cma.schema_migration where version = '0010c') then
    raise exception 'addition 0010c (258_lead_cohorts_jit.sql) must run before 0010f';
  end if;
  if not exists (select 1 from cma.schema_migration where version = '0009zq') then
    raise exception 'addition 0009zq (234_speed_to_lead_one.sql) must run before 0010f';
  end if;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. Lead to order from the deal's contacts
-- ---------------------------------------------------------------------------------------------
-- Per lead deal created in [p_from, p_to) (null: unbounded): how many commerce ids its contacts hold, and the first of
-- their store orders created at or after the deal and within lead_to_order.max_days (0007d's lead to order, 94's rows),
-- read from the deal's contacts: their references once, then each reference's orders by the customer's id
-- based on: 94_attempts_for_sales.sql
create or replace function cma.lead_to_order_of(p_tenant_id uuid, p_from timestamptz, p_to timestamptz)
returns setof cma.lead_to_order_row
language sql stable
as $$
  with s as materialized (
    select cma.setting_of(p_tenant_id, 'lead_to_order.max_days')::integer as max_days
  ),
  -- the tenant's connections per adapter (an order's source system), as cma.contact_store_orders_of reads them
  sys as materialized (
    select sc.adapter, array_agg(sc.id) as ids
    from cma.integration_connection sc
    where sc.tenant_id = p_tenant_id
    group by sc.adapter
  ),
  d as materialized (
    select * from cma.lead_deals_of(p_tenant_id, p_from, p_to)
  ),
  -- each deal's contacts, one row each (found by crm_contact's unique key)
  dk as materialized (
    select distinct d.deal_id, d.connection_id, d.created_at, c.contact
    from d cross join unnest(d.contacts) c(contact)
  ),
  -- the commerce ids the deal's contacts hold, once per deal, system and id
  refs as materialized (
    select dk.deal_id, dk.created_at, r.system, r.external_id
    from dk
    join cma.crm_contact k on k.tenant_id = p_tenant_id and k.connection_id = dk.connection_id and k.source_id = dk.contact
    join cma.crm_contact_ref r on r.tenant_id = k.tenant_id and r.contact_id = k.id
    group by 1, 2, 3, 4
  ),
  -- per reference its first store order in the deal's window, through commerce_order_customer_idx, with
  -- cma.contact_store_orders_of's filters (not a test, not cancelled, not deleted; the order's system the reference's)
  ro as materialized (
    select refs.deal_id, f.order_id, f.order_connection_id, f.order_source_id, f.created_at, f.order_kind, f.currency, f.total_amount
    from refs
    join sys on sys.adapter = refs.system
    cross join lateral (
      select co.id as order_id, co.connection_id as order_connection_id, co.source_id as order_source_id,
             co.source_created_at as created_at, co.order_kind, co.currency, co.total_amount
      from cma.commerce_order co
      where co.tenant_id = p_tenant_id and co.connection_id = any (sys.ids) and co.customer_source_id = refs.external_id
        and co.source_system = refs.system
        and not co.is_test and co.cancelled_at is null and co.source_deleted_at is null
        and co.source_created_at >= refs.created_at
        and co.source_created_at <= refs.created_at + make_interval(days => (select s.max_days from s))
      order by co.source_created_at, co.id
      limit 1) f
  ),
  -- per deal the first of them
  o as (
    select distinct on (ro.deal_id) ro.*
    from ro
    order by ro.deal_id, ro.created_at, ro.order_id
  ),
  n as (
    select refs.deal_id, count(*)::integer as linked from refs group by refs.deal_id
  )
  select p_tenant_id, d.deal_id, d.connection_id, d.source_id, d.pipeline_id, d.pipeline_label, d.business_date,
         d.created_at, d.market, coalesce(n.linked, 0),
         o.order_id, o.order_connection_id, o.order_source_id, st.handle, o.created_at, o.order_kind, o.currency, o.total_amount,
         case when o.order_id is not null then round(extract(epoch from o.created_at - d.created_at) / 86400, 2) end
  from d
  left join n on n.deal_id = d.deal_id
  left join o on o.deal_id = d.deal_id
  left join cma.commerce_store st on st.tenant_id = p_tenant_id and st.connection_id = o.order_connection_id
  order by d.created_at, d.deal_id
$$;

comment on function cma.lead_to_order_of(uuid, timestamptz, timestamptz) is
  'Per lead deal created in [p_from, p_to) (null: unbounded), in (created_at, deal_id) order: the commerce ids its contacts hold and the first of their store orders (not a test, not cancelled, not deleted) at or after its creation and within lead_to_order.max_days (0007d''s lead to order). Driven from the deal''s contacts (0010f): their references once, then each reference''s first order through commerce_order_customer_idx; the store-order filters are cma.contact_store_orders_of''s, written here too (265 S2 and 95 A5 check that they match)';

insert into cma.schema_migration (version, description)
values ('0010f', 'Lead to order from the deal''s contacts: cma.lead_to_order_of re-created with the same rows, its contacts'' references read once and each reference''s first store order through commerce_order_customer_idx, in place of a lateral per deal over cma.contact_store_orders_of that prod''s planner drove from the tenant''s orders in the window (114 s, Lead cohorts timed out)')
on conflict (version) do nothing;

commit;
reset role;
