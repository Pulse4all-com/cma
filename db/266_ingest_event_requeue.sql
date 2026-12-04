-- =============================================================================================
-- 266_ingest_event_requeue.sql: addition 0010g, cma.ingest_event_requeue: parked ingest events back to the sweep
-- =============================================================================================
-- Universal: no customer, tenant or vendor specifics; the connection and the error are the caller's arguments. Runs
-- unchanged in every database, after 264_lead_to_order_from_contacts.sql (0010f); it refuses to run without it.
-- Rerunnable, forward-only, in one transaction with a lock timeout. No table, view or column changes (one new function):
-- the data map's schema does not change.
--
-- Why (Martin, 3 December 2026; brief "Shopify Pulse4all GB: 40 events parked with crm_http_400"): an ingest event that
-- fails ingest.max_attempts times is parked as needs_review, and until now only a hand-written update in Studio could
-- send it back. The 40 events of Shopify Pulse4all GB parked with crm_http_400 (the HubSpot ref search naming
-- contact_shopify_id_2, which the live portal does not hold; fixed in the ingest by the same PR) need a retry once the
-- fixed ingest is deployed. As cma.outbox_resolve does for a parked outbox action, this does it for parked ingest events:
-- in the current tenant, one connection, the events whose error matches, audited, counts returned.
--
-- What it adds
--   cma.ingest_event_requeue(p_connection_id uuid, p_error text)
--       for cma_owner only (Studio, after set role cma_owner and the context: app.tenant_id and app.user_id, an active
--       person of that tenant holding tenant.configure, as cma.outbox_resolve asks); not executable by cma_app,
--       cma_readonly or PUBLIC. The connection's events with status
--       needs_review whose error is p_error exactly, or starts with it when p_error ends in % (crm_% takes every crm_
--       code; the % is the only pattern character: an _ matches itself), go back to received with attempts 0,
--       next_attempt_at now(), error and processed_at cleared: the sweep claims them at its next run. One row of
--       cma.audit_log (table_name ingest_event, action update, the person, the connection, the filter, the counts per
--       former error and the ids of the events moved, in id order; ingest_event has no audit trigger since 0009w and the
--       events' error is cleared, so this row is the record of which events were parked with what). Answers one row per
--       former error (error, requeued, oldest and newest occurred_at), or one row (the filter, 0, null, null) when no
--       event matched. Events in any other status are never touched: a received, failed, processed or ignored event
--       stays as it is.
--       The audit row's error keys are the events' former error codes (ingest codes, at most 200 characters, as the
--       column holds them); no value of a customer is in it.
--       Refusals: CMA06 not cma_owner; CMA01 no tenant, no acting user, an inactive one, one of another tenant or a
--       system user; CMA06 an acting person without tenant.configure; CMA02 no such
--       connection in the tenant; CMA04 an error filter that is not an error code (lower case, digits and _, at most
--       200, an optional % at the end).
--
-- Performance: an operator's one-off in Studio, not on the application's path (no page, poll or report reads it, so no
-- row in 131_time_all.sql and no budget in web/verify/round-trips.json). It reads only the connection's parked events,
-- through the partial index ingest_event_needs_review_idx (tenant, connection) where status = 'needs_review'
-- (76_audit_hardening.sql); no new index on ingest_event (a busy table). It locks only the rows it updates (row locks, no
-- table lock); the sweep's claim (cma.ingest_claim_events) takes received and failed events with skip locked, so it never
-- waits on them. The Studio call sets its own lock_timeout.
--
-- Order: dev first, then 267_verify_ingest_event_requeue.sql there (normal and provoked); then prod after the merge,
-- 267 too (it writes nothing: its tenant is a throwaway one, rolled back). No function is re-created, so no other verify
-- is run again.
--
-- SQLSTATEs: CMA01 no acting user, CMA02 not found, CMA04 invalid, CMA06 not permitted.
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
  if not exists (select 1 from cma.schema_migration where version = '0010f') then
    raise exception 'migration 0010f (264_lead_to_order_from_contacts.sql) must run before 0010g';
  end if;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. The requeue
-- ---------------------------------------------------------------------------------------------
create or replace function cma.ingest_event_requeue(p_connection_id uuid, p_error text)
returns table (error text, requeued integer, oldest_occurred_at timestamptz, newest_occurred_at timestamptz)
language plpgsql
rows 10
set search_path = pg_catalog, cma, pg_temp
as $$
#variable_conflict use_column
declare
  v_tenant uuid := cma.current_tenant_id();
  v_user   uuid := cma.current_user_id();
  v_prefix boolean;
  v_code   text;
  v_rows   jsonb;
  v_counts jsonb;
  v_total  integer;
  v_ids    jsonb;
begin
  if current_user <> 'cma_owner' then
    raise exception 'cma.ingest_event_requeue is for cma_owner only (set role cma_owner)' using errcode = 'CMA06';
  end if;
  if v_tenant is null then
    raise exception 'no tenant in the context: set app.tenant_id first' using errcode = 'CMA01';
  end if;
  -- the acting person: an active user of the tenant holding tenant.configure, as cma.outbox_resolve asks (CMA01, CMA06)
  v_user := cma.assert_permission('tenant.configure');
  if not exists (select 1 from cma.app_user u where u.tenant_id = v_tenant and u.id = v_user and u.kind = 'person') then
    raise exception 'user % is not a person: set app.user_id to your own user', v_user using errcode = 'CMA01';
  end if;
  if p_connection_id is null
     or not exists (select 1 from cma.integration_connection c where c.tenant_id = v_tenant and c.id = p_connection_id) then
    raise exception 'no connection % in the current tenant', p_connection_id using errcode = 'CMA02';
  end if;
  if p_error is null or p_error !~ '^[a-z][a-z0-9_]{0,199}%?$' then
    raise exception 'the error filter is an error code (lower case, digits and _, at most 200), with an optional %% at the end'
      using errcode = 'CMA04';
  end if;
  v_prefix := right(p_error, 1) = '%';
  v_code := case when v_prefix then left(p_error, -1) else p_error end;

  with parked as (
    select ie.id, ie.error, ie.occurred_at
    from cma.ingest_event ie
    where ie.tenant_id = v_tenant and ie.connection_id = p_connection_id and ie.status = 'needs_review'
      and (case when v_prefix then left(ie.error, length(v_code)) = v_code else ie.error = v_code end)
    for update
  ), moved as (
    update cma.ingest_event ie
       set status = 'received', attempts = 0, next_attempt_at = now(), error = null, processed_at = null
      from parked p
     where ie.tenant_id = v_tenant and ie.id = p.id and ie.status = 'needs_review'
    returning ie.id, p.error, p.occurred_at
  ), per_error as (
    select m.error, count(*)::integer as n, min(m.occurred_at) as oldest, max(m.occurred_at) as newest
    from moved m
    group by m.error
  )
  select coalesce(jsonb_agg(jsonb_build_object('error', g.error, 'requeued', g.n, 'oldest', g.oldest, 'newest', g.newest)
                            order by g.error collate "C"), '[]'::jsonb),
         coalesce(jsonb_object_agg(g.error, g.n) filter (where g.error is not null), '{}'::jsonb),
         coalesce(sum(g.n), 0)::integer,
         coalesce((select jsonb_agg(m.id order by m.id) from moved m), '[]'::jsonb)
    into v_rows, v_counts, v_total, v_ids
  from per_error g;

  insert into cma.audit_log (tenant_id, table_name, action, old_row, new_row, actor_user_id, actor_label)
  values (v_tenant, 'ingest_event', 'update',
          jsonb_build_object('connection_id', p_connection_id, 'status', 'needs_review', 'errors', v_counts, 'event_ids', v_ids),
          jsonb_build_object('connection_id', p_connection_id, 'status', 'received', 'requeue', 'cma.ingest_event_requeue',
                             'error_filter', p_error, 'requeued', v_total),
          v_user, cma.current_actor_label());

  if v_total = 0 then
    return query select p_error, 0, null::timestamptz, null::timestamptz;
  else
    return query select r.error, r.requeued, r.oldest, r.newest
                 from jsonb_to_recordset(v_rows) as r(error text, requeued integer, oldest timestamptz, newest timestamptz)
                 order by r.error collate "C";
  end if;
end
$$;
alter function cma.ingest_event_requeue(uuid, text) owner to cma_owner;
revoke execute on function cma.ingest_event_requeue(uuid, text) from public;
comment on function cma.ingest_event_requeue(uuid, text) is
  'cma_owner only (Studio, with app.tenant_id and app.user_id): a connection''s parked ingest events (needs_review) whose error is the filter, or starts with it when it ends in %, back to received with attempts 0 and next_attempt_at now() for the sweep; one audit_log row; answers the count per former error (addition 0010g)';

-- ---------------------------------------------------------------------------------------------
-- 2. The addition
-- ---------------------------------------------------------------------------------------------
insert into cma.schema_migration (version, description)
values ('0010g', 'cma.ingest_event_requeue (Martin, 3 Dec 2026): for cma_owner only, a connection''s parked ingest events (needs_review) whose error is the filter, or starts with it when it ends in %, back to received with attempts 0 and next_attempt_at now(), error cleared, in the current tenant, with the acting person; one audit_log row (ingest_event has no audit trigger since 0009w); answers the count per former error. No table, view or column changed')
on conflict (version) do nothing;

commit;
reset role;
