-- =============================================================================================
-- 263_verify_correct_own_day.sql: verifies addition 0010e, workday.correct_own
-- =============================================================================================
-- Universal: no seed is assumed. The people are synthetic (example.invalid), the statuses are picked by flag, and every
-- instant lies on Monday 9 or Tuesday 10 March 2026 in Europe/Amsterdam (the workday window 07:00 to 22:00, set on the
-- throwaway tenant), so the verdict never depends on the time it runs. Block S checks the addition, the catalog, the
-- grants and the functions; blocks A1 to A4 each work on a throwaway tenant (made by cma.create_tenant, so its roles come
-- from the new cma.seed_default_roles) inside a subtransaction that is always rolled back, so nothing stays. Run in dev
-- only (the brief; 262's header gives prod's steps without it). Cloud SQL Studio shows no notices: a check that fails
-- raises "FAIL …" and stops its block; every check that passed writes one row, and the last row is the verdict:
-- "PASS | 13 PASS, 0 FAIL" (provoked: "PROVOKED, NOT A PASS | 0 PASS, 13 FAIL"). A block that stopped counts its checks as
-- FAIL; the verdict is reached only when the client goes on after an error (psql -v ON_ERROR_STOP=0, as the provoked run
-- does). Run as your own IAM login after 262_correct_own_day.sql.
--   S1  the additions 0010d and 0010e are both recorded; workday.correct_own is in the catalog; cma.correct_workday,
--       cma.correct_time_event and cma.remove_workday are volatile plpgsql functions with the caller's rights, executable
--       by cma_app and not by cma_readonly or PUBLIC, and each tests the own day with workday.correct_own
--   S2  the default ladder: cma.seed_default_roles gives workday.correct_own to the admin only, its admin array still ends
--       'tenant.configure', 'messages.withdraw']; every tenant's system admin role holds it, no other system role does
--   A1  an admin (workday.team and workday.correct_own) on their own day: Correct a day moves the end; a single correction
--       (cma.correct_time_event) moves it again; Add day on a date without a day; Remove day: every effective event voided,
--       approved_by the admin, who is the day's person (a self-correction); the removed day counts 0, has no summary row
--       (cma.workday_summary) and is not listed in Team hours; the day editor's history keeps every event
--   A2  a manager and a supervisor (workday.team, not workday.correct_own) on their own day: Correct a day, a single
--       correction and Remove day are each refused CMA06 "nobody corrects their own day"; nothing written
--   A3  a person holding workday.correct_own without workday.team (the brief's "admin without workday.team", as a role a
--       tenant could make, since the default admin holds both): Correct a day, a single correction and Remove day on their
--       own day are refused CMA06 "lacks permission workday.team" (workday.team is required first); nothing written
--   A4  another person's day as before: the admin corrects and the manager removes an agent's day; an agent is refused
--       (CMA06 workday.team); and on the admin's own day the later refusals keep their order and message: a short reason
--       (CMA04), an open day (CMA04 "end the day before removing it"), a second removal (CMA04 "this day has already been
--       removed")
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

drop table if exists pg_temp.verify_0010e;
create temp table verify_0010e (ord int, check_name text, result text, detail text);

-- An instant on the fixed date (or another) in the tenant's zone
create or replace function pg_temp.v0010e_at(p_time text, p_date date default date '2026-03-10')
returns timestamptz
language sql stable
as $$
  select (p_date + p_time::time) at time zone 'Europe/Amsterdam'
$$;

-- A throwaway tenant: two admins, a manager, a supervisor, two agents and a person holding workday.own and
-- workday.correct_own without workday.team (a tenant's own role 'own_only'); the window 07:00 to 22:00; the statuses picked
-- by flag. Its ids as jsonb.
create or replace function pg_temp.v0010e_tenant(p_slug text)
returns jsonb
language plpgsql
as $$
declare
  v_t  uuid;
  v_id uuid;
  v    jsonb;
  r    record;
begin
  v_t := cma.create_tenant(p_slug, 'Verify 0010e', 'Europe/Amsterdam');
  insert into cma.app_role (tenant_id, key, name, is_system) values (v_t, 'own_only', 'Own only', false);
  insert into cma.role_permission (tenant_id, role_id, permission_key)
  select v_t, ar.id, p from cma.app_role ar cross join unnest(array['workday.own', 'workday.correct_own']) as p
  where ar.tenant_id = v_t and ar.key = 'own_only';
  v := jsonb_build_object('t', v_t);
  for r in select * from (values ('admin', 'admin'), ('admin2', 'admin'), ('mgr', 'manager'), ('sup', 'supervisor'),
                                 ('p1', 'agent'), ('p2', 'agent'), ('ownonly', 'own_only')) as x(name, role_key) loop
    insert into cma.app_user (tenant_id, email, display_name)
    values (v_t, format('verify-%s@example.invalid', r.name), r.name) returning id into v_id;
    insert into cma.user_role (tenant_id, user_id, role_id)
    select v_t, v_id, ar.id from cma.app_role ar where ar.tenant_id = v_t and ar.key = r.role_key;
    v := v || jsonb_build_object(r.name, v_id);
  end loop;
  insert into cma.tenant_setting (tenant_id, key, value)
  select v_t, s.key, s.value
  from (values (1, 'workday.window_start', '07:00'), (2, 'workday.window_end', '22:00'), (3, 'workday.auto_close_at', '17:00'),
               (4, 'workday.auto_close_grace_minutes', '60')) as s(ord, key, value)
  order by s.ord;
  v := v || jsonb_build_object(
    'default',    (select s.key from cma.work_status s where s.tenant_id = v_t and s.is_default and s.status = 'active'),
    'other_work', (select s.key from cma.work_status s where s.tenant_id = v_t and s.status = 'active' and s.is_working
                     and not s.is_default order by s.sort_order, s.key limit 1));
  if v ->> 'default' is null or v ->> 'other_work' is null then
    raise exception 'FAIL setup: the throwaway tenant lacks a status by flag (%)', v;
  end if;
  return v;
end
$$;

-- The acting context inside a block: the application, the tenant, a person
create or replace function pg_temp.v0010e_as(x jsonb, p_who text)
returns void
language sql
as $$
  select set_config('role', 'cma_app', true), set_config('app.tenant_id', x ->> 't', true),
         set_config('app.user_id', x ->> p_who, true), set_config('app.actor_label', '', true);
$$;

-- A person's day of 09:00 to p_end on the fixed date, clocked by the person; the day as it stands
create or replace function pg_temp.v0010e_day(x jsonb, p_who text, p_end text default '12:00')
returns cma.workday
language plpgsql
as $$
declare
  w cma.workday;
begin
  perform pg_temp.v0010e_as(x, p_who);
  w := cma.open_workday(pg_temp.v0010e_at('09:00'));
  if p_end is not null then
    w := cma.end_workday(w.id, pg_temp.v0010e_at(p_end));
  end if;
  return w;
end
$$;

-- Remove day as the acting person; 'removed' when it went through, else 'SQLSTATE: message'
create or replace function pg_temp.v0010e_remove(p_workday uuid, p_reason text)
returns text
language plpgsql
as $$
begin
  perform cma.remove_workday(p_workday, p_reason);
  return 'removed';
exception when others then
  return sqlstate || ': ' || sqlerrm;
end
$$;

-- Correct a day as the acting person: one end at p_end on the fixed date; 'corrected', else 'SQLSTATE: message'
create or replace function pg_temp.v0010e_correct(p_user uuid, p_end text, p_reason text, p_supersedes uuid default null)
returns text
language plpgsql
as $$
begin
  perform cma.correct_workday(p_user, date '2026-03-10', jsonb_build_array(
    jsonb_strip_nulls(jsonb_build_object('kind', 'end', 'at', to_jsonb(pg_temp.v0010e_at(p_end)), 'supersedes', p_supersedes))), p_reason);
  return 'corrected';
exception when others then
  return sqlstate || ': ' || sqlerrm;
end
$$;

-- A single correction (cma.correct_time_event) of a day's end as the acting person, the approver; same answers
create or replace function pg_temp.v0010e_single(p_workday uuid, p_end text, p_supersedes uuid)
returns text
language plpgsql
as $$
begin
  perform cma.correct_time_event(p_workday, 'end', pg_temp.v0010e_at(p_end), null, p_supersedes, 'verify 0010e a single correction',
                                 cma.current_user_id());
  return 'corrected';
exception when others then
  return sqlstate || ': ' || sqlerrm;
end
$$;

-- The day's effective end event, and every event of the current tenant (read as the application, row-level security)
create or replace function pg_temp.v0010e_end(p_workday uuid)
returns uuid
language sql stable
as $$
  select e.id from cma.time_event_effective e where e.workday_id = p_workday and e.kind = 'end'
$$;
create or replace function pg_temp.v0010e_events()
returns bigint
language sql stable
as $$
  select count(*) from cma.time_event
$$;

-- S1. The addition, the catalog, the functions and their rights
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_fn      text;
  p         pg_proc;
begin
  if not exists (select 1 from cma.schema_migration where version = '0010e') or v_provoke
     or not exists (select 1 from cma.schema_migration where version = '0010d')
     or not exists (select 1 from cma.permission where key = 'workday.correct_own') then
    raise exception 'FAIL S1: addition 0010d or 0010e not recorded, or workday.correct_own not in the catalog';
  end if;
  foreach v_fn in array array['cma.correct_workday(uuid,date,jsonb,text)', 'cma.correct_time_event(uuid,text,timestamptz,text,uuid,text,uuid)',
                              'cma.remove_workday(uuid,text)'] loop
    select * into p from pg_proc where oid = to_regprocedure(v_fn);
    if p.oid is null or p.prosecdef or p.provolatile <> 'v'
       or (select l.lanname from pg_language l where l.oid = p.prolang) <> 'plpgsql'
       or not has_function_privilege('cma_app', v_fn, 'execute') or has_function_privilege('cma_readonly', v_fn, 'execute')
       or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)
       or p.prosrc !~ 'nobody corrects their own day'
       or p.prosrc !~ 'and not cma\.has_permission\((v_actor|v_user), ''workday\.correct_own''\)' then
      raise exception 'FAIL S1: % is not a volatile invoker plpgsql function for cma_app only that tests the own day with workday.correct_own', v_fn;
    end if;
  end loop;
  insert into verify_0010e values (1, 'S1 addition, catalog, functions and rights', 'PASS',
    '0010d and 0010e recorded; workday.correct_own in the catalog; correct_workday, correct_time_event, remove_workday invoker, cma_app only, own day with workday.correct_own');
end
$$;

-- S2. The default ladder and every tenant's system roles
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_src     text;
  v_bad     bigint;
begin
  select p.prosrc into v_src from pg_proc p where p.oid = to_regprocedure('cma.seed_default_roles(uuid)');
  if v_src !~ '''admin'', ''Administrator'', array\[[^]]*''workday\.correct_own'''
     or v_src ~ '''(agent|supervisor|manager|analytics)'', ''[^'']+'', array\[[^]]*''workday\.correct_own'''
     or v_src !~ '''tenant.configure'', ''messages.withdraw''\]' then
    raise exception 'FAIL S2: cma.seed_default_roles'' ladder does not give workday.correct_own to the admin alone';
  end if;
  select count(*) into v_bad
  from cma.app_role ar
  where ar.is_system
    and (ar.key = 'admin') <> exists (select 1 from cma.role_permission rp
                                      where rp.tenant_id = ar.tenant_id and rp.role_id = ar.id
                                        and rp.permission_key = 'workday.correct_own');
  if v_bad + v_provoke::int > 0 then
    raise exception 'FAIL S2: % system roles hold workday.correct_own wrongly or lack it', v_bad;
  end if;
  insert into verify_0010e values (2, 'S2 the admin alone holds workday.correct_own', 'PASS',
    format('the ladder''s admin only, its array still ends with messages.withdraw; %s system admin roles hold it, no other system role',
           (select count(*) from cma.app_role ar where ar.is_system and ar.key = 'admin')));
end
$$;

-- A1. An admin on their own day
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_rows    text[] := '{}';
  x         jsonb;
  w         cma.workday;
  w9        cma.workday;
  v_admin   uuid;
  v_got     text;
  v_before  bigint;
  v_live    uuid[];
  s         record;
begin
  begin
    x := pg_temp.v0010e_tenant('verify-0010e-a1');
    v_admin := (x ->> 'admin')::uuid;
    w := pg_temp.v0010e_day(x, 'admin');             -- the admin's own day, 09:00 to 12:00, clocked by the admin

    -- Correct a day: the end moved to 12:30
    perform pg_temp.v0010e_as(x, 'admin');
    v_got := pg_temp.v0010e_correct(v_admin, '12:30', 'verify 0010e my own end', pg_temp.v0010e_end(w.id));
    select * into w from cma.workday where id = w.id;
    if v_got <> 'corrected' or w.ended_at <> pg_temp.v0010e_at('12:30')
       or not exists (select 1 from cma.time_event e where e.workday_id = w.id and e.kind = 'end' and e.source = 'correction'
                        and e.approved_by = v_admin and e.user_id = v_admin and e.reason = 'verify 0010e my own end') or v_provoke then
      raise exception 'FAIL A1: the admin''s own Correct a day gave [%], ended %', v_got, w.ended_at;
    end if;
    v_rows := v_rows || array['10', 'A1 an admin corrects their own day', 'PASS',
      'the end moved to 12:30; the correction approved by the admin, the day''s person'];

    -- A single correction (cma.correct_time_event): the end moved to 13:00
    v_got := pg_temp.v0010e_single(w.id, '13:00', pg_temp.v0010e_end(w.id));
    select * into w from cma.workday where id = w.id;
    if v_got <> 'corrected' or w.ended_at <> pg_temp.v0010e_at('13:00')
       or (select count(*) from cma.time_event e where e.workday_id = w.id and e.source = 'correction' and e.approved_by = v_admin) <> 2 then
      raise exception 'FAIL A1: the admin''s own single correction gave [%], ended %', v_got, w.ended_at;
    end if;
    v_rows := v_rows || array['11', 'A1 an admin''s single correction of their own day', 'PASS',
      'cma.correct_time_event moved the end to 13:00, approved by the admin'];

    -- Add day: the admin's own Monday, 10:00 to 11:00
    w9 := cma.correct_workday(v_admin, date '2026-03-09', jsonb_build_array(
      jsonb_build_object('kind', 'start', 'statusKey', x ->> 'other_work', 'at', to_jsonb(pg_temp.v0010e_at('10:00', date '2026-03-09'))),
      jsonb_build_object('kind', 'end', 'at', to_jsonb(pg_temp.v0010e_at('11:00', date '2026-03-09')))), 'verify 0010e my forgotten day');
    select * into s from cma.workday_summary where workday_id = w9.id;
    if w9.user_id <> v_admin or w9.status <> 'ended' or s.working_seconds is distinct from 3600::bigint or not s.has_correction
       or exists (select 1 from cma.time_event e where e.workday_id = w9.id and e.approved_by is distinct from v_admin) then
      raise exception 'FAIL A1: the admin''s own Add day gave % for %, % s worked', w9.status, w9.user_id, s.working_seconds;
    end if;
    v_rows := v_rows || array['12', 'A1 an admin adds their own day', 'PASS', '9 March 10:00 to 11:00, 3600 s, every event approved by the admin'];

    -- Remove day: the 10th
    v_before := pg_temp.v0010e_events();
    select array_agg(e.id order by e.id) into v_live from cma.time_event_effective e where e.workday_id = w.id;
    v_got := pg_temp.v0010e_remove(w.id, 'verify 0010e my own test day');
    select * into s from cma.workday_summary_of(w.tenant_id, w.id, cma.business_day_end(w.business_date, w.timezone));
    if v_got <> 'removed' or pg_temp.v0010e_events() <> v_before + array_length(v_live, 1)
       or exists (select 1 from cma.time_event_effective e where e.workday_id = w.id)
       or exists (select 1 from cma.time_event e where e.workday_id = w.id and e.kind = 'void'
                    and (e.approved_by <> v_admin or e.user_id <> v_admin or e.reason <> 'verify 0010e my own test day'))
       or s.working_seconds <> 0 or s.paid_seconds <> 0 or s.sessions <> 0
       or exists (select 1 from cma.workday_summary where workday_id = w.id)
       or exists (select 1 from cma.team_hours(date '2026-03-10', date '2026-03-10') t where t.user_id = v_admin)
       or not exists (select 1 from cma.team_hours(date '2026-03-09', date '2026-03-09') t where t.user_id = v_admin) then
      raise exception 'FAIL A1: the admin''s own Remove day gave [%]; % effective left; % worked, % sessions', v_got,
        (select count(*) from cma.time_event_effective e where e.workday_id = w.id), s.working_seconds, s.sessions;
    end if;
    v_rows := v_rows || array['13', 'A1 an admin removes their own day; it counts 0 and is not listed', 'PASS',
      format('%s voids approved by the admin; 0 worked, 0 paid, 0 sessions; no summary row, not in Team hours (the 9th still is)',
             array_length(v_live, 1))];

    select count(*) as n, count(*) filter (where t.is_effective) as live,
           count(*) filter (where t.kind = 'void' and t.approved_by_name = 'admin') as voids
    into s from cma.team_day(v_admin, date '2026-03-10') t;
    if s.n <> 2 + 2 + 2 or s.live <> 0 or s.voids <> 2 then
      raise exception 'FAIL A1: the history of the removed own day reads % events, % effective, % voids by the admin', s.n, s.live, s.voids;
    end if;
    v_rows := v_rows || array['14', 'A1 the history keeps every event of the removed own day', 'PASS',
      '6 events (start, end, two corrected ends, two voids), none effective; the voids name the admin'];
    raise exception using errcode = 'CMAOK', message = 'rollback';
  exception when sqlstate 'CMAOK' then null;
  end;
  insert into verify_0010e select v_rows[i]::int, v_rows[i + 1], v_rows[i + 2], v_rows[i + 3]
  from generate_series(1, coalesce(array_length(v_rows, 1), 0), 4) as i;
end
$$;

-- A2. A manager and a supervisor on their own day: the four-eyes rule as before
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_rows    text[] := '{}';
  x         jsonb;
  wm        cma.workday;
  ws        cma.workday;
  v_n       bigint;
  v_got     text;
begin
  begin
    x := pg_temp.v0010e_tenant('verify-0010e-a2');
    wm := pg_temp.v0010e_day(x, 'mgr');
    ws := pg_temp.v0010e_day(x, 'sup');
    if cma.has_permission((x ->> 'mgr')::uuid, 'workday.correct_own') or not cma.has_permission((x ->> 'mgr')::uuid, 'workday.team') then
      raise exception 'FAIL A2: the manager''s permissions are not as the ladder gives them';
    end if;

    perform pg_temp.v0010e_as(x, 'mgr');
    v_n := pg_temp.v0010e_events();
    v_got := pg_temp.v0010e_correct((x ->> 'mgr')::uuid, '12:30', 'verify 0010e my own end');
    perform pg_temp.v0010e_as(x, 'sup');
    v_got := v_got || ' | ' || pg_temp.v0010e_correct((x ->> 'sup')::uuid, '12:30', 'verify 0010e my own end');
    if v_got <> 'CMA06: nobody corrects their own day | CMA06: nobody corrects their own day'
       or pg_temp.v0010e_events() <> v_n or v_provoke then
      raise exception 'FAIL A2: the manager''s and the supervisor''s own Correct a day gave [%]', v_got;
    end if;
    v_rows := v_rows || array['20', 'A2 a manager and a supervisor cannot correct their own day', 'PASS',
      'CMA06 nobody corrects their own day, both; nothing written'];

    perform pg_temp.v0010e_as(x, 'mgr');
    v_got := pg_temp.v0010e_remove(wm.id, 'verify 0010e my own test day');
    perform pg_temp.v0010e_as(x, 'sup');
    v_got := v_got || ' | ' || pg_temp.v0010e_remove(ws.id, 'verify 0010e my own test day');
    if v_got <> 'CMA06: nobody corrects their own day | CMA06: nobody corrects their own day'
       or pg_temp.v0010e_events() <> v_n then
      raise exception 'FAIL A2: the manager''s and the supervisor''s own Remove day gave [%]', v_got;
    end if;
    v_rows := v_rows || array['21', 'A2 a manager and a supervisor cannot remove their own day', 'PASS',
      'CMA06 nobody corrects their own day, both; nothing written'];

    perform pg_temp.v0010e_as(x, 'mgr');
    v_got := pg_temp.v0010e_single(wm.id, '12:30', pg_temp.v0010e_end(wm.id));
    perform pg_temp.v0010e_as(x, 'sup');
    v_got := v_got || ' | ' || pg_temp.v0010e_single(ws.id, '12:30', pg_temp.v0010e_end(ws.id));
    if v_got <> 'CMA06: nobody corrects their own day | CMA06: nobody corrects their own day'
       or pg_temp.v0010e_events() <> v_n then
      raise exception 'FAIL A2: the manager''s and the supervisor''s own single correction gave [%]', v_got;
    end if;
    v_rows := v_rows || array['22', 'A2 a manager and a supervisor cannot make a single correction of their own day', 'PASS',
      'cma.correct_time_event: CMA06 nobody corrects their own day, both; nothing written'];
    raise exception using errcode = 'CMAOK', message = 'rollback';
  exception when sqlstate 'CMAOK' then null;
  end;
  insert into verify_0010e select v_rows[i]::int, v_rows[i + 1], v_rows[i + 2], v_rows[i + 3]
  from generate_series(1, coalesce(array_length(v_rows, 1), 0), 4) as i;
end
$$;

-- A3. workday.correct_own without workday.team: workday.team is required first
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_rows    text[] := '{}';
  x         jsonb;
  w         cma.workday;
  v_n       bigint;
  v_got     text;
begin
  begin
    x := pg_temp.v0010e_tenant('verify-0010e-a3');
    w := pg_temp.v0010e_day(x, 'ownonly');
    v_n := pg_temp.v0010e_events();
    v_got := pg_temp.v0010e_correct((x ->> 'ownonly')::uuid, '12:30', 'verify 0010e my own end')
             || ' | ' || pg_temp.v0010e_single(w.id, '12:30', pg_temp.v0010e_end(w.id))
             || ' | ' || pg_temp.v0010e_remove(w.id, 'verify 0010e my own test day');
    if v_got not like 'CMA06: user % lacks permission workday.team | CMA06: user % lacks permission workday.team | CMA06: user % lacks permission workday.team'
       or not cma.has_permission((x ->> 'ownonly')::uuid, 'workday.correct_own')
       or pg_temp.v0010e_events() <> v_n or v_provoke then
      raise exception 'FAIL A3: workday.correct_own without workday.team gave [%]', v_got;
    end if;
    v_rows := v_rows || array['30', 'A3 workday.correct_own without workday.team is refused', 'PASS',
      'Correct a day, a single correction and Remove day on the own day: CMA06 lacks permission workday.team; nothing written'];
    raise exception using errcode = 'CMAOK', message = 'rollback';
  exception when sqlstate 'CMAOK' then null;
  end;
  insert into verify_0010e select v_rows[i]::int, v_rows[i + 1], v_rows[i + 2], v_rows[i + 3]
  from generate_series(1, coalesce(array_length(v_rows, 1), 0), 4) as i;
end
$$;

-- A4. Another person's day as before; the later refusals on an admin's own day keep their order
do $$
declare
  v_provoke boolean := current_setting('verify.provoke')::boolean;
  v_rows    text[] := '{}';
  x         jsonb;
  w1        cma.workday;
  w2        cma.workday;
  wa        cma.workday;
  wo        cma.workday;
  v_n       bigint;
  v_got     text;
begin
  begin
    x := pg_temp.v0010e_tenant('verify-0010e-a4');
    w1 := pg_temp.v0010e_day(x, 'p1');
    w2 := pg_temp.v0010e_day(x, 'p2');
    wa := pg_temp.v0010e_day(x, 'admin');
    wo := pg_temp.v0010e_day(x, 'admin2', null);      -- the second admin's open day

    perform pg_temp.v0010e_as(x, 'admin');
    v_got := pg_temp.v0010e_correct((x ->> 'p1')::uuid, '12:30', 'verify 0010e the end confirmed later', pg_temp.v0010e_end(w1.id));
    perform pg_temp.v0010e_as(x, 'mgr');
    v_got := v_got || ' | ' || pg_temp.v0010e_remove(w2.id, 'verify 0010e a test clock-in');
    perform pg_temp.v0010e_as(x, 'p1');
    v_n := pg_temp.v0010e_events();
    v_got := v_got || ' | ' || pg_temp.v0010e_correct((x ->> 'p2')::uuid, '12:30', 'verify 0010e an agent tries')
             || ' | ' || pg_temp.v0010e_remove(w1.id, 'verify 0010e an agent tries');
    if v_got not like 'corrected | removed | CMA06: user % lacks permission workday.team | CMA06: user % lacks permission workday.team'
       or pg_temp.v0010e_events() <> v_n
       or (select approved_by from cma.time_event e where e.workday_id = w1.id and e.source = 'correction') <> (x ->> 'admin')::uuid
       or exists (select 1 from cma.time_event_effective e where e.workday_id = w2.id) or v_provoke then
      raise exception 'FAIL A4: another person''s day gave [%]', v_got;
    end if;
    v_rows := v_rows || array['40', 'A4 another person''s day as before', 'PASS',
      'the admin corrects and the manager removes an agent''s day; an agent is refused CMA06 workday.team, nothing written'];

    perform pg_temp.v0010e_as(x, 'admin');
    v_got := pg_temp.v0010e_correct((x ->> 'admin')::uuid, '12:30', ' ab ')
             || ' | ' || pg_temp.v0010e_remove(wa.id, 'ab');
    perform pg_temp.v0010e_as(x, 'admin2');
    v_got := v_got || ' | ' || pg_temp.v0010e_remove(wo.id, 'verify 0010e my open day');
    perform pg_temp.v0010e_as(x, 'admin');
    v_got := v_got || ' | ' || pg_temp.v0010e_remove(wa.id, 'verify 0010e my own test day')
             || ' | ' || pg_temp.v0010e_remove(wa.id, 'verify 0010e my own test day again');
    if v_got <> 'CMA04: a correction needs a reason of 3 to 500 characters | CMA04: a correction needs a reason of 3 to 500 characters'
                || ' | CMA04: end the day before removing it | removed | CMA04: this day has already been removed'
       or (select status from cma.workday where id = wo.id) <> 'open' then
      raise exception 'FAIL A4: the later refusals on an admin''s own day gave [%]', v_got;
    end if;
    v_rows := v_rows || array['41', 'A4 the later refusals on an admin''s own day keep their order and message', 'PASS',
      'a short reason CMA04 (both), an open own day CMA04, a second removal CMA04'];
    raise exception using errcode = 'CMAOK', message = 'rollback';
  exception when sqlstate 'CMAOK' then null;
  end;
  insert into verify_0010e select v_rows[i]::int, v_rows[i + 1], v_rows[i + 2], v_rows[i + 3]
  from generate_series(1, coalesce(array_length(v_rows, 1), 0), 4) as i;
end
$$;

-- Verdict: one row per check that passed, then the verdict (13 checks; a block that stopped counts its checks as FAIL)
select check_name, result, detail
from (select ord, check_name, result, detail from verify_0010e
      union all
      select 999, 'verdict',
             case when current_setting('verify.provoke')::boolean then 'PROVOKED, NOT A PASS'
                  when (select count(*) from verify_0010e where result = 'PASS') = 13 then 'PASS'
                  else 'FAIL' end,
             format('%s PASS, %s FAIL', (select count(*) from verify_0010e where result = 'PASS'),
                                        13 - (select count(*) from verify_0010e where result = 'PASS'))) x
order by ord;
drop function if exists pg_temp.v0010e_events();
drop function if exists pg_temp.v0010e_end(uuid);
drop function if exists pg_temp.v0010e_single(uuid, text, uuid);
drop function if exists pg_temp.v0010e_correct(uuid, text, text, uuid);
drop function if exists pg_temp.v0010e_remove(uuid, text);
drop function if exists pg_temp.v0010e_day(jsonb, text, text);
drop function if exists pg_temp.v0010e_as(jsonb, text);
drop function if exists pg_temp.v0010e_tenant(text);
drop function if exists pg_temp.v0010e_at(text, date);
drop table if exists pg_temp.verify_0010e;
reset role;
