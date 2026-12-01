-- =============================================================================================
-- 265_verify_lead_to_order_from_contacts.sql: verifies addition 0010f, lead to order driven from the deal's contacts
-- =============================================================================================
-- Universal: no seed is assumed and nothing is written outside this session's temporary tables. S1 and S2 check the
-- structure on the database itself. E1 and E2 read every tenant's lead to order twice, through cma.lead_to_order_of as
-- 264 re-creates it and through 94's definition kept below word for word (pg_temp), over the Lead cohorts page's
-- default span (the last twelve ISO weeks up to today, in the tenant's zone) and over a year (the 364 days up to today),
-- and compare the two row for row. E3 compares the report the page reads (cma.lead_cohorts_report_of, the read
-- cma.lead_cohorts_report makes for the current tenant) over the default span with the same report built from E1's
-- rows of 94's definition (120's cma.lead_cohorts_of, cma.lead_cohort_rows_of and cma.lead_cohorts_report_of copied below,
-- their lead to order read from those rows). E4 times the new report against a budget. It prints counts and
-- milliseconds, never a row of anyone, so the script runs in dev and in prod. Every check writes one row, OK or FAIL
-- (its detail then starts "FAIL <id>"), because Cloud SQL Studio shows no notices. Run as your own IAM login after
-- 264_lead_to_order_from_contacts.sql, dev first, then prod. Expected: S1, S2 OK, then per tenant E1, E2, E3 and E4 OK,
-- then "PASS 0010f". Provoked (verify.provoke true at the top): every row FAIL and the verdict PROVOKED, NOT A PASS; E1,
-- E2 and E3 then also compare with a deliberate difference (94's side without its first deal, the report built without
-- it), which their details show as "1 only now" (E1, E2) and "differs" (E3) for a tenant with lead deals in the span (a
-- tenant without any fails on the switch alone).
--
-- Run time: the session runs with jit off, both sides alike (0010c's setting for the cohorts' statement; the old side
-- is the read prod timed out on, measured here without JIT). In prod 94's side is about 114 s for pulse4all-subscriptions
-- over the default span (records/0010c-prod-2026-12-01) and as long or longer over the year (it grows with the year's
-- lead deals, not measured in prod), so a run takes 4 to 5 minutes or more, the provoked run as long, the one vCPU
-- busy throughout: run both outside office hours, when no scheduled refresh is due. The new side takes well under a second per call.
--
--   S1  0010f recorded after 0010c; cma.lead_to_order_of(uuid, timestamptz, timestamptz) returns setof
--       cma.lead_to_order_row, is sql, stable, in the caller's rights, without a setting (so cma.lead_cohorts_of still
--       inlines it), cma_owner's, the application's only (not public, not the readers'), and reads the lead deals
--       (cma.lead_deals_of), the contacts' references (cma.crm_contact_ref) and the store orders (cma.commerce_order)
--   S2  the store-order rule as cma.contact_store_orders_of has it: every predicate of its join on the orders (today
--       seven: the tenant, the connections of the reference's system, the customer's id, the system, not a test, not
--       cancelled, not deleted) is in cma.lead_to_order_of's probe too, read from both bodies, so a filter added there
--       later fails here until it is added here as well; 0010c's jit = off still on cma.lead_cohort_rows_of and
--       cma.lead_cohorts_of still settingless sql
--   E1  per tenant: the default span's rows of cma.lead_to_order_of equal 94's, row for row (as text) and in the same
--       order (created_at, deal_id); the detail gives the deals, the deals with an order and the milliseconds of each side
--   E2  per tenant: the same over a year
--   E3  per tenant: the report over the default span (week, no filter, no split, the same instant) equals the report
--       built from 94's rows, as text
--   E4  per tenant: the new report's read within 5,000 ms (prod's read was 114 s, cut at 15 s; locally 20 to 1,000 ms at
--       three times prod's volume and at prod's own scale, Postgres on one CPU)
-- =============================================================================================

do $$
begin
  if session_user = 'postgres' and coalesce(current_setting('cma.emergency', true), '') <> 'on' then
    raise exception 'Run this script under your personal IAM login, not postgres (emergency override: set cma.emergency = ''on'')';
  end if;
end
$$;
set role cma_owner;
select set_config('verify.provoke', 'false', false);                 -- 'true' to make every check fail
set jit = off;

drop table if exists pg_temp.verify_0010f;
create temporary table verify_0010f (ord integer, check_name text, result text, detail text);

create or replace function pg_temp.v10f_row(p_ord integer, p_id text, p_name text, p_ok boolean, p_detail text)
returns void
language sql
as $$
  insert into pg_temp.verify_0010f
  select p_ord, p_id || ' ' || p_name,
         case when coalesce(p_ok, false) and not current_setting('verify.provoke')::boolean then 'OK' else 'FAIL' end,
         case when coalesce(p_ok, false) and not current_setting('verify.provoke')::boolean then coalesce(p_detail, '')
              else 'FAIL ' || p_id || ': ' || case when current_setting('verify.provoke')::boolean then 'provoked; ' else '' end
                   || coalesce(p_detail, '(no detail)') end
$$;

-- 94's cma.lead_to_order_of, word for word: the definition before 0010f
create or replace function pg_temp.v10f_lto_94(p_tenant_id uuid, p_from timestamptz, p_to timestamptz)
returns setof cma.lead_to_order_row
language sql stable
as $$
  with s as (
    select cma.setting_of(p_tenant_id, 'lead_to_order.max_days')::integer as max_days
  ),
  refs as (
    select d.deal_id, r.system, r.external_id
    from cma.lead_deals_of(p_tenant_id, p_from, p_to) d
    join cma.crm_contact k
      on k.tenant_id = p_tenant_id and k.connection_id = d.connection_id and k.source_id = any (d.contacts)
    join cma.crm_contact_ref r on r.tenant_id = k.tenant_id and r.contact_id = k.id
    group by 1, 2, 3
  )
  select p_tenant_id, d.deal_id, d.connection_id, d.source_id, d.pipeline_id, d.pipeline_label, d.business_date,
         d.created_at, d.market,
         (select count(*) from refs where refs.deal_id = d.deal_id)::integer,
         o.order_id, o.order_connection_id, o.order_source_id, o.handle, o.created_at, o.order_kind, o.currency, o.total_amount,
         case when o.order_id is not null then round(extract(epoch from o.created_at - d.created_at) / 86400, 2) end
  from cma.lead_deals_of(p_tenant_id, p_from, p_to) d
  cross join s
  left join lateral (
    select so.order_id, so.order_connection_id, so.order_source_id, st.handle, so.created_at, so.order_kind, so.currency, so.total_amount
    from cma.contact_store_orders_of(p_tenant_id) so
    left join cma.commerce_store st on st.tenant_id = p_tenant_id and st.connection_id = so.order_connection_id
    where so.connection_id = d.connection_id and so.contact_source_id = any (d.contacts)
      and so.created_at >= d.created_at
      and so.created_at <= d.created_at + make_interval(days => s.max_days)
    order by so.created_at, so.order_id
    limit 1) o on true
$$;

-- 94's rows of the default span, per tenant, kept for E3 (the report built from them)
drop table if exists pg_temp.v10f_old_rows;
create temporary table v10f_old_rows of cma.lead_to_order_row;

-- 120's cma.lead_cohorts_of, word for word but for its lead to order: the rows of 94's definition kept in
-- pg_temp.v10f_old_rows for the tenant and span (E1 writes them) in place of cma.lead_to_order_of
create or replace function pg_temp.v10f_cohorts_of_94(p_tenant_id uuid, p_from timestamptz, p_to timestamptz, p_now timestamptz default now())
returns setof cma.lead_cohort_deal
language sql stable
as $$
  with s as materialized (
    select greatest(0, cma.setting_of(t.id, 'speed_to_lead.pre_window_minutes')::integer) as pre_min,
           cma.setting_of(t.id, 'attempts.source') as source
    from cma.tenant t where t.id = p_tenant_id
  ),
  l as materialized (
    select * from pg_temp.v10f_old_rows x where x.tenant_id = p_tenant_id and x.created_at >= p_from and x.created_at < p_to
  ),
  a as materialized (
    select d.deal_id, d.outcome, d.closed_at, z.attempts, z.first_at, z.first_conversation_at
    from cma.sales_deals_of(p_tenant_id, p_from, p_to, p_now) d
    cross join s
    -- the deal's attempts, read once: Attempts per deal's (cma.attempts_per_deal_of reads them with the same arguments)
    cross join lateral (
      select (count(*) filter (where y.is_attempt))::integer as attempts,
             min(y.effective_at) filter (where y.is_attempt) as first_at,
             min(y.effective_at) filter (where y.is_attempt and y.conversation) as first_conversation_at
      from cma.deal_attempts_of(p_tenant_id, d.connection_id, d.record_type, d.source_id, d.contacts,
                                d.created_at - make_interval(mins => s.pre_min), d.window_end, s.source) y) z
  )
  select p_tenant_id, l.deal_id, l.connection_id, l.deal_source_id, l.pipeline_id, l.pipeline_label, l.market, r.source_channel,
         l.created_at, l.business_date, date_trunc('week', l.business_date)::date, date_trunc('month', l.business_date)::date,
         floor(extract(epoch from p_now - l.created_at) / 86400)::integer,
         a.attempts, a.first_at, a.first_conversation_at, a.outcome,
         case when a.outcome = 'lost' then a.closed_at end,
         l.order_created_at, l.days_to_order,
         coalesce(a.outcome = 'open' and a.attempts = 0, false)
  from l
  join cma.crm_record r on r.tenant_id = p_tenant_id and r.id = l.deal_id
  left join a on a.deal_id = l.deal_id
$$;

-- 120's cma.lead_cohort_rows_of, word for word but reading the copy above
create or replace function pg_temp.v10f_rows_94(p_tenant_id uuid, p_from date, p_to date, p_now timestamptz)
returns cma.lead_cohort_deal[]
language plpgsql stable
as $$
declare
  v_zone text;
  v_rows cma.lead_cohort_deal[];
begin
  select t.timezone into v_zone from cma.tenant t where t.id = p_tenant_id;
  execute format(
    'select coalesce(array_agg(x::cma.lead_cohort_deal order by x.created_at, x.deal_id), ''{}'')
     from pg_temp.v10f_cohorts_of_94(%L::uuid, %L::timestamptz, %L::timestamptz, %L::timestamptz) x',
    p_tenant_id, p_from::timestamp at time zone v_zone, (p_to + 1)::timestamp at time zone v_zone, p_now)
  into v_rows;
  return v_rows;
end
$$;

-- 120's cma.lead_cohorts_report_of, word for word but reading the copy above
create or replace function pg_temp.v10f_report_94(p_tenant_id uuid, p_from date, p_to date, p_period text, p_pipeline text,
                                                  p_market text, p_source_channel text, p_split text, p_now timestamptz)
returns jsonb
language plpgsql stable
as $$
declare
  v_ages integer[] := cma.lead_cohort_ages_of(p_tenant_id);
  v_max  integer := cma.setting_of(p_tenant_id, 'lead_to_order.max_days')::integer;
  v_all  cma.lead_cohort_deal[];
  v_rows cma.lead_cohort_deal[];
begin
  v_all := pg_temp.v10f_rows_94(p_tenant_id, p_from, p_to, p_now);
  select coalesce(array_agg(x order by x.created_at, x.deal_id), '{}') into v_rows
  from unnest(v_all) x
  where (p_pipeline is null or x.connection_id::text || ':' || x.pipeline_id = p_pipeline)
    and (p_market is null or x.market = p_market)
    and (p_source_channel is null or x.source_channel = p_source_channel);
  return jsonb_build_object(
    'period', p_period, 'split', p_split, 'ages', to_jsonb(v_ages), 'lead_to_order_days', v_max,
    'history_start', cma.setting_of(p_tenant_id, 'intake.start_date')::date,
    'cohorts', cma.lead_cohorts_from(v_rows, p_period, 'none', v_ages, v_max, p_from, p_to, p_now),
    'rows', case when p_split = 'none' then '[]'::jsonb
                 else cma.lead_cohorts_from(v_rows, p_period, p_split, v_ages, v_max, p_from, p_to, p_now) end)
    || cma.lead_cohort_filter_lists_from(v_all);
end
$$;

-- The store-order rule of a body: every predicate on commerce_order (alias co) in the text from p_pat's group, its
-- aliases dropped and p_tenant_id read as tenant_id, so cma.contact_store_orders_of's join and cma.lead_to_order_of's
-- probe compare as sets (a filter added to either later is seen, not only the six of today)
create or replace function pg_temp.v10f_rule_of(p_src text, p_pat text)
returns setof text
language sql immutable
as $$
  select distinct regexp_replace(regexp_replace(btrim(x), '\m\w+\.(\w+)', '\1', 'g'), '\mp_tenant_id\M', 'tenant_id', 'g')
  from regexp_split_to_table(substring(regexp_replace(p_src, '\s+', ' ', 'g') from p_pat), '(^| )(and|on|where) ') x
  where x ~ '\mco\.'
$$;

-- ---------------------------------------------------------------------------------------------
-- S1 and S2: the structure
-- ---------------------------------------------------------------------------------------------
do $$
declare
  v_fn   regprocedure := to_regprocedure('cma.lead_to_order_of(uuid,timestamptz,timestamptz)');
  v_cso  regprocedure := to_regprocedure('cma.contact_store_orders_of(uuid)');
  v_rows regprocedure := to_regprocedure('cma.lead_cohort_rows_of(uuid,date,date,timestamptz)');
  v_of   regprocedure := to_regprocedure('cma.lead_cohorts_of(uuid,timestamptz,timestamptz,timestamptz)');
  v_bad  text := '';
  v_src  text;
  v_cs   text;
  v_rule text;
  v_n    bigint;
begin
  -- S1
  if not exists (select 1 from cma.schema_migration where version = '0010f') then
    v_bad := v_bad || '0010f not recorded; ';
  elsif (select applied_at from cma.schema_migration where version = '0010f')
        < (select applied_at from cma.schema_migration where version = '0010c') then
    v_bad := v_bad || '0010f recorded before 0010c; ';
  end if;
  if v_fn is null then
    v_bad := v_bad || 'cma.lead_to_order_of missing; ';
  else
    v_src := (select prosrc from pg_proc where oid = v_fn);
    if (select prorettype from pg_proc where oid = v_fn) <> 'cma.lead_to_order_row'::regtype
       or not (select proretset from pg_proc where oid = v_fn) then
      v_bad := v_bad || 'not setof cma.lead_to_order_row; ';
    end if;
    if (select l.lanname from pg_proc p join pg_language l on l.oid = p.prolang where p.oid = v_fn) <> 'sql'
       or (select provolatile from pg_proc where oid = v_fn) <> 's'
       or (select prosecdef from pg_proc where oid = v_fn)
       or (select proconfig from pg_proc where oid = v_fn) is not null
       or (select pg_get_userbyid(proowner) from pg_proc where oid = v_fn) <> 'cma_owner' then
      v_bad := v_bad || 'not a settingless stable sql function in the caller''s rights, cma_owner''s; ';
    end if;
    if not has_function_privilege('cma_app', v_fn, 'execute') or has_function_privilege('cma_readonly', v_fn, 'execute')
       or has_function_privilege('public', v_fn, 'execute') then
      v_bad := v_bad || 'not the application''s only; ';
    end if;
    if v_src !~ 'cma\.lead_deals_of\(' or v_src !~ 'cma\.crm_contact_ref\M' or v_src !~ 'cma\.commerce_order\M' then
      v_bad := v_bad || 'does not read the lead deals, the references and the store orders; ';
    end if;
  end if;
  perform pg_temp.v10f_row(1, 'S1', '0010f recorded; cma.lead_to_order_of a settingless stable sql function, the application''s only, reading the deals, references and orders',
                           v_bad = '', case when v_bad = '' then 'sql, stable, no setting' else v_bad end);

  -- S2: every predicate of cma.contact_store_orders_of on the orders also in cma.lead_to_order_of's probe, and the
  -- connections of the reference's system
  v_bad := '';
  v_cs := (select prosrc from pg_proc where oid = v_cso);
  if v_cs is null or v_src is null then
    v_bad := v_bad || 'a function missing; ';
  else
    select count(*), string_agg(r, '; ' order by r collate "C") filter (where r not in (
             select pg_temp.v10f_rule_of(v_src, 'from cma\.commerce_order co (.*?) order by co\.source_created_at')))
      into v_n, v_rule
    from pg_temp.v10f_rule_of(v_cs, 'cma\.commerce_order co (.*)$') r;
    if v_n < 7 then
      v_bad := v_bad || 'cma.contact_store_orders_of''s rule not found (' || v_n || ' predicates); ';
    end if;
    if v_rule is not null then
      v_bad := v_bad || 'cma.lead_to_order_of lacks ' || v_rule || '; ';
    end if;
    if v_cs !~ 'sys\.adapter = \w+\.system' or v_src !~ 'sys\.adapter = \w+\.system' then
      v_bad := v_bad || 'the connections per system differ; ';
    end if;
  end if;
  if (select array_to_string(proconfig, ',') from pg_proc where oid = v_rows) is distinct from 'jit=off' then
    v_bad := v_bad || 'cma.lead_cohort_rows_of settings ' || coalesce((select array_to_string(proconfig, ',') from pg_proc where oid = v_rows), 'none') || '; ';
  end if;
  if v_of is null or (select proconfig from pg_proc where oid = v_of) is not null
     or (select l.lanname from pg_proc p join pg_language l on l.oid = p.prolang where p.oid = v_of) <> 'sql'
     or (select prosrc from pg_proc where oid = v_of) !~ 'cma\.lead_to_order_of\(' then
    v_bad := v_bad || 'cma.lead_cohorts_of not a settingless sql function reading cma.lead_to_order_of; ';
  end if;
  perform pg_temp.v10f_row(2, 'S2', 'the store-order rule as cma.contact_store_orders_of has it; 0010c''s jit=off and the inlined cohorts left as they were',
                           v_bad = '', case when v_bad = '' then format('%s predicates of cma.contact_store_orders_of in both; jit=off', v_n) else v_bad end);
end
$$;

-- ---------------------------------------------------------------------------------------------
-- E1 to E4: per tenant, the default span and a year
-- ---------------------------------------------------------------------------------------------
do $$
declare
  t        record;
  v_ord    integer := 10;
  v_now    timestamptz := now();
  v_today  date;
  v_from   date;
  v_year   date;
  v_f      timestamptz;
  v_y      timestamptz;
  v_to     timestamptz;
  v_new    cma.lead_to_order_row[];
  v_old    cma.lead_to_order_row[];
  v_t0     timestamptz;
  v_ms_n   numeric;
  v_ms_o   numeric;
  v_only_n bigint;
  v_only_o bigint;
  v_order  boolean;
  v_rep_n  jsonb;
  v_rep_o  jsonb;
  v_ms_r   numeric;
  v_ms_ro  numeric;
  v_err    text;
  v_err3   text;
  v_span   integer;
begin
  for t in select x.id, x.slug, x.timezone from cma.tenant x order by x.slug collate "C" loop
    -- the page's default: the last twelve ISO weeks up to today, in the tenant's zone; the year: the 364 days up to today
    v_today := (v_now at time zone coalesce(t.timezone, 'UTC'))::date;
    v_from  := date_trunc('week', v_today)::date - 7 * 11;
    v_year  := v_today - 364;
    v_to    := (v_today + 1)::timestamp at time zone coalesce(t.timezone, 'UTC');
    v_f     := v_from::timestamp at time zone coalesce(t.timezone, 'UTC');
    v_y     := v_year::timestamp at time zone coalesce(t.timezone, 'UTC');

    -- E1 (span 1) and E2 (span 2)
    for v_span in 1 .. 2 loop
      v_err := null;
      begin
        v_t0 := clock_timestamp();
        select coalesce(array_agg(r), '{}') into v_new
        from cma.lead_to_order_of(t.id, case when v_span = 1 then v_f else v_y end, v_to) r;
        v_ms_n := round(extract(epoch from clock_timestamp() - v_t0)::numeric * 1000, 1);

        v_t0 := clock_timestamp();
        select coalesce(array_agg(r order by r.created_at, r.deal_id), '{}') into v_old
        from pg_temp.v10f_lto_94(t.id, case when v_span = 1 then v_f else v_y end, v_to) r;
        v_ms_o := round(extract(epoch from clock_timestamp() - v_t0)::numeric * 1000, 1);

        if v_span = 1 then
          insert into pg_temp.v10f_old_rows select * from unnest(v_old);
        end if;

        -- provoked: 94's side without its first deal, a deliberate difference the comparison must see
        if current_setting('verify.provoke')::boolean then
          v_old := v_old[2:];
        end if;

        select count(*) into v_only_n from (select x::text from unnest(v_new) x except all select y::text from unnest(v_old) y) q;
        select count(*) into v_only_o from (select y::text from unnest(v_old) y except all select x::text from unnest(v_new) x) q;
        -- the same order: the new function's rows as it returns them against 94's rows sorted, the arrays as text
        v_order := v_new::text = v_old::text;
      exception when others then v_err := 'SQLSTATE ' || sqlstate;   -- the code only: a message could quote a value of a row
      end;
      perform pg_temp.v10f_row(v_ord, case when v_span = 1 then 'E1' else 'E2' end,
                               format('%s: lead to order of %s to %s equals 94''s, row for row and in order', t.slug,
                                      case when v_span = 1 then v_from else v_year end, v_today),
                               v_err is null and v_only_n = 0 and v_only_o = 0 and v_order and cardinality(v_new) = cardinality(v_old),
                               coalesce(v_err, format('%s deals, %s with an order; %s only now, %s only before, order %s; %s ms now, %s ms with 94''s definition (jit %s)',
                                                      cardinality(v_new), (select count(x.order_id) from unnest(v_new) x), v_only_n, v_only_o,
                                                      case when v_order then 'equal' else 'differs' end, v_ms_n, v_ms_o, current_setting('jit'))));
      v_ord := v_ord + 1;
    end loop;

    -- E3 and E4: the report over the default span, new against the one built from 94's rows
    v_err3 := null;
    begin
      if current_setting('verify.provoke')::boolean then
        delete from pg_temp.v10f_old_rows x
        where x.tenant_id = t.id
          and (x.created_at, x.deal_id) = (select y.created_at, y.deal_id from pg_temp.v10f_old_rows y where y.tenant_id = t.id
                                           order by y.created_at, y.deal_id limit 1);
      end if;
      v_t0 := clock_timestamp();
      v_rep_n := cma.lead_cohorts_report_of(t.id, v_from, v_today, 'week', null, null, null, 'none', v_now);
      v_ms_r := round(extract(epoch from clock_timestamp() - v_t0)::numeric * 1000, 1);
      v_t0 := clock_timestamp();
      v_rep_o := pg_temp.v10f_report_94(t.id, v_from, v_today, 'week', null, null, null, 'none', v_now);
      v_ms_ro := round(extract(epoch from clock_timestamp() - v_t0)::numeric * 1000, 1);
    exception when others then v_err3 := 'SQLSTATE ' || sqlstate;
    end;
    perform pg_temp.v10f_row(v_ord, 'E3', format('%s: the report of %s to %s equals the one from 94''s rows', t.slug, v_from, v_today),
                             v_err3 is null and v_rep_n = v_rep_o,
                             coalesce(v_err3, format('%s cohorts, %s deals; %s; %s ms now, %s ms from the rows kept',
                                                     jsonb_array_length(v_rep_n -> 'cohorts'),
                                                     (select coalesce(sum((c ->> 'created')::integer), 0) from jsonb_array_elements(v_rep_n -> 'cohorts') c),
                                                     case when v_rep_n = v_rep_o then 'equal' else 'differs' end, v_ms_r, v_ms_ro)));
    v_ord := v_ord + 1;
    perform pg_temp.v10f_row(v_ord, 'E4', format('%s: the new report''s read within 5,000 ms', t.slug),
                             v_err3 is null and v_ms_r <= 5000,
                             coalesce(v_err3, format('%s ms (budget 5,000 ms; prod''s read before 0010f: about 114,000 ms, cut at 15,000)', v_ms_r)));
    v_ord := v_ord + 1;
  end loop;
end
$$;

reset jit;
drop function if exists pg_temp.v10f_report_94(uuid, date, date, text, text, text, text, text, timestamptz);
drop function if exists pg_temp.v10f_rows_94(uuid, date, date, timestamptz);
drop function if exists pg_temp.v10f_cohorts_of_94(uuid, timestamptz, timestamptz, timestamptz);
drop function if exists pg_temp.v10f_lto_94(uuid, timestamptz, timestamptz);
drop function if exists pg_temp.v10f_rule_of(text, text);
drop function if exists pg_temp.v10f_row(integer, text, text, boolean, text);
drop table if exists pg_temp.v10f_old_rows;

select check_name, result, detail
from (select ord, check_name, result, detail from pg_temp.verify_0010f
      union all
      select 1000000, 'verdict',
             case when current_setting('verify.provoke')::boolean then 'PROVOKED, NOT A PASS'
                  when exists (select 1 from pg_temp.verify_0010f where result <> 'OK') then 'FAIL'
                  when (select count(*) from pg_temp.verify_0010f where result = 'OK')
                       <> 2 + 4 * (select count(*) from cma.tenant) then 'FAIL'
                  else 'PASS 0010f' end,
             format('265_verify_lead_to_order_from_contacts: %s OK, %s FAIL', (select count(*) from pg_temp.verify_0010f where result = 'OK'),
                    (select count(*) from pg_temp.verify_0010f where result <> 'OK'))) x
order by ord;
reset role;
