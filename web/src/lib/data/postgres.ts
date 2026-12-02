import "server-only";
import { config } from "@/lib/config";
import type { Identity, Principal } from "@/lib/auth/identity";
import { CmaDbError, one, withTenant, withoutTenant, type Querier, type TenantContext } from "@/lib/db/client";
import { tenantCache } from "@/lib/cache";
import type {
  ActiveList, ActiveNow, ActiveReport, PaymentRowsList, PaymentsPage, SubscriptionRowsList, SubscriptionsPage,
  AbsenceType, AppLink, CmaData, ConfigAppLink, ConfigStatus, CoverageTargetRow, DateKey, DirectoryPerson, ExportHoursRow, HoursRange, HoursSummary, MessageStat, MessagesWritten, MyMessage, MyMessages, MyProfile, MyRosterDay, OrganisationInfo,
  RoleInfo, RosterCoverageRow, RosterEntry, RosterPerson, RosterWeek, RosterWeekHeader, RosterWeekSummary,
  AssignmentBlock, AssignmentType, PublishedAssignment, RosterAssignment, RosterAssignmentsResult, RosterCellResult, RosterPlannedRow, RosterPlannerContext,
  RosterReportRow, RosterSlotCoverageRow, StandardWeekDay, SkillInfo, TodayShift,
  StatusChangeRow, StatusTimeRow, TeamDay, TeamDayDetail, TeamStatusTime, TeamInfo, TeamMembership, TeamNow, TeamNowPerson,
  TeamPerson, TenantSetting, TimeEvent, Workday, WorkArea, WorkStatus, PermissionInfo, SentMessage, HoursMarket, MyDayChoices, MyDayPlan, MyHoursWeek, RosterPublishResult,
  CrmRecordsDay, DashboardIntake, DashboardReads, DataQualityCheck, Intake, SourceConnections, SpeedToLeadDeal, SpeedToLeadFigures, SpeedToLeadGroup, SpeedToLeadPeriodFigures, SpeedToLeadRow, SpeedToLeadStatus, SpeedToLeadSummaryRow,
  AlertPipelineChoice, AlertRule, LinkedAccountSystem, MarketConfig, SourceConnection, SourceDetail, SourceRead, SourceKind, SourcePipeline, SourceSettings,
  InboundFigures, InboundNow, OutboundNow, InboundService, MissedReason, LiveBoardData, DataQualityReport,
  CallsByDirection, CallsFigures, CallsFilter, CallsLine, CallsOverview, CallsPerAgent, CallsPerAgentTags, CallsPerson, CallsPerTag, CallsTagUse,
  FormAnswerRow, FormCategory, FormsAnswers, FormsReport, FormsRow, SourceFormField,
  Invitation, InvitationAcceptResult, InvitationLink, InvitationPreview,
  DueState, FollowUpCallbacks, FollowUpOwner, FollowUpPage, FollowUpRowsAt, FollowUpSummary, FollowUpSummaryAt, MyFollowUp, MyFollowUpCounts, OpenLead, OpenTask, OpenTicket, SlaState,
  DatabaseProbe, OutboxStatusRow, SystemHealthRun,
  EmailFigures, EmailNotRespondingRow, EmailPerAgent, EmailPerson, EmailReport, EmailRow, EmailSeriesRow, EmailWaitingRow,
  AttributionSettings, FirstOrderAmount, FirstOrderEvidence, FirstOrderFigures, FirstOrderListRow, FirstOrderRow, FirstOrdersReport, OrderPerson, OrdersPerPerson,
  Journey, JourneyStatus, CallbackCounts, CallbackOwner, CallbacksKept,
  AttemptBucket, AttemptFigures, AttemptGroupRow, AttemptListRow, AttemptOutcomeRow, AttemptPerson, AttemptSettings, AttemptsPerAgent, AttemptsReport,
  DealAttempt, LineStoredCalls, TagMeaning,
  CancellationFigures, CancellationsReport, ReviewFigures, ReviewLinkLevel, ReviewMarketState, ReviewsReport, DealPerson,
  CourtesyCompleted, CourtesyCounts, CourtesyOutcome, CourtesyReport, CourtesyState,
  CohortAge, LeadCohortRow, LeadCohortsReport,
  FleetArea, FleetLocationSource, FleetPage, FleetPageDoc, FleetReason, FleetRow, FleetRowsPage, FleetState,
  MaintenanceBasis, MaintenanceReport, MaintenanceRow, MaintenanceRows, PledgeFile, PledgePage, DealPersonFigures, DealsPerPerson, FunnelFigures, FunnelLists, FunnelReport, FunnelStageRow,
  LostFigures, LostGroupRow, LostReasonsReport, ReasonState, RecordKind, RecordKindConfig,
  DataQualityRowsView, FlashCardReads, FlashDocumentView, FlashHeadlineView, FlashStoredCard, FlashPageView, FlashRowsView, FlashSnapshotsView, FlashSourcesView, FlashWatchItem,
} from "./types";
import { INVITE_TOKEN_RE, invitationFromDb, type InvitationDbRow } from "@/lib/invitations";
import { OUTBOX_LATE_MINUTES, SPEED_DEALS_PAGE, applyConnections, previousPeriod, rangeProblem, withOutboxPending, type IntakeCounts } from "@/lib/reports";
import { workdayStartsAt } from "@/lib/live";
import { REMOVE_REFUSAL } from "@/lib/corrections";
import { FLASH_CARD_ORDER, FLASH_LABELLED_DIMS, overviewOf, splitItemsOf, statusSettingsOf, withLabels, type FlashKey, type FlashLabels } from "@/lib/flash";
import { dateKeyInZone } from "@/lib/time";
import { activeFromDb, activeNowFromDb, activeRowsFromDb } from "@/lib/active";
import { churnCardFromDb, SUBSCRIPTIONS_PAGE_ROWS, subscriptionRowsFromDb, subscriptionsPageFromDb } from "@/lib/subscriptions";
import { PAYMENTS_PAGE_ROWS, paymentRowsFromDb, paymentsPageFromDb } from "@/lib/payments";

/**
 * CmaData against Postgres, as cma_app (migration 0002).
 *
 * Rules every query here follows:
 *  - One transaction per call, tenant and acting user set for that transaction only (lib/db/client).
 *  - Own data only through the database: every read filters on cma.current_user_id(), the
 *    transaction's acting user, never on an id passed in. A bug that hands over a colleague's id
 *    still cannot read a colleague's hours.
 *  - The database clock decides: open_workday(), set_status() and end_workday() are called without
 *    a time, so they use now(). The `now` arguments of the interface exist for the mock only.
 *  - "Today" is the business date in the user's zone, computed in SQL (cma.business_date with
 *    cma.user_timezone), so the app server's zone never matters.
 *  - Errors surface as CmaDbError with the function's SQLSTATE (CMA01 to CMA05); SQL text never
 *    reaches a screen.
 */

/** The acting user's own rows; the value comes from the transaction context, not a parameter */
const OWN = "user_id = cma.current_user_id()";
/** Today's business date for the acting user, in the user's zone */
const TODAY = "cma.business_date(now(), cma.user_timezone(cma.current_user_id()))";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type HeaderRow = {
  business_date: string;
  status: "open" | "ended";
  started_at: Date;
  ended_at: Date | null;
};
type SummaryRow = HeaderRow & { working_seconds: number };

const HEADER = "business_date, status, started_at, ended_at";

type DayRow = HeaderRow & {
  status_key: string | null;
  status_name: string | null;
  status_since: Date | null;
  closed_seconds: number;
  running_since: Date | null;
  day_ends_at: Date;
  sessions: number;
  session_started_at: Date;
  clock_in_again: boolean;
  can_clock_in_again: boolean;
  /** The day's current hours market (addition 0009zo); absent on the Live board's rows before 0009zo */
  hours_market_code?: string | null;
};

/**
 * A day's sessions (addition 0008zp), for the day `w` stands for: its effective clock-ins, the latest
 * one's start, the tenant's workday.clock_in_again, and cma.workday_can_clock_in_again at the
 * database's now (the rule the clock-in checks, so the card and the write never disagree).
 * `w` is a workday id expression of the enclosing query, never caller text. The tenant's setting is a scalar subquery,
 * read once per statement, not once per row of the team now (the Live board's speed review, 10 November 2026; night N06)
 */
const SESSIONS = (w: string) => `
            coalesce(se.sessions, 0)::int            as sessions,
            se.session_started_at,
            (select coalesce(cma.setting_of(cma.current_tenant_id(), 'workday.clock_in_again') = 'true', false)) as clock_in_again,
            cma.workday_can_clock_in_again(${w})     as can_clock_in_again`;
const SESSIONS_JOIN = (w: string) => `
       left join lateral (
         select count(*) as sessions, max(e.occurred_at) as session_started_at
           from cma.time_event_effective e
          where e.workday_id = ${w} and e.kind = 'start'
       ) se on true`;

/**
 * One own workday with its current status and the clock's inputs. Worked time counts intervals in
 * statuses with is_working; a capped interval (forgotten clock-out) counts as closed and never runs.
 * `dateSql` is TODAY or a bound parameter, never caller text.
 */
async function readDay(q: Querier, dateSql: string, params: unknown[]): Promise<DayRow[]> {
  const r = await q.query<DayRow>(
    `select s.business_date, s.status, s.started_at, s.ended_at,
            ws.key                                   as status_key,
            ws.name                                  as status_name,
            coalesce(c.closed_seconds, 0)::int       as closed_seconds,
            c.running_since,
            c.status_since,
            cma.business_day_end(s.business_date, s.timezone) as day_ends_at,${SESSIONS("s.workday_id")},
            -- the day's current hours market (addition 0009zo): the latest effective start or status event's, by index
            cma.workday_hours_market(s.workday_id) as hours_market_code
       from cma.workday_summary s
       left join cma.work_status ws
              on ws.tenant_id = cma.current_tenant_id() and ws.id = s.current_status_id
       left join lateral (
         select sum(i.seconds) filter (where iws.is_working and (not i.is_open or i.is_capped)) as closed_seconds,
                max(i.from_at) filter (where iws.is_working and i.is_open and not i.is_capped)  as running_since,
                max(i.from_at) filter (where i.is_open and not i.is_capped)                     as status_since
           from cma.time_interval i
           join cma.work_status iws
             on iws.tenant_id = cma.current_tenant_id() and iws.id = i.status_id
          where i.workday_id = s.workday_id
       ) c on true${SESSIONS_JOIN("s.workday_id")}
      where s.${OWN} and s.business_date = ${dateSql}`,
    params,
  );
  return r.rows;
}


// ---- Intake reports (migration 0007d, and 0006's crm_records_per_day; B11, 12 October 2026)
// Each function checks its permission and the 92-day bound itself (CMA06, CMA04), in the same
// transaction as everything else read here; the bound is checked here first as well, so a long range
// never reaches the database.

function assertReportRange(range: HoursRange): void {
  assertDate(range.from, "from");
  assertDate(range.to, "to");
  if (rangeProblem(range.from, range.to)) throw new CmaDbError("CMA04", "the range must run forward and cover at most 92 days");
}

/** numeric arrives as a string; null stays null */
const num = (v: string | number | null): number | null => (v === null ? null : Number(v));

type SpeedDbRow = {
  deal_id: string; connection_id: string; deal_source_id: string; pipeline_id: string | null; pipeline_label: string | null;
  business_date: string; created_at: Date; market: string; market_source: string | null; is_closed: boolean; status: SpeedToLeadStatus;
  first_any_call_at: Date | null;
  first_any_direction: string | null; inbound_first: boolean; first_connected_at: Date | null; agent_user_id: string | null;
  agent_from: string | null; elapsed_seconds: number | null; business_seconds: number | null; target_seconds: number | null;
  within_target: boolean | null; next_business_noon: Date | null; before_next_noon: boolean | null;
  waiting_business_seconds: number | null; first_attempt_call_id: string | null; first_attempt_at: Date | null;
  attempts_so_far: number; deal_owner_user_id: string | null; last_attempt_at: Date | null; last_call_at: Date | null;
  conversations_so_far: number; window_end: Date; record_url: string | null;
};

function toSpeedRow(r: SpeedDbRow): SpeedToLeadRow {
  return {
    dealId: r.deal_id, connectionId: r.connection_id, dealSourceId: r.deal_source_id, pipelineId: r.pipeline_id,
    pipelineLabel: r.pipeline_label, date: r.business_date, createdAt: r.created_at.toISOString(), market: r.market,
    marketSource: r.market_source, isClosed: r.is_closed, status: r.status, firstAnyCallAt: iso(r.first_any_call_at),
    firstAnyDirection: r.first_any_direction, inboundFirst: r.inbound_first, firstConnectedAt: iso(r.first_connected_at),
    agentUserId: r.agent_user_id, agentFrom: r.agent_from, elapsedSeconds: r.elapsed_seconds, businessSeconds: r.business_seconds,
    targetSeconds: r.target_seconds, withinTarget: r.within_target, nextBusinessNoon: iso(r.next_business_noon),
    beforeNextNoon: r.before_next_noon, waitingBusinessSeconds: r.waiting_business_seconds,
    firstAttemptCallId: r.first_attempt_call_id, firstAttemptAt: iso(r.first_attempt_at), attemptsSoFar: r.attempts_so_far,
    dealOwnerUserId: r.deal_owner_user_id, lastAttemptAt: iso(r.last_attempt_at), lastCallAt: iso(r.last_call_at),
    conversationsSoFar: r.conversations_so_far, windowEnd: r.window_end.toISOString(), recordUrl: r.record_url,
  };
}

/**
 * One row per lead deal created in the range (cma.speed_to_lead_rows checks the permission and the 92 days). The columns
 * are named, never r.*: the owner's CRM reference (deal_owner_ref, 0009zu) is the open leads', not the API's
 */
async function readSpeedToLeadRows(q: Querier, range: HoursRange): Promise<SpeedToLeadRow[]> {
  // cma.record_url (migration 0008) builds the link from the connection's own template; null without one
  const r = await q.query<SpeedDbRow>(
    `select r.deal_id, r.connection_id, r.deal_source_id, r.pipeline_id, r.pipeline_label, r.business_date, r.created_at, r.market,
            r.market_source, r.is_closed, r.status, r.first_any_call_at, r.first_any_direction, r.inbound_first, r.first_connected_at,
            r.agent_user_id, r.agent_from, r.elapsed_seconds, r.business_seconds, r.target_seconds, r.within_target,
            r.next_business_noon, r.before_next_noon, r.waiting_business_seconds, r.first_attempt_call_id, r.first_attempt_at,
            r.attempts_so_far, r.deal_owner_user_id, r.last_attempt_at, r.last_call_at, r.conversations_so_far, r.window_end,
            cma.record_url(r.connection_id, 'deal', r.deal_source_id) as record_url
       from cma.speed_to_lead_rows($1::date, $2::date) r`,
    [range.from, range.to],
  );
  return r.rows.map(toSpeedRow);
}

type SummaryDbRow = {
  group_key: string; group_label: string | null; deals: number; called: number; median_business_minutes: string | null;
  p80_business_minutes: string | null; within_target_pct: string | null; before_next_noon_pct: string | null; open_not_called: number;
  closed_before_first_call: number; attempts_mean: string | null; attempts_median: string | null; conversation_share: string | null;
};

/** A row of cma.speed_to_lead_summary; the function labels an agent who is not mapped 'unknown', which the screen says as Not mapped */
function toSummaryRow(x: SummaryDbRow, group: SpeedToLeadGroup | "total"): SpeedToLeadSummaryRow {
  return {
    groupKey: x.group_key,
    groupLabel: group === "agent" && x.group_key === "unknown" ? null : x.group_label,
    deals: x.deals, called: x.called,
    medianBusinessMinutes: num(x.median_business_minutes), p80BusinessMinutes: num(x.p80_business_minutes),
    withinTargetPct: num(x.within_target_pct), beforeNextNoonPct: num(x.before_next_noon_pct), openNotCalled: x.open_not_called,
    closedBeforeFirstCall: x.closed_before_first_call, attemptsMean: num(x.attempts_mean), attemptsMedian: num(x.attempts_median),
    conversationShare: num(x.conversation_share),
  };
}

// ---- Speed to lead's cockpit (addition 0009zu): the figures, the deals list and the page in one read

/** cma.speed_to_lead_figures' row (numeric as a string; to_jsonb gives numbers) */
type FiguresDb = Record<string, string | number | null>;

function toPeriodFigures(x: FiguresDb, prefix: "" | "prev_"): SpeedToLeadPeriodFigures {
  const n = (k: string) => { const v = x[prefix + k]; return v === null || v === undefined ? null : Number(v); };
  return {
    deals: n("deals") ?? 0, called: n("called") ?? 0, withinTargetPct: n("within_target_pct"), beforeNextNoonPct: n("before_next_noon_pct"),
    medianBusinessMinutes: n("median_business_minutes"), openNotCalled: n("open_not_called") ?? 0,
    oldestWaitingBusinessSeconds: n("oldest_waiting_business_seconds"), closedBeforeFirstCall: n("closed_before_first_call") ?? 0,
    attemptsMean: n("attempts_mean"), attemptsMedian: n("attempts_median"), conversationShare: n("conversation_share"),
  };
}

function toSpeedFigures(x: FiguresDb): SpeedToLeadFigures {
  const d = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
  const until = x.previous_until as unknown;
  const whole = (k: string) => (x[k] === null || x[k] === undefined ? null : Number(x[k]));
  return {
    from: d(x.period_from), to: d(x.period_to), previousFrom: d(x.previous_from), previousTo: d(x.previous_to),
    previousUntil: until === null || until === undefined ? null : until instanceof Date ? until.toISOString() : new Date(String(until)).toISOString(),
    settings: {
      targetMinutes: whole("target_minutes"), nextDayCutoff: String(x.next_day_cutoff ?? ""),
      goalWithinTargetPct: whole("goal_within_target_pct"), goalBeforeCutoffPct: whole("goal_before_cutoff_pct"),
      staleBusinessDays: whole("stale_business_days") ?? 2,
    },
    current: toPeriodFigures(x, ""), previous: toPeriodFigures(x, "prev_"),
  };
}

/** A deal of cma.speed_to_lead_deals_of as to_jsonb (or a row) gives it, with its record link */
type DealDb = {
  deal_id: string; connection_id: string; deal_source_id: string; market: string; pipeline_id: string | null; pipeline_label: string | null;
  created_at: string | Date; status: SpeedToLeadStatus; business_seconds: number | null; within_target: boolean | null;
  before_next_noon: boolean | null; cutoff_at: string | Date | null; owner_user_id: string | null; owner_name: string | null;
  attempts_so_far: number; stale: boolean; cutoff_business_seconds: number | null; span_business_seconds: number | null; view_total: number;
  attempts: { n: number; started_at: string; business_seconds: number | null; connected: boolean; talk_seconds: number | null;
    conversation: boolean; tag_meanings: string[]; agent_user_id: string | null; agent_name: string | null }[];
};

const isoOfAny = (v: string | Date | null): string | null => (v === null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString());

function toDeal(x: DealDb, recordUrl: string | null): SpeedToLeadDeal {
  return {
    dealId: x.deal_id, connectionId: x.connection_id, dealSourceId: x.deal_source_id, market: x.market, pipelineId: x.pipeline_id,
    pipelineLabel: x.pipeline_label, createdAt: isoOfAny(x.created_at)!, status: x.status, businessSeconds: x.business_seconds,
    withinTarget: x.within_target, beforeNextNoon: x.before_next_noon, cutoffAt: isoOfAny(x.cutoff_at), ownerUserId: x.owner_user_id,
    ownerName: x.owner_name, attemptsSoFar: x.attempts_so_far, stale: x.stale, cutoffBusinessSeconds: x.cutoff_business_seconds,
    spanBusinessSeconds: x.span_business_seconds, recordUrl,
    attempts: x.attempts.map((a) => ({
      n: a.n, startedAt: new Date(a.started_at).toISOString(), businessSeconds: a.business_seconds, connected: a.connected,
      talkSeconds: a.talk_seconds, conversation: a.conversation, tagMeanings: a.tag_meanings, agentUserId: a.agent_user_id, agentName: a.agent_name,
    })),
  };
}

/** The summary's row as to_jsonb gives it inside the page's object (numbers, not strings) */
function toSummaryRowJson(x: Record<string, unknown>, group: SpeedToLeadGroup): SpeedToLeadSummaryRow {
  const s = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return toSummaryRow({
    group_key: String(x.group_key), group_label: s(x.group_label), deals: Number(x.deals), called: Number(x.called),
    median_business_minutes: s(x.median_business_minutes), p80_business_minutes: s(x.p80_business_minutes),
    within_target_pct: s(x.within_target_pct), before_next_noon_pct: s(x.before_next_noon_pct), open_not_called: Number(x.open_not_called),
    closed_before_first_call: Number(x.closed_before_first_call), attempts_mean: s(x.attempts_mean), attempts_median: s(x.attempts_median),
    conversation_share: s(x.conversation_share),
  }, group);
}

type IntakeDbRow = {
  business_date: string; market: string; form_submissions: number; deals_created: number; deals_closed: number;
  tickets_created: number; tickets_closed: number; calls_in: number; calls_out: number; tagged_calls: number;
  new_customers: number; first_orders: number; repeat_orders: number; renewals: number;
  lead_deals_created: number; lead_deals_closed: number; other_deals_created: number;
};

/**
 * Which kinds of source the tenant has connected, read under row-level security in the transaction
 * whose report function has just checked the permission. No function answers this for a reader
 * (cma.connections_all is tenant.configure only and names adapters, which are vendor values), so the
 * tables of 0007a and 0007b decide: telephony is connected when an active connection has a line in
 * the telephony catalog or a telephony call; commerce when an active connection has its store.
 */
async function readConnections(q: Querier): Promise<SourceConnections> {
  const r = await q.query<{ telephony: boolean; commerce: boolean }>(
    `select exists (select 1 from cma.telephony_number n
                      join cma.integration_connection c on c.tenant_id = n.tenant_id and c.id = n.connection_id
                     where c.status = 'active')
         or exists (select 1 from cma.telephony_call t
                      join cma.integration_connection c on c.tenant_id = t.tenant_id and c.id = t.connection_id
                     where c.status = 'active') as telephony,
            exists (select 1 from cma.commerce_store s
                      join cma.integration_connection c on c.tenant_id = s.tenant_id and c.id = s.connection_id
                     where c.status = 'active') as commerce`,
  );
  const row = one(r.rows, "connections");
  return { telephony: row.telephony, commerce: row.commerce };
}

/** Intake per business date and market with the tenant's source connections (cma.intake_per_day checks the permission) */
async function readIntake(q: Querier, range: HoursRange): Promise<Intake> {
  const r = await q.query<IntakeDbRow>(`select * from cma.intake_per_day($1::date, $2::date)`, [range.from, range.to]);
  const connections = await readConnections(q);
  const start = await q.query<{ value: string | null }>(`select value from cma.tenant_settings() where key = 'intake.start_date'`);
  const counts: IntakeCounts[] = r.rows.map((x) => ({
    date: x.business_date, market: x.market, formSubmissions: x.form_submissions, dealsCreated: x.deals_created,
    dealsClosed: x.deals_closed, ticketsCreated: x.tickets_created, ticketsClosed: x.tickets_closed, callsIn: x.calls_in,
    callsOut: x.calls_out, taggedCalls: x.tagged_calls, newCustomers: x.new_customers, firstOrders: x.first_orders,
    repeatOrders: x.repeat_orders, renewals: x.renewals, leadDealsCreated: x.lead_deals_created,
    leadDealsClosed: x.lead_deals_closed, otherDealsCreated: x.other_deals_created,
  }));
  return { ...range, connections, startDate: start.rows[0]?.value ?? null, rows: applyConnections(counts, connections) };
}

/** CRM records created per business date, type, market and pipeline (cma.crm_records_per_day checks performance.team) */
async function readCrmRecordsPerDay(q: Querier, range: HoursRange): Promise<CrmRecordsDay[]> {
  const r = await q.query<{ business_date: string; record_type: string; market: string | null; pipeline_id: string | null; pipeline_label: string | null; records: number; closed_now: number }>(
    `select * from cma.crm_records_per_day($1::date, $2::date)`, [range.from, range.to]);
  return r.rows.map((x) => ({ date: x.business_date, recordType: x.record_type, market: x.market, pipelineId: x.pipeline_id,
    pipelineLabel: x.pipeline_label, records: x.records, closedNow: x.closed_now }));
}

// ---- Inbound service and callbacks (addition 0008i): the rows as the functions answer them ----------
type InboundDbRow = {
  group_key: string | null; group_label: string | null; offered: number; answered: number; unanswered: number; waiting: number;
  answered_within_target: number; service_level_base: number; service_level_pct: string | null; avg_answer_seconds: string | null;
  p80_answer_seconds: string | null; unanswered_by_reason: Record<string, number>;
};
type ReasonDbRow = { source_system: string; code: string; label: string; counts_in_service_level: boolean; needs_callback: boolean };
type MissedReasonDb = { code: string; label: string; countsInServiceLevel: boolean; needsCallback: boolean; inCatalog: boolean; seenCalls: number; lastSeenAt: string | null };
type CallbackDbRow = {
  call_id: string; connection_id: string; source_id: string; line_ref: string | null; line_name: string | null; market: string;
  reason_code: string; reason_label: string; started_at: Date; missed_count: number; waiting_seconds: number;
  waiting_business_seconds: number | null; record_url: string | null;
};

function toFigures(x: Omit<InboundDbRow, "group_key" | "group_label">): InboundFigures {
  return {
    offered: x.offered ?? 0, answered: x.answered ?? 0, unanswered: x.unanswered ?? 0, waiting: x.waiting ?? 0,
    answeredWithinTarget: x.answered_within_target ?? 0, serviceLevelBase: x.service_level_base ?? 0,
    serviceLevelPct: num(x.service_level_pct), avgAnswerSeconds: num(x.avg_answer_seconds), p80AnswerSeconds: num(x.p80_answer_seconds),
    unansweredByReason: x.unanswered_by_reason ?? {},
  };
}

function emptyFigures(): InboundFigures {
  return { offered: 0, answered: 0, unanswered: 0, waiting: 0, answeredWithinTarget: 0, serviceLevelBase: 0, serviceLevelPct: null,
    avgAnswerSeconds: null, p80AnswerSeconds: null, unansweredByReason: {} };
}

function toReason(x: ReasonDbRow): MissedReason {
  return { sourceSystem: x.source_system, code: x.code, label: x.label, countsInServiceLevel: x.counts_in_service_level, needsCallback: x.needs_callback };
}

// ---- Calls overview and calls per agent (addition 0008j): the rows as the functions answer them ----
type CallsDbRow = {
  period: string; group_key: string | null; group_label: string | null; calls: number; inbound: number; outbound: number;
  answered_inbound: number; connected: number; connected_rate: string | null; conversations: number;
  talk_seconds_total: string; talk_seconds_avg: string | null; outbound_talk_seconds: string; outbound_talk_avg: string | null;
  untagged: number;
};
type PersonDbRow = {
  row_kind: "person" | "not_linked" | "total"; user_id: string | null; display_name: string | null; unlinked_users: number | null;
  answered_inbound: number; inbound_talk_seconds: string; inbound_talk_avg: string | null; outbound_calls: number; connected: number;
  outbound_talk_seconds: string; outbound_talk_avg: string | null; conversations: number; untagged: number;
  first_call_time: string | null; last_call_time: string | null;
};

function toCallsFigures(x: CallsDbRow | undefined): CallsFigures {
  return {
    calls: x?.calls ?? 0, inbound: x?.inbound ?? 0, outbound: x?.outbound ?? 0, answeredInbound: x?.answered_inbound ?? 0,
    connected: x?.connected ?? 0, connectedRate: num(x?.connected_rate ?? null), conversations: x?.conversations ?? 0,
    talkSeconds: Number(x?.talk_seconds_total ?? 0), talkAvgSeconds: num(x?.talk_seconds_avg ?? null),
    outboundTalkSeconds: Number(x?.outbound_talk_seconds ?? 0), outboundTalkAvgSeconds: num(x?.outbound_talk_avg ?? null),
    untagged: x?.untagged ?? 0,
  };
}

function toCallsPerson(x: PersonDbRow): CallsPerson {
  return {
    kind: x.row_kind === "not_linked" ? "notLinked" : x.row_kind, userId: x.user_id, name: x.display_name, unlinkedUsers: x.unlinked_users,
    answeredInbound: x.answered_inbound, inboundTalkSeconds: Number(x.inbound_talk_seconds), inboundTalkAvgSeconds: num(x.inbound_talk_avg),
    outboundCalls: x.outbound_calls, connected: x.connected, outboundTalkSeconds: Number(x.outbound_talk_seconds),
    outboundTalkAvgSeconds: num(x.outbound_talk_avg), conversations: x.conversations, untagged: x.untagged,
    firstCallTime: x.first_call_time?.slice(0, 5) ?? null, lastCallTime: x.last_call_time?.slice(0, 5) ?? null,
  };
}

/**
 * The markets and lines with calls in the period, for the filters: every market, and the lines within the
 * chosen market (cma.calls_overview grouped by market and by line, in the same transaction)
 */
async function callsFilterLists(q: Querier, range: HoursRange, filter: CallsFilter): Promise<{ markets: string[]; lines: CallsLine[] }> {
  const m = await q.query<CallsDbRow>(`select * from cma.calls_overview($1::date, $2::date, null, null, 'market') where period = 'current' and group_key is not null`,
    [range.from, range.to]);
  const l = await q.query<CallsDbRow>(`select * from cma.calls_overview($1::date, $2::date, $3, null, 'line') where period = 'current' and group_key is not null`,
    [range.from, range.to, filter.market]);
  return { markets: m.rows.map((x) => x.group_key!), lines: l.rows.map((x) => ({ key: x.group_key!, name: x.group_label })) };
}

// ---- Forms reporting (addition 0008p): the rows as cma.forms_report answers them -----------------------
type FormsDbRow = {
  period: string; group_key: string | null; connection_id: string; form_id: string; form_name: string; category: string | null; market: string;
  submissions: number; resolved: number; not_found: number; ambiguous: number; no_email: number; pending: number;
};

function toFormsRow(x: FormsDbRow): FormsRow {
  return {
    groupKey: x.group_key, formKey: `${x.connection_id}:${x.form_id}`, formName: x.form_name, category: x.category, market: x.market,
    submissions: x.submissions, resolved: x.resolved, notFound: x.not_found, ambiguous: x.ambiguous, noEmail: x.no_email, pending: x.pending,
  };
}

// ---- Email reports (addition 0008t): the rows as cma.email_report and cma.email_per_person answer them ----
type EmailDbFigures = {
  received: number; logged_replies: number; sent_agent: number; sent_automated: number; bounced_failed: number; threads_opened: number;
  threads_closed: number; replied: number; reply_median_seconds: string | null; reply_median_business_seconds: string | null; within_target: number;
  target_known: number; no_hours: number; close_median_seconds: string | null; close_median_business_seconds: string | null;
};
type EmailDbRow = EmailDbFigures & { period: string; dimension: string; group_key: string | null; group_label: string | null };

const numOrNull = (v: string | number | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));

function toEmailFigures(x: EmailDbFigures): EmailFigures {
  return {
    received: x.received, loggedReplies: x.logged_replies, sentAgent: x.sent_agent, sentAutomated: x.sent_automated, bouncedFailed: x.bounced_failed,
    threadsOpened: x.threads_opened, threadsClosed: x.threads_closed, replied: x.replied, replyMedianSeconds: numOrNull(x.reply_median_seconds),
    replyMedianBusinessSeconds: numOrNull(x.reply_median_business_seconds), withinTarget: x.within_target, targetKnown: x.target_known, noHours: x.no_hours,
    closeMedianSeconds: numOrNull(x.close_median_seconds), closeMedianBusinessSeconds: numOrNull(x.close_median_business_seconds),
  };
}

function toEmailRow(x: EmailDbRow): EmailRow {
  return { groupKey: x.group_key ?? "none", groupLabel: x.group_label, ...toEmailFigures(x) };
}

/** A dimension's rows in the order the screen shows them: 'none' last, else by label (dates by key) */
function emailRowsOf(rows: EmailDbRow[], dimension: string): EmailRow[] {
  const dated = dimension === "day" || dimension === "week";
  return rows.filter((x) => x.period === "current" && x.dimension === dimension).map(toEmailRow)
    .sort((a, b) => (dated ? a.groupKey.localeCompare(b.groupKey)
      : Number(a.groupKey === "none") - Number(b.groupKey === "none") || (a.groupLabel ?? "").localeCompare(b.groupLabel ?? "") || a.groupKey.localeCompare(b.groupKey)));
}

/** The received series of a 'day_inbox'-like dimension: its key is 'date|series key' */
function emailSeriesOf(rows: EmailDbRow[], dimension: string): EmailSeriesRow[] {
  return rows.filter((x) => x.period === "current" && x.dimension === dimension && x.received > 0).map((x) => {
    const [groupKey, ...rest] = (x.group_key ?? "").split("|");
    return { groupKey: groupKey!, seriesKey: rest.join("|") || "none", seriesLabel: x.group_label, received: x.received };
  });
}

/** Whether the tenant has email at all: an inbox in a catalog or a stored email (else "No email connected", never 0) */
async function readHasEmail(q: Querier): Promise<boolean> {
  const r = await q.query<{ email: boolean }>(`select exists (select 1 from cma.connection_inbox) or exists (select 1 from cma.email_message) as email`);
  return r.rows[0]?.email ?? false;
}

async function emailSettings(q: Querier): Promise<{ replyTargetMinutes: number; noResponseDays: number }> {
  const r = await q.query<{ key: string; value: string }>(
    `select key, value from cma.tenant_settings() where key in ('email.reply_target_minutes', 'email.no_response_days')`);
  // the catalog holds both with their defaults (0008m), so a missing row is a database fault, never a value made up here
  const of = (k: string) => {
    const v = r.rows.find((x) => x.key === k)?.value;
    if (v === undefined) throw new Error(`tenant setting ${k} is missing from the catalog`);
    return Number(v);
  };
  return { replyTargetMinutes: of("email.reply_target_minutes"), noResponseDays: of("email.no_response_days") };
}

/** The lists for the filters: markets, inboxes and mailboxes with email in the period, without the filters (from the page's own read when unfiltered) */
function emailListsOf(rows: EmailDbRow[]): { markets: string[]; inboxes: { key: string; name: string }[]; accounts: { key: string; name: string }[] } {
  const named = (d: string) => rows.filter((x) => x.period === "current" && x.dimension === d && x.group_key !== null && x.group_key !== "none")
    .map((x) => ({ key: x.group_key!, name: x.group_label ?? x.group_key! })).sort((a, b) => a.name.localeCompare(b.name));
  return {
    markets: rows.filter((x) => x.period === "current" && x.dimension === "market").map((x) => x.group_key!)
      .sort((a, b) => (a === "unknown" ? 1 : b === "unknown" ? -1 : a.localeCompare(b))),
    inboxes: named("inbox"),
    accounts: named("account"),
  };
}

type EmailPersonDbRow = {
  row_kind: string; user_id: string | null; display_name: string | null; unlinked_owners: number | null; sent: number; replies: number; threads_closed: number;
  reply_median_seconds: string | null; reply_median_business_seconds: string | null; within_target: number; target_known: number; sent_by_hour: number[];
};
/** One row of cma.email_per_person_page: a person's row (part 'person') or a figures row without the filters (part 'dimension') */
type EmailPersonPageDbRow = EmailPersonDbRow & EmailDbFigures & { part: string; dimension: string; group_key: string | null; group_label: string | null };

function toEmailPerson(x: EmailPersonDbRow): EmailPerson {
  return {
    kind: x.row_kind === "not_linked" ? "notLinked" : x.row_kind === "total" ? "total" : "person", userId: x.user_id, name: x.display_name,
    unlinkedOwners: x.unlinked_owners, sent: x.sent, replies: x.replies, threadsClosed: x.threads_closed, replyMedianSeconds: numOrNull(x.reply_median_seconds),
    replyMedianBusinessSeconds: numOrNull(x.reply_median_business_seconds), withinTarget: x.within_target, targetKnown: x.target_known,
    sentByHour: x.sent_by_hour ?? Array(24).fill(0),
  };
}

/** The two call thresholds the Calls pages' hints name (Connected and Conversation, 0008zc), in one statement */
async function callSettings(q: Querier): Promise<{ connectedMinSeconds: number; conversationMinSeconds: number }> {
  const r = await q.query<{ key: string; value: string | null }>(
    `select key, value from cma.tenant_settings() where key in ('telephony.connected_min_seconds', 'calls.conversation_min_talk_seconds')`);
  const of = (key: string, fallback: number) => Number(r.rows.find((x) => x.key === key)?.value ?? fallback);
  return { connectedMinSeconds: of("telephony.connected_min_seconds", 0), conversationMinSeconds: of("calls.conversation_min_talk_seconds", 30) };
}

function ctx(me: Principal): TenantContext {
  return { tenantId: me.tenantId, userId: me.userId };
}

function toWorkday(r: DayRow): Workday {
  const ended = r.status === "ended";
  return {
    date: r.business_date,
    status: ended ? "ended" : "working",
    startedAt: r.started_at.toISOString(),
    endedAt: r.ended_at ? r.ended_at.toISOString() : null,
    statusKey: ended ? null : r.status_key,
    statusName: ended ? null : r.status_name,
    statusSince: !ended && r.status_since ? r.status_since.toISOString() : null,
    clock: {
      closedSeconds: r.closed_seconds,
      runningSince: !ended && r.running_since ? r.running_since.toISOString() : null,
    },
    dayEndsAt: r.day_ends_at.toISOString(),
    sessions: r.sessions,
    sessionStartedAt: r.session_started_at.toISOString(),
    clockInAgain: r.clock_in_again,
    canClockInAgain: ended && r.can_clock_in_again,
    // As the status: none once the day has ended (addition 0009zo)
    hoursMarket: ended ? null : r.hours_market_code ?? null,
  };
}

/**
 * Minutes shown for a day: working time, rounded down so the screen never shows more than was
 * worked. Which hours the agent's screen shows (working or paid) is an open decision with Arno and
 * Kira (README, Open decisions); switching is this one line.
 */
function minutesOf(r: SummaryRow): number {
  return Math.floor(r.working_seconds / 60);
}

function assertDate(d: string, name: string): void {
  if (!DATE_RE.test(d)) throw new CmaDbError("DB_ERROR", `${name} must be YYYY-MM-DD`);
}

// ---- Team (migrations 0003, 0003a): cma.team_hours, cma.team_day, cma.correct_workday, cma.team_people;
// cma.remove_workday since addition 0009g
// team_day carries import_batch_key since addition 0008d; before it the column is absent (null here)
// These read other people's days, so the permission check is inside each function (workday.team,
// CMA06), in the same transaction as the read: never a check here followed by a plain query.

type TeamRow = {
  user_id: string;
  display_name: string;
  organisation_name: string;
  business_date: string;
  timezone: string;
  status: "open" | "ended";
  started_at: Date;
  ended_at: Date | null;
  working_seconds: number;
  paid_seconds: number;
  is_capped: boolean;
  needs_correction: boolean;
  has_correction: boolean;
  sessions: number;
  self_corrected?: boolean;
};

/**
 * A self-correction (addition 0010e): a correction whose approver is the day's own person, which the database allows only
 * to a holder of workday.correct_own. Read in the same statement as the rows cma.team_hours (or cma.team_day) has already
 * permitted, under row-level security; only a day that has a correction is looked at (by the workday's unique key and
 * time_event_workday_idx). The test is the definition (docs/definitions.md, Self-correction): any correction whose approver
 * is the day's person, so a withdrawal of an import batch (cma.void_import_batch, tenant.configure) by a person whose own
 * imported days it voids is one too, as it was before 0010e. Works on a database before 0010e as well
 */
// A scalar subquery, never exists(): the functions declare no rows (1,000 estimated), and at that estimate an exists may be
// planned hashed, over every correction of the tenant (night N06); a scalar subquery stays one index probe per row
const SELF_CORRECTED = `t.has_correction and coalesce((
           select true from cma.workday w
           join cma.time_event e on e.tenant_id = w.tenant_id and e.workday_id = w.id
           where w.tenant_id = cma.current_tenant_id() and w.user_id = t.user_id and w.business_date = t.business_date
             and e.source = 'correction' and e.approved_by = t.user_id
           limit 1), false) as self_corrected`;

/** cma.team_day in its own order, each correction marked when its approver is the day's person ($1, the person asked) */
const TEAM_DAY = `select d.*,
       d.source = 'correction' and coalesce((select true from cma.time_event e
         where e.tenant_id = cma.current_tenant_id() and e.id = d.event_id and e.approved_by = $1::uuid), false) as is_self_correction
    from cma.team_day($1::uuid, $2::date) d
   order by d.occurred_at, d.recorded_at, d.event_id`;

/**
 * cma.team_hours in the function's own order, with each day's sessions (the effective clock-ins of the person's
 * day, addition 0008zp) as the function's last column since addition 0008zs: the summary computes them once for
 * the days asked, where the web counted them per row before. `args` are the call's bound parameters, never caller text
 */
const TEAM_HOURS = (args: string) => `select t.*, ${SELF_CORRECTED}
    from cma.team_hours(${args}) t
   order by t.business_date, t.display_name, t.user_id`;

type EventRow = {
  event_id: string;
  kind: TimeEvent["kind"];
  status_key: string | null;
  status_name: string | null;
  occurred_at: Date;
  recorded_at: Date;
  source: TimeEvent["source"];
  supersedes_event_id: string | null;
  reason: string | null;
  approved_by_name: string | null;
  is_self_correction?: boolean;
  is_effective: boolean;
  import_batch_key: string | null;
  hours_market_code?: string | null;
};

function toTeamDay(r: TeamRow): TeamDay {
  return {
    userId: r.user_id,
    displayName: r.display_name,
    organisationName: r.organisation_name,
    date: r.business_date,
    timeZone: r.timezone,
    status: r.status,
    startedAt: r.started_at.toISOString(),
    endedAt: r.ended_at ? r.ended_at.toISOString() : null,
    minutes: Math.floor(r.working_seconds / 60),
    paidMinutes: Math.floor(r.paid_seconds / 60),
    isCapped: r.is_capped,
    needsCorrection: r.needs_correction,
    hasCorrection: r.has_correction,
    selfCorrected: r.self_corrected ?? false,
    sessions: r.sessions,
  };
}

function toTimeEvent(r: EventRow): TimeEvent {
  return {
    id: r.event_id,
    kind: r.kind,
    statusKey: r.status_key,
    statusName: r.status_name,
    at: r.occurred_at.toISOString(),
    recordedAt: r.recorded_at.toISOString(),
    source: r.source,
    supersedes: r.supersedes_event_id,
    reason: r.reason,
    approvedByName: r.approved_by_name,
    isSelfCorrection: r.is_self_correction ?? false,
    isEffective: r.is_effective,
    importBatchKey: r.import_batch_key ?? null,
    hoursMarket: r.hours_market_code ?? null,
  };
}

type HoursMarketDbRow = { code: string; name: string; status: string };

/** The tenant's hours markets (cma.hours_markets, addition 0009zo), active ones first, in the markets' order */
async function readHoursMarkets(q: Querier): Promise<HoursMarket[]> {
  const r = await q.query<HoursMarketDbRow>(`select code, name, status from cma.hours_markets()`);
  return r.rows.map((m) => ({ code: m.code, name: m.name, isActive: m.status === "active" }));
}

async function readTeamDay(q: Querier, userId: string, date: DateKey): Promise<TeamDayDetail> {
  const day = await q.query<TeamRow>(TEAM_HOURS("$2::date, $2::date, $1::uuid"), [userId, date]);
  const events = await q.query<EventRow>(TEAM_DAY, [userId, date]);
  // Correct day's Market column offers every hours market, an inactive one included (a past day may hold one)
  return { day: day.rows[0] ? toTeamDay(day.rows[0]) : null, events: events.rows.map(toTimeEvent), hoursMarkets: await readHoursMarkets(q) };
}

// ---- Exports (migration 0003b): cma.export_hours, cma.export_status_changes, cma.tenant_settings
// workday.export is checked inside each export function, in the same transaction as the read.
// The settings are read in that same transaction, so a file never mixes two configurations.

async function readSettings(q: Querier): Promise<TenantSetting[]> {
  const r = await q.query<{ key: string; value: string; is_default: boolean }>(`select * from cma.tenant_settings()`);
  return r.rows.map((x) => ({ key: x.key, value: x.value, isDefault: x.is_default }));
}

type ExportHoursDbRow = {
  user_id: string; display_name: string; organisation_name: string; business_date: string; timezone: string;
  status: "open" | "ended"; started_at: Date; ended_at: Date | null;
  working_seconds: number; productive_seconds: number; paid_seconds: number;
  billable_seconds: number; is_capped: boolean; needs_correction: boolean; has_correction: boolean;
  hours_markets?: (string | null)[];
};

type StatusChangeDbRow = {
  user_id: string; display_name: string; organisation_name: string; business_date: string; timezone: string;
  status_key: string; status_name: string; is_working: boolean; is_productive: boolean; is_paid: boolean;
  is_billable: boolean; work_area: WorkArea | null; from_at: Date; to_at: Date | null; is_open: boolean; is_capped: boolean;
  seconds: number; source: StatusChangeRow["source"]; hours_market_code?: string | null;
};

function toExportHoursRow(r: ExportHoursDbRow): ExportHoursRow {
  return {
    userId: r.user_id,
    displayName: r.display_name,
    organisationName: r.organisation_name,
    date: r.business_date,
    timeZone: r.timezone,
    status: r.status,
    startedAt: r.started_at.toISOString(),
    endedAt: r.ended_at ? r.ended_at.toISOString() : null,
    workedSeconds: r.working_seconds,
    productiveSeconds: r.productive_seconds,
    paidSeconds: r.paid_seconds,
    billableSeconds: r.billable_seconds,
    isCapped: r.is_capped,
    needsCorrection: r.needs_correction,
    hasCorrection: r.has_correction,
    hoursMarkets: r.hours_markets ?? [],
  };
}

type StatusTimeDbRow = {
  user_id: string; display_name: string; organisation_name: string; business_date: string; timezone: string;
  status_key: string; status_name: string; sort_order: number; status_active: boolean; is_working: boolean;
  is_productive: boolean; is_paid: boolean; is_billable: boolean; work_area: WorkArea | null; seconds: number; stretches: number; is_capped: boolean;
  hours_market_code?: string | null;
};

function toStatusTimeRow(r: StatusTimeDbRow): StatusTimeRow {
  return {
    userId: r.user_id,
    displayName: r.display_name,
    organisationName: r.organisation_name,
    date: r.business_date,
    timeZone: r.timezone,
    statusKey: r.status_key,
    statusName: r.status_name,
    sortOrder: r.sort_order,
    statusActive: r.status_active,
    isWorking: r.is_working,
    isProductive: r.is_productive,
    isPaid: r.is_paid,
    isBillable: r.is_billable,
    // The status's current work area (addition 0009zn): group and colour only
    workArea: r.work_area ?? null,
    seconds: r.seconds,
    stretches: r.stretches,
    isCapped: r.is_capped,
    // The market the stretches were booked under (addition 0009zo): a status splits per market
    hoursMarket: r.hours_market_code ?? null,
  };
}

// Addition 0003c: the permission (performance.team) is checked inside the function, in the same
// transaction as the read
async function readTeamStatusTime(q: Querier, range: HoursRange, userId: string | null): Promise<TeamStatusTime> {
  // In the same statement, whether any of the tenant's statuses has a work area (the label of Other productive): the one
  // row of h always answers it, with the period's rows beside it, or with nulls when the period has none
  const r = await q.query<Partial<StatusTimeDbRow> & { tenant_has_work_area: boolean }>(
    `select t.*, h.tenant_has_work_area
       from (select coalesce(bool_or(w.work_area is not null), false) as tenant_has_work_area
               from cma.work_status w where w.tenant_id = cma.current_tenant_id()) h
       left join cma.team_status_time($1::date, $2::date, $3::uuid) t on true`,
    [range.from, range.to, userId],
  );
  return {
    ...range,
    rows: r.rows.filter((x) => x.user_id != null).map((x) => toStatusTimeRow(x as StatusTimeDbRow)),
    tenantHasWorkArea: r.rows[0]?.tenant_has_work_area === true,
  };
}

function toStatusChangeRow(r: StatusChangeDbRow): StatusChangeRow {
  return {
    userId: r.user_id,
    displayName: r.display_name,
    organisationName: r.organisation_name,
    date: r.business_date,
    timeZone: r.timezone,
    statusKey: r.status_key,
    statusName: r.status_name,
    isWorking: r.is_working,
    isProductive: r.is_productive,
    isPaid: r.is_paid,
    isBillable: r.is_billable,
    workArea: r.work_area ?? null,
    from: r.from_at.toISOString(),
    to: r.to_at ? r.to_at.toISOString() : null,
    isOpen: r.is_open,
    isCapped: r.is_capped,
    seconds: r.seconds,
    source: r.source,
    hoursMarket: r.hours_market_code ?? null,
  };
}

// ---- Team now (addition 0003e): cma.team_now
// One row per person whose time is kept, with today's day in the person's zone. The day part is
// mapped with toWorkday, the same mapping as the own-day read, so a person's own row equals
// GET /api/v1/me/day field for field, but for the clock's paid inputs (addition 0009z), which the
// board's day alone carries. monitoring.live is checked inside the function (CMA06).

type TeamNowDbRow = {
  user_id: string; display_name: string; organisation_key: string | null; organisation_name: string; timezone: string;
  business_date: string; workday_id: string | null; day_status: "open" | "ended" | null;
  started_at: Date | null; ended_at: Date | null;
  status_key: string | null; status_name: string | null; status_active: boolean | null;
  is_working: boolean | null; is_productive: boolean | null; is_paid: boolean | null; is_billable: boolean | null;
  work_area: WorkArea | null;
  status_since: Date | null; closed_seconds: number; running_since: Date | null;
  paid_closed_seconds: number; paid_running_since: Date | null; day_ends_at: Date;
  sessions: number; session_started_at: Date | null; clock_in_again: boolean; can_clock_in_again: boolean;
  /** The day's current hours market (addition 0009zo); absent before 230 has run */
  hours_market_code?: string | null;
};

function toTeamNowPerson(r: TeamNowDbRow): TeamNowPerson {
  const own: Workday | null =
    r.workday_id && r.day_status && r.started_at && r.session_started_at
      ? toWorkday({
          business_date: r.business_date,
          status: r.day_status,
          started_at: r.started_at,
          ended_at: r.ended_at,
          status_key: r.status_key,
          status_name: r.status_name,
          status_since: r.status_since,
          closed_seconds: Number(r.closed_seconds),
          running_since: r.running_since,
          day_ends_at: r.day_ends_at,
          sessions: Number(r.sessions),
          session_started_at: r.session_started_at,
          clock_in_again: r.clock_in_again,
          can_clock_in_again: r.can_clock_in_again,
          hours_market_code: r.hours_market_code ?? null,
        })
      : null;
  // The paid inputs (addition 0009z), the board's alone; an ended day has nothing running, as for the worked time.
  // Before 200 has run the columns are absent and the clock carries none (the figure reads 0, never NaN)
  const day: Workday | null = own && r.paid_closed_seconds != null
    ? {
        ...own,
        clock: {
          ...own.clock,
          paidClosedSeconds: Number(r.paid_closed_seconds),
          paidRunningSince: own.status !== "ended" && r.paid_running_since ? r.paid_running_since.toISOString() : null,
        },
      }
    : own;
  const status =
    day && day.status === "working" && r.status_key && r.status_name
      ? {
          key: r.status_key,
          name: r.status_name,
          isActive: r.status_active === true,
          isWorking: r.is_working === true,
          isProductive: r.is_productive === true,
          isPaid: r.is_paid === true,
          isBillable: r.is_billable === true,
          workArea: r.work_area ?? null,
        }
      : null;
  return {
    userId: r.user_id,
    displayName: r.display_name,
    organisationKey: r.organisation_key,
    organisationName: r.organisation_name,
    timeZone: r.timezone,
    date: r.business_date,
    day,
    status,
  };
}


// ---- Team screen (migration 0004): cma.directory, cma.roles, cma.teams, cma.skills and the writes
// Who is listed and who may be edited is the database's answer (users.manage_agents or
// users.manage_all inside each function, CMA06); this layer only reshapes rows. The login id a
// person was added with is written once and never read back.

type DirectoryDbRow = {
  user_id: string; email: string; display_name: string; status: "active" | "inactive";
  organisation_key: string | null; organisation_name: string; timezone: string;
  role_key: string | null; role_name: string | null; role_granted_at: Date | null; is_managing: boolean;
  time_kept: boolean; teams: { key: string; name: string }[];
  skills: { dimension: SkillInfo["dimension"]; key: string; name: string; level: number | null; levelName: string | null }[];
  may_edit: boolean;
  default_hours_market_code?: string | null;
};

function toDirectoryPerson(r: DirectoryDbRow): DirectoryPerson {
  return {
    userId: r.user_id,
    email: r.email,
    displayName: r.display_name,
    isActive: r.status === "active",
    organisationKey: r.organisation_key,
    organisationName: r.organisation_name,
    timeZone: r.timezone,
    roleKey: r.role_key,
    roleName: r.role_name,
    isManaging: r.is_managing,
    timeKept: r.time_kept,
    teams: r.teams ?? [],
    skills: (r.skills ?? []).map((k) => ({ dimension: k.dimension, key: k.key, name: k.name, level: k.level, levelName: k.levelName })),
    mayEdit: r.may_edit,
    defaultHoursMarket: r.default_hours_market_code ?? null,
  };
}


// ---- Roster (migration 0005): cma.roster_week, roster_people, roster_entries, roster_coverage,
// roster_set_entry, roster_publish, roster_copy_week, roster_weeks, my_roster, roster_today,
// absence_types. Every function checks its permission inside (roster.manage, roster.view or
// monitoring.live, CMA06). Times stay local hh:mm:ss strings in the person's zone; dates are
// business dates; the date type parser keeps both as strings.

type RosterWeekDbRow = {
  week_id: string | null; team_key: string | null; team_name: string | null; week_start: string; status: "draft" | "published";
  version: number; published_at: Date | null; published_by_name: string | null; entry_count: number; changed_since_publish: boolean;
};
type RosterPersonDbRow = {
  user_id: string; display_name: string; organisation_name: string; timezone: string; team_keys: string[] | null; work_type_keys: string[] | null;
  default_hours_market_code?: string | null;
};
type RosterAssignmentDbRow = {
  assignment_id: string; user_id: string; business_date: string; code: string | null; name: string; kind: "work" | "pause" | "absence"; work_area: WorkArea | null;
  is_extra: boolean; start_time: string; end_time: string; hours_market_code: string | null; note: string | null; recorded_at: Date;
  /** addition 0010a (E9); absent before it */
  absence_key?: string | null; absence_name?: string | null;
};
type AssignmentTypeDbRow = {
  code: string; name: string; sort_order: number; status: string; kind: "work" | "pause"; status_key: string | null; status_name: string | null;
  work_area: WorkArea | null; is_extra: boolean; status_is_productive: boolean | null;
};
type RosterReportDbRow = { user_id: string; business_date: string; outcome: "done" | "skipped"; reason: RosterReportRow["reason"]; blocks: number; blocks_dropped: number };
type BlockJson = { assignmentId: string; code: string | null; absence?: string | null; start: string; end: string; hoursMarket: string | null; note: string | null };
type RosterEntryDbRow = {
  entry_id: string; user_id: string; business_date: string; kind: "shift" | "absence"; start_time: string | null; end_time: string | null;
  absence_key: string | null; absence_name: string | null; note: string | null; recorded_at: Date; recorded_by_name: string;
};
type CoverageDbRow = { business_date: string; skill_key: string; skill_name: string; planned_people: number; people_names: string[] | null; target: number | null };

function toRosterHeader(r: RosterWeekDbRow): RosterWeekHeader {
  return {
    weekId: r.week_id, teamKey: r.team_key, teamName: r.team_name, weekStart: r.week_start, status: r.status, version: r.version,
    publishedAt: r.published_at ? r.published_at.toISOString() : null, publishedByName: r.published_by_name,
    entryCount: r.entry_count, changedSincePublish: r.changed_since_publish,
  };
}

function toRosterEntry(r: RosterEntryDbRow): RosterEntry {
  return {
    entryId: r.entry_id, userId: r.user_id, date: r.business_date, kind: r.kind, start: r.start_time, end: r.end_time,
    absenceKey: r.absence_key, absenceName: r.absence_name, note: r.note, recordedAt: r.recorded_at.toISOString(), recordedByName: r.recorded_by_name,
  };
}

function toAssignmentType(t: AssignmentTypeDbRow): AssignmentType {
  return {
    code: t.code, name: t.name, sortOrder: t.sort_order, isActive: t.status === "active", kind: t.kind, statusKey: t.status_key,
    statusName: t.status_name, workArea: t.work_area, isExtra: t.is_extra, statusIsProductive: t.status_is_productive,
  };
}

function toReport(r: RosterReportDbRow): RosterReportRow {
  return { userId: r.user_id, date: r.business_date, outcome: r.outcome, reason: r.reason, blocks: r.blocks, blocksDropped: r.blocks_dropped };
}

/** E5's refusal (addition 0010a): CMA04 with detail empty_shifts=[{userId, date}, …] from cma.roster_publish; null for any other error */
function emptyShiftsOf(e: unknown): { userId: string; date: string }[] | null {
  const m = e instanceof CmaDbError && e.sqlState === "CMA04" ? /^empty_shifts=(\[.*\])$/s.exec(e.pgDetail ?? "") : null;
  if (!m) return null;
  return (JSON.parse(m[1]!) as { userId: string; date: string }[]).map((x) => ({ userId: x.userId, date: x.date }));
}

const toBlock = (b: BlockJson): AssignmentBlock => ({
  assignmentId: b.assignmentId, code: b.code ?? null, absence: b.absence ?? null, start: b.start, end: b.end, hoursMarket: b.hoursMarket ?? null, note: b.note ?? null,
});

/**
 * The planner's settings and catalogs in one statement (addition 0009zx): the four roster settings, the planner zone, the
 * assignment types and the hours markets, so the week's page gains one statement, not a transaction
 */
async function readPlannerContext(q: Querier): Promise<RosterPlannerContext> {
  const r = await q.query<{ settings: Record<string, string> | null; zone: string; types: AssignmentTypeDbRow[] | null; markets: HoursMarketDbRow[] | null }>(
    `select (select jsonb_object_agg(s.key, s.value) from cma.tenant_settings() s
             where s.key in ('roster.slot_minutes', 'roster.lunch_after_minutes', 'roster.lunch_type_code')) as settings,
            cma.roster_planner_zone() as zone,
            (select jsonb_agg(to_jsonb(t)) from cma.assignment_types() t) as types,
            (select jsonb_agg(to_jsonb(m)) from cma.hours_markets() m) as markets`);
  const x = one(r.rows, "planner context");
  const st = x.settings ?? {};
  return {
    slotMinutes: Number(st["roster.slot_minutes"] ?? 15) || 15,
    lunchAfterMinutes: Number(st["roster.lunch_after_minutes"] ?? 360) || 360,
    lunchTypeCode: st["roster.lunch_type_code"] ?? "",
    plannerZone: x.zone,
    types: (x.types ?? []).map(toAssignmentType),
    hoursMarkets: (x.markets ?? []).map((m) => ({ code: m.code, name: m.name, isActive: m.status === "active" })),
  };
}

async function readRosterHeader(q: Querier, weekStart: DateKey, teamKey: string | null): Promise<RosterWeekHeader> {
  const r = await q.query<RosterWeekDbRow>(`select * from cma.roster_week($1::date, $2)`, [weekStart, teamKey]);
  return toRosterHeader(one(r.rows, "roster_week"));
}

// ---- Messaging (migration 0008): cma.my_messages, my_unread_count, mark_messages_read, acknowledge_message,
// send_message, message_stats. Own deliveries only: every function takes the acting user from the
// transaction, never an id; the permission checks (messages.send, CMA06) are inside the functions.

type MessageDbRow = {
  message_id: string; kind: MyMessage["kind"]; urgency: MyMessage["urgency"]; title: string; body: string;
  ref_system: string | null; ref_type: string | null; ref_id: string | null; ref_url: string | null;
  created_at: Date; expires_at: Date | null; delivered_at: Date | null; read_at: Date | null; acknowledged_at: Date | null;
};

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

function toMessage(r: MessageDbRow): MyMessage {
  return {
    id: r.message_id, kind: r.kind, urgency: r.urgency, title: r.title, body: r.body,
    ref: r.ref_system && r.ref_type && r.ref_id ? { system: r.ref_system, type: r.ref_type, id: r.ref_id, url: r.ref_url } : null,
    createdAt: r.created_at.toISOString(), expiresAt: iso(r.expires_at),
    deliveredAt: iso(r.delivered_at), readAt: iso(r.read_at), acknowledgedAt: iso(r.acknowledged_at),
  };
}

type StatDbRow = {
  message_id: string; kind: MyMessage["kind"]; urgency: MyMessage["urgency"]; title: string;
  ref_system: string | null; ref_type: string | null; ref_id: string | null; rule_id: string | null; sender_user_id: string | null;
  created_at: Date; recipients: number; delivered: number; read: number; acknowledged: number; median_seconds_to_read: number | null;
  withdrawn_at: Date | null;
};

function toStat(r: StatDbRow): MessageStat {
  return {
    id: r.message_id, kind: r.kind, urgency: r.urgency, title: r.title,
    ref: r.ref_system && r.ref_type && r.ref_id ? { system: r.ref_system, type: r.ref_type, id: r.ref_id } : null,
    byRule: r.rule_id !== null, createdAt: r.created_at.toISOString(),
    recipients: Number(r.recipients), delivered: Number(r.delivered), read: Number(r.read), acknowledged: Number(r.acknowledged),
    medianSecondsToRead: r.median_seconds_to_read === null ? null : Number(r.median_seconds_to_read),
    withdrawnAt: r.withdrawn_at ? r.withdrawn_at.toISOString() : null,
  };
}

// ---- Sources, markets, alert rules and linked accounts (addition 0008e): cma.sources, connection_config,
// connection_catalogs, markets_all, business_hours_all, business_holidays_all, message_rules,
// linked_account_systems, linked_accounts. Every write is an existing function of 0006 to 0008a; the
// values a write must pass back unchanged (secret names, routed and work type, kept fields) are read in
// the same transaction, never taken from the screen.

type SourceDbRow = {
  connection_id: string; key: string; adapter: string; name: string; external_account_id: string; kind: SourceKind | null;
  held_kinds: SourceKind[]; status: string; signing_secret_name: string | null; token_secret_name: string | null; settings: SourceSettings | null;
  events_24h: number; events_waiting: number; events_needs_review: number; last_event_at: Date | null;
  pipelines: number; forms: number; call_outcomes: number; fields: number; lines: number; tags: number; store_handle: string | null;
  last_read_at: Date | null; last_read_job: string | null; reads_24h: number; reads_failed_24h: number; last_read_error: string | null;
};

function toSource(r: SourceDbRow): SourceConnection {
  return {
    id: r.connection_id, key: r.key, adapter: r.adapter, name: r.name, accountId: r.external_account_id, kind: r.kind,
    heldKinds: r.held_kinds ?? [], isActive: r.status === "active", signingSecretName: r.signing_secret_name, tokenSecretName: r.token_secret_name,
    settings: r.settings ?? {}, events24h: r.events_24h, eventsWaiting: r.events_waiting, eventsParked: r.events_needs_review,
    lastEventAt: r.last_event_at ? r.last_event_at.toISOString() : null, pipelines: r.pipelines, forms: r.forms, callOutcomes: r.call_outcomes,
    fields: r.fields, lines: r.lines, tags: r.tags, storeHandle: r.store_handle,
    lastReadAt: r.last_read_at ? r.last_read_at.toISOString() : null, lastReadJob: r.last_read_job, reads24h: r.reads_24h,
    readsFailed24h: r.reads_failed_24h, lastReadError: r.last_read_error,
  };
}

// ---- First orders (addition 0008u): the rows of cma.first_orders_report, first_orders_amounts, first_orders_list
// and first_orders_per_person; the page reads the first three in one (cma.first_orders_page, 0008x); numeric columns arrive as text
type FirstOrderDbRow = {
  period: string; dimension: string; group_key: string | null; first_orders: number; call_center: number; self_service: number; repeats: number;
  renewals: number; not_first: number; no_contact: number; with_touch: number; days_median: string | null;
};
function toFirstOrderFigures(r: FirstOrderDbRow | undefined): FirstOrderFigures {
  return {
    firstOrders: r?.first_orders ?? 0, callCenter: r?.call_center ?? 0, selfService: r?.self_service ?? 0, repeats: r?.repeats ?? 0,
    renewals: r?.renewals ?? 0, notFirst: r?.not_first ?? 0, noContact: r?.no_contact ?? 0, withTouch: r?.with_touch ?? 0, daysMedian: numOrNull(r?.days_median),
  };
}

function firstOrderRowsOf(rows: FirstOrderDbRow[], dimension: string): FirstOrderRow[] {
  return rows.filter((r) => r.period === "current" && r.dimension === dimension && r.group_key !== null)
    .map((r) => ({ groupKey: r.group_key!, ...toFirstOrderFigures(r) }));
}

/** The tenant's attribution settings; the catalog holds all five with their defaults (0008u), so a missing row is a database fault */
async function attributionSettings(q: Querier): Promise<AttributionSettings> {
  const r = await q.query<{ key: string; value: string }>(`select key, value from cma.tenant_settings() where key like 'attribution.%'`);
  const of = (k: string) => {
    const v = r.rows.find((x) => x.key === k)?.value;
    if (v === undefined) throw new Error(`tenant setting ${k} is missing from the catalog`);
    return v;
  };
  const list = (v: string) => (v === "" ? [] : (v.split(",") as FirstOrderEvidence[]));
  return {
    windowDays: Number(of("attribution.window_days")), levelOrder: list(of("attribution.level_order")), assistedLevels: list(of("attribution.assisted_levels")),
    knownContactMinutes: Number(of("attribution.known_contact_minutes")), orderMatchMinutes: Number(of("attribution.order_match_minutes")),
  };
}

/** One row of cma.callbacks_kept_report or its per-person read, as the database answers it */
interface CallbackKeptDbRow {
  period?: string; dimension?: string; week_start?: string | null; row_kind?: string; user_id?: string | null; display_name?: string | null;
  unlinked_owners?: number | null; callbacks: number; kept: number; not_kept: number; pending: number; no_contact: number; no_due?: number;
}

function toCallbackCounts(r: CallbackKeptDbRow | undefined): CallbackCounts {
  return { callbacks: r?.callbacks ?? 0, kept: r?.kept ?? 0, notKept: r?.not_kept ?? 0, pending: r?.pending ?? 0, noContact: r?.no_contact ?? 0, noDue: r?.no_due ?? 0 };
}

/**
 * Callbacks kept (addition 0008w) as columns of one select, so a page reads them in a statement it already makes
 * (23 October 2026, the round-trips budget): the report's rows in the function's order, whether a callback type
 * counts, and tasks.callback_window_minutes as an array (empty when the catalog lacks it). from and to are the
 * statement's placeholders; each function checks its permission and the 92 days (CMA06, CMA04). json_agg keeps
 * every value as the row read gave it: integers as numbers, week_start as its YYYY-MM-DD text.
 */
const callbacksKeptColumns = (from: string, to: string) =>
  `(select coalesce(json_agg(r order by r.ordinality), '[]'::json)
      from cma.callbacks_kept_report(${from}::date, ${to}::date) with ordinality r) as callback_rows,
   cma.callbacks_kept_connected() as callbacks_connected,
   array(select s.value from cma.tenant_settings() s where s.key = 'tasks.callback_window_minutes') as callback_window`;
type CallbacksKeptDb = { callback_rows: CallbackKeptDbRow[]; callbacks_connected: boolean; callback_window: (string | null)[] };

function toCallbacksKept(range: HoursRange, x: CallbacksKeptDb): CallbacksKept {
  if (x.callback_window.length === 0) throw new Error("tenant setting tasks.callback_window_minutes is missing from the catalog");
  const current = x.callback_rows.filter((r) => r.period === "current");
  return {
    ...range, connected: x.callbacks_connected ?? false,
    weeks: current.filter((r) => r.dimension === "week" && r.week_start).map((r) => ({ weekStart: r.week_start as string, ...toCallbackCounts(r) })),
    total: toCallbackCounts(current.find((r) => r.dimension === "total")),
    previous: toCallbackCounts(x.callback_rows.find((r) => r.period === "previous" && r.dimension === "total")),
    windowMinutes: Number(x.callback_window[0]),
  };
}

/** Callbacks kept per person (cma.callbacks_kept_per_owner, performance.team) as one column, in the function's order */
const callbackOwnersColumn = (from: string, to: string) =>
  `(select coalesce(json_agg(o order by o.ordinality), '[]'::json)
      from cma.callbacks_kept_per_owner(${from}::date, ${to}::date) with ordinality o) as callback_owners`;

function toCallbackOwner(x: CallbackKeptDbRow): CallbackOwner {
  return {
    kind: x.row_kind === "person" ? "person" : x.row_kind === "not_linked" ? "notLinked" : "total",
    userId: x.user_id ?? null, name: x.display_name ?? null, unlinkedOwners: x.unlinked_owners ?? null,
    callbacks: x.callbacks, kept: x.kept, notKept: x.not_kept, pending: x.pending, noContact: x.no_contact,
  };
}

/** The callbacks kept of a span in one statement */
async function readCallbacksKept(q: Querier, range: HoursRange): Promise<CallbacksKept> {
  const r = await q.query<CallbacksKeptDb>(`select ${callbacksKeptColumns("$1", "$2")}`, [range.from, range.to]);
  return toCallbacksKept(range, one(r.rows, "callbacks_kept"));
}

/** The tenant's active markets for the filter, then unknown */
async function marketCodes(q: Querier): Promise<string[]> {
  const r = await q.query<{ code: string }>(`select code from cma.market where status = 'active' order by sort_order, code`);
  return [...r.rows.map((x) => x.code), "unknown"];
}

type FirstOrderListDbRow = {
  connection_id: string; deal_source_id: string; market: string; created_at: Date; level: FirstOrderListRow["level"]; attribution: FirstOrderListRow["attribution"];
  lead_deal: boolean; conversation: boolean; email: boolean; phone_match: boolean; attempt: boolean; known_contact: boolean; phone_hashed: boolean;
  has_order: boolean; currency: string | null; amount: string | null; days_from_first_touch: string | null; record_url: string | null; total_rows: number;
};

/** One row of cma.first_orders_page: part 'report', 'amounts' or 'list'; the columns a part does not use are null */
type FirstOrderPageDbRow = FirstOrderDbRow & FirstOrderListDbRow & {
  part: string; orders: number; call_center_amount: string; self_service_amount: string;
};

function toFirstOrderListRow(x: FirstOrderListDbRow): FirstOrderListRow {
  return {
    connectionId: x.connection_id, dealSourceId: x.deal_source_id, market: x.market, createdAt: x.created_at.toISOString(), level: x.level, attribution: x.attribution,
    evidence: { lead_deal: x.lead_deal, conversation: x.conversation, email: x.email, phone_match: x.phone_match, attempt: x.attempt, known_contact: x.known_contact },
    phoneHashed: x.phone_hashed, hasOrder: x.has_order, currency: x.currency, amount: numOrNull(x.amount), daysFromFirstTouch: numOrNull(x.days_from_first_touch),
    recordUrl: x.record_url,
  };
}

type OrderPersonDbRow = {
  row_kind: string; user_id: string | null; display_name: string | null; unlinked_owners: number | null; orders: number; lead_deal: number;
  conversation: number; email: number; phone_match: number; other_levels: number; days_median: string | null;
};

function toOrderPerson(r: OrderPersonDbRow): OrderPerson {
  return {
    kind: r.row_kind === "not_linked" ? "notLinked" : r.row_kind === "total" ? "total" : "person", userId: r.user_id, name: r.display_name,
    unlinkedOwners: r.unlinked_owners, orders: r.orders, leadDeal: r.lead_deal, conversation: r.conversation, email: r.email, phoneMatch: r.phone_match,
    otherLevels: r.other_levels, daysMedian: numOrNull(r.days_median),
  };
}

async function readSource(q: Querier, id: string): Promise<SourceConnection> {
  const r = await q.query<SourceDbRow>(`select * from cma.sources() where connection_id = $1::uuid`, [id]);
  const row = r.rows[0];
  if (!row) throw new CmaDbError("CMA02", "no such connection in the current tenant");
  return toSource(row);
}

type ConfigJson = {
  fields: { entity: string; field: string; refSystem: string | null; slot: number; property: string;
    // addition 0008zb (a database before it has none of them)
    sourceType?: string | null; checkedAt?: string | null; state?: ReasonState }[];
  reasons?: { recordType: "deal" | "ticket"; value: string; label: string; order: number; isDataQuality: boolean; status: string }[];
  // additions 0008m and 0008t (a database before 0008t has no inboxAccounts)
  inboxes?: { inboxId: string; name: string; isCounted: boolean; market: string | null; status: string }[];
  inboxChannels?: { channelId: string; name: string; kind: string; isCounted: boolean; status: string }[];
  inboxAccounts?: { accountId: string; name: string; label: string | null; inboxId: string | null; channelId: string | null; isCounted: boolean;
    market: string | null; status: string }[];
  pipelines: { recordType: string; pipelineId: string; label: string; isCounted: boolean; isRouted: boolean; isLead: boolean; workType: string | null; status: string;
    // addition 0008u (a database before it has neither)
    isOrder?: boolean;
    stages?: { stageId: string; label: string; order: number; isClosed: boolean; outcome: "won" | "lost" | null; outcomeSource: "source" | "person" | null; status: string;
      // addition 0008za
      readTimes?: boolean; readTimesSet?: boolean }[] }[];
  store: { handle: string; name: string; market: string; currency: string; timeZone: string } | null;
  writeback: { field: string; slot: number; property: string; mode: string; enabled: boolean }[];
};

type CatalogsJson = {
  forms: {
    formId: string; name: string; isCounted: boolean; leadSource: string | null; market: string | null; keptFields: string[]; status: string;
    // addition 0008p
    isPolled: boolean; category: string | null; marketField: string | null; leadCondition: { field: string; values: string[] } | null;
    fields: SourceFormField[];
  }[];
  callOutcomes: { outcomeRef: string; label: string; isConnected: boolean; status: string }[];
  lines: { lineRef: string; name: string; digits: string | null; market: string | null; isCounted: boolean; status: string }[];
  tags: { tagRef: string; name: string; isCounted: boolean; meaning: TagMeaning | null; status: string }[];
  sampleIds: Record<string, string>;
  // addition 0008ze: a reviews connection's channels
  reviewChannels?: { channelId: string; name: string; locale: string | null; market: string | null; isCounted: boolean; firstSeenAt: string;
    deletedAt: string | null; reviews: number; lastSubmittedAt: string | null }[];
};

/** cma.reviews_page's answer (addition 0008ze): figures as the database names them */
type ReviewFiguresDb = { reviews: number; average_rating: number | null; negative: number; linked_order: number; linked_contact: number; unlinked: number };
/** cma.pledge_page's answer (addition 0009j) */
type PledgePageDb = {
  files: { valuation_date: string; taken_at: string; loans: number; devices: number }[];
  today: { valuation_date: string; loans: { number: number; lender_label: string; devices: number; in_storage: number; acquisition_value: string;
    current_value: string; receipts: string }[] };
  checks: Record<string, number>;
  unmapped_languages: { label: string; devices: number }[];
  quarter: { start: string; taken: boolean; due: boolean };
  file_name_prefix: string;
  is_set_up: boolean;
};
/** A row of cma.pledge_file: numeric as text, dates as YYYY-MM-DD (the pool's parsers) */
type PledgeFileDbRow = {
  valuation_date: string; taken_at: Date | string | null; loan_number: number; lender_label: string; area_label: string; name_suffix: string; layout: number;
  serial: string | null; type_label: string | null; market: string | null; language: string | null; customer_id: string | null; start_date: string | null;
  first_shipped_on: string | null; months_depreciating: number; depreciation_per_month: string | null; acquisition_value: string | null;
  receipts: string | null; current_value: string | null; file_name_prefix: string;
};
type MaintenancePageDb = {
  current_month: string; bundle_window_days: number; is_set_up: boolean; buckets: string[]; component_kinds: { key: string; name: string }[];
  cells: { bucket: string; market: string; model: string; components: Record<string, number>; component_items: number; end_of_life: number; exchanges: number }[];
  unknown: { market: string; model: string; components: Record<string, number>; items: number }[]; unknown_items: number; devices: number;
  filter_markets: string[]; filter_models: { key: string; name: string | null }[];
  // addition 0009zm
  maintenance_paused_devices: number; debt_statuses: { key: string; name: string; pauses_maintenance: boolean }[];
};
type MaintenanceRowDb = {
  bucket: string; device_id: string; connection_id: string; source_id: string; serial: string | null; model_key: string; model_name: string | null;
  market: string; device_status_key: string | null; device_status_name: string | null; components: string[]; due_on: Date | string | null;
  bases: string[]; action_on: Date | string | null; exchange_on: Date | string | null; customer_ref: string | null; subscription_ref: string | null;
  crm_connection_id: string | null; crm_contact_source_id: string | null; total_rows: string | number; contact_url: string | null;
  debt_status_key: string | null; maintenance_paused: boolean;
};
/** A date column as YYYY-MM-DD (pg returns a date as a local Date, so it is read back in local time) */
function dateKeyOf(v: Date | string | null): string | null {
  if (v === null) return null;
  if (typeof v === "string") return v.slice(0, 10);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
}
function toMaintenanceRow(x: MaintenanceRowDb): MaintenanceRow {
  return {
    bucket: x.bucket, deviceId: x.device_id, sourceId: x.source_id, serial: x.serial, model: x.model_key, modelName: x.model_name, market: x.market,
    deviceStatus: x.device_status_key, deviceStatusName: x.device_status_name, components: x.components, dueOn: dateKeyOf(x.due_on),
    bases: x.bases as MaintenanceBasis[], actionOn: dateKeyOf(x.action_on), exchangeOn: dateKeyOf(x.exchange_on), customerRef: x.customer_ref,
    subscriptionRef: x.subscription_ref, crmContactId: x.crm_contact_source_id, contactUrl: x.contact_url,
    debtStatus: x.debt_status_key, maintenancePaused: x.maintenance_paused,
  };
}
type ReviewsPageDb = {
  /** The period shown, and whether it is All (addition 0008zw); absent before 0008zw */
  from?: string; to?: string; all?: boolean;
  figures: ReviewFiguresDb; previous: ReviewFiguresDb; previous_from: string | null; previous_to: string | null; previous_partial: boolean;
  distribution: { stars: number; reviews: number; previous: number }[];
  groups: (ReviewFiguresDb & { key: string })[];
  markets: { market: string; name: string | null; current: ReviewFiguresDb; previous: ReviewFiguresDb }[];
  channels: { channel: string; name: string; market: string; current: ReviewFiguresDb; previous: ReviewFiguresDb }[];
  link_levels: { level: ReviewLinkLevel; reviews: number; previous: number }[];
  invite_events: { event_type: string | null; reviews: number; previous: number }[];
  market_states: { market: string; name: string; state: ReviewMarketState; channels: number; reviews: number }[];
  history_start: string | null; negative_max_rating: number; is_set_up: boolean; filter_markets: string[];
};

/** cma.courtesy_page's JSON (addition 0009a): snake_case as the database answers it; every figure null while not set up */
type CourtesyCompletedDb = { orders: number; positive: number; neutral: number; negative: number };
type CourtesyCountsDb = { orders: number; due: number; completed: number; unreachable: number; no_contact: number };
type CourtesyPageDb = {
  from: string; to: string; rows: number; set_up: boolean; has_store: boolean; start_date: string | null;
  settings: { due_days: number; alert_attempts: number; ages: number[]; order_kinds: string[]; completed_tags: string[] };
  now: { orders: number; due_open: number; not_due: number; due_no_attempt: number; attempted: number; unreachable: number; completed: number; no_contact: number } | null;
  completed: CourtesyCompletedDb | null; previous: CourtesyCompletedDb | null; previous_from: string | null; previous_to: string | null; previous_partial: boolean;
  markets: (CourtesyCountsDb & { market: string; name: string | null; completed_in_period: number })[];
  markets_total: (CourtesyCountsDb & { completed_in_period: number }) | null;
  groups: (CourtesyCountsDb & { key: string; markets: (CourtesyCountsDb & { market: string })[] })[];
  cohorts: { key: string; label: string; start: string; end: string; partial: boolean; orders: number; ages: { age: number; mature: boolean; completed: number | null }[] }[];
  per_person: (CourtesyCompletedDb & { user_id: string | null; name: string | null })[] | null;
  list: { total: number; rows: { order_id: string; order_name: string; store: string; store_name: string | null; market: string; segment: string; created_at: string;
    business_date: string; due_date: string; days_past_due: number | null; attempts: number | null; last_attempt_at: string | null; state: CourtesyState | null;
    outcome: CourtesyOutcome | null; completed_at: string | null; record_url: string | null }[] };
  filter_markets: string[]; filter_segments: string[];
};
const toCourtesyCompleted = (c: CourtesyCompletedDb): CourtesyCompleted => ({ orders: c.orders, positive: c.positive, neutral: c.neutral, negative: c.negative });
const toCourtesyCounts = (c: CourtesyCountsDb): CourtesyCounts => ({ orders: c.orders, due: c.due, completed: c.completed, unreachable: c.unreachable, noContact: c.no_contact });

function toReviewFigures(f: ReviewFiguresDb): ReviewFigures {
  return { reviews: f.reviews, averageRating: f.average_rating === null ? null : Number(f.average_rating), negative: f.negative, linkedOrder: f.linked_order,
    linkedContact: f.linked_contact, unlinked: f.unlinked };
}

async function readConfig(q: Querier, id: string): Promise<ConfigJson> {
  const r = await q.query<{ c: ConfigJson }>(`select cma.connection_config($1::uuid) as c`, [id]);
  return one(r.rows, "connection_config").c;
}

async function readCatalogs(q: Querier, id: string): Promise<CatalogsJson> {
  const r = await q.query<{ c: CatalogsJson }>(`select cma.connection_catalogs($1::uuid) as c`, [id]);
  return one(r.rows, "connection_catalogs").c;
}

function toPipeline(p: ConfigJson["pipelines"][number], slaMinutes: number | null = null): SourcePipeline {
  return {
    recordType: p.recordType, pipelineId: p.pipelineId, label: p.label, isCounted: p.isCounted, isRouted: p.isRouted, isLead: p.isLead, workType: p.workType,
    isActive: p.status === "active", slaMinutes, isOrder: p.isOrder ?? false,
    stages: (p.stages ?? []).map((x) => ({ stageId: x.stageId, label: x.label, isClosed: x.isClosed, outcome: x.outcome, outcomeSource: x.outcomeSource, isActive: x.status === "active",
      readTimes: x.readTimes ?? false, readTimesSet: x.readTimesSet ?? false })),
  };
}

/** cma.connection_task_catalogs (addition 0008n): the task statuses and types a CRM connection has seen, with the configuration in force */
type TaskCatalogsJson = {
  statuses: { statusRef: string; label: string; isDone: boolean; seenTasks: number; lastSeenAt: string | null }[];
  types: { typeRef: string; label: string; isCallback: boolean; isCounted: boolean; seenTasks: number; openTasks: number; lastSeenAt: string | null }[];
  sampleTaskId: string | null;
};

// ---- Follow-up (addition 0008o): the rows of cma.open_leads, open_tickets and open_tasks, each joined with the
// owner's name (app_user, the same tenant) and the record link; the JSON of cma.my_follow_up has the same keys
// as text. Dates arrive as Date from a query and as text from JSON.
const isoAny = (v: Date | string | null | undefined): string | null => (v === null || v === undefined ? null : new Date(v).toISOString());

type OpenLeadDb = {
  deal_id: string; connection_id: string; deal_source_id: string; pipeline_id: string; pipeline_label: string; owner_user_id: string | null; owner_ref: string | null;
  market: string; created_at: Date | string; waiting_business_seconds: number | null; age_business_days: number | null; bucket_from: number | null; bucket_to: number | null;
  past_target: boolean | null; last_call_at: Date | string | null; last_call_days: number | null; owner_name?: string | null; record_url: string | null;
};
type OpenTicketDb = {
  ticket_id: string; connection_id: string; ticket_source_id: string; pipeline_id: string; pipeline_label: string; stage_id: string | null; stage_label: string | null;
  owner_user_id: string | null; owner_ref: string | null; market: string; created_at: Date | string; open_business_seconds: number | null; sla_minutes: number;
  sla_state: SlaState; minutes_to_breach: number | null; owner_name?: string | null; record_url: string | null;
};
type OpenTaskDb = {
  task_id: string; connection_id: string; task_source_id: string; type_ref: string; type_label: string; is_callback: boolean; priority_ref: string | null;
  status_ref: string; status_label: string; owner_user_id: string | null; owner_ref: string | null; market: string | null; due_at: Date | string | null;
  due_state: DueState; record_type: "deal" | "ticket" | null; record_source_id: string | null; created_at: Date | string; owner_name?: string | null; record_url: string | null;
};

function toOpenLead(r: OpenLeadDb, ownerName: string | null = r.owner_name ?? null): OpenLead {
  return {
    dealId: r.deal_id, connectionId: r.connection_id, dealSourceId: r.deal_source_id, pipelineId: r.pipeline_id, pipelineLabel: r.pipeline_label,
    ownerUserId: r.owner_user_id, ownerName: r.owner_user_id === null ? null : ownerName, ownerRef: r.owner_ref, market: r.market, createdAt: isoAny(r.created_at)!,
    waitingBusinessSeconds: r.waiting_business_seconds, ageBusinessDays: r.age_business_days, bucketFrom: r.bucket_from, bucketTo: r.bucket_to,
    pastTarget: r.past_target, lastCallAt: isoAny(r.last_call_at), lastCallDays: r.last_call_days, recordUrl: r.record_url,
  };
}

function toOpenTicket(r: OpenTicketDb, ownerName: string | null = r.owner_name ?? null): OpenTicket {
  return {
    ticketId: r.ticket_id, connectionId: r.connection_id, ticketSourceId: r.ticket_source_id, pipelineId: r.pipeline_id, pipelineLabel: r.pipeline_label,
    stageId: r.stage_id, stageLabel: r.stage_label, ownerUserId: r.owner_user_id, ownerName: r.owner_user_id === null ? null : ownerName, ownerRef: r.owner_ref,
    market: r.market, createdAt: isoAny(r.created_at)!, openBusinessSeconds: r.open_business_seconds, slaMinutes: r.sla_minutes, slaState: r.sla_state,
    minutesToBreach: r.minutes_to_breach, recordUrl: r.record_url,
  };
}

function toOpenTask(r: OpenTaskDb, ownerName: string | null = r.owner_name ?? null): OpenTask {
  return {
    taskId: r.task_id, connectionId: r.connection_id, taskSourceId: r.task_source_id, typeRef: r.type_ref, typeLabel: r.type_label, isCallback: r.is_callback,
    priorityRef: r.priority_ref, statusRef: r.status_ref, statusLabel: r.status_label, ownerUserId: r.owner_user_id,
    ownerName: r.owner_user_id === null ? null : ownerName, ownerRef: r.owner_ref, market: r.market, dueAt: isoAny(r.due_at), dueState: r.due_state,
    recordType: r.record_type, recordSourceId: r.record_source_id, createdAt: isoAny(r.created_at)!, recordUrl: r.record_url,
  };
}

type SummaryDb = {
  leads_open_not_called: number; leads_past_target: number; tickets_at_risk: number; tickets_breached: number;
  tickets_without_owner: number; tasks_overdue: number; tasks_due_today: number; tasks_unmapped_owner: number;
};
function toSummary(x: SummaryDb): FollowUpSummary {
  return {
    leadsOpenNotCalled: x.leads_open_not_called, leadsPastTarget: x.leads_past_target, ticketsAtRisk: x.tickets_at_risk, ticketsBreached: x.tickets_breached,
    ticketsWithoutOwner: x.tickets_without_owner, tasksOverdue: x.tasks_overdue, tasksDueToday: x.tasks_due_today, tasksUnmappedOwner: x.tasks_unmapped_owner,
  };
}
type OwnerDb = {
  owner_user_id: string | null; display_name: string | null; open_leads: number; leads_past_target: number; open_tickets: number;
  tickets_at_risk_or_breached: number; tasks_overdue: number; tasks_due_today: number;
};
function toOwner(x: OwnerDb): FollowUpOwner {
  return {
    ownerUserId: x.owner_user_id, displayName: x.display_name, openLeads: x.open_leads, leadsPastTarget: x.leads_past_target, openTickets: x.open_tickets,
    ticketsAtRiskOrBreached: x.tickets_at_risk_or_breached, tasksOverdue: x.tasks_overdue, tasksDueToday: x.tasks_due_today,
  };
}
// ---- Attempts per deal (addition 0008y; for sales since 0008z): cma.attempts_per_deal_page and attempts_per_person_page answer one
// JSON object each, snake_case keys, numbers as numbers (the averages and medians as JSON numbers), times as ISO text
type AttemptFiguresDb = {
  deals: number; attempted: number; attempts: number; avg_attempts: number | null; median_attempts: number | null; conversation_deals: number;
  first_conversation: number; conversation_attempts: number; speed_deals: number; median_speed_seconds: number | null; noon_known: number;
  called_before_noon: number; open_deals: number; open_never_attempted: number; won: number; lost: number; ordered: number; unknown: number;
  talk_seconds_total: number; talk_seconds_conversation: number; attempts_without_outcome: number; logged_without_aircall: number;
};
type AttemptListDb = {
  deal_id: string; connection_id: string; deal_source_id: string; record_url: string | null; pipeline_label: string | null; stage_label: string | null;
  market: string; created_at: string; closed_at: string | null; ordered_at: string | null; window_end_reason: AttemptListRow["windowEndReason"];
  outcome: AttemptListRow["outcome"]; attempts: number; conversation_attempts: number; first_conversation_attempt: number | null; talk_seconds_total: number;
  talk_seconds_conversation: number; first_attempt_at: string | null; speed_to_lead_seconds: number | null; called_before_next_noon: boolean | null;
  last_attempt_at: string | null; business_days_since_last: number | null; since_last_bucket: string | null; logged_without_aircall: number;
};
type AttemptsCommonDb = {
  markets: string[]; pipelines: { key: string; label: string }[]; history_start: string | null;
  settings: {
    max_bucket: number; since_last_buckets: string; pre_window_minutes: number; list_rows: number; source: AttemptSettings["source"];
    conversation_min_talk_seconds: number; speed_buckets: string;
  };
};
type AttemptOutcomeDb = {
  outcome: "won" | "lost"; deals: number; avg_attempts: number | null; median_attempts: number | null; speed_deals: number;
  median_speed_seconds: number | null; noon_known: number; called_before_noon: number; conversation_deals: number; avg_talk_conversation_seconds: number | null;
};
type AttemptsPageDb = AttemptsCommonDb & {
  current: AttemptFiguresDb; previous: AttemptFiguresDb;
  buckets: { bucket: number; label: string; deals: number; first_conversation: number; won: number; lost: number }[];
  outcomes: { rows: AttemptOutcomeDb[]; not_decided: number; open: number; ordered: number; unknown: number };
  speed_buckets: { buckets: { from: number; to: number | null; label: string; won: number; lost: number }[]; none: { won: number; lost: number }; no_hours: number };
  groups: (AttemptFiguresDb & { key: string; label: string | null })[];
  since_last: { buckets: { from: number; to: number | null; label: string; deals: number }[]; no_hours: number };
  list: { total: number; rows: AttemptListDb[] };
};
type AttemptsPersonDb = AttemptsCommonDb & {
  rows: (AttemptFiguresDb & { user_id: string; display_name: string | null })[];
  not_linked: (AttemptFiguresDb & { unlinked_owners: number }) | null;
  total: AttemptFiguresDb;
};
type DealAttemptDb = {
  n: number; started_at: Date; connected: boolean; talk_seconds: number | null; conversation: boolean;
  outcome_label: string | null; agent_name: string | null;
};
/** An instant as ISO text in UTC, from the JSON's timestamptz text */
const isoOf = (v: string | null): string | null => (v === null ? null : new Date(v).toISOString());
function toAttemptFigures(x: AttemptFiguresDb): AttemptFigures {
  return {
    deals: x.deals, attempted: x.attempted, attempts: x.attempts, avgAttempts: numOrNull(x.avg_attempts), medianAttempts: numOrNull(x.median_attempts),
    conversationDeals: x.conversation_deals, firstConversation: x.first_conversation, conversationAttempts: x.conversation_attempts, speedDeals: x.speed_deals,
    medianSpeedSeconds: numOrNull(x.median_speed_seconds), noonKnown: x.noon_known, calledBeforeNoon: x.called_before_noon,
    openDeals: x.open_deals, openNeverAttempted: x.open_never_attempted, won: x.won, lost: x.lost, ordered: x.ordered, unknown: x.unknown,
    talkSecondsTotal: x.talk_seconds_total, talkSecondsConversation: x.talk_seconds_conversation, attemptsWithoutOutcome: x.attempts_without_outcome,
    loggedWithoutAircall: x.logged_without_aircall,
  };
}
function toAttemptSettings(x: AttemptsCommonDb["settings"]): AttemptSettings {
  return {
    maxBucket: x.max_bucket, sinceLastBuckets: x.since_last_buckets, preWindowMinutes: x.pre_window_minutes, listRows: x.list_rows, source: x.source,
    conversationMinTalkSeconds: x.conversation_min_talk_seconds, speedBuckets: x.speed_buckets,
  };
}
function toAttemptListRow(x: AttemptListDb): AttemptListRow {
  return {
    dealId: x.deal_id, connectionId: x.connection_id, dealSourceId: x.deal_source_id, recordUrl: x.record_url, pipelineLabel: x.pipeline_label,
    stageLabel: x.stage_label, market: x.market, createdAt: isoOf(x.created_at)!, closedAt: isoOf(x.closed_at), orderedAt: isoOf(x.ordered_at),
    windowEndReason: x.window_end_reason, outcome: x.outcome, attempts: x.attempts, conversationAttempts: x.conversation_attempts,
    firstConversationAttempt: x.first_conversation_attempt, talkSecondsTotal: x.talk_seconds_total, talkSecondsConversation: x.talk_seconds_conversation,
    firstAttemptAt: isoOf(x.first_attempt_at), speedToLeadSeconds: x.speed_to_lead_seconds, calledBeforeNextNoon: x.called_before_next_noon,
    lastAttemptAt: isoOf(x.last_attempt_at), businessDaysSinceLast: x.business_days_since_last, sinceLastBucket: x.since_last_bucket,
    loggedWithoutAircall: x.logged_without_aircall,
  };
}
function toAttemptOutcomeRow(x: AttemptOutcomeDb): AttemptOutcomeRow {
  return {
    outcome: x.outcome, deals: x.deals, avgAttempts: numOrNull(x.avg_attempts), medianAttempts: numOrNull(x.median_attempts), speedDeals: x.speed_deals,
    medianSpeedSeconds: numOrNull(x.median_speed_seconds), noonKnown: x.noon_known, calledBeforeNoon: x.called_before_noon,
    conversationDeals: x.conversation_deals, avgTalkConversationSeconds: numOrNull(x.avg_talk_conversation_seconds),
  };
}

// ---- Funnel, lost reasons and cancellations (addition 0008zb): the pages' JSON, snake_case keys, numbers as numbers
type FunnelFiguresDb = {
  created: number; won: number; lost: number; win_rate: number | null; median_days_to_won: number | null; median_days_to_lost: number | null;
};
type FunnelListsDb = { markets: string[]; pipelines: { key: string; label: string }[]; source_channels: string[] };
type FunnelStageDb = {
  pipeline: string; pipeline_label: string; stage_id: string; label: string; order: number; is_closed: boolean; outcome: "won" | "lost" | null;
  reads_times: boolean; entered: number | null; still_there: number | null; moved_on: number | null; timed: number | null; median_days: number | null;
  reached_won: number | null; won_share: number | null; entered_previous: number | null;
};
/** cma.lead_cohorts_report (addition 0008zm): one cohort or one group of it, with its ages */
type LeadCohortRowDb = {
  key: string; label: string; start: string; end: string; group: string | null; partial: boolean; created: number; not_called_yet: number;
  ordered: number; median_days_to_order: number | null; ages: CohortAge[];
};
type LeadCohortsDb = FunnelListsDb & {
  ages: number[]; lead_to_order_days: number; history_start: string | null; cohorts: LeadCohortRowDb[]; rows: LeadCohortRowDb[];
};

function toLeadCohortRow(r: LeadCohortRowDb): LeadCohortRow {
  return {
    key: r.key, label: r.label, start: r.start, end: r.end, group: r.group, partial: r.partial, created: r.created, notCalledYet: r.not_called_yet,
    ordered: r.ordered, medianDaysToOrder: r.median_days_to_order === null ? null : Number(r.median_days_to_order),
    ages: r.ages.map((a) => ({ age: a.age, mature: a.mature, attempted: a.attempted, conversation: a.conversation, ordered: a.ordered, lost: a.lost })),
  };
}

type FunnelPageDb = FunnelListsDb & {
  stages: FunnelStageDb[];
  by_pipeline: { rows: { key: string; label: string; current: FunnelFiguresDb; previous: FunnelFiguresDb }[];
    total: { current: FunnelFiguresDb; previous: FunnelFiguresDb } };
  previous_from: string; previous_to: string; previous_partial: boolean;
  history_start: { deals: string | null; stages: string | null }; timed_stages: number;
};
type LostFiguresDb = { lost: number; with_reason: number; no_reason: number; data_quality: number; real: number };
type LostReasonDb = { value: string; label: string; deals: number; share: number | null };
type LostGroupDb = { lost: number; real: number; no_reason: number; data_quality: number; top: { value: string; label: string; deals: number }[] };
type LostPageDb = FunnelListsDb & {
  current: LostFiguresDb; previous: LostFiguresDb; previous_from: string; previous_to: string; previous_partial: boolean;
  reason_state: ReasonState; history_start: string | null;
  reasons: LostReasonDb[]; data_quality_reasons: LostReasonDb[]; no_reason: { deals: number; share: number | null };
  by_market: (LostGroupDb & { market: string })[]; by_source: (LostGroupDb & { source_channel: string | null })[];
  by_period: { key: string; lost: number; real: number; no_reason: number; data_quality: number; reasons: Record<string, number> }[];
  list: { total: number; rows: { deal_id: string; deal_source_id: string; record_url: string | null; pipeline_label: string; market: string;
    created_at: string; closed_at: string }[] };
};
type CancellationFiguresDb = { requests: number; open: number; closed: number; median_days_to_close: number | null };
type CancellationsPageDb = {
  kind: { key: string; label: string; record_type: RecordKind["recordType"]; status: RecordKind["status"] } | null;
  current: CancellationFiguresDb; previous: CancellationFiguresDb; previous_from: string; previous_to: string; previous_partial: boolean;
  by_market: (CancellationFiguresDb & { market: string })[]; by_period: (CancellationFiguresDb & { key: string; market: string })[];
  reason_state: ReasonState; reasons: { value: string | null; label: string | null; requests: number }[];
  list: { total: number; rows: { record_id: string; source_id: string; record_url: string | null; pipeline_label: string | null; market: string;
    is_closed: boolean; created_at: string; closed_at: string | null; reason: string | null }[] };
  markets: string[]; history_start: string | null;
};
type DealFiguresDb = { won: number; lost: number; won_without_amount: number; amounts: { currency: string | null; amount: number | string; deals: number }[] };
type DealsPerPersonDb = FunnelListsDb & {
  rows: (DealFiguresDb & { user_id: string; display_name: string | null })[];
  not_linked: (DealFiguresDb & { unlinked_owners: number }) | null;
  total: DealFiguresDb;
};
const funnelListsOf = (x: FunnelListsDb): FunnelLists => ({ markets: x.markets, pipelines: x.pipelines, sourceChannels: x.source_channels });
function toFunnelFigures(x: FunnelFiguresDb): FunnelFigures {
  return {
    created: x.created, won: x.won, lost: x.lost, winRate: numOrNull(x.win_rate), medianDaysToWon: numOrNull(x.median_days_to_won),
    medianDaysToLost: numOrNull(x.median_days_to_lost),
  };
}
function toFunnelStage(x: FunnelStageDb): FunnelStageRow {
  return {
    pipeline: x.pipeline, pipelineLabel: x.pipeline_label, stageId: x.stage_id, label: x.label, order: x.order, isClosed: x.is_closed, outcome: x.outcome,
    readsTimes: x.reads_times, entered: x.entered, stillThere: x.still_there, movedOn: x.moved_on, timed: x.timed, medianDays: numOrNull(x.median_days),
    reachedWon: x.reached_won, wonShare: numOrNull(x.won_share), enteredPrevious: x.entered_previous,
  };
}
const toLostFigures = (x: LostFiguresDb): LostFigures => ({ lost: x.lost, withReason: x.with_reason, noReason: x.no_reason, dataQuality: x.data_quality, real: x.real });
const toLostGroup = (key: string | null, x: LostGroupDb): LostGroupRow => ({ key, lost: x.lost, real: x.real, noReason: x.no_reason, dataQuality: x.data_quality, top: x.top });
const toCancellationFigures = (x: CancellationFiguresDb): CancellationFigures =>
  ({ requests: x.requests, open: x.open, closed: x.closed, medianDaysToClose: numOrNull(x.median_days_to_close) });
const toDealFigures = (x: DealFiguresDb): DealPersonFigures => ({
  won: x.won, lost: x.lost, wonWithoutAmount: x.won_without_amount,
  amounts: x.amounts.map((a) => ({ currency: a.currency, amount: Number(a.amount), deals: a.deals })),
});

/** cma.follow_up_page's JSON (addition 0008s): snake_case keys, numbers as numbers, settings as text */
type FollowUpPageDb = {
  computed_at: string; duration_ms: number; rows: number; summary: SummaryDb; by_owner: OwnerDb[] | null;
  options: { markets: string[]; owners: { id: string; name: string | null }[]; has_unowned: boolean };
  settings: { target_minutes: string | null; warning_pct: string | null };
  counts: { lead?: number; ticket?: number; task?: number };
  leads: { total: number; rows: OpenLeadDb[] }; tickets: { total: number; rows: OpenTicketDb[] }; tasks: { total: number; rows: OpenTaskDb[] };
};
const wholeOrNull = (v: string | null | undefined): number | null => (v !== null && v !== undefined && /^\d+$/.test(v) ? Number(v) : null);

/** The owner's name joined in: the application reads app_user under row-level security, so only this tenant's people */
const OWNER_JOIN = `left join cma.app_user u on u.tenant_id = r.tenant_id and u.id = r.owner_user_id`;

/** When the snapshot the list was just read from was computed (a second statement in the list's transaction) */
async function computedAt(q: Querier): Promise<string> {
  return one((await q.query<{ at: Date }>(`select cma.follow_up_computed_at() as at`)).rows, "follow_up_computed_at").at.toISOString();
}

type MarketDbRow = {
  code: string; name: string; time_zone: string; language_code: string; language_skill_key: string | null; min_language_level: number | null;
  currency: string; status: string; sort_order: number; aliases: string[]; hours_market_code?: string;
};

function toMarket(r: MarketDbRow): MarketConfig {
  return {
    code: r.code, name: r.name, timeZone: r.time_zone, languageCode: r.language_code, languageSkillKey: r.language_skill_key,
    minLanguageLevel: r.min_language_level, currency: r.currency, isActive: r.status === "active", sortOrder: r.sort_order, aliases: r.aliases ?? [],
    hoursMarketCode: r.hours_market_code ?? r.code,
  };
}

type RuleDbRow = {
  rule_id: string; name: string; trigger: AlertRule["trigger"]; record_type: string; pipeline_ids: string[]; audience_permission: string;
  match_language: boolean; only_clocked_in: boolean; fallback_permission: string | null; urgency: AlertRule["urgency"]; enabled: boolean;
  max_age_minutes: number | null; alerts_30d: number; last_alert_at: Date | null;
  // addition 0008ze: numeric, which the driver hands over as text
  max_rating: string | null;
};

function toRule(r: RuleDbRow): AlertRule {
  return {
    id: r.rule_id, name: r.name, trigger: r.trigger, recordType: r.record_type, pipelineIds: r.pipeline_ids ?? [], audiencePermission: r.audience_permission,
    matchLanguage: r.match_language, onlyClockedIn: r.only_clocked_in, fallbackPermission: r.fallback_permission, urgency: r.urgency, enabled: r.enabled,
    maxAgeMinutes: r.max_age_minutes, alerts30d: r.alerts_30d, lastAlertAt: r.last_alert_at ? r.last_alert_at.toISOString() : null,
    maxRating: r.max_rating === null || r.max_rating === undefined ? null : Number(r.max_rating),
  };
}

async function readRules(q: Querier): Promise<AlertRule[]> {
  return (await q.query<RuleDbRow>(`select * from cma.message_rules()`)).rows.map(toRule);
}


// ---- Reports → Flash (addition 0008zn): the database's JSON as the screens' types --------------------------------

type FlashSourcesDb = Record<string, { set_up: boolean; adapters: string[] | null; last_read_at: string | null }>;
interface FlashWatchDb {
  kind: FlashWatchItem["kind"]; overview: string | null; dims: Record<string, string>; measure: string | null; value: number | string | null;
  previous: number | string | null; threshold: number | string | null; detail: Record<string, unknown>; snapshot_date: string;
}
interface FlashPageDb {
  mode: "live" | "snapshot"; as_of: string; market: string | null; from?: string | null; to?: string | null; snapshot_missing: boolean;
  nearest_before?: string | null; nearest_after?: string | null; sources?: FlashSourcesDb;
  overviews: { key: string; kind: "stock" | "flow"; source: FlashPageView["overviews"][number]["source"]; set_up: boolean; headline: string;
    value: number | string | null; previous: number | string | null; previous_on: string | null; definition_version: string;
    previous_definition_version?: string | null; split?: unknown }[];
  markets: { code: string; name: string }[]; watch: FlashWatchDb[]; first_snapshot_date?: string | null; last_snapshot_date?: string | null;
  today: string; time_zone: string; settings?: Record<string, unknown> | null;
}
interface FlashDocumentDb {
  overview: string; kind: "stock" | "flow"; mode: "live" | "snapshot"; as_of: string; market: string | null; from: string | null; to: string | null;
  set_up: boolean; source: FlashDocumentView["source"]; sources: FlashSourcesDb; dims: string[]; sets: string[][]; measures: string[];
  count_measures: string[]; headline: string; sorts: string[]; totals: FlashDocumentView["totals"]; rows: FlashDocumentView["rows"];
  labels: Record<string, Record<string, string>> | null;
  settings: { file_max_rows: number; negative_max_rating: number | null; required_device_refs: string[] | null; required_contact_refs: string[] | null;
    active_subscription_statuses: string[] | null; ended_subscription_statuses?: string[] | null; device_bands?: number[] | null;
    subscription_age_months?: number[] | null; customer_segments?: string[] | null; device_holding_statuses?: string[] | null;
    status_meanings?: unknown };
  definition_version: string; first_snapshot_date: string | null; today: string; time_zone: string; days?: { covered: number; missing: string[] }; active_at_end?: number | string | null;
  history?: { date: string; check: string; findings: number | string }[];
  /** The headline's split's first keys in order (addition 0008zy); absent before it */
  split_order?: string[] | null;
  /** Now from the overview's stored current take: its instant (addition 0009e); null when computed by the read, absent before 0009e */
  refreshed_at?: string | null;
}
interface FlashRowsDb {
  overview: string; mode: "live" | "snapshot"; as_of: string; from: string | null; to: string | null; sort: string | null; descending: boolean;
  limit: number; offset: number; filters: Record<string, string>; total: number | string; rows: Record<string, unknown>[];
  set_up?: boolean; time_zone?: string;
}
interface FlashHeadlineDb {
  overview: string; headline: string; market: string | null; as_of: string; from: string | null; to: string | null; set_up: boolean; value: number | string | null;
  split?: unknown; definition_version?: string | null;
}
interface FlashSnapshotsDb {
  from: string; to: string; dates: { date: string; status: "succeeded" | "failed" | "missed"; missed_before: number | null; finished_at: string; error: string | null }[];
  first_snapshot_date: string | null; last_snapshot_date: string | null; watch: FlashWatchDb[];
}
interface DataQualityRowsDb {
  check: string; description: string | null; market: string | null; limit: number; offset: number; total: number | string; rows: Record<string, unknown>[];
  /** When the stored result was computed (addition 0008zr; Refreshed at) */
  computed_at?: string | null;
}

/** One overview's live headline in a transaction already open (cma.flash_headline checks the permission and the parameters) */
async function readFlashHeadline(q: Querier, overview: string, market: string | null, from: string | null, to: string | null): Promise<FlashHeadlineView> {
  const j = one((await q.query<{ j: FlashHeadlineDb }>(`select cma.flash_headline($1, $2, $3::date, $4::date) as j`, [overview, market, from, to])).rows, "flash_headline").j;
  return { overview: j.overview, headline: j.headline, market: j.market, asOf: j.as_of, from: j.from, to: j.to, setUp: j.set_up, value: flashNumber(j.value),
    split: splitItemsOf(j.split), definitionVersion: j.definition_version ?? null };
}

function flashNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function toFlashSources(s: FlashSourcesDb | null | undefined): FlashSourcesView {
  const out: FlashSourcesView = {};
  for (const [k, v] of Object.entries(s ?? {})) {
    (out as Record<string, unknown>)[k] = { setUp: Boolean(v.set_up), adapters: v.adapters ?? [], lastReadAt: v.last_read_at ?? null };
  }
  return out;
}

function toFlashWatch(w: FlashWatchDb): FlashWatchItem {
  return { kind: w.kind, overview: w.overview, dims: w.dims ?? {}, measure: w.measure, value: flashNumber(w.value), previous: flashNumber(w.previous),
    threshold: flashNumber(w.threshold), detail: w.detail ?? {}, snapshotDate: w.snapshot_date };
}

function toFlashPage(j: FlashPageDb): FlashPageView {
  return {
    mode: j.mode, asOf: j.as_of, market: j.market, from: j.from ?? null, to: j.to ?? null, snapshotMissing: Boolean(j.snapshot_missing),
    nearestBefore: j.nearest_before ?? null, nearestAfter: j.nearest_after ?? null, sources: toFlashSources(j.sources),
    overviews: j.overviews.map((o) => ({ key: o.key, kind: o.kind, source: o.source, setUp: o.set_up, headline: o.headline, value: flashNumber(o.value),
      previous: flashNumber(o.previous), previousOn: o.previous_on, definitionVersion: o.definition_version,
      previousDefinitionVersion: o.previous_definition_version ?? null, split: splitItemsOf(o.split) })),
    markets: j.markets ?? [], watch: (j.watch ?? []).map(toFlashWatch), firstSnapshotDate: j.first_snapshot_date ?? null, lastSnapshotDate: j.last_snapshot_date ?? null,
    today: j.today ? String(j.today).slice(0, 10) : "", timeZone: j.time_zone ?? "", statusSettings: statusSettingsOf(j.settings),
  };
}

function toFlashDocument(j: FlashDocumentDb): FlashDocumentView {
  return {
    overview: j.overview, kind: j.kind, mode: j.mode, asOf: j.as_of, asOfDate: j.mode === "snapshot" ? String(j.as_of).slice(0, 10) : null,
    market: j.market, from: j.from, to: j.to, setUp: j.set_up, source: j.source, sources: toFlashSources(j.sources), dims: j.dims, sets: j.sets,
    measures: j.measures, countMeasures: j.count_measures, headline: j.headline, sorts: j.sorts, totals: j.totals, rows: j.rows ?? [], labels: j.labels ?? {},
    settings: { fileMaxRows: j.settings?.file_max_rows ?? 50000, negativeMaxRating: j.settings?.negative_max_rating ?? null,
      requiredDeviceRefs: j.settings?.required_device_refs ?? [], requiredContactRefs: j.settings?.required_contact_refs ?? [],
      activeSubscriptionStatuses: j.settings?.active_subscription_statuses ?? [], endedSubscriptionStatuses: j.settings?.ended_subscription_statuses ?? [],
      deviceBands: j.settings?.device_bands ?? null, subscriptionAgeMonths: j.settings?.subscription_age_months ?? null,
      customerSegments: j.settings?.customer_segments ?? null },
    statusSettings: statusSettingsOf(j.settings as Record<string, unknown> | null | undefined),
    definitionVersion: j.definition_version, firstSnapshotDate: j.first_snapshot_date, today: j.today ? String(j.today).slice(0, 10) : "", timeZone: j.time_zone ?? "", days: j.days ?? null, activeAtEnd: flashNumber(j.active_at_end),
    history: (j.history ?? []).map((h) => ({ date: h.date, check: h.check, findings: flashNumber(h.findings) ?? 0 })),
    splitOrder: Array.isArray(j.split_order) ? j.split_order.filter((k): k is string => typeof k === "string") : null,
    refreshedAt: isoAny(j.refreshed_at ?? null),
  };
}

/** A list as the screens' type: each labelled dim's label beside its id (lib/flash withLabels; the id where the CMA holds none) */
function toFlashRows(j: FlashRowsDb, labels: FlashLabels | null): FlashRowsView {
  const def = overviewOf(j.overview);
  const rows = j.rows ?? [];
  return { overview: j.overview, mode: j.mode, asOf: j.as_of, from: j.from, to: j.to, sort: j.sort, descending: Boolean(j.descending), limit: j.limit,
    offset: j.offset, filters: j.filters ?? {}, total: Number(j.total), setUp: j.set_up ?? true, timeZone: j.time_zone ?? "",
    rows: def && j.mode === "live" ? withLabels(def.key, rows, labels) : rows };
}


// ---- The Live board's readers (addition 0008zr's web): each in the caller's transaction, used alone by the API's routes
// and together by getLiveBoard

async function readTeamNow(q: Querier): Promise<TeamNow> {
  // The day's end per person (0008b), so a day on the board carries the same field as the own day
  // and the day's sessions (0008zp), read as for the own day in the same query
  const r = await q.query<TeamNowDbRow>(
    `select n.*, cma.business_day_end(n.business_date, n.timezone) as day_ends_at,${SESSIONS("n.workday_id")}
       from cma.team_now() n${SESSIONS_JOIN("n.workday_id")}`,
  );
  // team_now() checked monitoring.live (CMA06), so the plain read of the status flags runs only after that check passed
  // and whether any status, active or retired, has a work area (the label of Other productive), in the same statement; a
  // tenant always has an active working status (retire refuses the last one), so the first row carries it
  const flags = await q.query<{ is_working: boolean; is_productive: boolean; is_paid: boolean; work_area: WorkArea | null; tenant_has_work_area: boolean }>(
    `select is_working, is_productive, is_paid, work_area,
            (select coalesce(bool_or(a.work_area is not null), false) from cma.work_status a
              where a.tenant_id = cma.current_tenant_id()) as tenant_has_work_area
       from cma.work_status where status = 'active' order by sort_order, key`,
  );
  return {
    people: r.rows.map(toTeamNowPerson),
    statusFlags: flags.rows.map((f) => ({ isWorking: f.is_working, isProductive: f.is_productive, isPaid: f.is_paid, workArea: f.work_area })),
    tenantHasWorkArea: flags.rows[0]?.tenant_has_work_area === true,
  };
}

async function readTeamMembersNow(q: Querier): Promise<TeamMembership[]> {
  const r = await q.query<{ user_id: string; team_key: string; team_name: string }>(`select * from cma.team_members_now()`);
  return r.rows.map((m) => ({ userId: m.user_id, teamKey: m.team_key, teamName: m.team_name }));
}

async function readRosterToday(q: Querier): Promise<TodayShift[]> {
  const r = await q.query<{
    user_id: string; business_date: string; is_published: boolean; kind: "shift" | "absence" | null;
    start_time: string | null; end_time: string | null; absence_name: string | null;
  }>(`select * from cma.roster_today()`);
  return r.rows.map((d) => ({
    userId: d.user_id, date: d.business_date, isPublished: d.is_published, kind: d.kind, start: d.start_time, end: d.end_time, absenceName: d.absence_name,
  }));
}

async function readFollowUpSummary(q: Querier): Promise<FollowUpSummaryAt> {
  // since addition 0009a with the courtesy flag (null while courtesy is not set up, and before 150 has run)
  const s = one((await q.query<SummaryDb & { computed_at: Date; courtesy_unreachable?: number | null; courtesy_alert_attempts?: number | null }>(
    `select * from cma.follow_up_summary()`)).rows, "follow_up_summary");
  return { ...toSummary(s), courtesyUnreachable: s.courtesy_unreachable ?? null, courtesyAlertAttempts: s.courtesy_alert_attempts ?? null,
    computedAt: s.computed_at.toISOString() };
}

/**
 * cma.inbound_now()'s JSON (addition 0008zr): the three reads the board made, in one statement; the figures as JSON gives
 * them. Today's inbound_talk_seconds since addition 0009k; its waiting_now and longest_waiting_seconds are not read
 */
type InboundNowDb = {
  today: (Omit<InboundDbRow, "group_key" | "group_label"> & { business_date: string; inbound_talk_seconds: number;
    service_level_seconds: number; waiting_max_minutes: number }) | null;
  callbacks: (Omit<CallbackDbRow, "started_at"> & { started_at: string })[];
  summary: { listed: number; anonymous_count: number; lookback_days: number };
};

/** cma.outbound_now()'s JSON (addition 0009h); the numerics as JSON gives them */
type OutboundNowDb = {
  business_date: string; attempts: number; connected: number; connected_rate: number | null; conversations: number;
  outbound_talk_seconds: number; outbound_talk_avg: number | null;
};

async function readInboundNow(q: Querier): Promise<InboundNow> {
  return (await readCallsNow(q, false)).inbound;
}

/**
 * The Live board's call parts: inbound (addition 0008zr) and, for the board, today's outbound (addition 0009h) in the
 * same statement, so the board's poll gains no round trip; outbound is null for a tenant without telephony
 */
async function readCallsNow(q: Querier, withOutbound: boolean): Promise<{ inbound: InboundNow; outbound: OutboundNow | null }> {
  // One statement (addition 0008zr): today's figures, the missed callers (each with its record link from the connection's
  // record_url_call template; null without one) and the summary, the list computed once in the database
  const row = one((await q.query<{ j: InboundNowDb; o: OutboundNowDb | null }>(
    withOutbound ? `select cma.inbound_now() as j, cma.outbound_now() as o` : `select cma.inbound_now() as j, null::jsonb as o`)).rows, "inbound_now");
  const j = row.j;
  const o = row.o;
  const connections = await readConnections(q);
  const t = j.today;
  const inbound: InboundNow = {
    telephony: connections.telephony,
    today: connections.telephony && t ? {
      ...toFigures(t), date: t.business_date, inboundTalkSeconds: Number(t.inbound_talk_seconds),
      serviceLevelSeconds: t.service_level_seconds, waitingMaxMinutes: t.waiting_max_minutes,
    } : null,
    callbacks: connections.telephony ? j.callbacks.map((x) => ({
      callId: x.call_id, connectionId: x.connection_id, sourceId: x.source_id, lineRef: x.line_ref, lineName: x.line_name, market: x.market,
      reasonCode: x.reason_code, reasonLabel: x.reason_label, startedAt: isoAny(x.started_at)!, missedCount: x.missed_count,
      waitingSeconds: x.waiting_seconds, waitingBusinessSeconds: x.waiting_business_seconds, recordUrl: x.record_url,
    })) : [],
    anonymousCount: connections.telephony ? j.summary.anonymous_count : 0,
    lookbackDays: j.summary.lookback_days,
  };
  const outbound: OutboundNow | null = connections.telephony && o ? {
    date: o.business_date, attempts: o.attempts, connected: o.connected,
    connectedRate: o.connected_rate === null ? null : Number(o.connected_rate), conversations: o.conversations,
    talkSeconds: Number(o.outbound_talk_seconds), talkAvgSeconds: o.outbound_talk_avg === null ? null : Number(o.outbound_talk_avg),
  } : null;
  return { inbound, outbound };
}

/** My day's choices for a tenant without assignment types (addition 0009zo): the active statuses and hours markets, one statement */
async function myDayChoices(q: Querier): Promise<MyDayChoices> {
  // Pay and billing flags stay out: not agent information (decision of 6 October 2026). The work area colours the
  // status (addition 0009zn). The tenant's active hours markets (addition 0009zo, D3) in the same statement: an
  // uncorrelated scalar subquery, read once, so My day costs no round trip more
  const r = await q.query<{ key: string; name: string; is_working: boolean; is_productive: boolean; work_area: WorkArea | null; is_default: boolean;
    hours_markets: { code: string; name: string }[] }>(
    `select key, name, is_working, is_productive, work_area, is_default,
            (select coalesce(json_agg(json_build_object('code', h.code, 'name', h.name) order by h.sort_order, h.code collate "C"), '[]'::json)
               from cma.hours_markets() h where h.status = 'active') as hours_markets
       from cma.work_status
      where tenant_id = cma.current_tenant_id() and status = 'active'
      order by sort_order, key`,
  );
  return {
    statuses: r.rows.map((s) => ({
      key: s.key, name: s.name, isWorking: s.is_working, isProductive: s.is_productive, workArea: s.work_area, isDefault: s.is_default,
    })),
    hoursMarkets: (r.rows[0]?.hours_markets ?? []).map((m) => ({ code: m.code, name: m.name, isActive: true })),
  };
}

export const postgresData: CmaData = {
  async findPrincipal(identity: Identity): Promise<Principal | null> {
    // One transaction for both steps (the IT audit of 17 October 2026: identity cost two checkouts and two
    // begin/commit pairs on every request). 1. Before a tenant is known: the one SECURITY DEFINER lookup,
    // tenant ids only. 2. The tenant context, set as withTenant sets it (set_config(…, true) is transaction-
    // local), then the app_user check as cma_app under row-level security. The same two statements as before.
    return withoutTenant(async (q) => {
      const tenants = await q.query<{ tenant_id: string }>(
        "select tenant_id from cma.find_tenants_for_identity($1, $2)",
        [identity.provider, identity.subject],
      );
      const match = tenants.rows[0];
      if (!match) return null;
      if (tenants.rows.length > 1) {
        // No tenant picker yet; never guess. Count only: the subject is a personal identifier.
        console.warn(`[cma-data] identity (${identity.provider}) matches ${tenants.rows.length} tenants; no tenant picker yet`);
        return null;
      }
      const tenantId = match.tenant_id;
      await q.query(
        `select set_config('app.tenant_id', $1, true), set_config('app.user_id', '', true), set_config('app.actor_label', '', true)`,
        [tenantId],
      );
      const r = await q.query<{
        user_id: string;
        display_name: string;
        tenant_name: string;
        organisation_name: string;
        time_zone: string;
        role_key: string | null;
        permissions: string[];
        per_person: string[] | null;
        contact_centers: { key: string; name: string }[] | null;
      }>(
        `select u.id                         as user_id,
                u.display_name,
                t.name                       as tenant_name,
                coalesce(o.name, '')         as organisation_name,
                cma.user_timezone(u.id)      as time_zone,
                -- earliest grant: deterministic without ranking role keys (no hardcoded ladder)
                (select r.key
                   from cma.user_role ur
                   join cma.app_role r on r.tenant_id = ur.tenant_id and r.id = ur.role_id
                  where ur.tenant_id = u.tenant_id and ur.user_id = u.id
                  order by ur.granted_at, r.key
                  limit 1)                   as role_key,
                array(select p from cma.user_permissions(u.id) p order by 1) as permissions,
                -- the per-person report pages switched on (addition 0008t); a catalog without the setting reads none
                (select string_to_array(nullif(s.value, ''), ',') from cma.tenant_settings() s where s.key = 'reports.per_person') as per_person,
                -- the tenant's contact centers (addition 0008zv), active ones by name: the rail's Live boards. A few rows of
                -- a small configuration table, in the same statement, so the rail costs no read of its own
                coalesce((select json_agg(json_build_object('key', c.key, 'name', c.name) order by c.name, c.key)
                            from cma.organisation c
                           where c.tenant_id = u.tenant_id and c.is_contact_center and c.status = 'active'), '[]'::json) as contact_centers
           from cma.app_user_external_id x
           join cma.app_user u      on u.tenant_id = x.tenant_id and u.id = x.user_id
           join cma.tenant t        on t.id = u.tenant_id
           left join cma.organisation o on o.tenant_id = u.tenant_id and o.id = u.organisation_id
          where x.tenant_id   = cma.current_tenant_id()
            and x.system      = $1
            and x.external_id = $2
            and u.status      = 'active'`,
        [identity.provider, identity.subject],
      );
      const row = r.rows[0];
      // No row: no active person for the id in that tenant. No role: may not work yet. Both: no access yet.
      if (!row || !row.role_key) return null;
      return {
        tenantId,
        tenantName: row.tenant_name,
        userId: row.user_id,
        displayName: row.display_name,
        organisationName: row.organisation_name,
        roleKey: row.role_key,
        permissions: row.permissions,
        locale: config.defaultLocale,
        timeZone: row.time_zone,
        // getAccess() computes both from the real permissions and the preview cookie
        preview: null,
        canPreview: false,
        perPerson: (row.per_person ?? []).filter((k) => k === "email" || k === "orders" || k === "attempts" || k === "deals"),
        contactCenters: (row.contact_centers ?? []).map((c) => ({ key: c.key, name: c.name })),
      };
    });
  },

  async startWorkday(me: Principal): Promise<Workday> {
    // Clock in: today's day, open or ended, created if needed. An ended day gets a new session when
    // cma.workday_can_clock_in_again allows it (0008zp: the setting on, the person's own log out,
    // within the window); every other ended day stays ended. The database creates a day only for
    // someone whose time is kept (0003d, CMA06 otherwise) and not before the workday window starts
    // (0008b, CMA04 "the workday starts at HH:MI"): that refusal keeps its own text, so the screen
    // can say when the day starts
    try {
      return await withTenant(ctx(me), async (q) => {
        const opened = await q.query<{ business_date: string }>(`select business_date from cma.open_workday()`);
        const date = one(opened.rows, "open_workday").business_date;
        return toWorkday(one(await readDay(q, "$1::date", [date]), "open_workday"));
      });
    } catch (e) {
      const startsAt = e instanceof CmaDbError && e.sqlState === "CMA04" ? workdayStartsAt(e.detail) : null;
      throw startsAt ? new CmaDbError("CMA04", `the workday starts at ${startsAt}`) : e;
    }
  },

  async getWorkday(me: Principal, date: DateKey): Promise<Workday | null> {
    assertDate(date, "date");
    return withTenant(ctx(me), async (q) => {
      const row = (await readDay(q, "$1::date", [date]))[0];
      return row ? toWorkday(row) : null;
    });
  },

  async endWorkday(me: Principal): Promise<Workday> {
    return withTenant(ctx(me), async (q) => {
      // Lock today's own row so two tabs cannot both end it
      const today = await q.query<{ id: string; status: "open" | "ended" }>(
        `select id, status from cma.workday
          where tenant_id = cma.current_tenant_id() and ${OWN} and business_date = ${TODAY}
          for update`,
      );
      const w = today.rows[0];
      if (!w) throw new CmaDbError("CMA02", "no workday today");
      // Same as the mock: ending an ended day returns it, so a repeated log out is harmless
      if (w.status !== "ended") await q.query(`select 1 from cma.end_workday($1)`, [w.id]);
      // A day a supervisor removed (0009g) keeps its row but has no summary row: no workday today, as before Clock in
      const row = (await readDay(q, TODAY, []))[0];
      if (!row) throw new CmaDbError("CMA02", "no workday today");
      return toWorkday(row);
    });
  },

  async listStatuses(me: Principal): Promise<WorkStatus[]> {
    return withTenant(ctx(me), async (q) => {
      // Pay and billing flags stay out: not agent information (decision of 6 October 2026). The work area colours the
      // status (addition 0009zn). Its own statement: Welcome and Team hours need no hours markets (performance review)
      const r = await q.query<{ key: string; name: string; is_working: boolean; is_productive: boolean; work_area: WorkArea | null; is_default: boolean }>(
        `select key, name, is_working, is_productive, work_area, is_default
           from cma.work_status
          where tenant_id = cma.current_tenant_id() and status = 'active'
          order by sort_order, key`,
      );
      return r.rows.map((s) => ({
        key: s.key, name: s.name, isWorking: s.is_working, isProductive: s.is_productive, workArea: s.work_area, isDefault: s.is_default,
      }));
    });
  },

  async listMyDayChoices(me: Principal): Promise<MyDayChoices> {
    return withTenant(ctx(me), (q) => myDayChoices(q));
  },

  async setStatus(me: Principal, change): Promise<Workday> {
    return withTenant(ctx(me), async (q) => {
      // Today's own day; set_status locks it and enforces own day, not ended, active key, and the market (addition
      // 0009zo): a null key keeps the status in force, a null market the market in force
      const today = await q.query<{ id: string }>(
        `select id from cma.workday
          where tenant_id = cma.current_tenant_id() and ${OWN} and business_date = ${TODAY}`,
      );
      const w = today.rows[0];
      if (!w) throw new CmaDbError("CMA02", "no workday today");
      // Switch (addition 0010a, E6): with an assignment code the type books its own status under the market (a pause none)
      await q.query(`select 1 from cma.set_status($1, $2, now(), $3, $4)`, [w.id, change.key, change.hoursMarket, change.assignment ?? null]);
      return toWorkday(one(await readDay(q, TODAY, []), "set_status"));
    });
  },

  async getMyDay(me: Principal, date: DateKey): Promise<{ workday: Workday | null; plan: MyDayPlan; statusChoices: MyDayChoices | null }> {
    assertDate(date, "date");
    // One transaction, two statements (addition 0010a): the day's clock as before and cma.my_day's plan against actual,
    // whose Switch choices replace the statuses-and-markets read My day made before
    return withTenant(ctx(me), async (q) => {
      const row = (await readDay(q, "$1::date", [date]))[0];
      const r = await q.query<{ plan: MyDayPlan }>(`select cma.my_day($1::date) as plan`, [date]);
      const plan = one(r.rows, "my_day").plan;
      // A tenant without assignment types keeps the status buttons and the market select: their choices in the same
      // transaction, so its My day costs one statement more and no transaction more
      const statusChoices = plan.usesAssignments ? null : await myDayChoices(q);
      return { workday: row ? toWorkday(row) : null, plan, statusChoices };
    });
  },

  async getMyHoursWeek(me: Principal, weekStart: DateKey): Promise<MyHoursWeek> {
    assertDate(weekStart, "weekStart");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ week: MyHoursWeek }>(`select cma.my_hours($1::date) as week`, [weekStart]);
      const w = one(r.rows, "my_hours").week;
      return { ...w, workedSeconds: Number(w.workedSeconds), plannedMinutes: Number(w.plannedMinutes) };
    });
  },

  async getHours(me: Principal, range: HoursRange): Promise<HoursSummary> {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      // Pauses: the day's seconds in non-working statuses, summed from the stretches; the time between two
      // sessions is no stretch, so it is no pause (0008zp). Sessions: the day's effective clock-ins, a column of
      // the summary since addition 0008zs
      const r = await q.query<SummaryRow & { pause_seconds: number; sessions: number }>(
        `select ${HEADER}, s.working_seconds,
                coalesce((select sum(i.seconds) from cma.time_interval i
                            join cma.work_status ws on ws.tenant_id = cma.current_tenant_id() and ws.id = i.status_id
                           where i.workday_id = s.workday_id and not ws.is_working), 0)::bigint as pause_seconds,
                s.sessions
           from cma.workday_summary s
          where s.${OWN} and s.business_date between $1::date and $2::date
          order by s.business_date`,
        [range.from, range.to],
      );
      const days = r.rows.map((row) => ({
        date: row.business_date,
        minutes: minutesOf(row),
        pauseMinutes: Math.floor(Number(row.pause_seconds) / 60),
        startedAt: row.started_at.toISOString(),
        endedAt: row.ended_at ? row.ended_at.toISOString() : null,
        sessions: row.sessions,
      }));
      return { ...range, days, totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0) };
    });
  },

  async getTeamHours(me, range, userId) {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<TeamRow>(
        TEAM_HOURS("$1::date, $2::date, $3::uuid"),
        [range.from, range.to, userId],
      );
      return { ...range, days: r.rows.map(toTeamDay) };
    });
  },

  async listTeamPeople(me): Promise<TeamPerson[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ user_id: string; display_name: string; organisation_name: string; timezone: string }>(
        `select * from cma.team_people()`,
      );
      return r.rows.map((p) => ({
        userId: p.user_id,
        displayName: p.display_name,
        organisationName: p.organisation_name,
        timeZone: p.timezone,
      }));
    });
  },

  async getTeamDay(me, userId, date) {
    assertDate(date, "date");
    return withTenant(ctx(me), (q) => readTeamDay(q, userId, date));
  },

  async correctWorkday(me, userId, date, correction) {
    assertDate(date, "date");
    return withTenant(ctx(me), async (q) => {
      // The function validates everything again; the route's checks only give clearer 400s
      await q.query(`select 1 from cma.correct_workday($1::uuid, $2::date, $3::jsonb, $4)`, [
        userId,
        date,
        JSON.stringify(correction.changes),
        correction.reason,
      ]);
      // A new statement sees the edit (one transaction, read committed)
      return readTeamDay(q, userId, date);
    });
  },

  async removeWorkday(me, userId, date, reason) {
    assertDate(date, "date");
    try {
      return await withTenant(ctx(me), async (q) => {
        // Remove day (0009g): the day is found by person and date inside the one statement, so no id leaves the
        // database; cma.remove_workday checks workday.team first, then the day (CMA02 when there is none), the
        // caller's own day, the reason and the day's state
        await q.query(
          `select 1 from cma.remove_workday(
             (select w.id from cma.workday w
               where w.tenant_id = cma.current_tenant_id() and w.user_id = $1::uuid and w.business_date = $2::date),
             $3)`,
          [userId, date, reason],
        );
        return readTeamDay(q, userId, date);
      });
    } catch (e) {
      // The two refusals the screen names keep the database's text (REMOVE_REFUSAL), as Clock in keeps its window start
      const named = e instanceof CmaDbError && e.sqlState === "CMA04"
        ? Object.values(REMOVE_REFUSAL).find((m) => m === e.detail)
        : undefined;
      throw named ? new CmaDbError("CMA04", named) : e;
    }
  },

  async listSettings(me) {
    // The tenant's settings from the per-instance cache (lib/cache; CMA_CACHE_TTL_MS, 30 s by default): keys and
    // values only, keyed by the tenant, dropped by setTenantSetting; the database still answers the first read
    return tenantCache.get(me.tenantId, "settings", () => withTenant(ctx(me), (q) => readSettings(q)));
  },

  async exportHours(me, range, userId) {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      // The export function first: without workday.export it refuses before anything else is read
      const r = await q.query<ExportHoursDbRow>(
        `select * from cma.export_hours($1::date, $2::date, $3::uuid)`,
        [range.from, range.to, userId],
      );
      return { settings: await readSettings(q), rows: r.rows.map(toExportHoursRow) };
    });
  },

  async exportStatusChanges(me, range, userId) {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<StatusChangeDbRow>(
        `select * from cma.export_status_changes($1::date, $2::date, $3::uuid)`,
        [range.from, range.to, userId],
      );
      return { settings: await readSettings(q), rows: r.rows.map(toStatusChangeRow) };
    });
  },

  // Addition 0003c: the permission (performance.team) is checked inside the function, in the same
  // transaction as the read
  async getTeamStatusTime(me, range, userId) {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), (q) => readTeamStatusTime(q, range, userId));
  },

  // The Dashboard on two connections (12 November 2026; one transaction of five reads before, 23 October 2026, in which
  // the dearest read held the page back). The first: the time per status, handed over as it returns, then the Intake
  // row's counts. The second: the speed to lead, after cma.assert_permission('performance.team'), so the database still
  // refuses this page's read to someone who holds reports.view alone (cma.speed_to_lead_summary takes either; in the single
  // transaction cma.team_status_time had refused first): since addition 0009zq the summary's one-row total, the figures
  // of the one function, not rows the web computed them from. Each function checks its own permission and range as before
  getDashboardReads(me, range): DashboardReads {
    let timeOk: (v: TeamStatusTime) => void = () => undefined;
    let timeNo: (e: unknown) => void = () => undefined;
    const time = new Promise<TeamStatusTime>((ok, no) => { timeOk = ok; timeNo = no; });
    time.catch(() => undefined); // awaited by the page; a failure nobody awaits yet must not count as unhandled
    let counts: Promise<DashboardIntake>;
    let speed: Promise<SpeedToLeadSummaryRow>;
    try {
      assertReportRange(range);
      counts = withTenant(ctx(me), async (q) => {
        timeOk(await readTeamStatusTime(q, range, null));
        return { intake: await readIntake(q, range), callbacks: await readCallbacksKept(q, range) };
      });
      speed = withTenant(ctx(me), async (q) => {
        await q.query(`select cma.assert_permission('performance.team')`);
        const r = await q.query<SummaryDbRow>(`select * from cma.speed_to_lead_summary($1::date, $2::date, 'total')`, [range.from, range.to]);
        return toSummaryRow(r.rows[0]!, "total");
      });
    } catch (e) {
      // a range out of bounds (or no tenant in the context): every part fails with it, as an awaited read would
      counts = Promise.reject(e);
      speed = Promise.reject(e);
    }
    // the time has no answer when its transaction fails before or at its read: settling it twice does nothing
    counts.catch((e: unknown) => timeNo(e));
    speed.catch(() => undefined);
    return { time, counts, speed };
  },

  // Addition 0003e: team_now() checks monitoring.live and raises CMA06 otherwise, so the plain read
  // of the status flags that follows runs only in a transaction where the check already passed
  async getTeamNow(me): Promise<TeamNow> {
    return withTenant(ctx(me), (q) => readTeamNow(q));
  },

  // Addition 0003d: the function filters on the acting user's permissions, so a link that needs
  // one never reaches a screen that would have to hide it
  async listAppLinks(me): Promise<AppLink[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; label: string; address: string }>(`select key, label, address from cma.app_links()`);
      return r.rows.map((l) => ({ key: l.key, label: l.label, address: l.address }));
    });
  },

  async listTeamMembersNow(me): Promise<TeamMembership[]> {
    return withTenant(ctx(me), (q) => readTeamMembersNow(q));
  },

  // The Live board in one transaction (addition 0008zr's web, night N06; the IT audit's 5.6-01): the six reads the page
  // made in parallel transactions, one after the other on one connection, each function checking its own permission
  // (monitoring.live first: cma.team_now refuses before anything else is read)
  async getLiveBoard(me): Promise<LiveBoardData> {
    return withTenant(ctx(me), async (q) => {
      const now = await readTeamNow(q);
      const memberships = await readTeamMembersNow(q);
      const shifts = await readRosterToday(q);
      const settings = await readSettings(q);
      const { inbound, outbound } = await readCallsNow(q, true);
      const followUp = await readFollowUpSummary(q);
      const numberSetting = (key: string): number | null => {
        const v = settings.find((x) => x.key === key)?.value;
        return v === undefined || !/^\d+$/.test(v) ? null : Number(v);
      };
      return {
        now, memberships, shifts, inbound, outbound, followUp, readAt: new Date().toISOString(),
        settings: { adherenceToleranceMinutes: numberSetting("roster.adherence_tolerance_minutes") ?? 5, targetMinutes: numberSetting("speed_to_lead.target_minutes"), warningPct: numberSetting("tickets.sla_warning_pct"),
          connectedMinSeconds: numberSetting("telephony.connected_min_seconds"), conversationMinSeconds: numberSetting("calls.conversation_min_talk_seconds") },
      };
    });
  },

  async listDirectory(me): Promise<DirectoryPerson[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<DirectoryDbRow>(`select * from cma.directory()`);
      return r.rows.map(toDirectoryPerson);
    });
  },

  // People's page (addition 0009zo): the directory first (its permission check refuses before anything else is read),
  // then the tenant's hours markets for Default market, in the same transaction
  async getPeopleDirectory(me) {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<DirectoryDbRow>(`select * from cma.directory()`);
      return { people: r.rows.map(toDirectoryPerson), hoursMarkets: await readHoursMarkets(q) };
    });
  },

  async setPersonDefaultHoursMarket(me, userId, hoursMarket): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_person_default_hours_market($1::uuid, $2)`, [userId, hoursMarket]));
  },

  async listRoles(me): Promise<RoleInfo[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; name: string; is_system: boolean; is_managing: boolean; assignable: boolean; permissions: string[] }>(
        `select * from cma.roles()`,
      );
      return r.rows.map((x) => ({
        key: x.key, name: x.name, isSystem: x.is_system, isManaging: x.is_managing, assignable: x.assignable, permissions: x.permissions,
      }));
    });
  },

  async listTeams(me): Promise<TeamInfo[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; name: string; markets: string[]; sort_order: number; member_count: number }>(`select * from cma.teams()`);
      return r.rows.map((x) => ({ key: x.key, name: x.name, markets: x.markets, sortOrder: x.sort_order, memberCount: x.member_count }));
    });
  },

  async listOrganisations(me): Promise<OrganisationInfo[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; name: string; timezone: string }>(`select * from cma.organisations()`);
      return r.rows.map((o) => ({ key: o.key, name: o.name, timeZone: o.timezone }));
    });
  },

  async listSkills(me): Promise<SkillInfo[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ dimension: SkillInfo["dimension"]; key: string; name: string; sort_order: number; status: string; levels: { level: number; name: string }[] }>(
        `select * from cma.skills()`,
      );
      return r.rows.map((x) => ({
        dimension: x.dimension, key: x.key, name: x.name, sortOrder: x.sort_order, isActive: x.status === "active", levels: x.levels ?? [],
      }));
    });
  },

  async addPerson(me, input): Promise<string> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ id: string }>(
        `select cma.add_person($1, $2, $3, $4, $5, $6, $7) as id`,
        [input.email, input.displayName, input.organisationKey, input.roleKey, input.loginSystem, input.loginId, input.timeZone],
      );
      return one(r.rows, "add_person").id;
    });
  },

  async setPersonRole(me, userId, roleKey): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_person_role($1::uuid, $2)`, [userId, roleKey]));
  },

  async setPersonActive(me, userId, active): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_person_active($1::uuid, $2)`, [userId, active]));
  },

  async setPersonTeams(me, userId, teamKeys): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select 1 from cma.set_person_teams($1::uuid, $2::text[])`, [userId, teamKeys]));
  },

  async setPersonSkills(me, userId, skills): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select 1 from cma.set_person_skills($1::uuid, $2::jsonb)`, [userId, JSON.stringify(skills)]));
  },

  // ---- Invitations (addition 0008l): the people rule and the role ceiling inside every function (CMA06) ----

  async listInvitations(me): Promise<Invitation[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<InvitationDbRow>(`select * from cma.invitations()`);
      return r.rows.map(invitationFromDb);
    });
  },

  async createInvitation(me, input): Promise<InvitationLink> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ invitation_id: string; token: string; expires_at: Date }>(
        `select * from cma.create_invitation($1, $2, $3, $4, $5, $6::text[], $7::jsonb)`,
        [input.email, input.displayName, input.locale, input.roleKey, input.organisationKey, input.teamKeys, JSON.stringify(input.skills)],
      );
      const row = one(r.rows, "create_invitation");
      return { invitationId: row.invitation_id, token: row.token, expiresAt: row.expires_at.toISOString() };
    });
  },

  async renewInvitation(me, invitationId): Promise<InvitationLink> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ invitation_id: string; token: string; expires_at: Date }>(
        `select * from cma.renew_invitation($1::uuid)`, [invitationId]);
      const row = one(r.rows, "renew_invitation");
      return { invitationId: row.invitation_id, token: row.token, expiresAt: row.expires_at.toISOString() };
    });
  },

  async revokeInvitation(me, invitationId): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.revoke_invitation($1::uuid)`, [invitationId]));
  },

  // The invitee is no person yet: both run without a tenant, through the owner's two functions, which find
  // the invitation by the token's hash and act on its tenant only (a token of another shape finds nothing)
  async previewInvitation(identity, token): Promise<InvitationPreview> {
    if (!INVITE_TOKEN_RE.test(token)) return { result: "invalid", tenantName: null, roleName: null, invitedEmail: null, locale: null, expiresAt: null };
    const r = await withoutTenant((q) =>
      q.query<{ result: InvitationPreview["result"]; tenant_name: string | null; role_name: string | null; invited_email: string | null; locale: string | null; expires_at: Date | null }>(
        `select * from cma.invitation_preview($1, $2, $3, $4)`,
        [token, identity.provider, identity.subject, identity.email],
      ));
    const row = one(r.rows, "invitation_preview");
    return {
      result: row.result, tenantName: row.tenant_name, roleName: row.role_name, invitedEmail: row.invited_email,
      locale: row.locale, expiresAt: iso(row.expires_at),
    };
  },

  async acceptInvitation(identity, token): Promise<InvitationAcceptResult> {
    if (!INVITE_TOKEN_RE.test(token)) return "invalid";
    const r = await withoutTenant((q) =>
      q.query<{ result: InvitationAcceptResult }>(
        `select result from cma.accept_invitation($1, $2, $3, $4)`,
        [token, identity.provider, identity.subject, identity.email],
      ));
    return one(r.rows, "accept_invitation").result;
  },

  // ---- Configuration (migration 0005a): every function checks tenant.configure inside (CMA06) ----

  async listConfigStatuses(me): Promise<ConfigStatus[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; name: string; is_working: boolean; is_productive: boolean; is_paid: boolean; is_billable: boolean;
                                 work_area: WorkArea | null; is_default: boolean; sort_order: number; status: string; usage_count: number }>(`select * from cma.work_statuses_all()`);
      return r.rows.map((x) => ({
        key: x.key, name: x.name, isWorking: x.is_working, isProductive: x.is_productive, isPaid: x.is_paid, isBillable: x.is_billable,
        workArea: x.work_area ?? null,
        isDefault: x.is_default, sortOrder: x.sort_order, isActive: x.status === "active", usageCount: x.usage_count,
      }));
    });
  },

  async upsertConfigStatus(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_work_status($1, $2, $3, $4, $5, $6, $7, $8)`,
      [input.key, input.name, input.isWorking, input.isProductive, input.isPaid, input.isBillable, input.sortOrder, input.workArea]));
  },

  async setDefaultStatus(me, key): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_default_work_status($1)`, [key]));
  },

  async retireStatus(me, key): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.retire_work_status($1)`, [key]));
  },

  async listConfigAppLinks(me): Promise<ConfigAppLink[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; label: string; address: string; permission_key: string | null; sort_order: number; status: string }>(
        `select * from cma.app_links_all()`);
      return r.rows.map((x) => ({ key: x.key, label: x.label, address: x.address, permissionKey: x.permission_key, sortOrder: x.sort_order, isActive: x.status === "active" }));
    });
  },

  async upsertAppLink(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_app_link($1, $2, $3, $4, $5)`,
      [input.key, input.label, input.address, input.permissionKey, input.sortOrder]));
  },

  async retireAppLink(me, key): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.retire_app_link($1)`, [key]));
  },

  async listPermissions(me): Promise<PermissionInfo[]> {
    return withTenant(ctx(me), async (q) => {
      // The catalog is defined by migrations, not tenant data; the list is read after the links'
      // own permission check, in the same transaction, so only a configurer sees it
      await q.query(`select 1 from cma.app_links_all() limit 1`);
      const r = await q.query<{ key: string; description: string }>(`select key, description from cma.permission order by key`);
      return r.rows;
    });
  },

  async upsertAbsenceType(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_absence_type($1, $2, $3, $4, 'active')`, [input.key, input.name, input.isPaid, input.sortOrder]));
  },

  async retireAbsenceType(me, key): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.retire_absence_type($1)`, [key]));
  },

  async listCoverageTargets(me): Promise<CoverageTargetRow[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ team_key: string; skill_key: string; weekday: number; min_count: number }>(`select * from cma.coverage_targets_all()`);
      return r.rows.map((x) => ({ teamKey: x.team_key, skillKey: x.skill_key, weekday: x.weekday, minCount: x.min_count }));
    });
  },

  async setCoverageTarget(me, teamKey, skillKey, weekday, minCount): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_coverage_target($1, $2, $3::smallint, $4)`, [teamKey, skillKey, weekday, minCount && minCount > 0 ? minCount : null]));
  },

  async upsertTeam(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_team($1, $2, $3::text[], $4)`, [input.key, input.name, input.markets, input.sortOrder]));
  },

  async dissolveTeam(me, key): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.dissolve_team($1)`, [key]));
  },

  async upsertSkill(me, input, active): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_skill($1, $2, $3, $4, $5)`, [input.dimension, input.key, input.name, input.sortOrder, active ? "active" : "inactive"]));
  },

  async setSkillLevels(me, dimension, levels): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select 1 from cma.set_skill_levels($1, $2::jsonb)`, [dimension, JSON.stringify(levels)]));
  },

  async setTenantSetting(me, key, value): Promise<TenantSetting> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; value: string; is_default: boolean }>(`select * from cma.set_tenant_setting($1, $2)`, [key, value]);
      const x = one(r.rows, "set_tenant_setting");
      // the cached settings of this tenant are stale now (lib/cache)
      tenantCache.invalidate(me.tenantId, "settings");
      return { key: x.key, value: x.value, isDefault: x.is_default };
    });
  },

  async getRosterWeek(me, weekStart, teamKey): Promise<RosterWeek> {
    assertDate(weekStart, "weekStart");
    return withTenant(ctx(me), async (q) => {
      // The header first: its permission check decides the rest of the transaction
      const header = await readRosterHeader(q, weekStart, teamKey);
      const people = await q.query<RosterPersonDbRow>(`select * from cma.roster_people($1::date, $2)`, [weekStart, teamKey]);
      const entries = await q.query<RosterEntryDbRow>(`select * from cma.roster_entries($1::date, $2)`, [weekStart, teamKey]);
      const coverage = await q.query<CoverageDbRow>(`select * from cma.roster_coverage($1::date, $2)`, [weekStart, teamKey]);
      const assignments = await q.query<RosterAssignmentDbRow>(`select * from cma.roster_assignments($1::date, $2)`, [weekStart, teamKey]);
      const planner = await readPlannerContext(q);
      return {
        header,
        people: people.rows.map((p): RosterPerson => ({
          userId: p.user_id, displayName: p.display_name, organisationName: p.organisation_name, timeZone: p.timezone,
          teamKeys: p.team_keys ?? [], workTypeKeys: p.work_type_keys ?? [], defaultHoursMarket: p.default_hours_market_code ?? null,
        })),
        assignments: assignments.rows.map((a): RosterAssignment => ({
          assignmentId: a.assignment_id, userId: a.user_id, date: a.business_date, code: a.code ?? "", name: a.name, kind: a.kind, workArea: a.work_area,
          isExtra: a.is_extra, start: a.start_time, end: a.end_time, hoursMarket: a.hours_market_code, note: a.note, recordedAt: a.recorded_at.toISOString(),
          absenceKey: a.absence_key ?? null, absenceName: a.absence_name ?? null,
        })),
        planner,
        entries: entries.rows.map(toRosterEntry),
        coverage: coverage.rows.map((c): RosterCoverageRow => ({
          date: c.business_date, skillKey: c.skill_key, skillName: c.skill_name, plannedPeople: c.planned_people,
          peopleNames: c.people_names ?? [], target: c.target,
        })),
      };
    });
  },

  async listRosterWeeks(me, teamKey, range): Promise<RosterWeekSummary[]> {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ week_start: string; status: "draft" | "published"; version: number; published_at: Date | null; entry_count: number; shift_count: number }>(
        `select * from cma.roster_weeks($1, $2::date, $3::date)`, [teamKey, range.from, range.to],
      );
      return r.rows.map((w) => ({
        weekStart: w.week_start, status: w.status, version: w.version, publishedAt: w.published_at ? w.published_at.toISOString() : null,
        entryCount: w.entry_count, shiftCount: w.shift_count,
      }));
    });
  },

  async listAbsenceTypes(me): Promise<AbsenceType[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ key: string; name: string; is_paid: boolean; sort_order: number; status: string; carries_over?: boolean }>(`select * from cma.absence_types()`);
      return r.rows.map((a) => ({ key: a.key, name: a.name, isPaid: a.is_paid, sortOrder: a.sort_order, isActive: a.status === "active", carriesOver: a.carries_over === true }));
    });
  },

  async setRosterEntry(me, weekStart, teamKey, userId, date, cell, publishOthers = false): Promise<RosterCellResult> {
    assertDate(weekStart, "weekStart");
    assertDate(date, "date");
    try {
    return await withTenant(ctx(me), async (q) => {
      const kind = cell.kind === "clear" ? null : cell.kind;
      const start = cell.kind === "shift" ? cell.start : null;
      const end = cell.kind === "shift" ? cell.end : null;
      const absence = cell.kind === "absence" ? cell.absenceKey : null;
      const note = cell.kind === "clear" ? null : cell.note ?? null;
      // the planner's cell write: today in a published week publishes at once (D8, cma.roster_set_cell, 0009zx)
      const w = await q.query<{ answer: { published: boolean; waiting?: string } }>(
        `select cma.roster_set_cell($1::date, $2, $3::uuid, $4::date, $5, $6::time, $7::time, $8, $9, $10) as answer`,
        [weekStart, teamKey, userId, date, kind, start, end, absence, note, publishOthers]);
      // The cell as it stands, with its blocks and the blocks this write ended with the shift (cma.roster_cell, 0009zx)
      const r = await q.query<Omit<RosterEntryDbRow, "entry_id" | "user_id" | "business_date"> & { entry_id: string | null; assignments: BlockJson[]; ended_assignments: number }>(
        `select * from cma.roster_cell($1::date, $2, $3::uuid, $4::date)`, [weekStart, teamKey, userId, date],
      );
      const c = one(r.rows, "roster_cell");
      return {
        status: "saved",
        entry: c.entry_id ? toRosterEntry({ ...c, entry_id: c.entry_id, user_id: userId, business_date: date }) : null,
        assignments: (c.assignments ?? []).map(toBlock),
        endedAssignments: c.ended_assignments,
        published: one(w.rows, "roster_set_cell").answer.published === true,
        // E5 (addition 0010a): a shift of today without a block waits for its blocks
        ...(one(w.rows, "roster_set_cell").answer.waiting === "no_assignments" ? { waiting: "no_assignments" as const } : {}),
      };
    });
    } catch (e) {
      // D8: today's change in a published week would also publish other changes; the planner asks first
      const m = e instanceof CmaDbError && e.sqlState === "CMA03" ? /^publish_others=(\d+)$/.exec(e.pgDetail ?? "") : null;
      if (m) return { status: "confirm", otherChanges: Number(m[1]) };
      const empty = emptyShiftsOf(e);
      if (empty) return { status: "refused", emptyShifts: empty };
      throw e;
    }
  },

  async setRosterAssignments(me, weekStart, teamKey, userId, date, blocks, publishOthers): Promise<RosterAssignmentsResult> {
    assertDate(weekStart, "weekStart");
    assertDate(date, "date");
    try {
      return await withTenant(ctx(me), async (q) => {
        const r = await q.query<{ answer: { kept: number; ended: number; added: number; published: boolean; version: number; blocks: BlockJson[] } }>(
          `select cma.roster_set_assignments($1::date, $2, $3::uuid, $4::date, $5::jsonb, $6) as answer`,
          [weekStart, teamKey, userId, date, JSON.stringify(blocks), publishOthers],
        );
        const a = one(r.rows, "roster_set_assignments").answer;
        return { status: "saved", kept: a.kept, ended: a.ended, added: a.added, published: a.published, version: a.version, blocks: (a.blocks ?? []).map(toBlock) };
      });
    } catch (e) {
      // D8: today's change in a published week would also publish other changes; the planner asks first
      const m = e instanceof CmaDbError && e.sqlState === "CMA03" ? /^publish_others=(\d+)$/.exec(e.pgDetail ?? "") : null;
      if (m) return { status: "confirm", otherChanges: Number(m[1]) };
      const empty = emptyShiftsOf(e);
      if (empty) return { status: "refused", emptyShifts: empty };
      throw e;
    }
  },

  async getRosterSlotCoverage(me, date, teamKey): Promise<RosterSlotCoverageRow[]> {
    assertDate(date, "date");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ slot_start: Date; slot_time: string; working: number; code: string; hours_market_code: string | null; people: number }>(
        `select * from cma.roster_slot_coverage($1::date, $2)`, [date, teamKey]);
      return r.rows.map((x) => ({ slotStart: x.slot_start.toISOString(), slotTime: x.slot_time.slice(0, 5), working: x.working, code: x.code, hoursMarket: x.hours_market_code, people: x.people }));
    });
  },

  async getRosterPlannedHours(me, weekStart, teamKey): Promise<RosterPlannedRow[]> {
    assertDate(weekStart, "weekStart");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ user_id: string; business_date: string; code: string; kind: "work" | "pause"; hours_market_code: string | null; planned_minutes: number }>(
        `select * from cma.roster_planned_hours($1::date, $2)`, [weekStart, teamKey]);
      return r.rows.map((x) => ({ userId: x.user_id, date: x.business_date, code: x.code, kind: x.kind, hoursMarket: x.hours_market_code, plannedMinutes: x.planned_minutes }));
    });
  },

  async getStandardWeek(me): Promise<StandardWeekDay[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{
        user_id: string; iso_weekday: number; kind: "shift" | "absence"; start_time: string | null; end_time: string | null; absence_key: string | null;
        absence_name: string | null; note: string | null; assignments: StandardWeekDay["assignments"] | null; recorded_at: Date;
      }>(`select * from cma.standard_week()`);
      return r.rows.map((x) => ({
        userId: x.user_id, isoWeekday: x.iso_weekday, kind: x.kind, start: x.start_time, end: x.end_time, absenceKey: x.absence_key,
        absenceName: x.absence_name, note: x.note, assignments: x.assignments ?? [], recordedAt: x.recorded_at.toISOString(),
      }));
    });
  },

  async saveStandardWeek(me, weekStart, teamKey): Promise<RosterReportRow[]> {
    assertDate(weekStart, "weekStart");
    return withTenant(ctx(me), async (q) =>
      (await q.query<RosterReportDbRow>(`select * from cma.save_standard_week($1::date, $2)`, [weekStart, teamKey])).rows.map(toReport));
  },

  async applyStandardWeek(me, weekStart, teamKey): Promise<RosterReportRow[]> {
    assertDate(weekStart, "weekStart");
    return withTenant(ctx(me), async (q) =>
      (await q.query<RosterReportDbRow>(`select * from cma.apply_standard_week($1::date, $2)`, [weekStart, teamKey])).rows.map(toReport));
  },

  async getRosterConfiguration(me) {
    return withTenant(ctx(me), async (q) => {
      // The catalog first: cma.assignment_types checks the acting person (CMA01); the active statuses as listStatuses reads
      // them (a plain read: no time_event count, unlike the Statuses page's cma.work_statuses_all)
      const types = (await q.query<AssignmentTypeDbRow>(`select * from cma.assignment_types()`)).rows.map(toAssignmentType);
      const st = await q.query<{ key: string; name: string; is_working: boolean; is_productive: boolean; work_area: WorkArea | null; is_default: boolean }>(
        `select key, name, is_working, is_productive, work_area, is_default from cma.work_status
          where tenant_id = cma.current_tenant_id() and status = 'active' order by sort_order, key`);
      const statuses = st.rows.map((x) => ({ key: x.key, name: x.name, isWorking: x.is_working, isProductive: x.is_productive, workArea: x.work_area, isDefault: x.is_default }));
      return { types, statuses, settings: await readSettings(q) };
    });
  },

  async listAssignmentTypes(me): Promise<AssignmentType[]> {
    return withTenant(ctx(me), async (q) => (await q.query<AssignmentTypeDbRow>(`select * from cma.assignment_types()`)).rows.map(toAssignmentType));
  },

  async upsertAssignmentType(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_assignment_type($1, $2, $3, $4, $5, $6, $7)`,
      [input.code, input.name, input.kind, input.isExtra ? null : input.statusKey, input.isExtra, input.sortOrder, input.isActive ? "active" : "inactive"]));
  },

  async setAbsenceCarriesOver(me, key, carriesOver): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_absence_carries_over($1, $2)`, [key, carriesOver]));
  },

  async publishRoster(me, weekStart, teamKey): Promise<RosterPublishResult> {
    assertDate(weekStart, "weekStart");
    try {
      return await withTenant(ctx(me), async (q) => {
        await q.query(`select 1 from cma.roster_publish($1::date, $2)`, [weekStart, teamKey]);
        return { status: "published", header: await readRosterHeader(q, weekStart, teamKey) };
      });
    } catch (e) {
      // E5 (addition 0010a): a shift dated today or later without any block refuses Publish; the detail names them
      const empty = emptyShiftsOf(e);
      if (empty) return { status: "refused", emptyShifts: empty };
      throw e;
    }
  },

  async copyRosterWeek(me, fromWeekStart, toWeekStart, teamKey): Promise<RosterReportRow[]> {
    assertDate(fromWeekStart, "from");
    assertDate(toWeekStart, "to");
    return withTenant(ctx(me), async (q) =>
      (await q.query<RosterReportDbRow>(`select * from cma.roster_copy_week_report($1::date, $2::date, $3)`, [fromWeekStart, toWeekStart, teamKey])).rows.map(toReport));
  },

  async getMyRoster(me, range): Promise<MyRosterDay[]> {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{
        business_date: string; is_published: boolean; kind: "shift" | "absence" | null; start_time: string | null; end_time: string | null;
        absence_key: string | null; absence_name: string | null; note: string | null; team_name: string | null; published_at: Date | null;
        assignments?: PublishedAssignment[] | null;
      }>(`select * from cma.my_roster($1::date, $2::date)`, [range.from, range.to]);
      return r.rows.map((d) => ({
        date: d.business_date, isPublished: d.is_published, kind: d.kind, start: d.start_time, end: d.end_time,
        absenceKey: d.absence_key, absenceName: d.absence_name, note: d.note, teamName: d.team_name,
        publishedAt: d.published_at ? d.published_at.toISOString() : null, assignments: d.assignments ?? [],
      }));
    });
  },

  async getRosterToday(me): Promise<TodayShift[]> {
    return withTenant(ctx(me), (q) => readRosterToday(q));
  },

  async getMyProfile(me): Promise<MyProfile> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{
        user_id: string; email: string; display_name: string; organisation_name: string; timezone: string;
        role_name: string | null; time_kept: boolean; teams: DirectoryDbRow["teams"]; skills: DirectoryDbRow["skills"];
      }>(`select * from cma.my_profile()`);
      const p = one(r.rows, "my_profile");
      return {
        userId: p.user_id, email: p.email, displayName: p.display_name, organisationName: p.organisation_name, timeZone: p.timezone,
        roleName: p.role_name, timeKept: p.time_kept, teams: p.teams ?? [],
        skills: (p.skills ?? []).map((k) => ({ dimension: k.dimension, key: k.key, name: k.name, level: k.level, levelName: k.levelName })),
      };
    });
  },

  async listMyMessages(me, since, limit): Promise<MyMessages> {
    return withTenant(ctx(me), async (q) => {
      // The screen knows instants to the millisecond and the database to the microsecond: the newest
      // message the poller saw would come back on every poll, so "after" means after its millisecond
      const r = await q.query<MessageDbRow>(
        `select * from cma.my_messages(case when $1::timestamptz is null then null else $1::timestamptz + interval '999 microseconds' end, $2::int)`, [since, limit]);
      const c = await q.query<{ n: number }>(`select cma.my_unread_count() as n`);
      return { messages: r.rows.map(toMessage), unreadCount: Number(one(c.rows, "my_unread_count").n) };
    });
  },

  async markMessagesRead(me, ids): Promise<MessagesWritten> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ n: number }>(`select cma.mark_messages_read($1::uuid[]) as n`, [ids]);
      // The new unread count from the same transaction, after the write (its own statement: a stable function in the
      // write's statement would read the snapshot before it), so the screen takes it without another read (N07, D3)
      const c = await q.query<{ n: number }>(`select cma.my_unread_count() as n`);
      return { changed: Number(one(r.rows, "mark_messages_read").n), unreadCount: Number(one(c.rows, "my_unread_count").n) };
    });
  },

  async acknowledgeMessage(me, id): Promise<MessagesWritten> {
    return withTenant(ctx(me), async (q) => {
      await q.query(`select cma.acknowledge_message($1::uuid)`, [id]);
      const c = await q.query<{ n: number }>(`select cma.my_unread_count() as n`);
      return { changed: 1, unreadCount: Number(one(c.rows, "my_unread_count").n) };
    });
  },

  async sendMessage(me, input): Promise<SentMessage> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ id: string }>(`select cma.send_message($1, $2, $3, $4::jsonb) as id`,
        [input.title, input.body, input.urgency, JSON.stringify(input.target)]);
      const id = one(r.rows, "send_message").id;
      // The recipients were written in this transaction; the stats function counts them (messages.send holds it)
      const c = await q.query<{ recipients: number }>(
        `select recipients from cma.message_stats((now() - interval '1 day')::date, (now() + interval '1 day')::date) where message_id = $1::uuid`, [id]);
      return { id, recipients: Number(c.rows[0]?.recipients ?? 0) };
    });
  },

  async getMessageStats(me, range): Promise<MessageStat[]> {
    assertDate(range.from, "from");
    assertDate(range.to, "to");
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<StatDbRow>(`select * from cma.message_stats($1::date, $2::date)`, [range.from, range.to]);
      return r.rows.map(toStat);
    });
  },

  async withdrawMessage(me, id) {
    return withTenant(ctx(me), async (q) => {
      // the function checks messages.withdraw (CMA06) and the message (CMA02); a second withdrawal answers the first time
      const r = await q.query<{ at: Date }>(`select cma.withdraw_message($1::uuid) as at`, [id]);
      return { withdrawnAt: one(r.rows, "withdraw_message").at.toISOString() };
    });
  },

  // ---- Sources, markets, alert rules (addition 0008e): every function checks tenant.configure inside (CMA06) ----

  async listSources(me): Promise<SourceConnection[]> {
    return withTenant(ctx(me), async (q) => (await q.query<SourceDbRow>(`select * from cma.sources()`)).rows.map(toSource));
  },

  async getSource(me, id): Promise<SourceDetail> {
    return withTenant(ctx(me), async (q) => {
      const connection = await readSource(q, id);
      const config = await readConfig(q, id);
      const cat = await readCatalogs(q, id);
      // A telephony connection's missed-call reasons and newest call id (addition 0008i)
      const telephony = connection.kind === "telephony" || (connection.kind === null && connection.heldKinds.includes("telephony"));
      const reasons = telephony
        ? (await q.query<{ r: { missedReasons: MissedReasonDb[]; sampleCallId: string | null } }>(`select cma.connection_missed_reasons($1::uuid) as r`, [id])).rows[0]!.r
        : { missedReasons: [], sampleCallId: null };
      // A CRM connection's task catalogs and newest task id (addition 0008n), and every pipeline's own response time (0008o)
      const crm = connection.kind === "crm" || (connection.kind === null && connection.heldKinds.includes("crm"));
      const tasks: TaskCatalogsJson = crm
        ? (await q.query<{ r: TaskCatalogsJson }>(`select cma.connection_task_catalogs($1::uuid) as r`, [id])).rows[0]!.r
        : { statuses: [], types: [], sampleTaskId: null };
      const sla = await q.query<{ record_type: string; source_pipeline_id: string; sla_minutes: number | null }>(
        `select record_type, source_pipeline_id, sla_minutes from cma.connection_pipeline where connection_id = $1::uuid`, [id]);
      const slaOf = new Map(sla.rows.map((x) => [`${x.record_type}:${x.source_pipeline_id}`, x.sla_minutes]));
      // the connection's last 20 runs, newest first (addition 0008zq)
      const reads = await q.query<{ run_id: string; job: string; stream: string | null; started_at: Date; finished_at: Date | null; status: SourceRead["status"];
        counts: Record<string, number> | null; error: string | null }>(`select * from cma.source_reads($1::uuid)`, [id]);
      return {
        connection,
        reads: reads.rows.map((r) => ({ runId: r.run_id, job: r.job, stream: r.stream, startedAt: r.started_at.toISOString(),
          finishedAt: r.finished_at ? r.finished_at.toISOString() : null, status: r.status, counts: r.counts ?? {}, error: r.error })),
        pipelines: config.pipelines.map((p) => toPipeline(p, slaOf.get(`${p.recordType}:${p.pipelineId}`) ?? null)),
        forms: cat.forms.map((f) => ({
          formId: f.formId, name: f.name, isCounted: f.isCounted, isPolled: f.isPolled, category: f.category, leadSource: f.leadSource, market: f.market,
          keptFields: f.keptFields ?? [], marketField: f.marketField, leadCondition: f.leadCondition, fields: f.fields ?? [], isActive: f.status === "active",
        })),
        callOutcomes: cat.callOutcomes.map((o) => ({ outcomeRef: o.outcomeRef, label: o.label, isConnected: o.isConnected, isActive: o.status === "active" })),
        lines: cat.lines.map((l) => ({ lineRef: l.lineRef, name: l.name, digits: l.digits, market: l.market, isCounted: l.isCounted, isActive: l.status === "active" })),
        tags: cat.tags.map((t) => ({ tagRef: t.tagRef, name: t.name, isCounted: t.isCounted, meaning: t.meaning ?? null, isActive: t.status === "active" })),
        fields: config.fields.map((f) => ({ entity: f.entity, field: f.field, refSystem: f.refSystem, slot: f.slot, property: f.property,
          sourceType: f.sourceType ?? null, checkedAt: isoAny(f.checkedAt), state: f.state ?? null })),
        reasons: (config.reasons ?? []).map((x) => ({ recordType: x.recordType, value: x.value, label: x.label, order: x.order, isDataQuality: x.isDataQuality,
          isActive: x.status === "active" })),
        writeback: config.writeback.map((w) => ({ field: w.field, slot: w.slot, property: w.property, mode: w.mode, enabled: w.enabled })),
        store: config.store,
        sampleIds: { ...(cat.sampleIds ?? {}), ...(reasons.sampleCallId ? { call: reasons.sampleCallId } : {}), ...(tasks.sampleTaskId ? { task: tasks.sampleTaskId } : {}) },
        missedReasons: reasons.missedReasons.map((x) => ({
          code: x.code, label: x.label, countsInServiceLevel: x.countsInServiceLevel, needsCallback: x.needsCallback,
          inCatalog: x.inCatalog, seenCalls: x.seenCalls, lastSeenAt: x.lastSeenAt ? new Date(x.lastSeenAt).toISOString() : null,
        })),
        taskStatuses: tasks.statuses.map((s) => ({ statusRef: s.statusRef, label: s.label, isDone: s.isDone, seenTasks: s.seenTasks, lastSeenAt: isoAny(s.lastSeenAt) })),
        taskTypes: tasks.types.map((y) => ({ typeRef: y.typeRef, label: y.label, isCallback: y.isCallback, isCounted: y.isCounted, seenTasks: y.seenTasks, openTasks: y.openTasks, lastSeenAt: isoAny(y.lastSeenAt) })),
        inboxes: crm ? (config.inboxes ?? []).map((b) => ({ inboxId: b.inboxId, name: b.name, isCounted: b.isCounted, market: b.market, isActive: b.status === "active" })) : [],
        mailboxes: crm ? (config.inboxAccounts ?? []).map((a) => ({ accountId: a.accountId, name: a.name, label: a.label, inboxId: a.inboxId, channelId: a.channelId,
          isCounted: a.isCounted, market: a.market, isActive: a.status === "active" })) : [],
        inboxChannels: crm ? (config.inboxChannels ?? []).map((k) => ({ channelId: k.channelId, name: k.name, kind: k.kind, isCounted: k.isCounted, isActive: k.status === "active" })) : [],
        reviewChannels: (cat.reviewChannels ?? []).map((c) => ({ channelId: c.channelId, name: c.name, locale: c.locale, market: c.market, isCounted: c.isCounted,
          firstSeenAt: isoAny(c.firstSeenAt)!, deletedAt: isoAny(c.deletedAt), reviews: c.reviews, lastSubmittedAt: isoAny(c.lastSubmittedAt) })),
      };
    });
  },

  async getEmailReport(me, range, group, filter): Promise<EmailReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the group and the filters first; one pass over the period and its previous span for
      // every section, and with a filter set the figures without it (period 'unfiltered', 0008x)
      const r = await q.query<EmailDbRow>(`select * from cma.email_report_page($1::date, $2::date, $3, $4, $5, $6)`,
        [range.from, range.to, group, filter.market, filter.inbox, filter.account]);
      const filtered = filter.market !== null || filter.inbox !== null || filter.account !== null;
      // the filter lists come from the period without the filters: the page's own rows when it has none
      const whole = filtered ? r.rows.filter((x) => x.period === "unfiltered").map((x) => ({ ...x, period: "current" })) : r.rows;
      const has = await readHasEmail(q);
      const history = await q.query<{ history_start: string | null }>(`select cma.email_history_start()::text as history_start`);
      const settings = await emailSettings(q);
      const waiting = await q.query<{ connection_id: string; thread_source_id: string; inbox_name: string | null; account_name: string | null; market: string;
        waiting_since: Date; waited_seconds: number; waited_business_seconds: number | null; record_url: string | null; total_rows: number }>(
        `select * from cma.email_waiting($1, $2, $3)`, [filter.market, filter.inbox, filter.account]);
      const nr = await q.query<{ connection_id: string; deal_source_id: string; pipeline_label: string; market: string; owner_user_id: string | null;
        owner_name: string | null; last_email_at: Date; days_since: number; record_url: string | null; total_rows: number }>(
        `select r.*, u.display_name as owner_name from cma.email_not_responding($1) r left join cma.app_user u on u.id = r.owner_user_id`, [filter.market]);
      const prev = previousPeriod(range, dateKeyInZone(new Date(), me.timeZone));
      const total = r.rows.find((x) => x.period === "current" && x.dimension === "total");
      const previous = r.rows.find((x) => x.period === "previous");
      return {
        ...range, group, filter, email: has,
        rows: emailRowsOf(r.rows, group), total: toEmailFigures(total!), previous: toEmailFigures(previous!),
        previousFrom: prev.from, previousTo: prev.to, previousPartial: prev.partial, historyStart: history.rows[0]?.history_start ?? null,
        byInbox: emailRowsOf(r.rows, "inbox"), byAccount: emailRowsOf(r.rows, "account"), byCategory: emailRowsOf(r.rows, "category"),
        byMarket: emailRowsOf(r.rows, "market"),
        receivedByInbox: emailSeriesOf(r.rows, `${group}_inbox`), receivedByAccount: emailSeriesOf(r.rows, `${group}_account`),
        ...settings,
        waiting: {
          rows: waiting.rows.map((x): EmailWaitingRow => ({
            connectionId: x.connection_id, threadId: x.thread_source_id, inboxName: x.inbox_name, accountName: x.account_name, market: x.market,
            waitingSince: x.waiting_since.toISOString(), waitedSeconds: x.waited_seconds, waitedBusinessSeconds: x.waited_business_seconds, recordUrl: x.record_url,
          })),
          total: waiting.rows[0]?.total_rows ?? 0,
        },
        notResponding: {
          rows: nr.rows.map((x): EmailNotRespondingRow => ({
            connectionId: x.connection_id, dealId: x.deal_source_id, pipelineLabel: x.pipeline_label, market: x.market, ownerUserId: x.owner_user_id,
            ownerName: x.owner_name, lastEmailAt: x.last_email_at.toISOString(), daysSince: x.days_since, recordUrl: x.record_url,
          })),
          total: nr.rows[0]?.total_rows ?? 0,
        },
        ...emailListsOf(whole),
      };
    });
  },

  async getEmailPerAgent(me, range, filter): Promise<EmailPerAgent> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks performance.team and the tenant's reports.per_person first (CMA06); one pass over the period for
      // per person (part 'person') and the figures without the filters for the filter lists (part 'dimension', 0008x)
      const r = await q.query<EmailPersonPageDbRow>(`select * from cma.email_per_person_page($1::date, $2::date, $3, $4, $5)`,
        [range.from, range.to, filter.market, filter.inbox, filter.account]);
      const whole = r.rows.filter((x) => x.part === "dimension").map((x): EmailDbRow => ({ ...x, period: "current" }));
      const has = await readHasEmail(q);
      const settings = await emailSettings(q);
      const rows = r.rows.filter((x) => x.part === "person").map(toEmailPerson);
      return {
        ...range, filter, email: has, rows: rows.filter((x) => x.kind !== "total"), total: rows.find((x) => x.kind === "total")!,
        replyTargetMinutes: settings.replyTargetMinutes, ...emailListsOf(whole),
      };
    });
  },

  async getFirstOrders(me, range, group, filter): Promise<FirstOrdersReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the group and the filters first; one pass of cma.first_orders_of for the report
      // (part 'report'), the amounts (part 'amounts') and the list (part 'list'), each in its read's order (0008x)
      const page = await q.query<FirstOrderPageDbRow>(`select * from cma.first_orders_page($1::date, $2::date, $3, $4, $5)`,
        [range.from, range.to, group, filter.market, filter.level]);
      const r = { rows: page.rows.filter((x) => x.part === "report") };
      const amounts = { rows: page.rows.filter((x) => x.part === "amounts") };
      const list = { rows: page.rows.filter((x) => x.part === "list") };
      const history = await q.query<{ history_start: string | null; phone_start: string | null; connected: boolean }>(
        `select history_start::text, phone_start::text, connected from cma.first_orders_history_start()`);
      const prev = previousPeriod(range, dateKeyInZone(new Date(), me.timeZone));
      const toAmount = (a: (typeof amounts.rows)[number]): FirstOrderAmount => ({
        market: a.group_key, currency: a.currency === "none" ? null : a.currency, orders: a.orders, amount: numOrNull(a.amount),
        callCenterAmount: Number(a.call_center_amount), selfServiceAmount: Number(a.self_service_amount),
      });
      return {
        ...range, group, filter, connected: history.rows[0]?.connected ?? false,
        rows: firstOrderRowsOf(r.rows, group),
        total: toFirstOrderFigures(r.rows.find((x) => x.period === "current" && x.dimension === "total")),
        previous: toFirstOrderFigures(r.rows.find((x) => x.period === "previous")),
        previousFrom: prev.from, previousTo: prev.to, previousPartial: prev.partial,
        byLevel: firstOrderRowsOf(r.rows, "level"), byMarket: firstOrderRowsOf(r.rows, "market"),
        amounts: amounts.rows.filter((a) => a.dimension === "total").map(toAmount),
        amountsByMarket: amounts.rows.filter((a) => a.dimension === "market").map(toAmount),
        list: {
          rows: list.rows.map(toFirstOrderListRow),
          total: list.rows[0]?.total_rows ?? 0,
        },
        historyStart: history.rows[0]?.history_start ?? null, phoneStart: history.rows[0]?.phone_start ?? null,
        settings: await attributionSettings(q), markets: await marketCodes(q),
      };
    });
  },

  async getFirstOrdersExport(me, range, filter): Promise<FirstOrderListRow[]> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<FirstOrderListDbRow>(`select * from cma.first_orders_list($1::date, $2::date, $3, $4, 500)`,
        [range.from, range.to, filter.market, filter.level]);
      return r.rows.map(toFirstOrderListRow);
    });
  },

  async getOrdersPerPerson(me, range, filter): Promise<OrdersPerPerson> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks performance.team and the tenant's reports.per_person (orders) first (CMA06)
      const r = await q.query<OrderPersonDbRow>(`select * from cma.first_orders_per_person($1::date, $2::date, $3, $4)`,
        [range.from, range.to, filter.market, filter.level]);
      const history = await q.query<{ connected: boolean }>(`select connected from cma.first_orders_history_start()`);
      const rows = r.rows.map(toOrderPerson);
      const total = rows.find((x) => x.kind === "total") ?? toOrderPerson({ row_kind: "total", user_id: null, display_name: null, unlinked_owners: null,
        orders: 0, lead_deal: 0, conversation: 0, email: 0, phone_match: 0, other_levels: 0, days_median: null });
      return {
        ...range, filter, connected: history.rows[0]?.connected ?? false, rows: rows.filter((x) => x.kind !== "total"), total,
        settings: await attributionSettings(q), markets: await marketCodes(q),
      };
    });
  },

  async getAttempts(me, range, group, filter): Promise<AttemptsReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the group and the filters first; one pass of cma.attempts_per_deal_of over the
      // previous span and the period (0008y, 0008z)
      const j = one((await q.query<{ j: AttemptsPageDb }>(`select cma.attempts_per_deal_page($1::date, $2::date, $3, $4, $5, $6, $7) as j`,
        [range.from, range.to, group, filter.market, filter.pipeline, filter.attempted, filter.outcome])).rows, "attempts_per_deal_page").j;
      const prev = previousPeriod(range, dateKeyInZone(new Date(), me.timeZone));
      return {
        ...range, group, filter, current: toAttemptFigures(j.current), previous: toAttemptFigures(j.previous),
        previousFrom: prev.from, previousTo: prev.to, previousPartial: prev.partial,
        buckets: j.buckets.map((b): AttemptBucket => ({ bucket: b.bucket, label: b.label, deals: b.deals, firstConversation: b.first_conversation, won: b.won, lost: b.lost })),
        outcomes: { rows: j.outcomes.rows.map(toAttemptOutcomeRow), notDecided: j.outcomes.not_decided, open: j.outcomes.open, ordered: j.outcomes.ordered,
          unknown: j.outcomes.unknown },
        speedBuckets: { buckets: j.speed_buckets.buckets, none: j.speed_buckets.none, noHours: j.speed_buckets.no_hours },
        groups: j.groups.map((g): AttemptGroupRow => ({ groupKey: g.key, label: g.label, ...toAttemptFigures(g) })),
        sinceLast: { buckets: j.since_last.buckets, noHours: j.since_last.no_hours },
        list: { total: j.list.total, rows: j.list.rows.map(toAttemptListRow) },
        markets: j.markets, pipelines: j.pipelines, historyStart: j.history_start, settings: toAttemptSettings(j.settings),
      };
    });
  },

  async getAttemptsPerAgent(me, range, filter): Promise<AttemptsPerAgent> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks performance.team and the tenant's reports.per_person (attempts) first (CMA06)
      const j = one((await q.query<{ j: AttemptsPersonDb }>(`select cma.attempts_per_person_page($1::date, $2::date, $3, $4, $5, $6) as j`,
        [range.from, range.to, filter.market, filter.pipeline, filter.attempted, filter.outcome])).rows, "attempts_per_person_page").j;
      const rows: AttemptPerson[] = j.rows.map((p) => ({ kind: "person", userId: p.user_id, name: p.display_name, unlinkedOwners: null, ...toAttemptFigures(p) }));
      if (j.not_linked) rows.push({ kind: "notLinked", userId: null, name: null, unlinkedOwners: j.not_linked.unlinked_owners, ...toAttemptFigures(j.not_linked) });
      return {
        ...range, filter, rows, total: { kind: "total", userId: null, name: null, unlinkedOwners: null, ...toAttemptFigures(j.total) },
        markets: j.markets, pipelines: j.pipelines, historyStart: j.history_start, settings: toAttemptSettings(j.settings),
      };
    });
  },

  async getDealAttempts(me, dealId): Promise<DealAttempt[]> {
    return withTenant(ctx(me), async (q) => {
      // the function checks reports.view or performance.team (CMA06) and the deal (CMA02); the agent's name only when allowed
      const r = await q.query<DealAttemptDb>(`select * from cma.attempts_of_deal($1::uuid)`, [dealId]);
      return r.rows.map((x) => ({
        n: x.n, startedAt: x.started_at.toISOString(), connected: x.connected, talkSeconds: x.talk_seconds, conversation: x.conversation,
        outcomeLabel: x.outcome_label, agentName: x.agent_name,
      }));
    });
  },

  async getFunnel(me, range, filter): Promise<FunnelReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days and the filters first; one pass of cma.funnel_rows_of (0008zb)
      const j = one((await q.query<{ j: FunnelPageDb }>(`select cma.deal_funnel_page($1::date, $2::date, $3, $4, $5) as j`,
        [range.from, range.to, filter.pipeline, filter.market, filter.sourceChannel])).rows, "deal_funnel_page").j;
      return {
        ...range, filter, stages: j.stages.map(toFunnelStage),
        byPipeline: {
          rows: j.by_pipeline.rows.map((p) => ({ key: p.key, label: p.label, current: toFunnelFigures(p.current), previous: toFunnelFigures(p.previous) })),
          total: { current: toFunnelFigures(j.by_pipeline.total.current), previous: toFunnelFigures(j.by_pipeline.total.previous) },
        },
        previousFrom: j.previous_from, previousTo: j.previous_to, previousPartial: j.previous_partial, historyStart: j.history_start,
        timedStages: j.timed_stages, ...funnelListsOf(j),
      };
    });
  },

  async getLostReasons(me, range, group, filter): Promise<LostReasonsReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days, the group and the filters first; the list capped by follow_up.list_rows
      const j = one((await q.query<{ j: LostPageDb }>(`select cma.lost_reasons_page($1::date, $2::date, $3, $4, $5, $6) as j`,
        [range.from, range.to, filter.pipeline, filter.market, filter.sourceChannel, group])).rows, "lost_reasons_page").j;
      return {
        ...range, group, filter, current: toLostFigures(j.current), previous: toLostFigures(j.previous),
        previousFrom: j.previous_from, previousTo: j.previous_to, previousPartial: j.previous_partial, reasonState: j.reason_state, historyStart: j.history_start,
        reasons: j.reasons, dataQualityReasons: j.data_quality_reasons, noReason: j.no_reason,
        byMarket: j.by_market.map((m) => toLostGroup(m.market, m)), bySource: j.by_source.map((c) => toLostGroup(c.source_channel, c)),
        byPeriod: j.by_period.map((p) => ({ key: p.key, lost: p.lost, real: p.real, noReason: p.no_reason, dataQuality: p.data_quality, reasons: p.reasons })),
        list: {
          total: j.list.total,
          rows: j.list.rows.map((r) => ({ dealId: r.deal_id, dealSourceId: r.deal_source_id, recordUrl: r.record_url, pipelineLabel: r.pipeline_label, market: r.market,
            createdAt: isoOf(r.created_at)!, closedAt: isoOf(r.closed_at)! })),
        },
        ...funnelListsOf(j),
      };
    });
  },

  async getCancellations(me, range, group, market): Promise<CancellationsReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days, the group and the market first; the list capped by follow_up.list_rows
      const j = one((await q.query<{ j: CancellationsPageDb }>(`select cma.cancellations_page($1::date, $2::date, $3, $4) as j`,
        [range.from, range.to, market, group])).rows, "cancellations_page").j;
      return {
        ...range, group, market,
        kind: j.kind ? { key: j.kind.key, label: j.kind.label, recordType: j.kind.record_type, status: j.kind.status } : null,
        current: toCancellationFigures(j.current), previous: toCancellationFigures(j.previous),
        previousFrom: j.previous_from, previousTo: j.previous_to, previousPartial: j.previous_partial,
        byMarket: j.by_market.map((m) => ({ ...toCancellationFigures(m), market: m.market })),
        byPeriod: j.by_period.map((p) => ({ ...toCancellationFigures(p), key: p.key, market: p.market })),
        reasonState: j.reason_state, reasons: j.reasons,
        list: {
          total: j.list.total,
          rows: j.list.rows.map((r) => ({ recordId: r.record_id, sourceId: r.source_id, recordUrl: r.record_url, pipelineLabel: r.pipeline_label ?? "", market: r.market,
            isClosed: r.is_closed, createdAt: isoOf(r.created_at)!, closedAt: isoOf(r.closed_at), reason: r.reason })),
        },
        markets: j.markets, historyStart: j.history_start,
      };
    });
  },

  async getReviews(me, range, group, market): Promise<ReviewsReport> {
    // a period keeps the 92 days; All (from null, addition 0008zw) runs from the tenant's first counted review to its end
    if (range.from === null) assertDate(range.to, "to");
    else assertReportRange({ from: range.from, to: range.to });
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days of a period, the market and the group first (addition 0008ze; All, 0008zw)
      const j = one((await q.query<{ j: ReviewsPageDb }>(`select cma.reviews_page($1::date, $2::date, $3, $4) as j`,
        [range.from, range.to, market, group])).rows, "reviews_page").j;
      return {
        from: j.from ?? range.from ?? range.to, to: j.to ?? range.to, all: j.all ?? range.from === null,
        group, market, current: toReviewFigures(j.figures), previous: toReviewFigures(j.previous),
        previousFrom: j.previous_from, previousTo: j.previous_to, previousPartial: j.previous_partial,
        distribution: j.distribution, byPeriod: j.groups.map((g) => ({ key: g.key, ...toReviewFigures(g) })),
        byMarket: j.markets.map((m) => ({ market: m.market, name: m.name, current: toReviewFigures(m.current), previous: toReviewFigures(m.previous) })),
        byChannel: j.channels.map((c) => ({ channel: c.channel, name: c.name, market: c.market, current: toReviewFigures(c.current), previous: toReviewFigures(c.previous) })),
        linkLevels: j.link_levels, inviteEvents: j.invite_events.map((e) => ({ eventType: e.event_type, reviews: e.reviews, previous: e.previous })),
        marketStates: j.market_states, historyStart: j.history_start, negativeMaxRating: j.negative_max_rating, isSetUp: j.is_set_up, markets: j.filter_markets,
      };
    });
  },

  async getCourtesy(me, range, period, group, filter): Promise<CourtesyReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days, the period, the group and the filters first, and answers the list's rows
      // with the contact's record link from the CRM connection's record_url_contact template (addition 0009a)
      const j = one((await q.query<{ j: CourtesyPageDb }>(`select cma.courtesy_page($1::date, $2::date, $3, $4, $5, $6, $7) as j`,
        [range.from, range.to, period, group, filter.market, filter.segment, filter.state])).rows, "courtesy_page").j;
      const n = j.now;
      return {
        from: j.from, to: j.to, period, group, filter, rows: j.rows, setUp: j.set_up, hasStore: j.has_store, startDate: j.start_date,
        settings: { dueDays: j.settings.due_days, alertAttempts: j.settings.alert_attempts, ages: j.settings.ages, orderKinds: j.settings.order_kinds,
          completedTags: j.settings.completed_tags ?? [] },
        now: n ? { orders: n.orders, dueOpen: n.due_open, notDue: n.not_due, dueNoAttempt: n.due_no_attempt, attempted: n.attempted, unreachable: n.unreachable,
          completed: n.completed, noContact: n.no_contact } : null,
        // completed courtesy orders by completion date (addition 0009d: orders, no longer calls)
        completed: j.completed ? toCourtesyCompleted(j.completed) : null, previous: j.previous ? toCourtesyCompleted(j.previous) : null,
        previousFrom: j.previous_from, previousTo: j.previous_to, previousPartial: j.previous_partial,
        // per market the period's orders (by order date) and the orders completed in the period (by completion date; addition 0009d)
        byMarket: j.markets.map((m) => ({ market: m.market, name: m.name, ...toCourtesyCounts(m), completedInPeriod: m.completed_in_period })),
        marketsTotal: j.markets_total ? { ...toCourtesyCounts(j.markets_total), completedInPeriod: j.markets_total.completed_in_period } : null,
        byGroup: j.groups.map((g) => ({ key: g.key, ...toCourtesyCounts(g), markets: g.markets.map((m) => ({ market: m.market, ...toCourtesyCounts(m) })) })),
        cohorts: j.cohorts, perPerson: j.per_person ? j.per_person.map((x) => ({ userId: x.user_id, name: x.name, ...toCourtesyCompleted(x) })) : null,
        list: {
          total: j.list.total,
          rows: j.list.rows.map((r) => ({ orderId: r.order_id, orderName: r.order_name, store: r.store, storeName: r.store_name, market: r.market, segment: r.segment,
            createdAt: isoOf(r.created_at)!, businessDate: r.business_date, dueDate: r.due_date, daysPastDue: r.days_past_due, attempts: r.attempts,
            lastAttemptAt: isoOf(r.last_attempt_at), state: r.state, outcome: r.outcome, completedAt: isoOf(r.completed_at), recordUrl: r.record_url })),
        },
        markets: j.filter_markets, segments: j.filter_segments,
      };
    });
  },

  async getLeadCohorts(me, range, period, split, filter): Promise<LeadCohortsReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the 92 days, the period, the split and the filters first; one pass of
      // cma.lead_cohort_rows_of (addition 0008zm)
      const j = one((await q.query<{ j: LeadCohortsDb }>(`select cma.lead_cohorts_report($1::date, $2::date, $3, $4, $5, $6, $7) as j`,
        [range.from, range.to, period, filter.market, filter.sourceChannel, split, filter.pipeline])).rows, "lead_cohorts_report").j;
      return {
        ...range, period, split, filter, ages: j.ages, leadToOrderDays: j.lead_to_order_days, historyStart: j.history_start,
        cohorts: j.cohorts.map(toLeadCohortRow), rows: j.rows.map(toLeadCohortRow), ...funnelListsOf(j),
      };
    });
  },

  async getFleetAreas(me, filter): Promise<FleetPage> {
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission (CMA06) and the filters (CMA04), and answers set_up false alone while the tenant's
      // fleet_management.dummy_preview is off (addition 0009t)
      const j = one((await q.query<{ j: FleetAreasDb }>(`select cma.fleet_areas($1, $2) as j`, [filter.market, filter.model])).rows, "fleet_areas").j;
      if (!j.set_up) return { setUp: false, filter, today: null, timeZone: null, markets: [], models: [], areas: [], pastDueNotInField: 0 };
      return {
        setUp: true, filter, today: j.today ?? null, timeZone: j.time_zone ?? null, markets: j.filter_markets ?? [], models: j.filter_models ?? [],
        areas: (j.areas ?? []).map(toFleetArea),
        pastDueNotInField: Number(j.past_due_not_in_field ?? 0),
      };
    });
  },

  async getFleetPage(me, query): Promise<FleetPageDoc> {
    return withTenant(ctx(me), async (q) => {
      // one read for the page (addition 0009v, E6): the function checks the permission (CMA06), the filters and the state
      // (CMA04), answers set_up false alone while fleet_management.dummy_preview is off, and else computes the devices once
      // for the tiles, the areas and the list's first page
      const j = one((await q.query<{ j: FleetPageDb }>(`select cma.fleet_page($1, $2, $3, $4::uuid) as j`,
        [query.market, query.model, query.state, query.areaId])).rows, "fleet_page").j;
      const filter = { market: query.market, model: query.model };
      if (!j.set_up) {
        return {
          setUp: false, filter, today: null, timeZone: null, markets: [], models: [], areas: [], pastDueNotInField: 0,
          tiles: { in_field: 0, past_due: 0, past_due_in_field: 0, past_due_not_in_field: 0, monitored: 0, ready: 0, needs_attention: 0, no_connection: 0, not_monitored: 0 },
          list: { setUp: false, page: 1, pageSize: 50, total: 0, timeZone: null, rows: [] },
        };
      }
      const t = j.tiles;
      const timeZone = j.time_zone ?? null;
      return {
        setUp: true, filter, today: j.today ?? null, timeZone, markets: j.filter_markets ?? [], models: j.filter_models ?? [],
        areas: (j.areas ?? []).map(toFleetArea), pastDueNotInField: Number(j.past_due_not_in_field ?? 0),
        tiles: {
          in_field: Number(t?.in_field ?? 0), past_due: Number(t?.past_due ?? 0), past_due_in_field: Number(t?.past_due_in_field ?? 0),
          past_due_not_in_field: Number(t?.past_due_not_in_field ?? 0), monitored: Number(t?.monitored ?? 0), ready: Number(t?.ready ?? 0),
          needs_attention: Number(t?.needs_attention ?? 0), no_connection: Number(t?.no_connection ?? 0), not_monitored: Number(t?.not_monitored ?? 0),
        },
        list: {
          setUp: true, page: j.list?.page ?? 1, pageSize: j.list?.page_size ?? 50, total: Number(j.list?.total ?? 0), timeZone,
          rows: (j.list?.rows ?? []).map(toFleetRow),
        },
      };
    });
  },

  async getFleetRows(me, query): Promise<FleetRowsPage> {
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the filters, the state and the page (addition 0009t); 50 a page
      const j = one((await q.query<{ j: FleetRowsDb }>(`select cma.fleet_rows($1, $2, $3, $4::uuid, $5, $6) as j`,
        [query.market, query.model, query.state, query.areaId, query.attentionOnly, query.page])).rows, "fleet_rows").j;
      if (!j.set_up) return { setUp: false, page: query.page, pageSize: 50, total: 0, timeZone: null, rows: [] };
      return {
        setUp: true, page: j.page ?? query.page, pageSize: j.page_size ?? 50, total: Number(j.total ?? 0), timeZone: j.time_zone ?? null,
        rows: (j.rows ?? []).map(toFleetRow),
      };
    });
  },

  async getMaintenance(me, filter): Promise<MaintenanceReport> {
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the horizon (the tenant's current month or later, 1 to 24 months) and the filters first (addition 0008zi);
      // the debt status filter, the sixth argument, since 0009zm (CMA04 for a value that is no filter and no debt status of the catalog)
      const j = one((await q.query<{ j: MaintenancePageDb }>(`select cma.maintenance_page($1::date, $2, $3, $4, $5, $6) as j`,
        [filter.fromMonth, filter.months, filter.market, filter.model, filter.scope, filter.debt ?? null])).rows, "maintenance_page").j;
      return {
        filter, currentMonth: j.current_month, bundleWindowDays: j.bundle_window_days, isSetUp: j.is_set_up, buckets: j.buckets,
        componentKinds: j.component_kinds,
        cells: j.cells.map((c) => ({ bucket: c.bucket, market: c.market, model: c.model, components: c.components, componentItems: c.component_items,
          endOfLife: c.end_of_life, exchanges: c.exchanges })),
        unknown: j.unknown, unknownItems: j.unknown_items, devices: j.devices, markets: j.filter_markets, models: j.filter_models,
        maintenancePausedDevices: Number(j.maintenance_paused_devices ?? 0),
        debtStatuses: (j.debt_statuses ?? []).map((d) => ({ key: d.key, name: d.name, pausesMaintenance: d.pauses_maintenance })),
      };
    });
  },

  async getMaintenanceRows(me, filter, bucket, view, limit): Promise<MaintenanceRows> {
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the horizon, the filters, the bucket, the view and the limit (addition 0008zi); the
      // contact's link comes from the CRM connection's own template (cma.record_url: record_url_contact), null without one; the
      // register gets no link: the Workspace links to the CRM and the telephony system only
      const r = await q.query<MaintenanceRowDb>(
        `select r.*, cma.record_url(r.crm_connection_id, 'contact', r.crm_contact_source_id) as contact_url
         from cma.maintenance_rows($1::date, $2, $3, $4, $5, $6, $7, $8, $9) r`,
        [filter.fromMonth, filter.months, bucket, filter.market, filter.model, filter.scope, filter.debt ?? null, view, limit]);
      return { total: Number(r.rows[0]?.total_rows ?? 0), rows: r.rows.map(toMaintenanceRow) };
    });
  },

  async getPledgePage(me, check, limit): Promise<PledgePage> {
    return withTenant(ctx(me), async (q) => {
      // the functions check pledges.view (CMA06), the check and the limit (CMA04) (addition 0009j); a check's serials in the
      // same transaction as the page
      const j = one((await q.query<{ j: PledgePageDb }>(`select cma.pledge_page() as j`)).rows, "pledge_page").j;
      let checkRows: PledgePage["checkRows"] = null;
      if (check !== null) {
        const r = await q.query<{ serial: string | null; source_id: string; value: string | null; total_rows: string }>(
          `select serial, source_id, value, total_rows from cma.pledge_finding_rows($1, $2)`, [check, limit]);
        checkRows = { check, total: Number(r.rows[0]?.total_rows ?? 0), rows: r.rows.map((x) => ({ serial: x.serial, sourceId: x.source_id, value: x.value })) };
      }
      return {
        files: j.files.map((f) => ({ valuationDate: f.valuation_date, takenAt: isoOf(f.taken_at)!, loans: f.loans, devices: f.devices })),
        today: { valuationDate: j.today.valuation_date, loans: j.today.loans.map((l) => ({ number: l.number, lenderLabel: l.lender_label, devices: l.devices,
          inStorage: l.in_storage, acquisitionValue: l.acquisition_value, currentValue: l.current_value, receipts: l.receipts })) },
        checks: j.checks, unmappedLanguages: j.unmapped_languages, quarter: j.quarter, fileNamePrefix: j.file_name_prefix, isSetUp: j.is_set_up, checkRows,
      };
    });
  },

  async getPledgeFile(me, valuationDate): Promise<PledgeFile> {
    return withTenant(ctx(me), async (q) => {
      // the function checks pledges.view (CMA06), the file's date (CMA02 when none) and its 50,000 rows (CMA04) (addition 0009j);
      // every row carries the file's name prefix: the stored file's own, or the tenant's setting for today's version
      const r = await q.query<PledgeFileDbRow>(`select * from cma.pledge_file($1::date)`, [valuationDate]);
      return { fileNamePrefix: r.rows[0]?.file_name_prefix ?? "Pledge_Lists", rows: r.rows.map((x) => ({
        valuationDate: x.valuation_date, takenAt: x.taken_at === null ? null : new Date(x.taken_at).toISOString(), loanNumber: x.loan_number,
        lenderLabel: x.lender_label, areaLabel: x.area_label, nameSuffix: x.name_suffix, layout: x.layout === 2 ? 2 : 1, serial: x.serial,
        typeLabel: x.type_label, market: x.market, language: x.language, customerId: x.customer_id, startDate: x.start_date,
        firstShippedOn: x.first_shipped_on, monthsDepreciating: x.months_depreciating, depreciationPerMonth: x.depreciation_per_month,
        acquisitionValue: x.acquisition_value, receipts: x.receipts, currentValue: x.current_value,
      })) };
    });
  },

  async getDealsPerPerson(me, range, filter): Promise<DealsPerPerson> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks performance.team and the tenant's reports.per_person (deals) first (CMA06)
      const j = one((await q.query<{ j: DealsPerPersonDb }>(`select cma.deals_per_person_page($1::date, $2::date, $3, $4, $5) as j`,
        [range.from, range.to, filter.pipeline, filter.market, filter.sourceChannel])).rows, "deals_per_person_page").j;
      const rows: DealPerson[] = j.rows.map((p) => ({ kind: "person", userId: p.user_id, name: p.display_name, unlinkedOwners: null, ...toDealFigures(p) }));
      if (j.not_linked) rows.push({ kind: "notLinked", userId: null, name: null, unlinkedOwners: j.not_linked.unlinked_owners, ...toDealFigures(j.not_linked) });
      return { ...range, filter, rows, total: { kind: "total", userId: null, name: null, unlinkedOwners: null, ...toDealFigures(j.total) }, ...funnelListsOf(j) };
    });
  },

  async getCallbacksKept(me, range): Promise<CallbacksKept> {
    assertReportRange(range);
    // the functions check reports.view or performance.team (CMA06) and the 92 days (CMA04)
    return withTenant(ctx(me), (q) => readCallbacksKept(q, range));
  },

  async getCallbacksPerOwner(me, range): Promise<CallbackOwner[]> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks performance.team (CMA06)
      const r = await q.query<{ callback_owners: CallbackKeptDbRow[] }>(`select ${callbackOwnersColumn("$1", "$2")}`, [range.from, range.to]);
      return one(r.rows, "callbacks_kept_per_owner").callback_owners.map(toCallbackOwner);
    });
  },

  async getJourneys(me): Promise<Journey[]> {
    return withTenant(ctx(me), async (q) => {
      // the function checks reports.view or performance.team (CMA06) and leaves the archived journeys out
      const r = await q.query<{ code: string; name: string; summary: string | null; market: string | null; status: JourneyStatus;
        design_url: string | null; prerequisites: string[] }>(`select code, name, summary, market, status, design_url, prerequisites from cma.journeys()`);
      return r.rows.map((x) => ({ code: x.code, name: x.name, summary: x.summary, market: x.market, status: x.status, designUrl: x.design_url,
        prerequisites: x.prerequisites }));
    });
  },

  async setSourceStageOutcome(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_stage_outcome($1::uuid, 'deal', $2, $3, $4)`, [id, input.pipelineId, input.stageId, input.outcome]));
  },

  async setSourceStageReadTimes(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_stage_read_times($1::uuid, 'deal', $2, $3, $4)`, [id, input.pipelineId, input.stageId, input.readTimes]));
  },

  async setSourceReasonField(me, id, input): Promise<void> {
    // an empty property removes the mapping; a changed one loses its checked data type until the next sweep reads it
    await withTenant(ctx(me), (q) => q.query(`select cma.set_connection_field($1::uuid, $2, 'reason', '', $3, 1::smallint)`, [id, input.recordType, input.property ?? ""]));
  },

  async setSourceReasonDataQuality(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_reason_data_quality($1::uuid, $2, $3, $4)`, [id, input.recordType, input.value, input.isDataQuality]));
  },

  async getRecordKinds(me): Promise<RecordKindConfig[]> {
    return withTenant(ctx(me), async (q) => {
      type KindDb = { key: string; label: string; recordType: RecordKind["recordType"]; status: RecordKind["status"]; sortOrder: number; isCancellationKind: boolean;
        rules: { connectionId: string; pipelineId: string | null; pipelineLabel: string | null; category: string | null; status: string }[] };
      // the function checks tenant.configure (CMA06)
      const k = one((await q.query<{ k: KindDb[] }>(`select cma.record_kinds() as k`)).rows, "record_kinds").k;
      return k.map((x) => ({
        key: x.key, label: x.label, recordType: x.recordType, status: x.status, sortOrder: x.sortOrder, isCancellationKind: x.isCancellationKind,
        rules: x.rules.map((r) => ({ connectionId: r.connectionId, pipelineId: r.pipelineId, pipelineLabel: r.pipelineLabel, category: r.category, isActive: r.status === "active" })),
      }));
    });
  },

  async setRecordKind(me, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.set_record_kind($1, $2, $3, $4)`, [input.key, input.label, input.recordType, input.sortOrder]);
      if (input.isActive !== null) await q.query(`select cma.set_record_kind_status($1, $2)`, [input.key, input.isActive ? "active" : "archived"]);
    });
  },

  async setRecordKindRule(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_record_kind_rule($1::uuid, $2, $3, $4, $5)`, [id, input.kindKey, input.pipelineId, input.category, input.active]));
  },

  async setSourceInbox(me, id, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      // set_inbox takes the work type and channel too: the stored ones travel back unchanged
      const cur = await q.query<{ work_type: string | null; channel: string | null }>(
        `select s.key as work_type, ch.key as channel from cma.connection_inbox b
           left join cma.skill s on s.tenant_id = b.tenant_id and s.id = b.work_type_skill_id
           left join cma.channel ch on ch.tenant_id = b.tenant_id and ch.id = b.channel_id
          where b.connection_id = $1::uuid and b.source_inbox_id = $2`, [id, input.inboxId]);
      await q.query(`select cma.set_inbox($1::uuid, $2, $3, $4, $5, $6)`,
        [id, input.inboxId, input.isCounted, input.market, cur.rows[0]?.work_type ?? null, cur.rows[0]?.channel ?? null]);
    });
  },

  async getSubscriptionVariants(me, connectionId) {
    // one transaction: the variants with their mapping, the device models, the tenant's propositions (0009ze)
    return withTenant(ctx(me), async (q) => {
      const v = await q.query<{ connection_id: string; market: string | null; variant_source_id: string; product_source_id: string | null;
        product_title: string | null; variant_title: string | null; sku: string | null; in_catalog: boolean; active_lines: number;
        line_kind: "device" | "accessory" | "service" | "other" | null; model_key: string | null; devices_per_unit: number | null; proposition: string | null }>(
        `select connection_id, market, variant_source_id, product_source_id, product_title, variant_title, sku, in_catalog, active_lines,
                line_kind, model_key, devices_per_unit, proposition
           from cma.subscription_variants($1::uuid)`, [connectionId]);
      const m = await q.query<{ key: string; name: string }>(
        `select key, name from cma.device_model where tenant_id = cma.current_tenant_id() and status = 'active' order by sort_order, name collate "C", key collate "C"`);
      const p = await q.query<{ v: string }>(`select cma.setting_of(cma.current_tenant_id(), 'subscriptions.propositions') as v`);
      return {
        variants: v.rows.map((r) => ({ connectionId: r.connection_id, market: r.market, variantSourceId: r.variant_source_id, productSourceId: r.product_source_id,
          productTitle: r.product_title, variantTitle: r.variant_title, sku: r.sku, inCatalog: r.in_catalog, activeLines: Number(r.active_lines),
          lineKind: r.line_kind, modelKey: r.model_key, devicesPerUnit: r.devices_per_unit === null ? null : Number(r.devices_per_unit), proposition: r.proposition })),
        models: m.rows,
        propositions: (p.rows[0]?.v ?? "").split(",").map((x) => x.trim()).filter(Boolean),
      };
    });
  },

  async setSubscriptionVariant(me, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_subscription_variant_mapping($1::uuid, $2, $3, $4, $5, $6)`,
      [input.connectionId, input.variantSourceId, input.lineKind, input.modelKey, input.devicesPerUnit, input.proposition]));
  },

  async setSourceMailbox(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_inbox_account($1::uuid, $2, $3, $4, $5)`, [id, input.accountId, input.label, input.isCounted, input.market]));
  },

  async setSourceReviewChannel(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_review_channel($1::uuid, $2, $3, $4)`, [id, input.channelId, input.market, input.isCounted]));
  },

  async setSourceInboxChannel(me, id, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      const cur = await q.query<{ channel: string | null }>(
        `select ch.key as channel from cma.connection_inbox_channel k left join cma.channel ch on ch.tenant_id = k.tenant_id and ch.id = k.channel_id
          where k.connection_id = $1::uuid and k.source_channel_id = $2`, [id, input.channelId]);
      await q.query(`select cma.set_inbox_channel($1::uuid, $2, $3, $4)`, [id, input.channelId, cur.rows[0]?.channel ?? null, input.isCounted]);
    });
  },

  async setSourcePipelineSla(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_pipeline_sla($1::uuid, $2, $3, $4)`, [id, input.recordType, input.pipelineId, input.slaMinutes]));
  },

  async setSourceTaskStatus(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_task_status($1::uuid, $2, $3, $4)`, [id, input.statusRef, input.label, input.isDone]));
  },

  async setSourceTaskType(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_task_type($1::uuid, $2, $3, $4, $5)`, [id, input.typeRef, input.label, input.isCallback, input.isCounted]));
  },

  async setSourceConnection(me, id, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      const cur = await readSource(q, id);
      if (input.name !== undefined && input.name !== cur.name) {
        // the name through the function that owns it, with the stored secret names passed back unchanged
        await q.query(`select 1 from cma.upsert_connection($1, $2, $3, $4, $5)`, [cur.adapter, input.name, cur.accountId, cur.signingSecretName, cur.tokenSecretName]);
      }
      if (input.isActive !== undefined && input.isActive !== cur.isActive) {
        await q.query(`select cma.set_connection_status($1::uuid, $2)`, [id, input.isActive ? "active" : "inactive"]);
      }
      if (input.kind !== undefined && input.kind !== cur.kind) {
        await q.query(`select cma.set_connection_kind($1::uuid, $2)`, [id, input.kind]);
      }
    });
  },

  async setSourceSettings(me, id, settings): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_connection_settings($1::uuid, $2::jsonb)`, [id, JSON.stringify(settings)]));
  },

  async setSourcePipeline(me, id, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      const cur = (await readConfig(q, id)).pipelines.find((p) => p.recordType === input.recordType && p.pipelineId === input.pipelineId);
      if (!cur || cur.isCounted !== input.isCounted) {
        await q.query(`select cma.set_connection_pipeline($1::uuid, $2, $3, $4, $5, $6)`,
          [id, input.recordType, input.pipelineId, input.isCounted, cur?.isRouted ?? false, cur?.workType ?? null]);
      }
      if (!cur || cur.isLead !== input.isLead) {
        await q.query(`select cma.set_pipeline_lead($1::uuid, $2, $3, $4)`, [id, input.recordType, input.pipelineId, input.isLead]);
      }
      // the order pipeline switch (0008u), when given
      if (input.isOrder !== undefined && (!cur || (cur.isOrder ?? false) !== input.isOrder)) {
        await q.query(`select cma.set_pipeline_order($1::uuid, $2, $3, $4)`, [id, input.recordType, input.pipelineId, input.isOrder]);
      }
    });
  },

  async setSourceForms(me, id, changes): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      const forms = (await readCatalogs(q, id)).forms;
      for (const c of changes) {
        const f = forms.find((x) => x.formId === c.formId);
        await q.query(`select cma.set_form($1::uuid, $2, $3, $4, $5, $6::text[])`, [id, c.formId, c.isCounted, c.leadSource, c.market, f?.keptFields ?? []]);
        // polled and the category (addition 0008p), when given; set_form made a counted form polled already
        if (c.isPolled !== undefined || c.category !== undefined) {
          await q.query(`select cma.set_form_reporting($1::uuid, $2, $3, $4, $5)`,
            [id, c.formId, c.isPolled ?? (c.isCounted || (f?.isPolled ?? false)), c.category === undefined ? (f?.category ?? null) : c.category, c.market]);
        }
      }
    });
  },

  async getFormCategories(me): Promise<FormCategory[]> {
    return withTenant(ctx(me), async (q) => (await q.query<{ code: string; name: string; sort_order: number; status: string; forms: number }>(
      `select * from cma.form_categories()`)).rows.map((r) => ({ code: r.code, name: r.name, sortOrder: r.sort_order, isActive: r.status === "active", forms: r.forms })));
  },

  async setFormCategory(me, input): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.set_form_category($1, $2, $3)`, [input.code, input.name, input.sortOrder]);
      await q.query(`select cma.set_form_category_status($1, $2)`, [input.code, input.isActive ? "active" : "inactive"]);
    });
  },

  async setSourceCallOutcomes(me, id, changes): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      for (const c of changes) await q.query(`select cma.set_call_outcome($1::uuid, $2, $3)`, [id, c.outcomeRef, c.isConnected]);
    });
  },

  async setSourceLine(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_telephony_number($1::uuid, $2, $3, $4)`, [id, input.lineRef, input.market, input.isCounted]));
  },

  async getSourceLineStoredCalls(me, id, lineRef): Promise<LineStoredCalls> {
    return withTenant(ctx(me), async (q) => {
      // tenant.configure, and CMA02 for a line the tenant does not have (0008y)
      const r = one((await q.query<{ stored_calls: number; first_started_at: Date | null }>(
        `select stored_calls, first_started_at from cma.telephony_number_stored_calls($1::uuid, $2)`, [id, lineRef])).rows, "telephony_number_stored_calls");
      return { storedCalls: r.stored_calls, firstStartedAt: r.first_started_at ? r.first_started_at.toISOString() : null };
    });
  },

  async setSourceTag(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_telephony_tag($1::uuid, $2, $3)`, [id, input.tagRef, input.isCounted]));
  },

  async setSourceTagMeaning(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_telephony_tag_meaning($1::uuid, $2, $3)`, [id, input.tagRef, input.meaning]));
  },

  async setSourceMissedReason(me, id, input): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_telephony_missed_reason($1::uuid, $2, $3, $4, $5)`,
      [id, input.code, input.label, input.countsInServiceLevel, input.needsCallback]));
  },

  async setSourceStore(me, id, store): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.upsert_commerce_store($1::uuid, $2, $3, $4, $5, $6)`,
      [id, store.handle, store.name, store.market, store.currency, store.timeZone]));
  },

  async getMarkets(me) {
    return withTenant(ctx(me), async (q) => {
      const markets = (await q.query<MarketDbRow>(`select * from cma.markets_all()`)).rows.map(toMarket);
      const hours = (await q.query<{ market: string; weekday: number; hours: string }>(`select * from cma.business_hours_all()`)).rows;
      const holidays = (await q.query<{ market: string; day: string; name: string }>(`select market, to_char(day, 'YYYY-MM-DD') as day, name from cma.business_holidays_all()`)).rows;
      return { markets, hours: hours.map((h) => ({ market: h.market, weekday: h.weekday, hours: h.hours })), holidays };
    });
  },

  async upsertMarket(me, input, active): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.upsert_market($1, $2, $3, $4, $5, $6, $7::smallint, $8)`,
        [input.code, input.name, input.timeZone, input.languageCode, input.currency, input.languageSkillKey, input.minLanguageLevel, input.sortOrder]);
      const cur = await q.query<{ status: string; hours_market_code: string | null }>(
        `select status, hours_market_code from cma.markets_all() where code = $1`, [input.code]);
      // The hours market (addition 0009zo) before the status: the table's trigger checks both (an hours market others book
      // under stays active and maps to itself), and the refusal rolls the whole save back
      if (input.hoursMarketCode !== undefined && input.hoursMarketCode !== (cur.rows[0]?.hours_market_code ?? input.code)) {
        await q.query(`select cma.set_market_hours_market($1, $2)`, [input.code, input.hoursMarketCode]);
      }
      if ((cur.rows[0]?.status === "active") !== active) await q.query(`select cma.set_market_status($1, $2)`, [input.code, active ? "active" : "inactive"]);
    });
  },

  async setMarketAlias(me, alias, code): Promise<void> {
    await withTenant(ctx(me), (q) => code === null
      ? q.query(`select cma.remove_market_alias($1)`, [alias])
      : q.query(`select cma.set_market_alias($1, $2)`, [alias, code]));
  },

  async setOfficeHours(me, market, days): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      for (const d of days) await q.query(`select cma.set_business_hours($1, $2::smallint, $3)`, [market, d.weekday, d.hours]);
    });
  },

  async setHoliday(me, market, day, name): Promise<void> {
    await withTenant(ctx(me), (q) => name === null
      ? q.query(`select cma.remove_business_holiday($1, $2::date)`, [market, day])
      : q.query(`select cma.set_business_holiday($1, $2::date, $3)`, [market, day, name]));
  },

  async getAlertRules(me) {
    return withTenant(ctx(me), async (q) => {
      const rules = await readRules(q);
      // The pipelines a rule can name: of the tenant's customer-record connections (kind crm, or rows that say so),
      // read with the connections in one statement, so the page costs the same whatever the number of connections
      // (before 18 October 2026 one cma.connection_config statement per connection)
      const sources = await q.query<SourceDbRow & { config: ConfigJson | null }>(
        `select s.*, case when s.kind = 'crm' or (s.kind is null and 'crm' = any(s.held_kinds))
                          then cma.connection_config(s.connection_id) end as config
         from cma.sources() s`,
      );
      const pipelines: AlertPipelineChoice[] = [];
      for (const row of sources.rows) {
        for (const p of row.config?.pipelines ?? []) {
          pipelines.push({ connectionName: row.name, recordType: p.recordType, pipelineId: p.pipelineId, label: p.label, isCounted: p.isCounted });
        }
      }
      // the age limit's default and, for a new review rule, the negative threshold (addition 0008ze), in one statement
      const set = new Map((await q.query<{ key: string; value: string | null }>(
        `select key, value from cma.tenant_settings() where key in ('alerts.max_age_minutes', 'reviews.negative_max_rating')`)).rows.map((x) => [x.key, x.value]));
      return { rules, pipelines, defaultMaxAgeMinutes: Number(set.get("alerts.max_age_minutes") ?? 60), negativeMaxRating: Number(set.get("reviews.negative_max_rating") ?? 2) };
    });
  },

  async upsertAlertRule(me, input): Promise<string> {
    return withTenant(ctx(me), async (q) => {
      const same = (await readRules(q)).find((r) => r.name === input.name.trim());
      if (same && same.trigger !== input.trigger) throw new CmaDbError("CMA03", "a rule of the other trigger holds this name");
      const r = input.trigger === "record_assigned"
        ? await q.query<{ id: string }>(`select cma.upsert_assignment_rule($1, $2, $3::text[], $4, $5) as id`,
            [input.name, input.recordType, input.pipelineIds, input.urgency, input.maxAgeMinutes])
        // a review rule (addition 0008ze): record type review, no pipelines, the audience as a created-record rule's, a highest rating
        : input.trigger === "review_submitted"
        ? await q.query<{ id: string }>(`select cma.upsert_review_rule($1, $2, $3, $4, $5, $6, $7, $8) as id`,
            [input.name, input.audiencePermission, input.matchLanguage, input.onlyClockedIn, input.fallbackPermission, input.urgency, input.maxRating,
             input.maxAgeMinutes])
        : await q.query<{ id: string }>(`select cma.upsert_message_rule($1, $2, $3::text[], $4, $5, $6, $7, $8, $9) as id`,
            [input.name, input.recordType, input.pipelineIds, input.audiencePermission, input.matchLanguage, input.onlyClockedIn,
             input.fallbackPermission, input.urgency, input.maxAgeMinutes]);
      return one(r.rows, "upsert rule").id;
    });
  },

  async setAlertRuleEnabled(me, id, enabled): Promise<void> {
    await withTenant(ctx(me), (q) => q.query(`select cma.set_message_rule_enabled($1::uuid, $2)`, [id, enabled]));
  },

  // ---- Linked accounts (addition 0008e): users.manage_agents or users.manage_all, the directory's scope ----

  async getLinkedAccounts(me) {
    return withTenant(ctx(me), async (q) => {
      const systems = (await q.query<{ system: string; role: LinkedAccountSystem["role"]; connections: string[]; is_active: boolean }>(
        `select * from cma.linked_account_systems()`)).rows;
      const accounts = (await q.query<{ user_id: string; system: string; external_id: string }>(`select * from cma.linked_accounts()`)).rows;
      return {
        systems: systems.map((x) => ({ system: x.system, role: x.role, connections: x.connections ?? [], isActive: x.is_active })),
        accounts: accounts.map((a) => ({ userId: a.user_id, system: a.system, externalId: a.external_id })),
      };
    });
  },

  async setLinkedAccount(me, userId, system, externalId): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      // the People rule, read in the same transaction: a person the caller sees must be editable (never
      // oneself); a person the caller does not see is answered by the function itself (CMA06 for a managing
      // person, CMA02 for nobody), as every other write of People is
      const r = await q.query<{ may_edit: boolean }>(`select may_edit from cma.directory() where user_id = $1::uuid`, [userId]);
      if (r.rows[0] && !r.rows[0].may_edit) throw new CmaDbError("CMA06", "may not edit this person");
      if (externalId === null) await q.query(`select cma.remove_user_external_id($1::uuid, $2)`, [userId, system]);
      else await q.query(`select cma.set_user_external_id($1::uuid, $2, $3)`, [userId, system, externalId]);
    });
  },

  async getSpeedToLeadRows(me, range): Promise<SpeedToLeadRow[]> {
    assertReportRange(range);
    return withTenant(ctx(me), (q) => readSpeedToLeadRows(q, range));
  },

  async getSpeedToLeadSummary(me, range, group, market = null) {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the tenant's next-day cutoff in the same statement (the label names it): one row even when no group has deals,
      // the groups' columns then null and left out
      const r = await q.query<SummaryDbRow & { next_day_cutoff: string }>(
        `select c.next_day_cutoff, s.*
           from (select cma.setting_of(cma.current_tenant_id(), 'speed_to_lead.next_day_cutoff') as next_day_cutoff) c
           left join lateral cma.speed_to_lead_summary($1::date, $2::date, $3, $4) s on true`,
        [range.from, range.to, group, market]);
      return {
        ...range, group, nextDayCutoff: r.rows[0]?.next_day_cutoff ?? "",
        rows: r.rows.filter((x) => x.group_key !== null).map((x) => toSummaryRow(x, group)),
      };
    });
  },

  async getSpeedToLeadFigures(me, range, market) {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<FiguresDb>(`select * from cma.speed_to_lead_figures($1::date, $2::date, $3)`, [range.from, range.to, market]);
      return toSpeedFigures(r.rows[0]!);
    });
  },

  async getSpeedToLeadDeals(me, range, market, view, limit, offset) {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // each deal's link from its connection's own template (cma.record_url), in the same statement
      const r = await q.query<DealDb & { record_url: string | null }>(
        `select d.*, cma.record_url(d.connection_id, 'deal', d.deal_source_id) as record_url
           from cma.speed_to_lead_deals_of($1::date, $2::date, $3, $4, $5, $6) d`,
        [range.from, range.to, market, view, limit, offset]);
      return { ...range, market, view, limit, offset, total: r.rows[0]?.view_total ?? 0, rows: r.rows.map((x) => toDeal(x, x.record_url)) };
    });
  },

  async getSpeedToLeadPage(me, range, market, group, view, offset) {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // one statement: the page's object and the record links of its deals (cma.record_url, the connection's template)
      const r = await q.query<{ j: { figures: FiguresDb; markets: Record<string, unknown>[]; trend_group: "day" | "week"; trend: Record<string, unknown>[]; working_weekdays: number[];
        groups: Record<string, unknown>[]; deals: DealDb[] }; urls: Record<string, string | null> | null }>(
        `select x.j, (select jsonb_object_agg(e ->> 'deal_id', cma.record_url((e ->> 'connection_id')::uuid, 'deal', e ->> 'deal_source_id'))
                        from jsonb_array_elements(x.j -> 'deals') e) as urls
           from (select cma.speed_to_lead_page($1::date, $2::date, $3, $4, $5, $6, $7) as j) x`,
        [range.from, range.to, market, group, view, SPEED_DEALS_PAGE, offset]);
      const { j, urls } = r.rows[0]!;
      return {
        figures: toSpeedFigures(j.figures),
        markets: j.markets.map((x) => toSummaryRowJson(x, "market")),
        trendGroup: j.trend_group,
        trend: j.trend.map((x) => toSummaryRowJson(x, j.trend_group)),
        workingWeekdays: j.working_weekdays,
        group,
        groups: j.groups.map((x) => toSummaryRowJson(x, group)),
        deals: {
          ...range, market, view, limit: SPEED_DEALS_PAGE, offset, total: j.deals[0]?.view_total ?? 0,
          rows: j.deals.map((x) => toDeal(x, urls?.[x.deal_id] ?? null)),
        },
      };
    });
  },

  async getIntake(me, range): Promise<Intake> {
    assertReportRange(range);
    return withTenant(ctx(me), (q) => readIntake(q, range));
  },

  async getDataQualityReport(me): Promise<DataQualityReport> {
    // The checks and the stored result's Refreshed at in one statement (addition 0008zr); the outbox guard as below
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ check_key: string; description: string; total: number | null; computed_at: Date | null }>(
        `select d.*, cma.data_quality_computed_at() as computed_at from cma.data_quality() d`);
      const o = await q.query<{ n: number }>(
        `select count(*)::integer as n
           from cma.outbox_action o
           join cma.integration_connection c on c.tenant_id = o.tenant_id and c.id = o.connection_id and c.status = 'active'
          where o.tenant_id = cma.current_tenant_id()
            and o.status in ('pending', 'failed', 'in_flight') and o.next_attempt_at < now() - make_interval(mins => $1)`,
        [OUTBOX_LATE_MINUTES]);
      return {
        checks: withOutboxPending(r.rows.map((x) => ({ key: x.check_key, description: x.description, total: x.total })), o.rows[0]?.n ?? 0),
        computedAt: isoAny(r.rows[0]?.computed_at ?? null),
      };
    });
  },

  async getDataQuality(me): Promise<DataQualityCheck[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ check_key: string; description: string; total: number | null }>(`select * from cma.data_quality()`);
      // The outbox guard (brief A5), read after cma.data_quality() checked the permission; the same
      // definition as the sweep's (ingest store, outboxLate)
      const o = await q.query<{ n: number }>(
        `select count(*)::integer as n
           from cma.outbox_action o
           join cma.integration_connection c on c.tenant_id = o.tenant_id and c.id = o.connection_id and c.status = 'active'
          where o.tenant_id = cma.current_tenant_id()
            and o.status in ('pending', 'failed', 'in_flight') and o.next_attempt_at < now() - make_interval(mins => $1)`,
        [OUTBOX_LATE_MINUTES]);
      return withOutboxPending(r.rows.map((x) => ({ key: x.check_key, description: x.description, total: x.total })), o.rows[0]?.n ?? 0);
    });
  },

  async getInboundService(me, range, group): Promise<InboundService> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission first; the connection state, the catalog and the setting follow
      const r = await q.query<InboundDbRow>(`select * from cma.inbound_service($1::date, $2::date, $3)`, [range.from, range.to, group]);
      const connections = await readConnections(q);
      const reasons = (await q.query<ReasonDbRow>(`select * from cma.missed_reasons()`)).rows.map(toReason);
      const set = await q.query<{ key: string; value: string }>(
        `select key, value from cma.tenant_settings() where key in ('telephony.service_level_seconds', 'telephony.waiting_max_minutes')`);
      const setting = (key: string, fallback: number) => Number(set.rows.find((x) => x.key === key)?.value ?? fallback);
      const rows = r.rows.filter((x) => x.group_key !== null).map((x) => ({ groupKey: x.group_key!, groupLabel: x.group_label, ...toFigures(x) }));
      const totalRow = r.rows.find((x) => x.group_key === null);
      return {
        ...range, group, telephony: connections.telephony, reasons,
        serviceLevelSeconds: setting("telephony.service_level_seconds", 20), waitingMaxMinutes: setting("telephony.waiting_max_minutes", 30),
        rows: connections.telephony ? rows : [],
        total: totalRow ? toFigures(totalRow) : emptyFigures(),
      };
    });
  },

  async getInboundNow(me): Promise<InboundNow> {
    return withTenant(ctx(me), (q) => readInboundNow(q));
  },

  async getCallsOverview(me, range, group, filter): Promise<CallsOverview> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission and the filters first; the connection state, the lists and the setting follow
      const r = await q.query<CallsDbRow>(`select * from cma.calls_overview($1::date, $2::date, $3, $4, $5)`,
        [range.from, range.to, filter.market, filter.line, group]);
      const connections = await readConnections(q);
      const lists = await callsFilterLists(q, range, filter);
      const current = r.rows.filter((x) => x.period === "current");
      // the previous period the database compared with (like for like: a period that reaches today
      // against the same point in the previous one), named for the deltas; today as the page resolves it
      const prev = previousPeriod(range, dateKeyInZone(new Date(), me.timeZone));
      // where the tenant's telephony history starts (addition 0008k), tenant-wide: a previous span before it shows no change
      const history = await q.query<{ history_start: string | null }>(`select cma.telephony_history_start() as history_start`);
      return {
        ...range, group, filter, telephony: connections.telephony, ...(await callSettings(q)),
        rows: connections.telephony ? current.filter((x) => x.group_key !== null).map((x) => ({ groupKey: x.group_key!, groupLabel: x.group_label, ...toCallsFigures(x) })) : [],
        total: toCallsFigures(current.find((x) => x.group_key === null)),
        previous: toCallsFigures(r.rows.find((x) => x.period === "previous")),
        previousFrom: prev.from, previousTo: prev.to, previousPartial: prev.partial,
        historyStart: history.rows[0]?.history_start ?? null,
        ...(connections.telephony ? lists : { markets: [], lines: [] }),
      };
    });
  },

  async getFormsReport(me, range, group, filter): Promise<FormsReport> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the group and the filters first; the lists and the history start follow
      const r = await q.query<FormsDbRow>(`select * from cma.forms_report($1::date, $2::date, $3, $4, $5, $6)`,
        [range.from, range.to, group, filter.market, filter.category, filter.form]);
      const whole = await q.query<FormsDbRow>(`select * from cma.forms_report($1::date, $2::date, 'week', null, null, null) where period = 'current' and group_key is null`,
        [range.from, range.to]);
      const has = await q.query<{ forms: boolean }>(`select exists (select 1 from cma.connection_form) as forms`);
      const history = await q.query<{ history_start: string | null }>(`select cma.forms_history_start() as history_start`);
      const categories = (await q.query<{ code: string; name: string; sort_order: number; status: string; forms: number }>(`select * from cma.form_categories()`)).rows
        .map((x) => ({ code: x.code, name: x.name, sortOrder: x.sort_order, isActive: x.status === "active", forms: x.forms }));
      // the previous period the database compared with (like for like), named for the deltas; today as the page resolves it
      const prev = previousPeriod(range, dateKeyInZone(new Date(), me.timeZone));
      const current = r.rows.filter((x) => x.period === "current");
      const forms = new Map(whole.rows.map((x) => [`${x.connection_id}:${x.form_id}`, x.form_name]));
      return {
        ...range, group, filter, forms: has.rows[0]?.forms ?? false,
        rows: current.filter((x) => x.group_key !== null).map(toFormsRow),
        totals: current.filter((x) => x.group_key === null).map(toFormsRow),
        previous: r.rows.filter((x) => x.period === "previous").map(toFormsRow),
        previousFrom: prev.from, previousTo: prev.to, previousPartial: prev.partial,
        historyStart: history.rows[0]?.history_start ?? null,
        categories,
        formList: [...forms.entries()].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name)),
        markets: [...new Set(whole.rows.map((x) => x.market))].sort((a, b) => (a === "unknown" ? 1 : b === "unknown" ? -1 : a.localeCompare(b))),
      };
    });
  },

  async getFormsAnswers(me, range, filter, field, value): Promise<FormsAnswers> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ period: string; connection_id: string; form_id: string; form_name: string; category: string | null; market: string;
        field: string; value: string; submissions: number }>(`select * from cma.forms_answers($1::date, $2::date, $3, $4, $5, $6, $7)`,
        [range.from, range.to, filter.market, filter.category, filter.form, field, value]);
      return {
        ...range, filter, field, value,
        rows: r.rows.map((x): FormAnswerRow => ({
          period: x.period === "previous" ? "previous" : "current", formKey: `${x.connection_id}:${x.form_id}`, formName: x.form_name,
          category: x.category, market: x.market, field: x.field, value: x.value, submissions: x.submissions,
        })),
      };
    });
  },

  async getCallsTagUse(me, range, group, filter): Promise<CallsTagUse> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ group_key: string | null; group_label: string | null; tag_key: string; tag_name: string; is_counted: boolean; conversations: number }>(
        `select * from cma.calls_tag_use($1::date, $2::date, $3, $4, $5)`, [range.from, range.to, filter.market, filter.line, group]);
      const connections = await readConnections(q);
      return {
        ...range, group, filter, telephony: connections.telephony,
        rows: connections.telephony ? r.rows.map((x) => ({ groupKey: x.group_key, groupLabel: x.group_label, tagKey: x.tag_key, tagName: x.tag_name,
          isCounted: x.is_counted, conversations: x.conversations })) : [],
      };
    });
  },

  async getCallsPerTag(me, range, filter, opts): Promise<CallsPerTag> {
    const withTotals = opts?.withTotals ?? true;
    const withConnections = opts?.withConnections ?? true;
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the range and the filters first; its total row counts the same calls as its
      // tag rows (one pass), equal to cma.calls_figures_of's (db/247 E4)
      const r = await q.query<{ row_kind: "tag" | "untagged" | "total"; tag_key: string | null; tag_name: string | null; meaning: TagMeaning | null;
        is_counted: boolean | null; outbound: number; inbound: number; calls: number }>(
        `select * from cma.calls_per_tag($1::date, $2::date, $3, $4, $5)`, [range.from, range.to, filter.market, filter.line, withTotals]);
      // the connection check only when asked: Reports → Calls has it from its overview
      const telephony = withConnections ? (await readConnections(q)).telephony : null;
      const counts = (x: { outbound: number; inbound: number; calls: number } | undefined): CallsByDirection =>
        ({ outbound: x?.outbound ?? 0, inbound: x?.inbound ?? 0, calls: x?.calls ?? 0 });
      const total = r.rows.find((x) => x.row_kind === "total");
      return {
        ...range, filter, telephony,
        rows: telephony !== false ? r.rows.filter((x) => x.row_kind === "tag").map((x) => ({
          tagKey: x.tag_key!, tagName: x.tag_name!, meaning: x.meaning, isCounted: x.is_counted ?? true, ...counts(x),
        })) : [],
        untagged: counts(r.rows.find((x) => x.row_kind === "untagged")),
        totals: withTotals ? counts(total) : null,
      };
    });
  },

  async getCallsPerAgent(me, range, filter): Promise<CallsPerAgent> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<PersonDbRow>(`select * from cma.calls_per_person($1::date, $2::date, $3, $4)`, [range.from, range.to, filter.market, filter.line]);
      const connections = await readConnections(q);
      const lists = await callsFilterLists(q, range, filter);
      const rows = r.rows.map(toCallsPerson);
      return {
        ...range, filter, telephony: connections.telephony, ...(await callSettings(q)),
        rows: connections.telephony ? rows.filter((x) => x.kind !== "total") : [],
        total: rows.find((x) => x.kind === "total")!,
        ...(connections.telephony ? lists : { markets: [], lines: [] }),
      };
    });
  },

  async getCallsPerAgentTags(me, range, filter): Promise<CallsPerAgentTags> {
    assertReportRange(range);
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ row_kind: "person" | "not_linked"; user_id: string | null; tag_key: string; tag_name: string; conversations: number }>(
        `select * from cma.calls_per_person_tags($1::date, $2::date, $3, $4)`, [range.from, range.to, filter.market, filter.line]);
      const connections = await readConnections(q);
      return {
        ...range, filter, telephony: connections.telephony,
        rows: connections.telephony ? r.rows.map((x) => ({ kind: x.row_kind === "not_linked" ? "notLinked" as const : "person" as const, userId: x.user_id,
          tagKey: x.tag_key, tagName: x.tag_name, conversations: x.conversations })) : [],
      };
    });
  },

  async getCrmRecordsPerDay(me, range): Promise<CrmRecordsDay[]> {
    assertReportRange(range);
    return withTenant(ctx(me), (q) => readCrmRecordsPerDay(q, range));
  },

  // ---- Follow-up (addition 0008o): every function checks its permission and reads the current tenant under row-level security.
  // Since addition 0008s they read the snapshot the refresh job computes once a minute (computed once on demand when a tenant has none)
  async getFollowUpPage(me, filter, callbacks): Promise<FollowUpPage & FollowUpCallbacks> {
    if (callbacks) assertReportRange(callbacks.range);
    return withTenant(ctx(me), async (q) => {
      // the function checks the permission, the filters and the per-person figures' permission itself; the rows are capped there.
      // The callbacks kept of the span (0008w) ride in the same statement (the round-trips budget, 23 October 2026); per person
      // read whenever asked, so the page costs the same whether a callback type counts or not
      const extra = callbacks ? `, ${callbacksKeptColumns("$4", "$5")}${callbacks.perOwner ? `, ${callbackOwnersColumn("$4", "$5")}` : ""}` : "";
      const row = one((await q.query<{ j: FollowUpPageDb; callback_owners?: CallbackKeptDbRow[] } & Partial<CallbacksKeptDb>>(
        `select cma.follow_up_page($1, $2, $3, null) as j${extra}`,
        [filter.market, filter.owner, filter.state, ...(callbacks ? [callbacks.range.from, callbacks.range.to] : [])])).rows, "follow_up_page");
      const j = row.j;
      const kept = callbacks ? toCallbacksKept(callbacks.range, row as CallbacksKeptDb) : null;
      return {
        callbacks: kept,
        // per person shows once a callback type counts, as before
        callbackOwners: kept?.connected && row.callback_owners ? row.callback_owners.map(toCallbackOwner) : null,
        computedAt: isoAny(j.computed_at)!, durationMs: j.duration_ms, rows: j.rows, summary: toSummary(j.summary),
        byOwner: j.by_owner ? j.by_owner.map(toOwner) : null,
        options: { markets: j.options.markets, owners: j.options.owners, hasUnowned: j.options.has_unowned },
        settings: { targetMinutes: wholeOrNull(j.settings.target_minutes), warningPct: wholeOrNull(j.settings.warning_pct) },
        counts: { leads: j.counts.lead ?? 0, tickets: j.counts.ticket ?? 0, tasks: j.counts.task ?? 0 },
        leads: { total: j.leads.total, rows: j.leads.rows.map((x) => toOpenLead(x)) },
        tickets: { total: j.tickets.total, rows: j.tickets.rows.map((x) => toOpenTicket(x)) },
        tasks: { total: j.tasks.total, rows: j.tasks.rows.map((x) => toOpenTask(x)) },
      };
    });
  },

  async getFollowUpComputedAt(me): Promise<string> {
    // one scalar for every caller: cma.follow_up_computed_at() checks a follow-up read's permission itself
    return withTenant(ctx(me), (q) => computedAt(q));
  },

  async getOpenLeads(me): Promise<FollowUpRowsAt<OpenLead>> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<OpenLeadDb>(
        `select r.*, u.display_name as owner_name, cma.record_url(r.connection_id, 'deal', r.deal_source_id) as record_url from cma.open_leads() r ${OWNER_JOIN}`);
      return { rows: r.rows.map((x) => toOpenLead(x)), computedAt: await computedAt(q) };
    });
  },

  async getOpenTickets(me): Promise<FollowUpRowsAt<OpenTicket>> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<OpenTicketDb>(
        `select r.*, u.display_name as owner_name, cma.record_url(r.connection_id, 'ticket', r.ticket_source_id) as record_url from cma.open_tickets() r ${OWNER_JOIN}`);
      return { rows: r.rows.map((x) => toOpenTicket(x)), computedAt: await computedAt(q) };
    });
  },

  async getOpenTasks(me): Promise<FollowUpRowsAt<OpenTask>> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<OpenTaskDb>(
        `select r.*, u.display_name as owner_name, cma.record_url(r.connection_id, 'task', r.task_source_id) as record_url from cma.open_tasks() r ${OWNER_JOIN}`);
      return { rows: r.rows.map((x) => toOpenTask(x)), computedAt: await computedAt(q) };
    });
  },

  async getFollowUpSummary(me): Promise<FollowUpSummaryAt> {
    return withTenant(ctx(me), (q) => readFollowUpSummary(q));
  },

  async getFollowUpByOwner(me): Promise<FollowUpRowsAt<FollowUpOwner>> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<OwnerDb>(`select * from cma.follow_up_by_owner()`);
      return { rows: r.rows.map(toOwner), computedAt: await computedAt(q) };
    });
  },

  async getMyFollowUp(me): Promise<MyFollowUp> {
    return withTenant(ctx(me), async (q) => {
      // the function answers the caller's own rows as JSON (snake_case keys, the record links filled in); the owner is the caller
      const j = one((await q.query<{ j: { leads: OpenLeadDb[]; tickets: OpenTicketDb[]; tasks: OpenTaskDb[]; computed_at: string } }>(
        `select cma.my_follow_up() as j`)).rows, "my_follow_up").j;
      return {
        leads: j.leads.map((x) => toOpenLead(x, me.displayName)),
        tickets: j.tickets.map((x) => toOpenTicket(x, me.displayName)),
        tasks: j.tasks.map((x) => toOpenTask(x, me.displayName)),
        computedAt: isoAny(j.computed_at)!,
      };
    });
  },

  async getMyFollowUpCounts(me): Promise<MyFollowUpCounts> {
    return withTenant(ctx(me), async (q) => {
      // the caller's own items counted per kind (addition 0009u): the same checks and the same counts as the lists' lengths
      const r = one((await q.query<{ leads: number; tickets: number; tasks: number; computed_at: Date }>(
        `select * from cma.my_follow_up_counts()`)).rows, "my_follow_up_counts");
      return { leads: r.leads, tickets: r.tickets, tasks: r.tasks, computedAt: r.computed_at.toISOString() };
    });
  },

  // ---- System health (addition 0008r) --------------------------------------------------------

  async getSystemHealthRuns(me): Promise<SystemHealthRun[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{
        job: string; connection_id: string | null; last_started_at: Date; last_finished_at: Date | null; last_status: "running" | "succeeded" | "failed";
        last_error: string | null; last_counts: Record<string, number>; last_succeeded_at: Date | null; last_failed_at: Date | null; last_failed_error: string | null;
        runs_24h: number; failed_24h: number;
      }>(`select * from cma.system_health_runs()`);
      return r.rows.map((x) => ({
        job: x.job, connectionId: x.connection_id, lastStartedAt: x.last_started_at.toISOString(),
        lastFinishedAt: x.last_finished_at ? x.last_finished_at.toISOString() : null, lastStatus: x.last_status, lastError: x.last_error,
        lastCounts: x.last_counts ?? {}, lastSucceededAt: x.last_succeeded_at ? x.last_succeeded_at.toISOString() : null,
        lastFailedAt: x.last_failed_at ? x.last_failed_at.toISOString() : null, lastFailedError: x.last_failed_error, runs24h: x.runs_24h, failed24h: x.failed_24h,
      }));
    });
  },

  async getOutboxStatus(me): Promise<OutboxStatusRow[]> {
    return withTenant(ctx(me), async (q) => {
      const r = await q.query<{ connection_id: string; connection_name: string; status: string; actions: number; oldest_at: Date | null; newest_at: Date | null; next_attempt_at: Date | null }>(
        `select * from cma.outbox_status()`);
      return r.rows.map((x) => ({
        connectionId: x.connection_id, connectionName: x.connection_name, status: x.status, actions: x.actions,
        oldestAt: x.oldest_at ? x.oldest_at.toISOString() : null, newestAt: x.newest_at ? x.newest_at.toISOString() : null,
        nextAttemptAt: x.next_attempt_at ? x.next_attempt_at.toISOString() : null,
      }));
    });
  },

  async probeDatabase(me): Promise<DatabaseProbe> {
    // The permission first (the page is tenant.configure's), then one trivial query timed around the whole
    // transaction: checkout, begin, the context, the query, commit. A failure is a null, never an error page
    const t0 = performance.now();
    try {
      await withTenant(ctx(me), async (q) => {
        await q.query(`select cma.assert_permission('tenant.configure')`);
        await q.query(`select 1`);
      });
      return { roundTripMs: Math.round(performance.now() - t0) };
    } catch (e) {
      if (e instanceof CmaDbError && (e.sqlState === "CMA06" || e.sqlState === "CMA01")) throw e;
      console.error(`[cma-data] probe failed: ${e instanceof CmaDbError ? e.sqlState : "error"}`);
      return { roundTripMs: null };
    }
  },

  // ---- Reports → Flash (addition 0008zn): every function checks reports.view or performance.team itself (data
  // quality's rows reports.view or tenant.configure), the forms and the dates (CMA04), a date without a snapshot (CMA02)

  async getFlashPage(me, market, asOf, from, to): Promise<FlashPageView> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: FlashPageDb }>(`select cma.flash_page($1, $2::date, $3::date, $4::date) as j`,
        [market, asOf, from, to])).rows, "flash_page").j;
      return toFlashPage(j);
    });
  },

  async getFlashOverview(me, overview, market, asOf, from, to): Promise<FlashDocumentView> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: FlashDocumentDb }>(`select cma.flash_overview($1, $2, $3::date, $4::date, $5::date) as j`,
        [overview, market, asOf, from, to])).rows, "flash_overview").j;
      return toFlashDocument(j);
    });
  },

  async getFlashView(me, query): Promise<{ document: FlashDocumentView; rows: FlashRowsView | null }> {
    // One transaction for the overview's page: the document and the first page of its list, so the view is one data call
    return withTenant(ctx(me), async (q) => {
      // data quality's Refreshed at (addition 0008zr) rides in the same statement; the other overviews' is the document's own
      // (now from a current take, addition 0009e; null when computed by the read)
      const r = one((await q.query<{ d: FlashDocumentDb; r: FlashRowsDb | null; dq_at: Date | null }>(
        `select cma.flash_overview($1, $2, $3::date, $4::date, $5::date) as d,
                case when $11 then cma.flash_rows($1, $6::jsonb, $7, $8, $9, $10, $12::date, $4::date, $5::date) end as r,
                case when $1 = 'data_quality' then cma.data_quality_computed_at() end as dq_at`,
        [query.overview, query.market, query.asOf, query.from, query.to, JSON.stringify(query.filters), query.sort, query.descending, query.limit,
          query.offset, query.withRows, query.rowsAsOf])).rows, "flash_overview");
      const document = toFlashDocument(r.d);
      return { document: { ...document, refreshedAt: r.d.overview === "data_quality" ? isoAny(r.dq_at) : document.refreshedAt },
        rows: r.r ? toFlashRows(r.r, r.d.labels) : null };
    });
  },

  async getFlashRows(me, query): Promise<FlashRowsView> {
    // the labels of a pipeline's and a stage's id in the same statement as the list, so the list's permission check
    // (cma.flash_rows: reports.view or performance.team, CMA06) answers for both; only for an overview with such dims
    const labelled = FLASH_LABELLED_DIMS[query.overview as FlashKey] !== undefined;
    return withTenant(ctx(me), async (q) => {
      const r = one((await q.query<{ j: FlashRowsDb; l: FlashLabels | null }>(
        `select cma.flash_rows($1, $2::jsonb, $3, $4, $5, $6, $7::date, $8::date, $9::date) as j,
                case when $10 then cma.flash_labels_of(cma.current_tenant_id(), $1) end as l`,
        [query.overview, JSON.stringify(query.filters), query.sort, query.descending, query.limit, query.offset, query.asOf, query.from, query.to, labelled])).rows,
        "flash_rows");
      return toFlashRows(r.j, r.l);
    });
  },

  getFlashCardReads(me, market, from, to): FlashCardReads {
    // one promise per answer, settled as its statement returns (addition 0009p): the stored cards, then each live card
    let storedOk: (v: FlashStoredCard[]) => void = () => undefined;
    let storedNo: (e: unknown) => void = () => undefined;
    const stored = new Promise<FlashStoredCard[]>((ok, no) => { storedOk = ok; storedNo = no; });
    const live = new Map(FLASH_CARD_ORDER.map((o) => {
      let ok: (v: FlashHeadlineView | null) => void = () => undefined;
      let no: (e: unknown) => void = () => undefined;
      const promise = new Promise<FlashHeadlineView | null>((a, b) => { ok = a; no = b; });
      promise.catch(() => undefined); // a card nobody awaits (not on the page) must not count as an unhandled failure
      return [o.key, { promise, ok, no }] as const;
    }));
    stored.catch(() => undefined);
    const done = withTenant(ctx(me), async (q) => {
      // the function checks the permission and the market first; one statement over the current takes
      const j = one((await q.query<{ j: { cards: { overview: string; stored: boolean; set_up?: boolean; value?: unknown; split?: unknown; definition_version?: string | null;
        refreshed_at?: string | null }[] } }>(`select cma.flash_cards_now($1) as j`, [market])).rows, "flash_cards_now").j;
      const cards = j.cards.map((c) => ({ overview: c.overview, stored: c.stored === true, setUp: c.set_up === true, value: c.stored ? flashNumber(c.value) : null,
        split: c.stored ? splitItemsOf(c.split) : null, definitionVersion: c.definition_version ?? null, refreshedAt: c.refreshed_at ?? null }));
      storedOk(cards);
      // the cheapest first: data quality's stored result, the flows over their period, then a stock overview whose take
      // may not be read now (the job is behind, a setting was just saved, a migration just ran)
      for (const o of FLASH_CARD_ORDER) {
        const card = cards.find((c) => c.overview === o.key);
        if (!card || card.stored || !card.setUp) { live.get(o.key)?.ok(null); continue; }
        live.get(o.key)?.ok(await readFlashHeadline(q, o.key, market, o.kind === "flow" ? from : null, o.kind === "flow" ? to : null));
      }
    }).catch((e: unknown) => {
      // whatever has no answer yet has none: settling a promise twice does nothing
      storedNo(e);
      for (const d of live.values()) d.no(e);
    });
    return { stored, live: (overview) => live.get(overview as FlashKey)?.promise ?? Promise.resolve(null), done };
  },

  async getFlashHeadline(me, overview, market, from, to): Promise<FlashHeadlineView> {
    return withTenant(ctx(me), (q) => readFlashHeadline(q, overview, market, from, to));
  },

  async getFlashSnapshots(me, from, to): Promise<FlashSnapshotsView> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: FlashSnapshotsDb }>(`select cma.flash_snapshots($1::date, $2::date) as j`, [from, to])).rows, "flash_snapshots").j;
      return {
        from: j.from, to: j.to, firstSnapshotDate: j.first_snapshot_date, lastSnapshotDate: j.last_snapshot_date, watch: j.watch.map(toFlashWatch),
        dates: j.dates.map((d) => ({ date: d.date, status: d.status, missedBefore: d.missed_before ?? 0, finishedAt: d.finished_at, error: d.error })),
      };
    });
  },

  async getDataQualityRows(me, query): Promise<DataQualityRowsView> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: DataQualityRowsDb }>(`select cma.data_quality_rows($1, $2, $3, $4) as j`,
        [query.check, query.market, query.limit, query.offset])).rows, "data_quality_rows").j;
      return { check: j.check, description: j.description, market: j.market, limit: j.limit, offset: j.offset, total: Number(j.total), rows: j.rows,
        computedAt: isoAny(j.computed_at ?? null) };
    });
  },

  async getActiveTop(me, fromMonth, filter): Promise<ActiveReport> {
    return withTenant(ctx(me), async (q) => {
      // above the fold (addition 0009l, decisions D15 and D16): the function checks the permission and the parameters first
      // and answers the document the refresh stored for these filters (a key lookup; computed from the take's rows for a
      // combination of filters), as of the take; nothing live. One statement, one transaction
      // since addition 0009zh the Churn rate card's last complete month of the market (cma.subscriptions_churn_card, D.4) in
      // the same statement: no round trip more
      const r = one((await q.query<{ j: Record<string, unknown>; c: unknown }>(
        `select cma.active_top($1::date, $2, $3, $4) as j, cma.subscriptions_churn_card($2) as c`,
        [fromMonth, filter.market, filter.segment, filter.channel])).rows, "active_top");
      return { ...activeFromDb(r.j), churnCard: churnCardFromDb(r.c) };
    });
  },

  async getActiveNow(me, filter): Promise<ActiveNow> {
    return withTenant(ctx(me), async (q) => {
      // the live present of the tiles (decision D16): its own statement and transaction, after the stored answer
      const j = one((await q.query<{ j: Record<string, unknown> }>(`select cma.active_now($1, $2, $3) as j`,
        [filter.market, filter.segment, filter.channel])).rows, "active_now").j;
      return activeNowFromDb(j);
    });
  },

  async getActiveRest(me, fromMonth, filter, grouping): Promise<ActiveReport> {
    return withTenant(ctx(me), async (q) => {
      // below the fold, from the stored document (computed from the take's rows for a combination of filters or a later first
      // month): its own statement and transaction
      const j = one((await q.query<{ j: Record<string, unknown> }>(`select cma.active_rest($1::date, $2, $3, $4, $5) as j`,
        [fromMonth, filter.market, filter.segment, filter.channel, grouping])).rows, "active_rest").j;
      return activeFromDb(j);
    });
  },

  async getActiveRows(me, request): Promise<ActiveList> {
    return withTenant(ctx(me), async (q) => {
      // the list's page from the stored take, by keyset (after or before a cursor: a customer's own id), with the contact's record link from the
      // CRM connection's record_url_contact template; a file's read (file: true) answers every row up to the tenant's
      // flash.file_max_rows
      const j = one((await q.query<{ j: Record<string, unknown> }>(`select cma.active_rows($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as j`,
        [request.filter.market, request.filter.segment, request.filter.channel, request.sort, request.descending, request.after ?? null,
          request.before ?? null, request.limit, request.file === true, request.band ?? null])).rows, "active_rows").j;
      return activeRowsFromDb(j);
    });
  },

  async recordActiveFile(me, filter, rows, band): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.active_file_record($1, $2, $3, $4, $5)`, [filter.market, filter.segment, filter.channel, rows, band ?? null]);
    });
  },

  async getSubscriptionsPage(me, query): Promise<SubscriptionsPage> {
    return withTenant(ctx(me), async (q) => {
      // the page in one read from the subscription facts' stored takes (addition 0009zh): the function checks the
      // permission and the filters first. One statement, one transaction
      const j = one((await q.query<{ j: Record<string, unknown> }>(
        `select cma.subscriptions_page($1, $2::uuid, $3, $4, $5::date, $6::date, $7, $8, $9, $10) as j`,
        [query.market, query.store, query.proposition, query.interval, query.from, query.to, query.measure, query.sort, query.descending, query.page ?? 1])).rows,
      "subscriptions_page").j;
      return subscriptionsPageFromDb(j, { from: query.from, to: query.to, filter: { market: query.market, store: query.store, proposition: query.proposition, interval: query.interval } });
    });
  },

  async getSubscriptionRows(me, query): Promise<SubscriptionRowsList> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: Record<string, unknown> }>(
        `select cma.subscription_rows($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10) as j`,
        [query.market, query.store, query.proposition, query.interval, query.measure, query.sort, query.descending, query.page, SUBSCRIPTIONS_PAGE_ROWS,
          query.file === true])).rows, "subscription_rows").j;
      return subscriptionRowsFromDb(j);
    });
  },

  async recordSubscriptionFile(me, part, filter, measure, rows, range): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.subscription_file_record($1, $2, $3::uuid, $4, $5, $6, $7, $8::date, $9::date)`,
        [part, filter.market, filter.store, filter.proposition, filter.interval, measure, rows, range?.from ?? null, range?.to ?? null]);
    });
  },

  async getPaymentsPage(me, query): Promise<PaymentsPage> {
    return withTenant(ctx(me), async (q) => {
      // the page in one read from the subscription facts' stored takes (addition 0009zy): the function checks the
      // permission and the filters first. One statement, one transaction
      const j = one((await q.query<{ j: Record<string, unknown> }>(
        `select cma.payments_page($1, $2::uuid, $3, $4, $5::date, $6::date, $7, $8, $9, $10) as j`,
        [query.market, query.store, query.proposition, query.interval, query.from, query.to, query.state, query.sort, query.descending, query.page ?? 1])).rows,
      "payments_page").j;
      return paymentsPageFromDb(j, { from: query.from, to: query.to, filter: { market: query.market, store: query.store, proposition: query.proposition, interval: query.interval } });
    });
  },

  async getPaymentRows(me, query): Promise<PaymentRowsList> {
    return withTenant(ctx(me), async (q) => {
      const j = one((await q.query<{ j: Record<string, unknown> }>(
        `select cma.payment_rows($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10) as j`,
        [query.market, query.store, query.proposition, query.interval, query.state, query.sort, query.descending, query.page, PAYMENTS_PAGE_ROWS,
          query.file === true])).rows, "payment_rows").j;
      return paymentRowsFromDb(j);
    });
  },

  async recordPaymentFile(me, part, filter, state, rows, range): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.payment_file_record($1, $2, $3::uuid, $4, $5, $6, $7, $8::date, $9::date)`,
        [part, filter.market, filter.store, filter.proposition, filter.interval, state, rows, range?.from ?? null, range?.to ?? null]);
    });
  },

  async recordFlashFile(me, read): Promise<void> {
    await withTenant(ctx(me), async (q) => {
      await q.query(`select cma.flash_file_record($1, $2, $3::jsonb, $4, $5::date, $6::date, $7::date, $8)`,
        [read.overview, read.part, JSON.stringify(read.filters), read.market, read.asOf, read.from, read.to, read.rows]);
    });
  },
};

/** An area's row in cma.fleet_areas's and cma.fleet_page's answers (additions 0009t, 0009v) */
interface FleetAreaDb {
  area_id: string | null; country: string | null; area_code: string | null; label: string | null; lat: string | number | null;
  lon: string | number | null; in_field: number; ready: number; needs_attention: number; no_connection: number; not_monitored: number;
  past_due: number;
}

/** A device's row in cma.fleet_rows's and cma.fleet_page's lists (additions 0009t, 0009v) */
interface FleetRowDb {
  device_id: string; serial: string | null; model: string; market: string; area_id: string | null; area_code: string | null;
  area_label: string | null; state: FleetState | null; reason: FleetReason | null; last_self_test_on: string | null;
  last_contact_at: string | null; past_due_items: number; location_source: FleetLocationSource | null;
}

function toFleetArea(a: FleetAreaDb): FleetArea {
  return {
    areaId: a.area_id, country: a.country, areaCode: a.area_code, label: a.label, lat: a.lat === null ? null : Number(a.lat),
    lon: a.lon === null ? null : Number(a.lon), inField: Number(a.in_field), ready: Number(a.ready), needsAttention: Number(a.needs_attention),
    noConnection: Number(a.no_connection), notMonitored: Number(a.not_monitored), pastDue: Number(a.past_due),
  };
}

function toFleetRow(r: FleetRowDb): FleetRow {
  return {
    deviceId: r.device_id, serial: r.serial, model: r.model, market: r.market, areaId: r.area_id, areaCode: r.area_code, areaLabel: r.area_label,
    state: r.state, reason: r.reason, lastSelfTestOn: r.last_self_test_on, lastContactAt: r.last_contact_at, pastDueItems: Number(r.past_due_items),
    locationSource: r.location_source,
  };
}

/** cma.fleet_areas's answer (addition 0009t) */
interface FleetAreasDb {
  set_up: boolean;
  today?: string;
  time_zone?: string;
  filter_markets?: { code: string; name: string | null }[];
  filter_models?: { key: string; name: string | null }[];
  areas?: FleetAreaDb[];
  past_due_not_in_field?: number;
}

/** cma.fleet_rows's answer (addition 0009t) */
interface FleetRowsDb {
  set_up: boolean;
  page?: number;
  page_size?: number;
  total?: number;
  time_zone?: string;
  rows?: FleetRowDb[];
}

/** cma.fleet_page's answer (addition 0009v): cma.fleet_areas's document, the tiles and the list's first page */
interface FleetPageDb extends FleetAreasDb {
  tiles?: { in_field: number; past_due: number; past_due_in_field: number; past_due_not_in_field: number; monitored: number; ready: number;
    needs_attention: number; no_connection: number; not_monitored: number };
  list?: { page: number; page_size: number; total: number; rows: FleetRowDb[] };
}
