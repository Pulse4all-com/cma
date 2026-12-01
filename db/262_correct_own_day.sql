-- =============================================================================================
-- 262_correct_own_day.sql: addition 0010e, workday.correct_own: its holder may correct and remove their own day
-- =============================================================================================
-- Universal: no customer, tenant or vendor specifics. Who may correct their own day is the permission workday.correct_own,
-- held by whichever roles a tenant gives it; the default ladder gives it to the admin only. Runs unchanged in every
-- database, after 260_temp_and_readonly_logins.sql (0010d); it refuses to run without it. Rerunnable, forward-only, in one
-- transaction with a lock timeout. No table, view or column changes (the permission is a row of cma.permission, its grants
-- rows of cma.role_permission): the data map's schema does not change.
--
-- Why (Martin, 1 December 2026; brief "Admins may correct and remove their own day"; Decision log, 1 Dec 2026): the rule
-- "nobody corrects their own day" (Decision log, 6 Oct 2026; Remove day, 9 Nov 2026, addition 0009g) kept an admin from
-- cleaning their own test days (29 in prod) and needed a second person for every own correction. A new permission lets
-- its holder correct and remove their own day; everyone without it keeps the four-eyes rule unchanged. approved_by stays
-- the actor, so a self-correction is a correction whose approved_by is the day's person (no new column).
--
-- What it adds or changes
--   permission                 workday.correct_own ("Correct and remove the own day") in the catalog; on every tenant's
--                              system admin role (is_system), on no other role; other changes a tenant made to its own
--                              roles stay as they are
--   cma.seed_default_roles     the admin's array gains workday.correct_own (after workday.export, so the array still ends
--                              'tenant.configure', 'messages.withdraw'], which 95 and 199 read); no other role changes
--   cma.correct_workday        the own-day refusal (CMA06 "nobody corrects their own day") only when the caller lacks
--   cma.correct_time_event     workday.correct_own; workday.team is still required first (cma.assert_permission), and
--   cma.remove_workday         every other refusal, its order and its message stay as they were. approved_by is the caller,
--                              as before. Names, arguments, results, rights and grants unchanged
--
-- Re-created functions and their bases (the line above each create names it): correct_workday and correct_time_event from
-- 230_hours_market.sql, remove_workday from 162_remove_day.sql, seed_default_roles from 198_roster_planned.sql. None carries
-- a setting (no jit, no rows) in its base. Each body is its base's, the own-day test only gaining
-- "and not cma.has_permission(<caller>, 'workday.correct_own')".
--
-- Verifies that read them, run again after this script (dev; then prod without 263 and without 163, which are dev only):
--   07, 14, 16, 18, 20, 27, 43, 45, 47, 111 and 127 (162's list), 51, 95, 199, 201 and 231 (they read the four functions;
--   unchanged, still PASS), and
--   10_verify_corrections.sql   edited by this change: its lead is the first role holding workday.team and not
--                               workday.correct_own (an admin as lead would now be let through C4's own-day check); before
--                               this script no role holds it, so the pick is the same there
--   163_verify_remove_day.sql   edited by this change: A2's own-day check is the supervisor's own day (the first admin's
--                               own day is now removable, which 263 proves); dev only, as before
-- cma.seed_default_roles also reaches every verify that creates a tenant through cma.create_tenant; none of them asserts
-- the own-day refusal, the admin's permissions or their count (95 and 199 read its source, whose admin array still ends
-- 'tenant.configure', 'messages.withdraw']), so none is run again for it.
-- 263_verify_correct_own_day.sql (dev only, normal then provoked) proves the new rule.
-- main's web runs unchanged on it: no function it calls changes its name, arguments or answers but for a holder of
-- workday.correct_own on their own day, which main's screens do not offer.
--
-- SQLSTATEs as before: CMA01 no acting user, CMA02 not found, CMA04 invalid, CMA06 not permitted.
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
  if not exists (select 1 from cma.schema_migration where version = '0010d') then
    raise exception 'addition 0010d (260_temp_and_readonly_logins.sql) must run before 0010e';
  end if;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. The permission and the admin
-- ---------------------------------------------------------------------------------------------
insert into cma.permission (key, description) values
  ('workday.correct_own', 'Correct and remove the own day (with workday.team); the correction names the person as its own approver')
on conflict (key) do update set description = excluded.description;

-- The default role ladder, as 0009y left it, plus workday.correct_own for the admin
-- based on: 198_roster_planned.sql
create or replace function cma.seed_default_roles(p_tenant_id uuid)
returns void
language plpgsql
as $$
declare
  r record;
begin
  for r in
    select *
    from (values
      ('agent', 'Agent', array[
         'workday.own', 'roster.view', 'leads.accept', 'performance.own', 'roster.planned']),
      ('supervisor', 'Supervisor', array[
         'workday.own', 'roster.view', 'leads.accept', 'performance.own',
         'workday.team', 'performance.team', 'monitoring.live', 'messages.send', 'roster.planned']),
      ('manager', 'Call center manager', array[
         'workday.own', 'roster.view', 'leads.accept', 'performance.own',
         'workday.team', 'performance.team', 'monitoring.live', 'messages.send',
         'roster.manage', 'skills.manage', 'leads.manage', 'quality.manage',
         'reports.view', 'users.manage_agents', 'workday.export', 'roster.planned']),
      ('admin', 'Administrator', array[
         'workday.own', 'roster.view', 'leads.accept', 'performance.own',
         'workday.team', 'performance.team', 'monitoring.live', 'messages.send',
         'roster.manage', 'skills.manage', 'leads.manage', 'quality.manage',
         'reports.view', 'users.manage_agents', 'workday.export', 'workday.correct_own',
         'users.manage_all', 'tenant.configure', 'messages.withdraw']),
      ('analytics', 'Analytics', array[
         'reports.view', 'performance.team', 'monitoring.live', 'quality.manage'])
    ) as v(key, name, perms)
  loop
    insert into cma.app_role (tenant_id, key, name, is_system)
    values (p_tenant_id, r.key, r.name, true)
    on conflict (tenant_id, key) do nothing;

    insert into cma.role_permission (tenant_id, role_id, permission_key)
    select p_tenant_id, ar.id, p
    from cma.app_role ar
    cross join unnest(r.perms) as p
    where ar.tenant_id = p_tenant_id and ar.key = r.key
    on conflict do nothing;
  end loop;
end
$$;
revoke execute on function cma.seed_default_roles(uuid) from public;

-- Existing tenants: only the new permission, only on the system admin role (as 0008z did for messages.withdraw and 0009y
-- for roster.planned). Other changes a tenant made to its own roles stay as they are
insert into cma.role_permission (tenant_id, role_id, permission_key)
select ar.tenant_id, ar.id, 'workday.correct_own'
from cma.app_role ar
where ar.key = 'admin' and ar.is_system
on conflict do nothing;

-- ---------------------------------------------------------------------------------------------
-- 2. Correct a day and Add day
-- ---------------------------------------------------------------------------------------------
-- 230's corrections with the own-day refusal only for a caller without workday.correct_own; everything else is 230's
-- based on: 230_hours_market.sql
create or replace function cma.correct_workday(
  p_user_id       uuid,
  p_business_date date,
  p_changes       jsonb,
  p_reason        text
)
returns cma.workday
language plpgsql
as $$
declare
  v_tenant uuid := cma.current_tenant_id();
  v_actor  uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_exists boolean;
  v_tz     text;
  v_from   timestamptz;
  v_to     timestamptz;
  v_n      bigint;
  v_kind   text;
  v_at     timestamptz;
  v_super  uuid;
  v_status uuid;
  v_market text;
  c        jsonb;
  w        cma.workday;
begin
  v_actor := cma.assert_permission('workday.team');

  if p_user_id is null or not exists (select 1 from cma.app_user where tenant_id = v_tenant and id = p_user_id) then
    raise exception 'user % not found in the current tenant', p_user_id using errcode = 'CMA02';
  end if;
  -- The four-eyes rule, unless the caller holds workday.correct_own (0010e): then the caller is their own approver
  if p_user_id = v_actor and not cma.has_permission(v_actor, 'workday.correct_own') then
    raise exception 'nobody corrects their own day' using errcode = 'CMA06';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 500 then
    raise exception 'a correction needs a reason of 3 to 500 characters' using errcode = 'CMA04';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array'
     or jsonb_array_length(p_changes) < 1 or jsonb_array_length(p_changes) > 100 then
    raise exception 'changes must be an array of 1 to 100 changes' using errcode = 'CMA04';
  end if;
  if p_business_date is null then
    raise exception 'a correction needs a date' using errcode = 'CMA04';
  end if;

  select * into w from cma.workday
  where tenant_id = v_tenant and user_id = p_user_id and business_date = p_business_date
  for update;
  v_exists := found;

  -- Add day: a day is created only for someone whose time is kept (0003d)
  if not v_exists then
    perform cma.assert_time_kept(p_user_id);
  end if;

  v_tz := coalesce(w.timezone, cma.user_timezone(p_user_id));
  if p_business_date > cma.business_date(now(), v_tz) then
    raise exception 'the date must be today or earlier in the person''s zone' using errcode = 'CMA04';
  end if;
  v_from := cma.business_day_start(p_business_date, v_tz);
  v_to   := cma.business_day_end(p_business_date, v_tz);

  for c, v_n in select e, n from jsonb_array_elements(p_changes) with ordinality as x(e, n) order by n loop
    if jsonb_typeof(c) <> 'object' then
      raise exception 'change % is not an object', v_n using errcode = 'CMA04';
    end if;
    v_kind := c->>'kind';
    if v_kind is null or v_kind not in ('start', 'status', 'end', 'void') then
      raise exception 'change %: kind must be start, status, end or void', v_n using errcode = 'CMA04';
    end if;

    v_at := null;
    begin
      v_super := nullif(c->>'supersedes', '')::uuid;
      if v_kind <> 'void' then
        if coalesce(c->>'at', '') !~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then
          raise exception 'change %: the time needs an offset (Z or +hh:mm)', v_n using errcode = 'CMA04';
        end if;
        v_at := (c->>'at')::timestamptz;
      end if;
    exception
      when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
        raise exception 'change %: invalid time or event id', v_n using errcode = 'CMA04';
    end;

    if v_kind <> 'void' and (v_at < v_from or v_at > v_to or v_at > now() + interval '5 minutes') then
      raise exception 'change %: the time must lie within the corrected day''s window and not in the future', v_n
        using errcode = 'CMA04';
    end if;
    if v_kind = 'void' and v_super is null then
      raise exception 'change %: void needs the event it cancels', v_n using errcode = 'CMA04';
    end if;

    v_status := null;
    if v_kind in ('start', 'status') then
      select id into v_status from cma.work_status
      where tenant_id = v_tenant and key = c->>'statusKey' and status = 'active';
      if v_status is null then
        raise exception 'change %: work status "%" is not active in this tenant', v_n, c->>'statusKey'
          using errcode = 'CMA02';
      end if;
    end if;

    -- The market of the change (0009zo), checked before anything is written
    if c ? 'hoursMarket' and jsonb_typeof(c->'hoursMarket') not in ('string', 'null') then
      raise exception 'change %: hoursMarket is a market code or null', v_n using errcode = 'CMA04';
    end if;
    if v_kind not in ('start', 'status') and nullif(c->>'hoursMarket', '') is not null then
      raise exception 'change %: only a start or a status carries an hours market', v_n using errcode = 'CMA04';
    end if;
    -- The superseded event's own market, given again (the editor sends every row's market), is kept as it books now;
    -- any other code must be an hours market of the tenant
    if v_kind in ('start', 'status') and nullif(c->>'hoursMarket', '') is not null
       and not exists (select 1 from cma.time_event x where x.tenant_id = v_tenant and x.id = v_super
                       and x.kind in ('start', 'status') and x.hours_market_code = c->>'hoursMarket') then
      begin
        perform cma.assert_hours_market(c->>'hoursMarket', true);
      exception
        when sqlstate 'CMA02' then raise exception 'change %: %', v_n, sqlerrm using errcode = 'CMA02';
        when sqlstate 'CMA04' then raise exception 'change %: %', v_n, sqlerrm using errcode = 'CMA04';
      end;
    end if;

    -- Add day: no day on this date yet, so the edit must begin with its start
    if not v_exists then
      if v_kind <> 'start' or v_super is not null then
        raise exception 'there is no day on % yet; the first change must be its start', p_business_date
          using errcode = 'CMA04';
      end if;
      begin
        insert into cma.workday (tenant_id, user_id, business_date, timezone, status, started_at)
        values (v_tenant, p_user_id, p_business_date, v_tz, 'open', v_at)
        returning * into w;
      exception
        when unique_violation then
          raise exception 'a day for % was opened meanwhile; reload it and correct that day', p_business_date
            using errcode = 'CMA04';
      end;
      v_exists := true;
    end if;

    if v_super is not null then
      if not exists (select 1 from cma.time_event
                     where tenant_id = v_tenant and id = v_super and workday_id = w.id) then
        raise exception 'change %: event % does not belong to this day', v_n, v_super using errcode = 'CMA04';
      end if;
      if exists (select 1 from cma.time_event where tenant_id = v_tenant and supersedes_event_id = v_super) then
        raise exception 'change %: event % is already superseded; correct the latest correction instead', v_n, v_super
          using errcode = 'CMA04';
      end if;
    end if;

    v_market := null;
    if v_kind in ('start', 'status') then
      if c ? 'hoursMarket' then
        v_market := cma.resolve_hours_market(nullif(c->>'hoursMarket', ''));
      elsif v_super is not null then
        select cma.resolve_hours_market(x.hours_market_code) into v_market from cma.time_event x
        where x.tenant_id = v_tenant and x.id = v_super and x.kind in ('start', 'status');
      else
        -- a row added without one keeps the market in force at its time, as a status change does (D3)
        v_market := cma.resolve_hours_market(cma.workday_hours_market(w.id, v_at));
      end if;
    end if;

    insert into cma.time_event (tenant_id, workday_id, user_id, kind, status_id, occurred_at, source,
                                supersedes_event_id, reason, approved_by, hours_market_code)
    values (v_tenant, w.id, p_user_id, v_kind, v_status,
            coalesce(v_at, now()),                 -- a void carries no time of its own
            'correction', v_super, v_reason, v_actor, v_market);
  end loop;

  perform cma.refresh_workday(w.id);
  select * into w from cma.workday where tenant_id = v_tenant and id = w.id;
  return w;
end
$$;

-- 230's single correction with the own-day refusal only for a caller without workday.correct_own
-- based on: 230_hours_market.sql
create or replace function cma.correct_time_event(
  p_workday_id           uuid,
  p_kind                 text,
  p_occurred_at          timestamptz,
  p_status_key           text,
  p_supersedes_event_id  uuid,
  p_reason               text,
  p_approved_by          uuid
)
returns cma.time_event
language plpgsql
as $$
declare
  v_tenant uuid := cma.current_tenant_id();
  v_user   uuid;
  v_status uuid;
  v_market text;
  w        cma.workday;
  e        cma.time_event;
begin
  v_user := cma.assert_permission('workday.team');
  if p_approved_by is distinct from v_user then
    raise exception 'the approver is the person making the correction' using errcode = 'CMA04';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'a correction needs a reason' using errcode = 'CMA04';
  end if;
  if p_kind not in ('start', 'status', 'end', 'void') then
    raise exception 'kind must be start, status, end or void' using errcode = 'CMA04';
  end if;

  select * into w from cma.workday where tenant_id = v_tenant and id = p_workday_id for update;
  if not found then
    raise exception 'workday % not found in the current tenant', p_workday_id using errcode = 'CMA02';
  end if;
  -- The four-eyes rule, unless the caller holds workday.correct_own (0010e)
  if w.user_id = v_user and not cma.has_permission(v_user, 'workday.correct_own') then
    raise exception 'nobody corrects their own day' using errcode = 'CMA06';
  end if;

  if p_supersedes_event_id is not null then
    if not exists (select 1 from cma.time_event
                   where tenant_id = v_tenant and id = p_supersedes_event_id and workday_id = w.id) then
      raise exception 'event % does not belong to workday %', p_supersedes_event_id, w.id using errcode = 'CMA04';
    end if;
    if exists (select 1 from cma.time_event
               where tenant_id = v_tenant and supersedes_event_id = p_supersedes_event_id) then
      raise exception 'event % is already superseded; correct the latest correction instead', p_supersedes_event_id
        using errcode = 'CMA04';
    end if;
  elsif p_kind = 'void' then
    raise exception 'void needs the event it cancels' using errcode = 'CMA04';
  end if;

  if p_kind in ('start', 'status') then
    select id into v_status from cma.work_status
    where tenant_id = v_tenant and key = p_status_key and status = 'active';
    if v_status is null then
      raise exception 'work status "%" is not active in this tenant', p_status_key using errcode = 'CMA02';
    end if;
    if p_supersedes_event_id is not null then
      select cma.resolve_hours_market(x.hours_market_code) into v_market from cma.time_event x
      where x.tenant_id = v_tenant and x.id = p_supersedes_event_id and x.kind in ('start', 'status');
    else
      v_market := cma.resolve_hours_market(cma.workday_hours_market(w.id, p_occurred_at));   -- the market in force
    end if;
  end if;
  if p_kind <> 'void' and (p_occurred_at is null or p_occurred_at > now() + interval '5 minutes') then
    raise exception 'a corrected time must lie in the past' using errcode = 'CMA04';
  end if;
  if p_kind <> 'void' and (p_occurred_at < cma.business_day_start(w.business_date, w.timezone)
                           or p_occurred_at > cma.business_day_end(w.business_date, w.timezone)) then
    raise exception 'a corrected time must lie within the day''s window' using errcode = 'CMA04';
  end if;

  insert into cma.time_event (tenant_id, workday_id, user_id, kind, status_id, occurred_at, source,
                              supersedes_event_id, reason, approved_by, hours_market_code)
  values (v_tenant, w.id, w.user_id, p_kind, v_status,
          coalesce(p_occurred_at, now()),          -- a void carries no time of its own
          'correction', p_supersedes_event_id, btrim(p_reason), v_user, v_market)
  returning * into e;

  perform cma.refresh_workday(w.id);
  return e;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Remove day
-- ---------------------------------------------------------------------------------------------
-- 162's Remove day with the own-day refusal only for a caller without workday.correct_own; everything else is 162's
-- based on: 162_remove_day.sql
create or replace function cma.remove_workday(p_workday_id uuid, p_reason text)
returns cma.workday
language plpgsql
as $$
declare
  v_tenant uuid := cma.current_tenant_id();
  v_actor  uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
  w        cma.workday;
begin
  v_actor := cma.assert_permission('workday.team');

  select * into w from cma.workday where tenant_id = v_tenant and id = p_workday_id for update;
  if not found then
    raise exception 'workday % not found in the current tenant', p_workday_id using errcode = 'CMA02';
  end if;
  -- The four-eyes rule, unless the caller holds workday.correct_own (0010e)
  if w.user_id = v_actor and not cma.has_permission(v_actor, 'workday.correct_own') then
    raise exception 'nobody corrects their own day' using errcode = 'CMA06';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 500 then
    raise exception 'a correction needs a reason of 3 to 500 characters' using errcode = 'CMA04';
  end if;
  if not exists (select 1 from cma.time_event_effective e where e.tenant_id = v_tenant and e.workday_id = w.id) then
    raise exception 'this day has already been removed' using errcode = 'CMA04';
  end if;
  if w.status = 'open' then
    raise exception 'end the day before removing it' using errcode = 'CMA04';
  end if;

  -- One void per effective event, all at the transaction's instant: one correction, one reason, one approver
  insert into cma.time_event (tenant_id, workday_id, user_id, kind, status_id, occurred_at, recorded_at, source,
                              supersedes_event_id, reason, approved_by)
  select v_tenant, w.id, w.user_id, 'void', null, now(), now(), 'correction', e.id, v_reason, v_actor
  from cma.time_event_effective e
  where e.tenant_id = v_tenant and e.workday_id = w.id
  order by e.occurred_at, e.recorded_at, e.id;

  return w;
end
$$;
alter function cma.remove_workday(uuid, text) owner to cma_owner;
revoke execute on function cma.remove_workday(uuid, text) from public;
grant execute on function cma.remove_workday(uuid, text) to cma_app;

-- ---------------------------------------------------------------------------------------------
-- 4. The addition
-- ---------------------------------------------------------------------------------------------
insert into cma.schema_migration (version, description)
values ('0010e', 'workday.correct_own (Martin, 1 Dec 2026): the permission in the catalog, on every tenant''s system admin role and on the admin of cma.seed_default_roles, on no other role; cma.correct_workday, cma.correct_time_event and cma.remove_workday refuse the caller''s own day (CMA06 nobody corrects their own day) only when the caller lacks it; workday.team still required first, every other refusal unchanged, approved_by the caller (a self-correction: approved_by is the day''s person). No table, view or column changed')
on conflict (version) do nothing;

commit;
reset role;
