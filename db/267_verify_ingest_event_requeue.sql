-- =============================================================================================
-- 267_verify_ingest_event_requeue.sql: verifies addition 0010g, cma.ingest_event_requeue
-- =============================================================================================
-- Universal: no seed is assumed. Two throwaway tenants (cma.create_tenant), synthetic people (example.invalid), names of
-- connections only (no secret value), fixed instants in March 2026, inside a subtransaction that is always rolled back,
-- so nothing stays: it may run in dev and in prod. Cloud SQL Studio shows no notices: a check that fails raises
-- "FAIL …" and stops its block; every check that passed writes one row, and the last row is the verdict:
-- "PASS | 7 PASS, 0 FAIL" (provoked: "PROVOKED, NOT A PASS | 0 PASS, 7 FAIL"). A block that stopped counts its checks
-- as FAIL; the verdict is reached only when the client goes on after an error (psql -v ON_ERROR_STOP=0, as the provoked
-- run does). Run as your own IAM login after 266_ingest_event_requeue.sql.
--   S1  the additions 0010f and 0010g are recorded; cma.ingest_event_requeue(uuid, text) is a volatile plpgsql function
--       with the caller's rights, owned by cma_owner, rows 10, its search path pinned (pg_catalog, cma, pg_temp), executable by none
--       of cma_app, cma_readonly and PUBLIC
--   A1  connection A of tenant 1, as an active admin (tenant.configure): three events parked with crm_http_400 go back to received, attempts 0, next_attempt_at
--       now(), error and processed_at cleared, due for the sweep's claim (received, next_attempt_at <= now()); the answer
--       is one row: crm_http_400, 3, the oldest and newest occurred_at
--   A2  nothing else moved: A's failed crm_http_400 event (not parked), its processed event, its parked crm_paced,
--       crm_http_4000 and crmXhttp_400; connection B's parked crm_http_400; tenant 2's parked crm_http_400
--   A3  the audit: one cma.audit_log row of tenant 1, table ingest_event, action update, the acting person and label, the
--       old row's errors {"crm_http_400": 3} and the three events' ids in id order, the new row's filter, status received
--       and requeued 3
--   A4  a prefix: crm_% takes crm_http_4000 and crm_paced (two rows, in C order) and not crmXhttp_400 (no LIKE: an _ is
--       itself); the same filter again answers one row (crm_%, 0, null, null) and is audited with requeued 0
--   A5  refusals, nothing written by any: the login without set role cma_owner (CMA06, or 42501 when it is no member of
--       cma_owner); cma_app cannot execute it (42501); cma_owner without a tenant, without a person,
--       with a person of the other tenant, a system user holding the admin role, or an inactive admin (CMA01); a manager
--       without tenant.configure (CMA06); a connection of the other tenant or none (CMA02); an
--       error filter that is not an error code (CMA04: upper case, a % inside, a lone %, empty, null, a space)
--   A6  status never widened: an event in received or failed with the filter's error is not touched, so a requeue cannot
--       reset an event the sweep holds
-- Provoke: set provoke below to true; every block must then stop with FAIL, and the verdict says PROVOKED, NOT A PASS.
-- =============================================================================================

do $$
begin
  if session_user = 'postgres' and coalesce(current_setting('cma.emergency', true), '') <> 'on' then
    raise exception 'Run this script under your personal IAM login, not postgres (emergency override: set cma.emergency = ''on'')';
  end if;
end
$$;
set role cma_owner;
select set_config('verify.provoke', 'false', false);   -- 'true' to make every block fail

drop table if exists pg_temp.verify_0010g;
create temp table verify_0010g (ord int, check_name text, result text, detail text);

-- A throwaway tenant: an admin (a person) and a system user; two connections (names only); its ids as jsonb
create or replace function pg_temp.v0010g_tenant(p_slug text)
returns jsonb
language plpgsql
as $$
declare
  v_t  uuid;
  v_id uuid;
  v    jsonb;
begin
  v_t := cma.create_tenant(p_slug, 'Verify 0010g', 'Europe/Amsterdam');
  v := jsonb_build_object('t', v_t);
  insert into cma.app_user (tenant_id, email, display_name)
  values (v_t, format('verify-%s-admin@example.invalid', p_slug), 'admin') returning id into v_id;
  insert into cma.user_role (tenant_id, user_id, role_id)
  select v_t, v_id, ar.id from cma.app_role ar where ar.tenant_id = v_t and ar.key = 'admin';
  v := v || jsonb_build_object('admin', v_id);
  -- a system user holding the admin role (so the person check, not the permission, refuses it), an inactive admin and a
  -- manager (no tenant.configure)
  insert into cma.app_user (tenant_id, email, display_name, kind)
  values (v_t, format('verify-%s-system@example.invalid', p_slug), 'system', 'system') returning id into v_id;
  insert into cma.user_role (tenant_id, user_id, role_id)
  select v_t, v_id, ar.id from cma.app_role ar where ar.tenant_id = v_t and ar.key = 'admin';
  v := v || jsonb_build_object('system', v_id);
  insert into cma.app_user (tenant_id, email, display_name, status)
  values (v_t, format('verify-%s-gone@example.invalid', p_slug), 'gone', 'inactive') returning id into v_id;
  insert into cma.user_role (tenant_id, user_id, role_id)
  select v_t, v_id, ar.id from cma.app_role ar where ar.tenant_id = v_t and ar.key = 'admin';
  v := v || jsonb_build_object('gone', v_id);
  insert into cma.app_user (tenant_id, email, display_name)
  values (v_t, format('verify-%s-mgr@example.invalid', p_slug), 'mgr') returning id into v_id;
  insert into cma.user_role (tenant_id, user_id, role_id)
  select v_t, v_id, ar.id from cma.app_role ar where ar.tenant_id = v_t and ar.key = 'manager';
  v := v || jsonb_build_object('mgr', v_id);
  insert into cma.integration_connection (tenant_id, adapter, name, external_account_id, token_secret_name)
  values (v_t, 'shopify', 'Verify store A', 'verify-' || p_slug || '-a', 'verify-token-a') returning id into v_id;
  v := v || jsonb_build_object('a', v_id);
  insert into cma.integration_connection (tenant_id, adapter, name, external_account_id, token_secret_name)
  values (v_t, 'shopify', 'Verify store B', 'verify-' || p_slug || '-b', 'verify-token-b') returning id into v_id;
  return v || jsonb_build_object('b', v_id);
end
$$;

-- An event of a connection: status, error, attempts, occurred on 2 March 2026 plus p_day days
create or replace function pg_temp.v0010g_event(x jsonb, p_conn text, p_key text, p_status text, p_error text, p_day integer default 0)
returns uuid
language sql
as $$
  insert into cma.ingest_event (tenant_id, connection_id, event_key, source_type, kind, object_type, object_id, occurred_at,
                                recorded_at, status, attempts, next_attempt_at, error, processed_at)
  values ((x ->> 't')::uuid, (x ->> p_conn)::uuid, p_key, 'verify', 'changed', 'commerce_customer', 'verify-' || p_key,
          timestamptz '2026-03-02 10:00:00+00' + make_interval(days => p_day), timestamptz '2026-03-02 10:00:00+00',
          p_status, case when p_status = 'needs_review' then 10 else 3 end, timestamptz '2026-03-02 14:00:00+00',
          p_error, case when p_status = 'processed' then timestamptz '2026-03-02 10:00:01+00' end)
  returning id;
$$;

-- The context as the owner: the tenant, the person (or none), the label
create or replace function pg_temp.v0010g_as(x jsonb, p_who text)
returns void
language sql
as $$
  select set_config('role', 'cma_owner', true), set_config('app.tenant_id', coalesce(x ->> 't', ''), true),
         set_config('app.user_id', coalesce(x ->> p_who, ''), true), set_config('app.actor_label', 'verify:0010g', true);
$$;

-- A call's refusal: 'ok' when it went through, else its SQLSTATE
create or replace function pg_temp.v0010g_try(p_conn uuid, p_error text)
returns text
language plpgsql
as $$
begin
  perform * from cma.ingest_event_requeue(p_conn, p_error);
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- An event's state as text: status, attempts, error, processed_at set
create or replace function pg_temp.v0010g_state(p_id uuid)
returns text
language sql stable
as $$
  select format('%s/%s/%s/%s', ie.status, ie.attempts, coalesce(ie.error, '-'), case when ie.processed_at is null then 'open' else 'done' end)
  from cma.ingest_event ie where ie.id = p_id
$$;

-- S1. The addition, the function and its rights
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  p         pg_proc;
begin
  select * into p from pg_proc where oid = to_regprocedure('cma.ingest_event_requeue(uuid,text)');
  if v_provoke or not exists (select 1 from cma.schema_migration where version = '0010g')
     or not exists (select 1 from cma.schema_migration where version = '0010f')
     or p.oid is null or p.prosecdef or p.provolatile <> 'v' or p.prorows <> 10
     or (select l.lanname from pg_language l where l.oid = p.prolang) <> 'plpgsql'
     or p.proowner <> 'cma_owner'::regrole or not coalesce(p.proconfig @> array['search_path=pg_catalog, cma, pg_temp'], false)
     or has_function_privilege('cma_app', p.oid, 'execute') or has_function_privilege('cma_readonly', p.oid, 'execute')
     or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0) then
    raise exception 'FAIL S1: addition 0010f or 0010g not recorded, or cma.ingest_event_requeue not as designed (rights, owner, rows)';
  end if;
  insert into verify_0010g values (1, 'S1 addition, function and rights', 'PASS',
    'volatile plpgsql, caller''s rights, owner cma_owner, rows 10, search path pinned, no execute for cma_app, cma_readonly or PUBLIC');
end
$$;

-- A1 to A6 on two throwaway tenants, rolled back
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  x1        jsonb;
  x2        jsonb;
  e         jsonb := '{}'::jsonb;
  v_ans     text;
  v_states  text;
  v_audit   cma.audit_log;
  v_n       integer;
  v_rows    text[] := '{}';
begin
  begin
    x1 := pg_temp.v0010g_tenant('verify-0010g-one');
    x2 := pg_temp.v0010g_tenant('verify-0010g-two');
    e := jsonb_build_object(
      'p1', pg_temp.v0010g_event(x1, 'a', 'p1', 'needs_review', 'crm_http_400', 0),
      'p2', pg_temp.v0010g_event(x1, 'a', 'p2', 'needs_review', 'crm_http_400', 5),
      'p3', pg_temp.v0010g_event(x1, 'a', 'p3', 'needs_review', 'crm_http_400', 9),
      'failed', pg_temp.v0010g_event(x1, 'a', 'failed', 'failed', 'crm_http_400'),
      'received', pg_temp.v0010g_event(x1, 'a', 'received', 'received', 'crm_http_400'),
      'done', pg_temp.v0010g_event(x1, 'a', 'done', 'processed', null),
      'paced', pg_temp.v0010g_event(x1, 'a', 'paced', 'needs_review', 'crm_paced'),
      'longer', pg_temp.v0010g_event(x1, 'a', 'longer', 'needs_review', 'crm_http_4000'),
      'notprefix', pg_temp.v0010g_event(x1, 'a', 'notprefix', 'needs_review', 'crmXhttp_400'),
      'other_conn', pg_temp.v0010g_event(x1, 'b', 'other_conn', 'needs_review', 'crm_http_400'),
      'other_tenant', pg_temp.v0010g_event(x2, 'a', 'other_tenant', 'needs_review', 'crm_http_400'));

    -- A5 first, so that its refusals are proven to write nothing: the login itself without set role cma_owner (CMA06 when
    -- it is a member of cma_owner, as a person's IAM login is, else 42501; either refuses), cma_app, then the owner
    -- without a full context
    perform set_config('role', 'none', true), set_config('app.tenant_id', x1 ->> 't', true), set_config('app.user_id', x1 ->> 'admin', true);
    v_ans := pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    v_ans := case when v_ans in ('CMA06', '42501') then 'refused' else v_ans end;
    perform set_config('role', 'cma_app', true);
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1 - 't', 'admin');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1, 'nobody');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1 || jsonb_build_object('stranger', x2 ->> 'admin'), 'stranger');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1, 'system');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1, 'gone');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1, 'mgr');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x1 ->> 'a')::uuid, 'crm_http_400');
    perform pg_temp.v0010g_as(x1, 'admin');
    v_ans := v_ans || ',' || pg_temp.v0010g_try((x2 ->> 'a')::uuid, 'crm_http_400')
                   || ',' || pg_temp.v0010g_try(null, 'crm_http_400')
                   || ',' || pg_temp.v0010g_try(gen_random_uuid(), 'crm_http_400');
    v_ans := v_ans || ',' || (select string_agg(pg_temp.v0010g_try((x1 ->> 'a')::uuid, f), ',' order by o)
                              from unnest(array['CRM_HTTP_400', 'crm_%http', '%', '', null, 'crm http']) with ordinality as t(f, o));
    select count(*) into v_n from cma.audit_log a where a.tenant_id in ((x1 ->> 't')::uuid, (x2 ->> 't')::uuid) and a.table_name = 'ingest_event';
    if v_provoke or v_ans <> 'refused,42501,CMA01,CMA01,CMA01,CMA01,CMA01,CMA06,CMA02,CMA02,CMA02,CMA04,CMA04,CMA04,CMA04,CMA04,CMA04'
       or v_n <> 0 or pg_temp.v0010g_state((e ->> 'p1')::uuid) <> 'needs_review/10/crm_http_400/open' then
      raise exception 'FAIL A5: refusals % (audit rows %, p1 %)', v_ans, v_n, pg_temp.v0010g_state((e ->> 'p1')::uuid);
    end if;
    v_rows := v_rows || array['6', 'A5 refusals, nothing written', 'PASS', v_ans];

    -- A1. The requeue of connection A's crm_http_400
    perform pg_temp.v0010g_as(x1, 'admin');
    select string_agg(format('%s|%s|%s|%s', r.error, r.requeued, r.oldest_occurred_at, r.newest_occurred_at), ';' order by r.error collate "C")
      into v_ans from cma.ingest_event_requeue((x1 ->> 'a')::uuid, 'crm_http_400') r;
    select string_agg(pg_temp.v0010g_state((e ->> k)::uuid), ';' order by k collate "C") into v_states from unnest(array['p1', 'p2', 'p3']) as k;
    select count(*) into v_n from cma.ingest_event ie
     where ie.id in ((e ->> 'p1')::uuid, (e ->> 'p2')::uuid, (e ->> 'p3')::uuid)
       and ie.status in ('received', 'failed') and ie.next_attempt_at = now() and ie.next_attempt_at <= now();
    if v_provoke or v_ans is distinct from format('crm_http_400|3|%s|%s', timestamptz '2026-03-02 10:00:00+00', timestamptz '2026-03-11 10:00:00+00')
       or v_states <> 'received/0/-/open;received/0/-/open;received/0/-/open' or v_n <> 3 then
      raise exception 'FAIL A1: answer %, states %, due %', v_ans, v_states, v_n;
    end if;
    v_rows := v_rows || array['2', 'A1 three parked events back to received, due', 'PASS', v_ans];

    -- A2. Nothing else moved
    select string_agg(k || '=' || pg_temp.v0010g_state((e ->> k)::uuid), ';' order by k collate "C") into v_states
    from unnest(array['done', 'failed', 'longer', 'notprefix', 'other_conn', 'other_tenant', 'paced', 'received']) as k;
    if v_provoke or v_states <> 'done=processed/3/-/done;failed=failed/3/crm_http_400/open;longer=needs_review/10/crm_http_4000/open;'
                                || 'notprefix=needs_review/10/crmXhttp_400/open;other_conn=needs_review/10/crm_http_400/open;'
                                || 'other_tenant=needs_review/10/crm_http_400/open;paced=needs_review/10/crm_paced/open;'
                                || 'received=received/3/crm_http_400/open' then
      raise exception 'FAIL A2: %', v_states;
    end if;
    v_rows := v_rows || array['3', 'A2 nothing else moved (other errors, statuses, connection, tenant)', 'PASS', 'eight events unchanged'];

    -- A3. The audit row
    select count(*) into v_n from cma.audit_log a where a.tenant_id = (x1 ->> 't')::uuid and a.table_name = 'ingest_event';
    select * into v_audit from cma.audit_log a where a.tenant_id = (x1 ->> 't')::uuid and a.table_name = 'ingest_event';
    if v_provoke or v_n <> 1 or v_audit.action <> 'update' or v_audit.actor_user_id is distinct from (x1 ->> 'admin')::uuid
       or v_audit.actor_label is distinct from 'verify:0010g' or v_audit.actor_db_role <> 'cma_owner'
       or v_audit.old_row is distinct from jsonb_build_object('connection_id', x1 ->> 'a', 'status', 'needs_review', 'errors', '{"crm_http_400": 3}'::jsonb,
                                                              'event_ids', (select jsonb_agg(i order by i) from unnest(array[(e ->> 'p1')::uuid,
                                                                            (e ->> 'p2')::uuid, (e ->> 'p3')::uuid]) as i))
       or v_audit.new_row is distinct from jsonb_build_object('connection_id', x1 ->> 'a', 'status', 'received', 'requeue', 'cma.ingest_event_requeue',
                                                              'error_filter', 'crm_http_400', 'requeued', 3)
       or exists (select 1 from cma.audit_log a where a.tenant_id = (x2 ->> 't')::uuid and a.table_name = 'ingest_event') then
      raise exception 'FAIL A3: % audit rows; %', v_n, row_to_json(v_audit);
    end if;
    v_rows := v_rows || array['4', 'A3 one audit row with the person and the counts', 'PASS', v_audit.new_row::text];

    -- A4. A prefix, then the same prefix again
    select string_agg(format('%s|%s', r.error, r.requeued), ';' order by r.error collate "C")
      into v_ans from cma.ingest_event_requeue((x1 ->> 'a')::uuid, 'crm_%') r;
    select v_ans || ' then ' || string_agg(format('%s|%s|%s|%s', r.error, r.requeued, coalesce(r.oldest_occurred_at::text, 'null'),
                                                  coalesce(r.newest_occurred_at::text, 'null')), ';')
      into v_ans from cma.ingest_event_requeue((x1 ->> 'a')::uuid, 'crm_%') r;
    select string_agg(k || '=' || pg_temp.v0010g_state((e ->> k)::uuid), ';' order by k collate "C") into v_states
    from unnest(array['longer', 'notprefix', 'paced']) as k;
    select count(*) into v_n from cma.audit_log a where a.tenant_id = (x1 ->> 't')::uuid and a.table_name = 'ingest_event'
      and a.new_row ->> 'error_filter' = 'crm_%';
    if v_provoke or v_ans <> 'crm_http_4000|1;crm_paced|1 then crm_%|0|null|null'
       or v_states <> 'longer=received/0/-/open;notprefix=needs_review/10/crmXhttp_400/open;paced=received/0/-/open'
       or v_n <> 2 or not exists (select 1 from cma.audit_log a where a.tenant_id = (x1 ->> 't')::uuid and a.table_name = 'ingest_event'
                                    and a.new_row ->> 'error_filter' = 'crm_%' and (a.new_row ->> 'requeued')::int = 0) then
      raise exception 'FAIL A4: %; %; audit rows %', v_ans, v_states, v_n;
    end if;
    v_rows := v_rows || array['5', 'A4 a prefix (no LIKE), then nothing left', 'PASS', v_ans];

    -- A6. Status never widened: received and failed events with the filter's error untouched by a second requeue
    select string_agg(format('%s|%s', r.error, r.requeued), ';') into v_ans from cma.ingest_event_requeue((x1 ->> 'a')::uuid, 'crm_http_400') r;
    if v_provoke or v_ans <> 'crm_http_400|0'
       or pg_temp.v0010g_state((e ->> 'failed')::uuid) <> 'failed/3/crm_http_400/open'
       or pg_temp.v0010g_state((e ->> 'received')::uuid) <> 'received/3/crm_http_400/open' then
      raise exception 'FAIL A6: %', v_ans;
    end if;
    v_rows := v_rows || array['7', 'A6 only parked events move', 'PASS', v_ans];

    raise exception using errcode = 'CMAOK', message = 'rollback';
  exception when sqlstate 'CMAOK' then null;
  end;
  insert into verify_0010g select v_rows[i]::int, v_rows[i + 1], v_rows[i + 2], v_rows[i + 3]
  from generate_series(1, coalesce(array_length(v_rows, 1), 0), 4) as i;
end
$$;

-- Verdict: one row per check that passed, then the verdict (7 checks; a block that stopped counts its checks as FAIL)
select check_name, result, detail
from (select ord, check_name, result, detail from verify_0010g
      union all
      select 999, 'verdict',
             case when current_setting('verify.provoke')::boolean then 'PROVOKED, NOT A PASS'
                  when (select count(*) from verify_0010g where result = 'PASS') = 7 then 'PASS'
                  else 'FAIL' end,
             format('%s PASS, %s FAIL', (select count(*) from verify_0010g where result = 'PASS'),
                                        7 - (select count(*) from verify_0010g where result = 'PASS'))) x
order by ord;
drop function if exists pg_temp.v0010g_state(uuid);
drop function if exists pg_temp.v0010g_try(uuid, text);
drop function if exists pg_temp.v0010g_as(jsonb, text);
drop function if exists pg_temp.v0010g_event(jsonb, text, text, text, text, integer);
drop function if exists pg_temp.v0010g_tenant(text);
drop table if exists pg_temp.verify_0010g;
reset role;
