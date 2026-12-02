/**
 * Data interface between the screens and the data layer.
 *
 * Screens only ever import from "@/lib/data". The mock implementation serves
 * this increment; the API implementation (Postgres as cma_app, after migration
 * 0002) replaces it without touching a component.
 *
 * Every call carries the Principal, so the implementation is tenant-aware and
 * can only return the caller's own data: hours are pay data, never a colleague's.
 */
import type { Identity, Principal } from "@/lib/auth/identity";
import type { HealthRun } from "@/lib/health";
import type { FlashSplitItem, FlashStatusSettings } from "@/lib/flash";

/** ISO 8601 instant, always UTC on the wire; screens format in the user's zone */
export type Instant = string;
/** Calendar date in the user's zone, YYYY-MM-DD */
export type DateKey = string;

export type WorkdayStatus = "working" | "ended";

/**
 * What the clock on My day needs, stable between two status changes (no time-varying field, so
 * two reads of an unchanged day are equal). Worked time counts statuses with is_working only:
 * the same time My hours shows (which hours the agent sees is still open, see README).
 */
export interface WorkdayClock {
  /** Seconds already worked in closed working stretches */
  closedSeconds: number;
  /** Start of the current stretch while the current status is a working one; null while paused or ended */
  runningSince: Instant | null;
  /**
   * Seconds already paid in closed stretches whose status is paid (addition 0009z, cma.team_now). Only the Live
   * board's read fills it: the own-day read leaves both paid fields out, since whether a pause is paid is not shown
   * to agents
   */
  paidClosedSeconds?: number;
  /** Start of the current stretch while the current status is a paid one; null while unpaid or ended. The Live board's read only */
  paidRunningSince?: Instant | null;
}

export interface Workday {
  date: DateKey;
  status: WorkdayStatus;
  startedAt: Instant;
  endedAt: Instant | null;
  /** Key of the current work status; null once the day has ended */
  statusKey: string | null;
  /**
   * Name of the current work status as stored, so the screen can name it even when it is no longer
   * in the choosable list (retired while the person was in it); null once the day has ended
   */
  statusName: string | null;
  /** When the current status began; null once the day has ended */
  statusSince: Instant | null;
  clock: WorkdayClock;
  /**
   * First instant after the working day: the tenant's window end on this date (addition 0008b,
   * 22:00 for Pulse4all, midnight by default). The clock stops counting here; time after it is
   * not counted by the database either
   */
  dayEndsAt: Instant;
  /**
   * Sessions of the day (addition 0008zp): its effective clock-ins. One for a day that was never
   * clocked in again; startedAt is the first session's start, endedAt the last session's end
   */
  sessions: number;
  /** Start of the latest session (the latest effective clock-in); startedAt on a one-session day */
  sessionStartedAt: Instant;
  /**
   * Whether the tenant lets a person clock in again on the same day after their own log out,
   * within the workday window (workday.clock_in_again, addition 0008zp). With dayEndsAt it says
   * until when; the screens use it to say so before a log out
   */
  clockInAgain: boolean;
  /**
   * True on an ended day that the person may clock in again on now (cma.workday_can_clock_in_again,
   * the rule the clock-in itself checks): the setting is on, the person ended the day themselves,
   * it is still the same date and within the window, and their time is kept. The Clock in card
   * shows again only then
   */
  canClockInAgain: boolean;
  /**
   * The hours market the day's current (on an ended day: last) status was booked under (addition 0009zo, D3); null
   * without one. My day's market select shows it; a status change keeps it until the person changes it
   */
  hoursMarket: string | null;
}

/**
 * A status's work area (addition 0009zn, decision of 23 November 2026): tenant configuration on a working,
 * productive status that splits the hours views' working groups into Sales and Operations. It changes the
 * group and its colour only, never a figure. docs/definitions.md, Work area
 */
export type WorkArea = "sales" | "operations";

/**
 * A status the caller can choose: the tenant's own list (work_status), in its order. Names are
 * tenant data, never copy, and no code branches on a key. Pay and billing flags stay out: the
 * screen needs to know whether the clock runs and, for the status colour, whether the work is
 * productive (since 7 October 2026). Whether a pause is paid is not shown to agents.
 */
export interface WorkStatus {
  key: string;
  name: string;
  isWorking: boolean;
  isProductive: boolean;
  /** For the status colour: Sales, Operations or none (null) */
  workArea: WorkArea | null;
  isDefault: boolean;
}

/**
 * An hours market (addition 0009zo, decision of 23 November 2026, D1): a market of the tenant that maps to itself, under
 * which time is booked and billed. The code is the market's (ISO 3166-1 alpha-2, GB never UK); the name is tenant
 * configuration. docs/definitions.md, Hours market
 */
export interface HoursMarket {
  code: string;
  name: string;
  /** Only an active hours market can be chosen on My day or as a Default market; a past day may hold an inactive one */
  isActive: boolean;
}

/** My day's choices in one read (addition 0009zo): the tenant's active statuses and its active hours markets, each in order */
export interface MyDayChoices {
  statuses: WorkStatus[];
  hoursMarkets: HoursMarket[];
}

/**
 * A status change on My day (addition 0009zo, D3): a status, a market or both. Without a status the status in force is
 * booked again under the new market; without a market the market in force is kept
 */
export interface StatusChange {
  key: string | null;
  hoursMarket: string | null;
  /**
   * Switch (addition 0010a, E6): an active assignment type's code. It books the type's own status (key stays null): a work
   * or extra type under hoursMarket (none: the person's Default market), a pause without a market
   */
  assignment?: string | null;
}

/** A block of My day's Scheduled lane (cma.my_day, addition 0010a): a published block of today */
export interface MyDayBlock {
  /** The type's code; null for an absence block */
  code: string | null;
  /** The type's name, or the absence's */
  name: string;
  kind: "work" | "pause" | "absence";
  isExtra: boolean;
  workArea: WorkArea | null;
  absenceKey: string | null;
  /** A work block's hours market; null for a pause and an absence */
  hoursMarket: string | null;
  /** hh:mm in the person's zone */
  start: string;
  end: string;
  startAt: Instant;
  endAt: Instant;
}

/** A stretch of My day's and My hours' Actual lane (cma.workday_actual_of, addition 0010a) */
export interface ActualStretch {
  /** The assignment's code; null without one (Training, Meeting, Coaching, the fallback, history) */
  code: string | null;
  /** The assignment's name, else the status's */
  name: string;
  statusKey: string;
  statusName: string;
  /** work, pause, or other (a working status without an assignment) */
  kind: "work" | "pause" | "other";
  isWorking: boolean;
  workArea: WorkArea | null;
  hoursMarket: string | null;
  fromAt: Instant;
  /** null while it runs */
  toAt: Instant | null;
  open: boolean;
  source: "user" | "system" | "correction" | "import" | "roster";
  /** Another assignment or market than the published block in force at its start (E7) */
  deviates: boolean;
}

/** An own Switch that deviated from the plan (E7): "11:20 You switched to CC · SE (planned: GO · SE)" */
export interface DeviationMark {
  at: Instant;
  code: string | null;
  statusName: string;
  hoursMarket: string | null;
  plannedCode: string | null;
  plannedHoursMarket: string | null;
}

/** The Switch panel's choices (E6): work types, pauses, Other statuses, the hours markets and the person's Default market */
export interface SwitchChoices {
  work: { code: string; name: string; workArea: WorkArea | null; isExtra: boolean }[];
  pause: { code: string; name: string }[];
  other: { key: string; name: string; workArea: WorkArea | null }[];
  hoursMarkets: { code: string; name: string }[];
  defaultMarket: string | null;
}

/** What the open day is on now (cma.my_day's current) */
export interface MyDayCurrent {
  code: string | null;
  name: string;
  kind: "work" | "pause" | "other";
  statusKey: string;
  statusName: string;
  workArea: WorkArea | null;
  hoursMarket: string | null;
  since: Instant;
  source: ActualStretch["source"];
}

/**
 * My day's plan against actual (cma.my_day, addition 0010a, brief B): the published shift and blocks (Scheduled), the
 * Actual lane, the own deviating switches, the block in force now and the next, the roster switch notice (E3), Off plan
 * (E7) and the Switch choices (E6). The day's clock stays the Workday's
 */
export interface MyDayPlan {
  date: DateKey;
  timeZone: string;
  isToday: boolean;
  shift: { kind: "shift" | "absence"; start: string; end: string; startAt: Instant | null; endAt: Instant | null; absenceName: string | null } | null;
  plan: MyDayBlock[];
  actual: ActualStretch[];
  marks: DeviationMark[];
  current: MyDayCurrent | null;
  planNow: MyDayBlock | null;
  planNext: MyDayBlock | null;
  notice: { at: Instant; code: string | null; name: string; kind: "work" | "pause" | null; hoursMarket: string | null; until: Instant } | null;
  offPlan: {
    code: string | null; name: string; kind: "work" | "pause"; hoursMarket: string | null; since: Instant;
    nextAt: Instant | null; nextCode: string | null; nextName: string | null; nextKind: MyDayBlock["kind"] | null; nextHoursMarket: string | null;
  } | null;
  /** Whether the tenant has assignment types at all; without, My day keeps the status buttons of before 0010a */
  usesAssignments: boolean;
  choices: SwitchChoices;
}

/** My hours for one ISO week (cma.my_hours, addition 0010a, E11: read only) */
export interface MyHoursWeek {
  weekStart: DateKey;
  today: DateKey;
  timeZone: string;
  workedSeconds: number;
  plannedMinutes: number;
  /** Worked time per assignment and market, by time; an event without an assignment under its status name */
  rows: { code: string | null; name: string; workArea: WorkArea | null; hoursMarket: string | null; seconds: number }[];
  /** Time not worked, per pause type or status */
  pauses: { code: string | null; name: string; seconds: number }[];
  days: {
    date: DateKey;
    isToday: boolean;
    hasTime: boolean;
    workedSeconds: number;
    segments: { code: string | null; name: string; statusName: string; kind: ActualStretch["kind"]; isWorking: boolean; workArea: WorkArea | null;
      hoursMarket: string | null; fromAt: Instant; toAt: Instant; seconds: number }[];
    split: { code: string | null; name: string; hoursMarket: string | null; seconds: number }[];
  }[];
}

export interface HoursDay {
  date: DateKey;
  /** Minutes of workday time; one row per calendar day */
  minutes: number;
  /**
   * Minutes in non-working statuses (break, lunch): the Pauses column (Martin, 7 October 2026). The
   * time between two sessions has no status and is no pause (addition 0008zp)
   */
  pauseMinutes: number;
  startedAt: Instant | null;
  endedAt: Instant | null;
  /** Sessions of the day (addition 0008zp); more than one shows a marker */
  sessions: number;
}

export interface HoursRange {
  from: DateKey;
  to: DateKey;
}

export interface HoursSummary extends HoursRange {
  totalMinutes: number;
  days: HoursDay[];
}

/**
 * Team data (migration 0003), for people holding workday.team. The database checks the permission
 * on every call (CMA06); these shapes carry staff data, never customer data.
 */
export interface TeamDay {
  userId: string;
  displayName: string;
  /** Employer, for hours per employer */
  organisationName: string;
  date: DateKey;
  /** The day's own zone; the editor shows its times in this zone, not the viewer's */
  timeZone: string;
  status: "open" | "ended";
  startedAt: Instant;
  endedAt: Instant | null;
  /** Working minutes (is_working), the figure My hours shows */
  minutes: number;
  /** Paid minutes (is_paid), for payroll */
  paidMinutes: number;
  /** Open past its business day: hours stop at the day's end until someone corrects it */
  isCapped: boolean;
  needsCorrection: boolean;
  hasCorrection: boolean;
  /**
   * A self-correction (addition 0010e): a correction of this day whose approver is the day's own person, which only a
   * holder of workday.correct_own can make. The Self-corrected chip on Team hours
   */
  selfCorrected: boolean;
  /** Sessions of the day (addition 0008zp): startedAt is the first one's start, endedAt the last one's end */
  sessions: number;
}

/** A person whose time is kept, for Add day and the person filter (cma.team_people) */
export interface TeamPerson {
  userId: string;
  displayName: string;
  organisationName: string;
  /** The person's zone; a new day opens in it */
  timeZone: string;
}

export interface TeamHours extends HoursRange {
  days: TeamDay[];
}

export type TimeEventKind = "start" | "status" | "end" | "void";

/**
 * Who entered an event: the person's own click, the system (the forgotten-day close), a correction
 * by a manager, or an import of an earlier system's sessions (addition 0008d)
 */
export type TimeEventSource = "user" | "system" | "correction" | "import";

/** One row of a day, effective or not: corrections never remove a row */
export interface TimeEvent {
  id: string;
  kind: TimeEventKind;
  statusKey: string | null;
  statusName: string | null;
  at: Instant;
  recordedAt: Instant;
  source: TimeEventSource;
  /** The import batch an imported event came from (its key); null for every other source */
  importBatchKey: string | null;
  /** The event this row replaces or cancels */
  supersedes: string | null;
  reason: string | null;
  approvedByName: string | null;
  /** A correction whose approver is the day's own person (a self-correction, addition 0010e); false for every other row */
  isSelfCorrection: boolean;
  /** False once a later correction replaced or voided it, and for the void row itself */
  isEffective: boolean;
  /** The hours market a start or status event was booked under (addition 0009zo); null: no market, and on an end or a void */
  hoursMarket: string | null;
}

export interface TeamDayDetail {
  /** null when the person has no day on this date */
  day: TeamDay | null;
  events: TimeEvent[];
  /** The tenant's hours markets, active and inactive (addition 0009zo): Correct day's Market column offers them */
  hoursMarkets: HoursMarket[];
}

/** One change of a correction; see cma.correct_workday */
export interface CorrectionChange {
  kind: TimeEventKind;
  /** ISO 8601 with an offset; required except for void */
  at?: Instant;
  /** Required for start and status */
  statusKey?: string;
  /** The event this change replaces; required for void */
  supersedes?: string;
  /**
   * Start and status only (addition 0009zo, D5): an hours market of the tenant, or null for none. Left out, a change
   * that replaces a start or status keeps that event's market and an added one the market in force at its time (D3);
   * either as it books now, after any remapping
   */
  hoursMarket?: string | null;
}

export interface Correction {
  /** Required, 3 to 500 characters, stored on every row of the edit */
  reason: string;
  changes: CorrectionChange[];
}

/** One effective tenant setting (cma.tenant_settings): the tenant's own value or the default */
export interface TenantSetting {
  key: string;
  value: string;
  isDefault: boolean;
}

/**
 * Export data (migration 0003b), for people holding workday.export. The database checks the
 * permission on every call (CMA06). Seconds, not minutes: the file decides how to write them.
 */
export interface ExportHoursRow {
  userId: string;
  displayName: string;
  organisationName: string;
  date: DateKey;
  timeZone: string;
  status: "open" | "ended";
  startedAt: Instant;
  endedAt: Instant | null;
  workedSeconds: number;
  productiveSeconds: number;
  paidSeconds: number;
  billableSeconds: number;
  isCapped: boolean;
  needsCorrection: boolean;
  hasCorrection: boolean;
  /**
   * The day's hours markets (addition 0009zo, D6): the markets its stretches were booked under, sorted, with null last
   * when part of the day has none ("No market"); empty for a day without stretches
   */
  hoursMarkets: (string | null)[];
}

/** One stretch in a status, from its change to the next effective event of the day */
export interface StatusChangeRow {
  userId: string;
  displayName: string;
  organisationName: string;
  date: DateKey;
  timeZone: string;
  statusKey: string;
  statusName: string;
  isWorking: boolean;
  isProductive: boolean;
  isPaid: boolean;
  isBillable: boolean;
  /** The status's current work area (Sales, Operations or none) */
  workArea: WorkArea | null;
  from: Instant;
  /** null while the stretch is open, also when capped at the end of its business day */
  to: Instant | null;
  isOpen: boolean;
  isCapped: boolean;
  seconds: number;
  /** Who entered the change that began it */
  source: TimeEventSource;
  /** The hours market the stretch was booked under (addition 0009zo); null: no market */
  hoursMarket: string | null;
}

/**
 * Time per status (addition 0003c), for people holding performance.team: one row per person per
 * business date per status, summed from the same stretches as Team hours. The database checks the
 * permission on every call (CMA06). Flags as stored, so groups and colours come from them.
 */
export interface StatusTimeRow {
  userId: string;
  displayName: string;
  organisationName: string;
  date: DateKey;
  timeZone: string;
  statusKey: string;
  statusName: string;
  /** The tenant's order of its statuses */
  sortOrder: number;
  /** False for a status set inactive since; its history stays */
  statusActive: boolean;
  isWorking: boolean;
  isProductive: boolean;
  isPaid: boolean;
  isBillable: boolean;
  /** The status's current work area, for its group and colour; never a figure */
  workArea: WorkArea | null;
  seconds: number;
  /** How many stretches in this status that day */
  stretches: number;
  /** A stretch that runs to the end of a day not clocked out */
  isCapped: boolean;
  /**
   * The hours market these stretches were booked under (addition 0009zo); null: no market. A status with time under two
   * markets on one day is two rows; every sum over a status is as before
   */
  hoursMarket: string | null;
}

export interface TeamStatusTime extends HoursRange {
  rows: StatusTimeRow[];
  /**
   * Whether any status of the tenant, active or retired, has a work area: the group of working, productive statuses
   * without one is then labelled Other productive, else Productive (Martin, 23 November 2026)
   */
  tenantHasWorkArea: boolean;
}

/** An export read with the tenant's settings, from one transaction */
export interface Export<Row> {
  settings: TenantSetting[];
  rows: Row[];
}

/**
 * The team now (addition 0003e, cma.team_now), for people holding monitoring.live: one person per
 * row whose time is kept, with today's day in the person's zone as the own-day read shapes it, so
 * a person's own row equals GET /api/v1/me/day field for field, but for the clock's two paid inputs
 * (addition 0009z), which only the board's read carries. Stable inputs only (closed seconds,
 * running since, status since, paid closed seconds, paid running since): the screen ticks on its
 * own and two reads of an unchanged team are equal. The database checks the permission on every call (CMA06). Staff data, never
 * customer data.
 */
export interface TeamNowStatus {
  key: string;
  name: string;
  /** False for a status set inactive since; a day may still run in it */
  isActive: boolean;
  isWorking: boolean;
  isProductive: boolean;
  isPaid: boolean;
  isBillable: boolean;
  /** The status's work area, for its group and colour */
  workArea: WorkArea | null;
}

export interface TeamNowPerson {
  userId: string;
  displayName: string;
  /** Employer key, for the employer filter; null for a person without an organisation */
  organisationKey: string | null;
  organisationName: string;
  timeZone: string;
  /** Today in the person's zone */
  date: DateKey;
  /** Today's day; null when the person has no day today (not clocked in) */
  day: Workday | null;
  /** The current status with its flags; null without a day and once the day has ended */
  status: TeamNowStatus | null;
}

export interface TeamNow {
  people: TeamNowPerson[];
  /**
   * The tenant's active statuses with the flags that decide a group, so the board shows a tile
   * only for a group that at least one status belongs to (a tenant without paid pauses gets no
   * Paid pause tile). Keys and names stay out: nothing on the board branches on them.
   */
  statusFlags: { isWorking: boolean; isProductive: boolean; isPaid: boolean; workArea: WorkArea | null }[];
  /** Whether any status of the tenant, active or retired, has a work area (the label of Other productive) */
  tenantHasWorkArea: boolean;
}

/**
 * A button to another application on the Welcome page (cma.app_links, addition 0003d): the tenant's
 * own list, already filtered to what the caller may see. Deep links only, never customer data;
 * no address lives in code.
 */
export interface AppLink {
  key: string;
  label: string;
  /** https only, checked by the database */
  address: string;
}

/**
 * The Team screen (migration 0004): people with role, employer, teams and skills, for people
 * holding users.manage_agents (agents, supervisors and other non-managing roles) or
 * users.manage_all (everyone). The database decides who is listed and who may be edited (CMA06).
 * Staff data, never customer data; the login id never travels back to a screen.
 */
export type SkillDimension = "language" | "work_type" | "channel";

export interface SkillLevel {
  level: number;
  name: string;
}

/** One entry of the tenant's skill catalog with its dimension's scale (empty: held or not) */
export interface SkillInfo {
  dimension: SkillDimension;
  key: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  levels: SkillLevel[];
}

/** An active employer of the tenant (cma.organisations), for the Add a person dialog */
export interface OrganisationInfo {
  key: string;
  name: string;
  /** The zone a new person follows when they have none of their own */
  timeZone: string;
}

/** A current team of the tenant */
export interface TeamInfo {
  key: string;
  name: string;
  /** Market tokens the team serves (ISO 3166-1 alpha-2 by convention) */
  markets: string[];
  sortOrder: number;
  memberCount: number;
}

/** A role of the tenant's ladder, with whether the caller may assign it */
export interface RoleInfo {
  key: string;
  name: string;
  isSystem: boolean;
  /** Holds users.manage_agents, users.manage_all or tenant.configure: only users.manage_all assigns it */
  isManaging: boolean;
  assignable: boolean;
  permissions: string[];
}

export interface PersonSkill {
  dimension: SkillDimension;
  key: string;
  name: string;
  /** null for a binary dimension */
  level: number | null;
  levelName: string | null;
}

export interface DirectoryPerson {
  userId: string;
  email: string;
  displayName: string;
  isActive: boolean;
  organisationKey: string | null;
  organisationName: string;
  timeZone: string;
  /** null for a person without a role (may not work yet) */
  roleKey: string | null;
  roleName: string | null;
  isManaging: boolean;
  /** Active and holding workday.own: the clock runs for this person */
  timeKept: boolean;
  teams: { key: string; name: string }[];
  skills: PersonSkill[];
  /** Whether the caller may change this person; never for oneself */
  mayEdit: boolean;
  /** The person's Default market (addition 0009zo, D4): the hours market a clock-in books under; null without one */
  defaultHoursMarket: string | null;
}

/** People's read in one transaction (addition 0009zo): the directory and the tenant's hours markets for Default market */
export interface PeopleDirectory {
  people: DirectoryPerson[];
  hoursMarkets: HoursMarket[];
}

/** The caller's own details for My account (cma.my_profile, addition 0005b): their own row only */
export interface MyProfile {
  userId: string;
  email: string;
  displayName: string;
  organisationName: string;
  timeZone: string;
  /** null for a person without a role */
  roleName: string | null;
  /** Active and holding workday.own: the clock runs for this person */
  timeKept: boolean;
  teams: { key: string; name: string }[];
  skills: PersonSkill[];
}

export interface AddPersonInput {
  email: string;
  displayName: string;
  organisationKey: string;
  roleKey: string;
  /** The identity provider as stored in app_user_external_id.system (google behind IAP, mock in dev) */
  loginSystem: string;
  loginId: string;
  timeZone: string | null;
}

/** An invitation's state, computed by the database (cma.invitation_state) */
export type InvitationState = "open" | "expired" | "accepted" | "revoked";

/** One row of cma.invitations() (addition 0008l): never a token or its hash */
export interface Invitation {
  invitationId: string;
  email: string;
  displayName: string;
  /** The language of the mail and of the /invite page, a copy locale */
  locale: string;
  roleKey: string;
  roleName: string;
  organisationKey: string;
  organisationName: string;
  teams: { key: string; name: string }[];
  skills: PersonSkill[];
  state: InvitationState;
  createdAt: Instant;
  createdByName: string;
  expiresAt: Instant;
  renewedAt: Instant | null;
  acceptedAt: Instant | null;
  acceptedUserId: string | null;
  acceptedName: string | null;
  revokedAt: Instant | null;
  revokedByName: string | null;
}

export interface CreateInvitationInput {
  email: string;
  displayName: string;
  locale: string;
  roleKey: string;
  organisationKey: string;
  teamKeys: string[];
  skills: SkillInput[];
}

/** The answer to create and renew, the only places a token travels; it is never stored or listed */
export interface InvitationLink {
  invitationId: string;
  token: string;
  expiresAt: Instant;
}

/** What /invite/<token> may show (cma.invitation_preview): read only, never a change */
export interface InvitationPreview {
  /** other_tenant: the sign-in already works in another business line (no tenant picker yet) */
  result: "open" | "invalid" | "expired" | "wrong_account" | "already_member" | "other_tenant";
  tenantName: string | null;
  roleName: string | null;
  /** The invited address: for open and wrong_account only, to the link's holder */
  invitedEmail: string | null;
  locale: string | null;
  expiresAt: Instant | null;
}

export type InvitationAcceptResult = "accepted" | "invalid" | "expired" | "wrong_account" | "already_member" | "other_tenant";

/** A skill to set on a person: the level for a scaled dimension, left out for a binary one */
export interface SkillInput {
  key: string;
  level?: number;
}

/** A person's current team, for the Live board's team filter (cma.team_members_now) */
export interface TeamMembership {
  userId: string;
  teamKey: string;
  teamName: string;
}


/**
 * Configuration (migration 0005a), for people holding tenant.configure; the database checks on
 * every read and write (CMA06). Everything here is tenant configuration: statuses with their
 * flags, app links, absence types, coverage targets, export settings. No code branches on a key.
 */
export interface ConfigStatus {
  key: string;
  name: string;
  isWorking: boolean;
  isProductive: boolean;
  isPaid: boolean;
  isBillable: boolean;
  /** Sales, Operations or none; only on a working, productive status, and never frozen by time booked on it */
  workArea: WorkArea | null;
  isDefault: boolean;
  sortOrder: number;
  /** Retired statuses keep their history and cannot be chosen */
  isActive: boolean;
  /** Time events recorded in this status; the flags of a status with any are frozen */
  usageCount: number;
}

export interface ConfigStatusInput {
  key: string;
  name: string;
  isWorking: boolean;
  isProductive: boolean;
  isPaid: boolean;
  isBillable: boolean;
  workArea: WorkArea | null;
  sortOrder: number;
}

export interface ConfigAppLink {
  key: string;
  label: string;
  /** https only, checked by the database */
  address: string;
  /** null: everyone with a role */
  permissionKey: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ConfigAppLinkInput {
  key: string;
  label: string;
  address: string;
  permissionKey: string | null;
  sortOrder: number;
}

/** A permission of the catalog, for the app link's permission choice */
export interface PermissionInfo {
  key: string;
  description: string;
}

export interface AbsenceTypeInput {
  key: string;
  name: string;
  isPaid: boolean;
  sortOrder: number;
}

/** How many people holding a work type a team wants on an ISO weekday (1 Monday to 7 Sunday) */
export interface CoverageTargetRow {
  teamKey: string;
  skillKey: string;
  weekday: number;
  minCount: number;
}

export interface TeamInput {
  key: string;
  name: string;
  markets: string[];
  sortOrder: number;
}

export interface SkillInputRow {
  dimension: SkillDimension;
  key: string;
  name: string;
  sortOrder: number;
}

/**
 * The roster (migration 0005). The planner's reads and writes need roster.manage, the own schedule
 * roster.view (published entries only), today's shifts monitoring.live; the database checks on
 * every call (CMA06). Times are local hh:mm in each person's own zone, within the business day
 * (no shift crosses midnight); dates are business dates. Staff data only.
 */
export interface AbsenceType {
  key: string;
  name: string;
  isPaid: boolean;
  sortOrder: number;
  isActive: boolean;
  /** Carries over (nl Gaat mee bij kopiëren, addition 0009zx, D10): Copy week and Save as standard week take it */
  carriesOver: boolean;
}

/**
 * An Assignment type (nl Inzettype, addition 0009zx, D2): tenant configuration. Its colour and Work area follow from
 * the status it books (D13); an extra type books none (D4). docs/definitions.md, Assignment type
 */
export interface AssignmentType {
  /** 1 to 6 of A-Z and 0-9, unique per tenant, never changed */
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  kind: "work" | "pause";
  /** The work status a block books; null for an extra type */
  statusKey: string | null;
  statusName: string | null;
  workArea: WorkArea | null;
  isExtra: boolean;
  /** Whether the booked status is productive; null for an extra type */
  statusIsProductive: boolean | null;
}

export interface AssignmentTypeInput {
  code: string;
  name: string;
  kind: "work" | "pause";
  statusKey: string | null;
  isExtra: boolean;
  sortOrder: number;
  isActive: boolean;
}

/** One block of the planner's week (cma.roster_assignments): local hh:mm:ss in the person's zone, current rows */
export interface RosterAssignment {
  assignmentId: string;
  userId: string;
  date: DateKey;
  /** The type's code; "" for an absence block (addition 0010a, E9: absenceKey names it) */
  code: string;
  name: string;
  kind: "work" | "pause" | "absence";
  workArea: WorkArea | null;
  isExtra: boolean;
  start: string;
  end: string;
  /** A work block's market (since 0010a, E10, every new work block names one; null only for a block written before it); null for a pause (0009zz) and an absence */
  hoursMarket: string | null;
  note: string | null;
  recordedAt: Instant;
  /** An absence block's absence type (E9); null for an assignment */
  absenceKey: string | null;
  absenceName: string | null;
}

/** A block as the planner writes it (cma.roster_set_assignments): hh:mm local in the person's zone, 24:00 allowed as an end */
export interface AssignmentBlockInput {
  /** The type's code; "" for an absence block */
  code: string;
  /** An absence block's absence type key (E9); a block is either an assignment or an absence, never both */
  absence?: string | null;
  start: string;
  end: string;
  /** An hours market code; null: the person's Default market (E10, written into the block); none for a pause and an absence */
  hoursMarket: string | null;
  note: string | null;
}

/** A block of a person-date after a write, as cma.roster_set_assignments and cma.roster_cell answer */
export interface AssignmentBlock {
  assignmentId: string;
  /** The type's code; null for an absence block */
  code: string | null;
  /** An absence block's absence type key (E9) */
  absence: string | null;
  start: string;
  end: string;
  hoursMarket: string | null;
  note: string | null;
}

/**
 * The answer to a person-date's blocks (D8): saved, with what was kept, ended and added and whether the week was published
 * at once (today in a published week); or confirm, when today's change would also publish other changes of the week
 */
export type RosterAssignmentsResult =
  | { status: "saved"; kept: number; ended: number; added: number; published: boolean; version: number; blocks: AssignmentBlock[] }
  | { status: "confirm"; otherChanges: number }
  /** E5 (addition 0010a): the at-once publication refused while a shift of the week dated today or later has no block; nothing was written */
  | { status: "refused"; emptyShifts: { userId: string; date: DateKey }[] };

/** One line of Copy week's, Save as standard week's and Apply standard week's report (D9, D10) */
export interface RosterReportRow {
  userId: string;
  date: DateKey;
  outcome: "done" | "skipped";
  /** Why it was skipped, or blocks_dropped for a day done without some of its blocks */
  reason: "past" | "not_on_roster" | "other_roster" | "not_empty" | "absence_not_carried" | "blocks_dropped" | null;
  blocks: number;
  blocksDropped: number;
}

/** The roster planner's tenant settings and catalogs, read with the week (addition 0009zx) */
export interface RosterPlannerContext {
  /** roster.slot_minutes (D6) */
  slotMinutes: number;
  /** roster.lunch_after_minutes: the plan check's long shift */
  lunchAfterMinutes: number;
  /** roster.lunch_type_code: the type the plan check takes as lunch; empty: any pause */
  lunchTypeCode: string;
  /** The planner zone (cma.roster_planner_zone: roster.planner_timezone, else the tenant's zone) */
  plannerZone: string;
  types: AssignmentType[];
  hoursMarkets: HoursMarket[];
}

/** One slot of cma.roster_slot_coverage (D12), for the API */
export interface RosterSlotCoverageRow {
  slotStart: Instant;
  /** hh:mm in the planner zone */
  slotTime: string;
  working: number;
  code: string;
  hoursMarket: string | null;
  people: number;
}

/** One row of cma.roster_planned_hours (D12), for the API */
export interface RosterPlannedRow {
  userId: string;
  date: DateKey;
  code: string;
  kind: "work" | "pause";
  hoursMarket: string | null;
  plannedMinutes: number;
}

/** One weekday of the tenant's Standard week (D9), for the API */
export interface StandardWeekDay {
  userId: string;
  isoWeekday: number;
  kind: "shift" | "absence";
  start: string | null;
  end: string | null;
  absenceKey: string | null;
  absenceName: string | null;
  note: string | null;
  assignments: { code: string; start: string; end: string; hoursMarket: string | null; note: string | null }[];
  recordedAt: Instant;
}

/** A published block as the agent and the Live board see it (cma.my_roster, cma.roster_today) */
export interface PublishedAssignment {
  /** The type's code; null for an absence block (E9) */
  code: string | null;
  name: string;
  kind: "work" | "pause" | "absence";
  /** An absence block's absence type key (addition 0010a) */
  absenceKey?: string | null;
  workArea: WorkArea | null;
  isExtra: boolean;
  /** hh:mm in the person's zone */
  start: string;
  end: string;
  /** The block's hours market, the person's Default market when the block has none (own market); null for a pause (0009zz) */
  hoursMarket: string | null;
  ownMarket: boolean;
  /** The hours market's zone, for the time there in brackets */
  hoursMarketZone: string | null;
}

export interface RosterWeekHeader {
  /** null until the week has been written */
  weekId: string | null;
  /** null for a roster of the whole tenant */
  teamKey: string | null;
  teamName: string | null;
  weekStart: DateKey;
  status: "draft" | "published";
  /** How many times published; 0 for a draft */
  version: number;
  publishedAt: Instant | null;
  publishedByName: string | null;
  entryCount: number;
  /** Edited after the last publish: the agent still sees that publish until the next one */
  changedSincePublish: boolean;
}

/** One row of the planner's grid: a person whose time is kept, on this roster this week */
export interface RosterPerson {
  userId: string;
  displayName: string;
  organisationName: string;
  timeZone: string;
  teamKeys: string[];
  /** Work-type skill keys held now, for coverage */
  workTypeKeys: string[];
  /** The person's Default market (addition 0009zo); a block without a market is planned under it (addition 0009zx) */
  defaultHoursMarket: string | null;
}

export interface RosterEntry {
  entryId: string;
  userId: string;
  date: DateKey;
  kind: "shift" | "absence";
  /** hh:mm:ss local; null for an absence */
  start: string | null;
  end: string | null;
  absenceKey: string | null;
  absenceName: string | null;
  note: string | null;
  recordedAt: Instant;
  recordedByName: string;
}

export interface RosterCoverageRow {
  date: DateKey;
  skillKey: string;
  skillName: string;
  plannedPeople: number;
  peopleNames: string[];
  target: number | null;
}

export interface RosterWeek {
  header: RosterWeekHeader;
  people: RosterPerson[];
  entries: RosterEntry[];
  coverage: RosterCoverageRow[];
  /** The week's current blocks (addition 0009zx) */
  assignments: RosterAssignment[];
  planner: RosterPlannerContext;
}

/** A cell after a write (cma.roster_cell): the entry, its blocks, and the blocks the write ended with the shift */
export interface RosterCellAnswer {
  status: "saved";
  entry: RosterEntry | null;
  assignments: AssignmentBlock[];
  /** Blocks that lay outside the new shift (or every block of a cleared or absent day) and ended with it */
  endedAssignments: number;
  /** The write was the person's today in a published week, so the week was published at once (D8) */
  published: boolean;
  /** A shift of today without any block waits for its blocks (E5): they publish the week at once */
  waiting?: "no_assignments";
}

/** Publish (E5): published, or refused while a shift dated today or later holds no block, naming the people and dates */
export type RosterPublishResult =
  | { status: "published"; header: RosterWeekHeader }
  | { status: "refused"; emptyShifts: { userId: string; date: DateKey }[] };

/** A cell write (cma.roster_set_cell): saved, or confirm when today's change would also publish other changes (D8) */
export type RosterCellResult = RosterCellAnswer | { status: "confirm"; otherChanges: number }
  /** E5 (addition 0010a): the at-once publication refused while a shift of the week dated today or later has no block; nothing was written */
  | { status: "refused"; emptyShifts: { userId: string; date: DateKey }[] };

/** One week of the range: the state of the roster of a team (or the tenant) for that week; an unwritten week is a draft at version 0 with no entries */
export interface RosterWeekSummary {
  weekStart: DateKey;
  status: "draft" | "published";
  version: number;
  publishedAt: Instant | null;
  entryCount: number;
  shiftCount: number;
}

/** A cell as the planner sets it; clear removes the entry */
export type RosterCellInput =
  | { kind: "shift"; start: string; end: string; note?: string | null }
  | { kind: "absence"; absenceKey: string; note?: string | null }
  | { kind: "clear" };

/** One day of a person's own schedule: published entries only */
export interface MyRosterDay {
  date: DateKey;
  /** False when no published roster covers this person on that date */
  isPublished: boolean;
  kind: "shift" | "absence" | null;
  start: string | null;
  end: string | null;
  absenceKey: string | null;
  absenceName: string | null;
  note: string | null;
  teamName: string | null;
  publishedAt: Instant | null;
  /** The date's published blocks (addition 0009zx), in start order */
  assignments: PublishedAssignment[];
}

/** Today's published entry per person whose time is kept, for the Live board (cma.roster_today) */
export interface TodayShift {
  userId: string;
  date: DateKey;
  isPublished: boolean;
  kind: "shift" | "absence" | null;
  start: string | null;
  end: string | null;
  absenceName: string | null;
}

// ---- Messaging (migration 0008): references only, never customer data

export type MessageKind = "alert" | "announcement";
export type MessageUrgency = "normal" | "urgent";

/** The record a message points to: the adapter, the record type, the source id and an https link */
export interface MessageRef {
  system: string;
  type: string;
  id: string;
  url: string | null;
}

/** One of the caller's own deliveries (cma.my_messages): the message plus the caller's three times */
export interface MyMessage {
  id: string;
  kind: MessageKind;
  urgency: MessageUrgency;
  title: string;
  body: string;
  ref: MessageRef | null;
  createdAt: Instant;
  expiresAt: Instant | null;
  /** Set by the first poll that returned the message */
  deliveredAt: Instant | null;
  readAt: Instant | null;
  acknowledgedAt: Instant | null;
}

export interface MyMessages {
  /** Newest first */
  messages: MyMessage[];
  /** Unread, unexpired deliveries of the caller, all of them, not only the listed ones */
  unreadCount: number;
}

/** A mark read or an acknowledgement (night N07, D3): how many deliveries changed, and the unread count after the write */
export interface MessagesWritten {
  changed: number;
  unreadCount: number;
}

/**
 * The target of a manual message, exactly one group (cma.send_message): everyone, teams by key, a
 * language skill with a minimum level, or named people; optionally only those clocked in now
 */
export type MessageTarget =
  | { everyone: true; onlyClockedIn?: boolean }
  | { teams: string[]; onlyClockedIn?: boolean }
  | { language: { skill: string; minLevel: number | null }; onlyClockedIn?: boolean }
  | { users: string[]; onlyClockedIn?: boolean };

export interface SendMessageInput {
  title: string;
  body: string;
  urgency: MessageUrgency;
  target: MessageTarget;
}

export interface SentMessage {
  id: string;
  /** Recipients resolved at send time */
  recipients: number;
}

/** One sent message with its delivery figures (cma.message_stats) */
export interface MessageStat {
  id: string;
  kind: MessageKind;
  urgency: MessageUrgency;
  title: string;
  ref: Omit<MessageRef, "url"> | null;
  /** True for an alert raised by a rule, false for a person's message */
  byRule: boolean;
  createdAt: Instant;
  recipients: number;
  delivered: number;
  read: number;
  acknowledged: number;
  medianSecondsToRead: number | null;
  /** When it was withdrawn for everyone (0008z); null while it stands */
  withdrawnAt: Instant | null;
}

// ---- Intake reports (migration 0007d and 0006; B11, 12 October 2026). Ids, counts and codes only:
// no customer name, email or phone number reaches these shapes.

/** How cma.speed_to_lead_summary groups its rows; week: the Monday of the business date's ISO week (0009zu) */
export type SpeedToLeadGroup = "day" | "week" | "market" | "agent" | "pipeline";

/**
 * called: the deal had its first Attempt (an outbound call on the phone system linked to the deal or its contacts) before
 * it closed; not_called_open: open with no attempt yet; closed_before_first_call: closed (won or lost) before any attempt,
 * shown apart and out of the median and both shares (addition 0009zq; not_called_closed before it)
 */
export type SpeedToLeadStatus = "called" | "not_called_open" | "closed_before_first_call";

/** One lead deal (cma.speed_to_lead_rows) with the link to its record (cma.record_url, null without a template) */
export interface SpeedToLeadRow {
  dealId: string;
  connectionId: string;
  /** The deal's id in the CRM */
  dealSourceId: string;
  pipelineId: string | null;
  pipelineLabel: string | null;
  /** Business date of the deal's creation in the tenant's zone */
  date: DateKey;
  createdAt: Instant;
  /** A catalog market code, or "unknown" (then the business measures are null) */
  market: string;
  /** Where the market came from: "record", "contact" or null for unknown */
  marketSource: string | null;
  isClosed: boolean;
  status: SpeedToLeadStatus;
  firstAnyCallAt: Instant | null;
  firstAnyDirection: string | null;
  inboundFirst: boolean;
  firstConnectedAt: Instant | null;
  /** The person who placed the first attempt (its telephony user mapped to a person); null without an attempt or a mapping (0009zq) */
  agentUserId: string | null;
  /** "call" when the first attempt has a telephony user; null without one */
  agentFrom: string | null;
  elapsedSeconds: number | null;
  businessSeconds: number | null;
  targetSeconds: number | null;
  /** null while a deal not yet called can still make it */
  withinTarget: boolean | null;
  nextBusinessNoon: Instant | null;
  beforeNextNoon: boolean | null;
  /** Office seconds waited so far, for open deals not called */
  waitingBusinessSeconds: number | null;
  /** The first Attempt: its CRM call's id in the Workspace and its start, the end of the measure (0009zq) */
  firstAttemptCallId: string | null;
  firstAttemptAt: Instant | null;
  /** The attempts from the window's start to now or the close */
  attemptsSoFar: number;
  /** The deal's owner mapped to a person; never part of the measure */
  dealOwnerUserId: string | null;
  /** The last Attempt so far; null without one (0009zu) */
  lastAttemptAt: Instant | null;
  /** The latest call of the deal or its contacts from the window's start, any direction (0009zu) */
  lastCallAt: Instant | null;
  /** The Attempts so far that were a Conversation (0009zu) */
  conversationsSoFar: number;
  /** The end of the Attempts' window: the earliest of the close, the contacts' first order and now (0009zu) */
  windowEnd: Instant;
  recordUrl: string | null;
}

/** One group of cma.speed_to_lead_summary */
export interface SpeedToLeadSummaryRow {
  /**
   * The business date, the market code, the agent's user id, "unknown" (an attempt by a phone user without a person) or
   * "no_attempt" (deals without an attempt), connection:pipeline, or "total" (the one-row read)
   */
  groupKey: string;
  /** The date, the market, the agent's name or the pipeline label; null for an agent who is not mapped, no attempt, and the total */
  groupLabel: string | null;
  deals: number;
  called: number;
  medianBusinessMinutes: number | null;
  p80BusinessMinutes: number | null;
  withinTargetPct: number | null;
  beforeNextNoonPct: number | null;
  /** Open deals not called yet */
  openNotCalled: number;
  /** Deals closed before their first attempt: shown apart, in neither share nor the median */
  closedBeforeFirstCall: number;
  /** Attempts per deal as attempts.per_deal counts them: the mean (2 places) and the median (1 place), every deal counting (0009zu) */
  attemptsMean: number | null;
  attemptsMedian: number | null;
  /** The share of deals with a Conversation among their Attempts, in percent (1 place); null in no_attempt (0009zu) */
  conversationShare: number | null;
}

/** One period's figures of Speed to lead's cockpit (cma.speed_to_lead_figures, 0009zu) */
export interface SpeedToLeadPeriodFigures {
  deals: number;
  called: number;
  withinTargetPct: number | null;
  beforeNextNoonPct: number | null;
  medianBusinessMinutes: number | null;
  openNotCalled: number;
  /** The longest an open deal not called yet has waited, in business seconds; null without one */
  oldestWaitingBusinessSeconds: number | null;
  closedBeforeFirstCall: number;
  attemptsMean: number | null;
  attemptsMedian: number | null;
  conversationShare: number | null;
}

/** The cockpit's figures: the period and the previous one of the same length (cma.forms_previous_of), with the settings */
export interface SpeedToLeadFigures {
  from: DateKey;
  to: DateKey;
  previousFrom: DateKey;
  previousTo: DateKey;
  /** Set while the period reaches today: the previous period's last date counts up to this instant's time of day */
  previousUntil: Instant | null;
  settings: {
    targetMinutes: number | null;
    /** speed_to_lead.next_day_cutoff, HH:MM */
    nextDayCutoff: string;
    /** The goals in whole percent, null for none (the tile has no colour) */
    goalWithinTargetPct: number | null;
    goalBeforeCutoffPct: number | null;
    staleBusinessDays: number;
  };
  current: SpeedToLeadPeriodFigures;
  previous: SpeedToLeadPeriodFigures;
}

/** One Attempt of a deal in the cockpit's list (cma.deal_attempts_of's): no phone number, recording or customer name */
export interface SpeedToLeadAttempt {
  n: number;
  startedAt: Instant;
  /** Office seconds after the deal's creation; null in an unknown market */
  businessSeconds: number | null;
  connected: boolean;
  talkSeconds: number | null;
  conversation: boolean;
  /** The meaning keys of the call's current tags (not_reached, call_type, ...); never a tag's text */
  tagMeanings: string[];
  /** The telephony user mapped to a person, with the person's name; null without a mapping */
  agentUserId: string | null;
  agentName: string | null;
}

/** The two views of the cockpit's deals list */
export type SpeedToLeadView = "not_called" | "called";

/** One lead deal of the cockpit's list (cma.speed_to_lead_deals_of, 0009zu) */
export interface SpeedToLeadDeal {
  dealId: string;
  connectionId: string;
  dealSourceId: string;
  market: string;
  pipelineId: string | null;
  pipelineLabel: string | null;
  createdAt: Instant;
  status: SpeedToLeadStatus;
  /** To the first attempt; for a deal not called yet, waited so far. Office seconds; null in an unknown market */
  businessSeconds: number | null;
  withinTarget: boolean | null;
  beforeNextNoon: boolean | null;
  /** The next working day's cutoff for this deal */
  cutoffAt: Instant | null;
  ownerUserId: string | null;
  ownerName: string | null;
  attemptsSoFar: number;
  /** The first 20 attempts by number; attemptsSoFar is the true count */
  attempts: SpeedToLeadAttempt[];
  /** Not called yet and waiting more than speed_to_lead.stale_business_days working days */
  stale: boolean;
  /** The timeline's scales: the cutoff, and 1.5 of the market's working days, in business seconds after the creation; null in an unknown market */
  cutoffBusinessSeconds: number | null;
  spanBusinessSeconds: number | null;
  recordUrl: string | null;
}

/** A page of one view of the deals list */
export interface SpeedToLeadDeals {
  from: DateKey;
  to: DateKey;
  market: string | null;
  view: SpeedToLeadView;
  limit: number;
  offset: number;
  /** The view's deals in all */
  total: number;
  rows: SpeedToLeadDeal[];
}

/** Sales → Speed to lead's page in one read (cma.speed_to_lead_page, 0009zu) */
export interface SpeedToLeadPage {
  figures: SpeedToLeadFigures;
  /** Every market of the period, never narrowed */
  markets: SpeedToLeadSummaryRow[];
  trendGroup: "day" | "week";
  trend: SpeedToLeadSummaryRow[];
  /** The ISO weekdays (1 Monday to 7 Sunday) with office hours in the market, or in any market: the trend shades the others */
  workingWeekdays: number[];
  group: SpeedToLeadGroup;
  groups: SpeedToLeadSummaryRow[];
  deals: SpeedToLeadDeals;
}

export interface SpeedToLeadSummary {
  from: DateKey;
  to: DateKey;
  group: SpeedToLeadGroup;
  rows: SpeedToLeadSummaryRow[];
  /** The tenant's speed_to_lead.next_day_cutoff, HH:MM: the time the "before … next working day" label names (0009zq) */
  nextDayCutoff: string;
}

/**
 * Which kinds of source the tenant has connected. Telephony: an active connection with a line in the
 * telephony catalog or a telephony call (migration 0007a); commerce: an active connection with its
 * store (0007b, one store per commerce connection).
 */
export interface SourceConnections {
  telephony: boolean;
  commerce: boolean;
}

/**
 * Per business date and market (cma.intake_per_day). Telephony figures are null when the tenant has
 * no telephony connected, commerce figures null without a shop: never 0 for a source that is not there.
 */
export interface IntakeDay {
  date: DateKey;
  market: string;
  formSubmissions: number;
  /** Deals created in every counted deal pipeline (kept for analytics; no screen shows it since addition 0009zp) */
  dealsCreated: number;
  /** Deals closed in every counted deal pipeline (kept for analytics; no screen shows it since addition 0009zp) */
  dealsClosed: number;
  /** Lead deals in: deals created in a lead pipeline (a pipeline not yet seen counts as one), call center work */
  leadDealsCreated: number;
  /** Lead deals closed: deals of a lead pipeline closed, won or lost, by their closing time */
  leadDealsClosed: number;
  /** Other deals in: deals created in a counted pipeline that is not a lead pipeline (Overall, not call center work) */
  otherDealsCreated: number;
  ticketsCreated: number;
  ticketsClosed: number;
  callsIn: number | null;
  callsOut: number | null;
  taggedCalls: number | null;
  newCustomers: number | null;
  firstOrders: number | null;
  repeatOrders: number | null;
  renewals: number | null;
}

export interface Intake {
  from: DateKey;
  to: DateKey;
  connections: SourceConnections;
  /** The tenant's intake.start_date: nothing before it is counted */
  startDate: DateKey | null;
  rows: IntakeDay[];
}

/**
 * One check of cma.data_quality(); total null for a check whose source is not installed. The outbox
 * guard's row (outbox_pending, brief A5) follows them while its count is above 0 (reports.ts)
 */
export interface DataQualityCheck {
  key: string;
  /** The database's own description, for a check this screen does not know yet */
  description: string;
  total: number | null;
}
/** The Data quality page's read (addition 0008zr): the checks and when the stored result was computed (Refreshed at) */
export interface DataQualityReport {
  checks: DataQualityCheck[];
  computedAt: Instant | null;
}

/** Records created per business date, type, market and pipeline (cma.crm_records_per_day, 0006) */
export interface CrmRecordsDay {
  date: DateKey;
  recordType: string;
  /** As the source wrote it; null without a market */
  market: string | null;
  pipelineId: string | null;
  pipelineLabel: string | null;
  records: number;
  closedNow: number;
}

// ---- Inbound service and callbacks (addition 0008i; brief B15, 14 October 2026). Ids, codes, line names
// and counts only: no number, no name and never the caller's hash reach these shapes.

/** How cma.inbound_service groups its calls */
export type InboundGroup = "day" | "market" | "line" | "hour";

/** A missed-reason code as the tenant's catalog holds it (cma.missed_reasons); a code without a row counts with the defaults */
export interface MissedReason {
  sourceSystem: string;
  code: string;
  label: string;
  countsInServiceLevel: boolean;
  needsCallback: boolean;
}

/** The measures of a set of inbound calls (one group, the total, or today) */
export interface InboundFigures {
  /** Inbound calls on counted lines */
  offered: number;
  answered: number;
  /** Not answered and no longer waiting */
  unanswered: number;
  /** No outcome yet: not answered, not ended, started within telephony.waiting_max_minutes */
  waiting: number;
  answeredWithinTarget: number;
  /** The service level's denominator: answered calls and unanswered calls whose reason counts */
  serviceLevelBase: number;
  /** 0 to 100 with one decimal; null without a call in the denominator */
  serviceLevelPct: number | null;
  avgAnswerSeconds: number | null;
  p80AnswerSeconds: number | null;
  /** Unanswered calls per reason code ("unknown" for a call without a reason) */
  unansweredByReason: Record<string, number>;
}

/** One group of cma.inbound_service */
export interface InboundServiceRow extends InboundFigures {
  /** The business date, the market code ("unknown" without one), connection:line ref, or the hour 00 to 23 */
  groupKey: string;
  /** The date, the market, the line's name, or the hour; null for a call without a line */
  groupLabel: string | null;
}

export interface InboundService {
  from: DateKey;
  to: DateKey;
  group: InboundGroup;
  /** False when the tenant has no telephony connected: the screen says so, never 0 */
  telephony: boolean;
  /** telephony.service_level_seconds and telephony.waiting_max_minutes, for the hints */
  serviceLevelSeconds: number;
  waitingMaxMinutes: number;
  /** The tenant's catalog, for the labels of the reason columns */
  reasons: MissedReason[];
  rows: InboundServiceRow[];
  /** Over every call of the period (the database's own total, not a sum of the groups) */
  total: InboundFigures;
}

/** Today's inbound in the tenant's zone, for the Live board (cma.inbound_now's today, cma.inbound_today_live_of since addition 0009k) */
export interface InboundToday extends InboundFigures {
  date: DateKey;
  /**
   * Talk time of today's answered inbound calls on counted lines, in seconds, 0 without one, over the tenant's day as the
   * row's other figures (addition 0009k): Reports → Calls' talk time minus its outbound talk time but for the calls whose
   * day in their line's zone differs (gap D34)
   */
  inboundTalkSeconds: number;
  serviceLevelSeconds: number;
  waitingMaxMinutes: number;
}

/**
 * Today's outbound for the Live board (cma.outbound_now, addition 0009h): the outbound calls on counted lines whose
 * date in their line's zone is today's date in the tenant's zone, as Reports → Calls dates a call
 */
export interface OutboundNow {
  date: DateKey;
  /** Attempts: every outbound call of today, connected or not */
  attempts: number;
  /** Connected: answered by the recipient or their voicemail (at telephony.connected_min_seconds of talk when above 0) */
  connected: number;
  /** The connected rate: connected of the attempts, 0 to 100 with one decimal; null without an attempt */
  connectedRate: number | null;
  /** Conversations among the outbound calls only */
  conversations: number;
  /** Talk time over the connected outbound calls, in seconds */
  talkSeconds: number;
  /** Its average over the connected calls with talk time; null without one */
  talkAvgSeconds: number | null;
}

/** A caller's latest missed inbound call not called back (cma.missed_callbacks); never the caller's hash */
export interface MissedCallback {
  callId: string;
  connectionId: string;
  /** The call's id in the telephony system */
  sourceId: string;
  lineRef: string | null;
  lineName: string | null;
  /** A catalog market code, or "unknown" */
  market: string;
  reasonCode: string;
  reasonLabel: string;
  startedAt: Instant;
  /** The caller's missed calls in the lookback */
  missedCount: number;
  waitingSeconds: number;
  /** Office seconds since the call in the line's market; null for a line without a market */
  waitingBusinessSeconds: number | null;
  /** The call in its own system, from the connection's record_url_call template; null without one */
  recordUrl: string | null;
}

/** The Live board's inbound part (monitoring.live) */
export interface InboundNow {
  /** False when the tenant has no telephony connected: the board says so, never 0 */
  telephony: boolean;
  today: InboundToday | null;
  callbacks: MissedCallback[];
  /** Missed calls without a caller's hash in the lookback that need a callback: counted, never listed */
  anonymousCount: number;
  lookbackDays: number;
}

// ---- Calls overview and calls per agent (addition 0008j; brief B16, 14 October 2026). Counts, seconds,
// line names, tag names and the names of the organisation's own people only: no number, no customer name,
// no call id, no telephony user id and never the caller's hash reach these shapes.

/** How cma.calls_overview and cma.calls_tag_use group the calls */
export type CallsGroup = "day" | "week" | "market" | "line";

/** The market and line filters of both Calls pages: a market code ("unknown" for a line without one) and a connection:line key, each null for all */
export interface CallsFilter {
  market: string | null;
  line: string | null;
}

/** The figures of a set of calls (one group, the period's total or the previous period's) */
export interface CallsFigures {
  /** Calls on counted lines, both directions */
  calls: number;
  inbound: number;
  outbound: number;
  answeredInbound: number;
  /** Connected (0008zc): outbound calls answered by the recipient or their voicemail (at telephony.connected_min_seconds of talk when above 0) */
  connected: number;
  /** The connected rate: connected of all outbound, 0 to 100 with one decimal; null without an outbound call */
  connectedRate: number | null;
  /** Conversations (0008zc): connected outbound and answered inbound calls with at least calls.conversation_min_talk_seconds of talk, no tag meaning not reached or incorrect data */
  conversations: number;
  /** Talk time (answer to end) over the answered calls with talk time, in seconds */
  talkSeconds: number;
  talkAvgSeconds: number | null;
  /** Talk time over the connected outbound calls */
  outboundTalkSeconds: number;
  outboundTalkAvgSeconds: number | null;
  /** Untagged (0008zc): calls without a current tag of any kind, missed calls included */
  untagged: number;
}

/** One group of cma.calls_overview */
export interface CallsRow extends CallsFigures {
  /** The business date, the ISO week's Monday, the market code ("unknown" without one) or connection:line ref */
  groupKey: string;
  /** The date, the Monday, the market or the line's name; null for a call without a line */
  groupLabel: string | null;
}

/** A line the filter can choose: its key and its name in the phone system */
export interface CallsLine {
  key: string;
  name: string | null;
}

export interface CallsOverview {
  from: DateKey;
  to: DateKey;
  group: CallsGroup;
  filter: CallsFilter;
  /** False when the tenant has no telephony connected: the screen says so, never 0 */
  telephony: boolean;
  /** telephony.connected_min_seconds, for the hints */
  connectedMinSeconds: number;
  /** calls.conversation_min_talk_seconds, for the hints (0008zc) */
  conversationMinSeconds: number;
  rows: CallsRow[];
  /** Over every call of the period (the database's own total, not a sum of the groups) */
  total: CallsFigures;
  /**
   * The same totals over the previous period, for the deltas, like for like: a period that ended compares
   * with the whole previous equal period; one that reaches today with the same elapsed dates, the last of
   * them up to the current time of day (previousPartial). previousTo falls before previousFrom for a period
   * that starts after today: nothing to compare with
   */
  previous: CallsFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  /** The period reaches today, so the previous one is cut to the same point: "the same point in the previous period" */
  previousPartial: boolean;
  /**
   * The business date of the tenant's earliest stored call (cma.telephony_history_start, addition 0008k):
   * tenant-wide, whatever the market and line filters; null without a call. A previous span that starts
   * before it shows no change on any tile (previousBeforeHistory in lib/reports)
   */
  historyStart: DateKey | null;
  /** The markets and lines with calls in the period, for the filters (the line list within the chosen market) */
  markets: string[];
  lines: CallsLine[];
}

/** Conversations carrying a current tag, per group or over the whole period (groupKey null); untagged is CallsFigures' (0008zc) */
export interface TagUseRow {
  groupKey: string | null;
  groupLabel: string | null;
  /** connection id ':' tag ref */
  tagKey: string;
  tagName: string;
  /** Whether the tag counts (configuration) */
  isCounted: boolean;
  conversations: number;
}

export interface CallsTagUse {
  from: DateKey;
  to: DateKey;
  group: CallsGroup;
  filter: CallsFilter;
  telephony: boolean;
  rows: TagUseRow[];
}

/** Calls by direction (Calls per tag, addition 0009zw): outbound, inbound and both */
export interface CallsByDirection {
  outbound: number;
  inbound: number;
  calls: number;
}

/** One current tag of Calls per tag (cma.calls_per_tag): every call in scope carrying it, by direction */
export interface CallsPerTagRow extends CallsByDirection {
  /** connection id ':' tag ref */
  tagKey: string;
  /** The catalog's name (the ref for a tag not in the catalog) */
  tagName: string;
  /** What the tag means (configuration); null for none */
  meaning: TagMeaning | null;
  /** Whether the tag counts (configuration); a tag that does not count is listed too */
  isCounted: boolean;
}

/**
 * Calls per tag (docs/definitions.md, Calls per tag; addition 0009zw): every call in scope per current tag, by
 * direction, over the whole period (no grouping). A call with two tags counts under each, so the rows do not add up to
 * the total; untagged is the calls without a current tag (Untagged), missed inbound calls included
 */
export interface CallsPerTag {
  from: DateKey;
  to: DateKey;
  filter: CallsFilter;
  /** False when the tenant has no telephony connected (no rows); null when the caller asked without the check */
  telephony: boolean | null;
  /** By calls, most first, then by name */
  rows: CallsPerTagRow[];
  untagged: CallsByDirection;
  /**
   * The calls in scope, counted from the same calls as the rows (equal to cma.calls_figures_of's calls, inbound and
   * outbound, as /api/v1/reports/calls answers them), not the sum of the rows; null when the caller asked without them
   * (Reports → Calls takes them from its overview)
   */
  totals: CallsByDirection | null;
}

/** One row of cma.calls_per_person: a person, the calls of telephony users without a person, or the total */
export interface CallsPerson {
  kind: "person" | "notLinked" | "total";
  /** The person (kind person); null otherwise */
  userId: string | null;
  name: string | null;
  /** How many telephony users have calls but no person (kind notLinked); never who they are */
  unlinkedUsers: number | null;
  answeredInbound: number;
  inboundTalkSeconds: number;
  inboundTalkAvgSeconds: number | null;
  outboundCalls: number;
  connected: number;
  outboundTalkSeconds: number;
  outboundTalkAvgSeconds: number | null;
  conversations: number;
  untagged: number;
  /** The earliest and latest time of day ("HH:MM") of a call of theirs on any day of the period, in the line's market zone */
  firstCallTime: string | null;
  lastCallTime: string | null;
}

export interface CallsPerAgent {
  from: DateKey;
  to: DateKey;
  filter: CallsFilter;
  telephony: boolean;
  connectedMinSeconds: number;
  /** calls.conversation_min_talk_seconds, for the hints (0008zc) */
  conversationMinSeconds: number;
  /** The people by name, then the not-linked row when there is one */
  rows: CallsPerson[];
  total: CallsPerson;
  markets: string[];
  lines: CallsLine[];
}

/** A person's (or the not-linked calls') conversations per counted tag; their untagged calls are CallsPerson's (0008zc) */
export interface CallsPersonTag {
  kind: "person" | "notLinked";
  userId: string | null;
  tagKey: string;
  tagName: string;
  conversations: number;
}

export interface CallsPerAgentTags {
  from: DateKey;
  to: DateKey;
  filter: CallsFilter;
  telephony: boolean;
  rows: CallsPersonTag[];
}

// ---- Forms reporting (addition 0008p; brief B17d, 16 October 2026). Form and field names, option values,
// category codes and names, market codes and counts only: no submission id, no contact id, no email, no
// answer to a field that is no choice field.

/** How cma.forms_report groups the submissions over time */
export type FormsGroup = "day" | "week";

/**
 * The report's filters: a market code ("unknown" for a submission without one), a category code ("none" for
 * forms without one) and a form (connection id ':' form id); each null for all
 */
export interface FormsFilter {
  market: string | null;
  category: string | null;
  form: string | null;
}

/** How the submissions' contacts were resolved by the submitted email (never shown) */
export interface FormsResolution {
  resolved: number;
  notFound: number;
  ambiguous: number;
  noEmail: number;
  pending: number;
}

/** The submissions of one form in one market, over one day or ISO week (groupKey) or the whole period (groupKey null) */
export interface FormsRow extends FormsResolution {
  /** The business date or the week's Monday; null for the period */
  groupKey: DateKey | null;
  /** connection id ':' form id, as the form filter takes it */
  formKey: string;
  formName: string;
  /** A code of the tenant's form categories, or null */
  category: string | null;
  /** A market code, or "unknown" */
  market: string;
  submissions: number;
}

/** A form category (configuration, cma.form_category): what a form is for, as the tenant names it */
export interface FormCategory {
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  /** How many forms carry it */
  forms: number;
}

export interface FormsReport {
  from: DateKey;
  to: DateKey;
  group: FormsGroup;
  filter: FormsFilter;
  /** False when no source of the tenant has a form: the screen says so, never 0 */
  forms: boolean;
  /** Per day or week, form and market */
  rows: FormsRow[];
  /** Per form and market over the period */
  totals: FormsRow[];
  /** Per form and market over the previous period, like for like (as the Calls report: previousPeriod in lib/reports) */
  previous: FormsRow[];
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  /** The business date of the tenant's earliest stored submission (cma.forms_history_start); null without one */
  historyStart: DateKey | null;
  categories: FormCategory[];
  /** The forms and markets with submissions in the period, for the filters */
  formList: { key: string; name: string }[];
  markets: string[];
}

/** Submissions per form, market, kept field and option value (a multiple-checkboxes answer under each of its values) */
export interface FormAnswerRow {
  period: "current" | "previous";
  formKey: string;
  formName: string;
  category: string | null;
  market: string;
  field: string;
  value: string;
  submissions: number;
}

export interface FormsAnswers {
  from: DateKey;
  to: DateKey;
  filter: FormsFilter;
  field: string | null;
  value: string | null;
  rows: FormAnswerRow[];
}

/** A form category as the Sources page saves it (set_form_category, set_form_category_status) */
export interface FormCategoryInput {
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

// ---- Email reports (addition 0008t; brief N19-A part 1, 18 October 2026). Ids, codes, counts and times
// only: no subject, body, address, name or phone number exists to show. Mailboxes are the inboxes' channel
// accounts; an engagement's origin tells inbox copies and automations apart, as configuration.

/** How cma.email_report groups the period over time */
export type EmailGroup = "day" | "week";

/**
 * The report's filters: a market code ("unknown" for an email without one), an inbox and a mailbox (each
 * connection id ':' source id); each null for all. An engagement has no inbox or mailbox, so either filter
 * leaves engagements out
 */
export interface EmailFilter {
  market: string | null;
  inbox: string | null;
  account: string | null;
}

/** The figures of a group, the period or the previous period (cma.email_figures_of) */
export interface EmailFigures {
  /** Inbox messages in or forwarded on counted inboxes, mailboxes and channels, spam left out */
  received: number;
  /** Engagements in or forwarded (logged replies): a column of their own, never added to received */
  loggedReplies: number;
  /** Out and sent by an agent (inbox messages and engagements that are no inbox copy and no automation) */
  sentAgent: number;
  /** Out and sent by an automation (the connection's automated origins, or a bot, an AI, the system, an integration) */
  sentAutomated: number;
  bouncedFailed: number;
  /** Conversations created, or reopened after a close */
  threadsOpened: number;
  threadsClosed: number;
  /** Openings with a first agent reply */
  replied: number;
  replyMedianSeconds: number | null;
  /** In the conversation's market's office hours; null when no opening had them */
  replyMedianBusinessSeconds: number | null;
  /** Openings replied within email.reply_target_minutes, of those whose market has office hours */
  withinTarget: number;
  targetKnown: number;
  /** Replied openings of an unknown market: no business hours */
  noHours: number;
  closeMedianSeconds: number | null;
  closeMedianBusinessSeconds: number | null;
}

/** The figures of one group: a date or a week's Monday, a market, an inbox, a mailbox or a category ('none' for an email without one) */
export interface EmailRow extends EmailFigures {
  groupKey: string;
  groupLabel: string | null;
}

/** Received inbox messages per date (or week) and inbox or mailbox, for the columns */
export interface EmailSeriesRow {
  groupKey: DateKey;
  seriesKey: string;
  seriesLabel: string | null;
  received: number;
}

/** A conversation waiting now: ids, ages and its link only */
export interface EmailWaitingRow {
  connectionId: string;
  threadId: string;
  inboxName: string | null;
  accountName: string | null;
  market: string;
  waitingSince: Instant;
  waitedSeconds: number;
  /** In the market's office hours; null for an unknown market (no business hours) */
  waitedBusinessSeconds: number | null;
  recordUrl: string | null;
}

/** An open lead deal not responding: ids, ages and its link only */
export interface EmailNotRespondingRow {
  connectionId: string;
  dealId: string;
  pipelineLabel: string;
  market: string;
  /** The deal's owner as a person; null when the owner maps to nobody */
  ownerUserId: string | null;
  ownerName: string | null;
  lastEmailAt: Instant;
  daysSince: number;
  recordUrl: string | null;
}

export interface EmailReport {
  from: DateKey;
  to: DateKey;
  group: EmailGroup;
  filter: EmailFilter;
  /** False when no source of the tenant has an inbox or an email: the screen says so, never 0 */
  email: boolean;
  /** Per date or week */
  rows: EmailRow[];
  total: EmailFigures;
  /** The previous period's total, like for like (as Calls) */
  previous: EmailFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  /** The business date of the tenant's earliest counted email (cma.email_history_start); null without one */
  historyStart: DateKey | null;
  byInbox: EmailRow[];
  byAccount: EmailRow[];
  byCategory: EmailRow[];
  byMarket: EmailRow[];
  receivedByInbox: EmailSeriesRow[];
  receivedByAccount: EmailSeriesRow[];
  /** The tenant's settings the hints name */
  replyTargetMinutes: number;
  noResponseDays: number;
  waiting: { rows: EmailWaitingRow[]; total: number };
  notResponding: { rows: EmailNotRespondingRow[]; total: number };
  /** The lists for the filters: markets, inboxes and mailboxes with email in the period */
  markets: string[];
  inboxes: { key: string; name: string }[];
  accounts: { key: string; name: string }[];
}

/** One row of cma.email_per_person: a person, the not-linked actions, or the total */
export interface EmailPerson {
  kind: "person" | "notLinked" | "total";
  userId: string | null;
  name: string | null;
  /** How many owner ids act without a person (kind notLinked); never which */
  unlinkedOwners: number | null;
  sent: number;
  replies: number;
  threadsClosed: number;
  replyMedianSeconds: number | null;
  replyMedianBusinessSeconds: number | null;
  withinTarget: number;
  targetKnown: number;
  /** Agent sends per hour of day (0 to 23), in each email's market zone */
  sentByHour: number[];
}

export interface EmailPerAgent {
  from: DateKey;
  to: DateKey;
  filter: EmailFilter;
  email: boolean;
  /** People by name, then the not-linked row when there is one */
  rows: EmailPerson[];
  total: EmailPerson;
  replyTargetMinutes: number;
  markets: string[];
  inboxes: { key: string; name: string }[];
  accounts: { key: string; name: string }[];
}

// ---- First orders (addition 0008u; brief N19-A part 2, 18 October 2026): of the new first orders, which came
// in by self-service and which through the call center. Ids, codes, counts, amounts and times only: no name,
// address or phone number exists to show; a phone is "hashed" or not.

/** How cma.first_orders_report groups the period */
export type FirstOrderGroup = "day" | "week" | "market" | "level";

/** The evidence of a first order, as attribution.level_order names it */
export type FirstOrderEvidence = "lead_deal" | "conversation" | "email" | "phone_match" | "attempt" | "known_contact";

/** A first order's level: the first evidence in the tenant's level order that holds, else self_service */
export type FirstOrderLevel = FirstOrderEvidence | "self_service";

/** Where a first order came in: the call center when its level is an assisted one, else self-service */
export type FirstOrderAttribution = "call_center" | "self_service";

/** The report's filters: a market code ("unknown" for a deal without one) and a level; each null for all */
export interface FirstOrderFilter {
  market: string | null;
  level: FirstOrderLevel | null;
}

/** The figures of a group, the period or the previous period (cma.first_orders_figures_of) */
export interface FirstOrderFigures {
  /** Won order deals whose contact has no earlier one and whose store order is no renewal or repeat */
  firstOrders: number;
  callCenter: number;
  selfService: number;
  /** Counted apart, never attributed: the contact's later orders, renewals, orders the store counts as repeat, deals without a contact */
  repeats: number;
  renewals: number;
  notFirst: number;
  noContact: number;
  /** First orders with a touch in the window, and the median days from the first touch to the order */
  withTouch: number;
  daysMedian: number | null;
}

export interface FirstOrderRow extends FirstOrderFigures {
  /** A date, a Monday, a market code or a level */
  groupKey: string;
}

/** First orders' amounts in one currency (never summed across currencies); currency null for orders without one */
export interface FirstOrderAmount {
  market: string | null;
  currency: string | null;
  orders: number;
  amount: number | null;
  callCenterAmount: number;
  selfServiceAmount: number;
}

/** One first order of the list: ids, market, time, level, evidence, the link; no name, address or number */
export interface FirstOrderListRow {
  connectionId: string;
  dealSourceId: string;
  market: string;
  createdAt: Instant;
  level: FirstOrderLevel;
  attribution: FirstOrderAttribution;
  evidence: Record<FirstOrderEvidence, boolean>;
  /** The linked store order or its customer carries a phone hash (phone matching possible) */
  phoneHashed: boolean;
  hasOrder: boolean;
  currency: string | null;
  amount: number | null;
  daysFromFirstTouch: number | null;
  recordUrl: string | null;
}

/** The tenant's attribution settings, for the hints and the order of the levels */
export interface AttributionSettings {
  windowDays: number;
  levelOrder: FirstOrderEvidence[];
  assistedLevels: FirstOrderEvidence[];
  knownContactMinutes: number;
  orderMatchMinutes: number;
}

export interface FirstOrdersReport {
  from: DateKey;
  to: DateKey;
  group: FirstOrderGroup;
  filter: FirstOrderFilter;
  /** An order pipeline is set (Configuration, Sources); false: "No orders connected", never 0 */
  connected: boolean;
  /** Per group of the grouping, in order */
  rows: FirstOrderRow[];
  total: FirstOrderFigures;
  /** The previous period's total, like for like */
  previous: FirstOrderFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  byLevel: FirstOrderRow[];
  byMarket: FirstOrderRow[];
  amounts: FirstOrderAmount[];
  amountsByMarket: FirstOrderAmount[];
  list: { rows: FirstOrderListRow[]; total: number };
  /** The first date whose window the stored data covers; the phone tier's own start */
  historyStart: DateKey | null;
  phoneStart: DateKey | null;
  settings: AttributionSettings;
  markets: string[];
}

/** A person's credited first orders (the owner of the latest assisted touch), or the not-linked row, or the total */
export interface OrderPerson {
  kind: "person" | "notLinked" | "total";
  userId: string | null;
  name: string | null;
  /** How many owner ids without a person (the not-linked row only), never which */
  unlinkedOwners: number | null;
  orders: number;
  leadDeal: number;
  conversation: number;
  email: number;
  phoneMatch: number;
  otherLevels: number;
  daysMedian: number | null;
}

export interface OrdersPerPerson {
  from: DateKey;
  to: DateKey;
  filter: FirstOrderFilter;
  connected: boolean;
  rows: OrderPerson[];
  total: OrderPerson;
  settings: AttributionSettings;
  markets: string[];
}

// ---- Attempts per deal (addition 0008y; for sales since 0008z, 20 October 2026): how many attempts a sales deal gets,
// how often and how soon they reach the customer, won against lost, and how long the open deals have waited since their
// last attempt. Ids, codes, counts, links and times only; a person's name on Attempts per agent, and on one deal's
// attempts only while the per-person figures for attempts are on and the reader holds performance.team.

/** How cma.attempts_per_deal_page groups the period */
export type AttemptGroup = "day" | "week" | "market" | "pipeline";

/**
 * A deal's outcome: won or lost by its stage; ordered when the customer ordered another way while the deal was open and
 * not won (the window ended at that order); unknown for a closed stage without an outcome; else open
 */
export type AttemptOutcome = "open" | "won" | "lost" | "ordered" | "unknown";

/** Why a deal's window ended: its close, its contacts' first order, or not yet (now) */
export type AttemptWindowEnd = "closed" | "ordered" | "open";

/** The attempted filter: every deal, the deals with no attempt yet, the deals with at least one */
export type AttemptAttempted = "all" | "none" | "some";

/** The outcome filter */
export type AttemptOutcomeFilter = "all" | "open" | "won" | "lost" | "ordered";

/** What counts as an attempt (attempts.source): an outbound telephony call on the deal's contacts, or every outbound CRM call */
export type AttemptSource = "telephony" | "crm";

/** The filters: a market code ("unknown" for a deal without one), a lead pipeline ('<connection id>:<pipeline id>'), attempted, outcome */
export interface AttemptFilter {
  market: string | null;
  pipeline: string | null;
  attempted: AttemptAttempted;
  outcome: AttemptOutcomeFilter;
}

/** The figures of a set of deals (cma.attempts_figures_from) */
export interface AttemptFigures {
  deals: number;
  /** Deals with at least one attempt */
  attempted: number;
  attempts: number;
  /** Per deal, never-attempted deals as 0; null without a deal */
  avgAttempts: number | null;
  medianAttempts: number | null;
  /** Deals with at least one attempt that was a Conversation (addition 0008zc) */
  conversationDeals: number;
  /** Deals whose first attempt was a Conversation */
  firstConversation: number;
  conversationAttempts: number;
  /** Attempted deals in a market with business hours, and their median business seconds to the first attempt */
  speedDeals: number;
  medianSpeedSeconds: number | null;
  /** Deals whose answer is known, and of them those called before the next business noon */
  noonKnown: number;
  calledBeforeNoon: number;
  /** Open: the outcome open (an ordered deal is not) */
  openDeals: number;
  openNeverAttempted: number;
  won: number;
  lost: number;
  ordered: number;
  unknown: number;
  talkSecondsTotal: number;
  /** Talk time of the attempts that were a Conversation */
  talkSecondsConversation: number;
  /** Attempts whose CRM call carries no outcome */
  attemptsWithoutOutcome: number;
  /** Outbound CRM calls in the windows logged without a telephony call (never an attempt under telephony) */
  loggedWithoutAircall: number;
}

export interface AttemptGroupRow extends AttemptFigures {
  /** A date, a Monday, a market code or '<connection id>:<pipeline id>' */
  groupKey: string;
  /** The pipeline's label (pipeline grouping only) */
  label: string | null;
}

/** One attempt bucket, 0 to attempts.max_bucket ("n+" for the top) */
export interface AttemptBucket {
  bucket: number;
  label: string;
  /** Deals with that many attempts */
  deals: number;
  /** Deals whose first Conversation was that attempt (none for 0) */
  firstConversation: number;
  /** Of the decided deals: won and lost */
  won: number;
  lost: number;
}

/** Won or lost, as the won-against-lost card shows it (cma.attempts_outcomes_from) */
export interface AttemptOutcomeRow {
  outcome: "won" | "lost";
  deals: number;
  avgAttempts: number | null;
  medianAttempts: number | null;
  speedDeals: number;
  medianSpeedSeconds: number | null;
  noonKnown: number;
  calledBeforeNoon: number;
  conversationDeals: number;
  /** The average talk time on Conversations of the deals with at least one */
  avgTalkConversationSeconds: number | null;
}

/** One bucket of the win rate by speed to lead, in business minutes ("5–15", "1440+") */
export interface AttemptSpeedBucket {
  from: number;
  to: number | null;
  label: string;
  won: number;
  lost: number;
}

/** Open deals by business days since their last attempt (or creation), as attempts.since_last_buckets_business_days places them */
export interface SinceLastBucket {
  from: number;
  /** null for the open last bucket */
  to: number | null;
  label: string;
  deals: number;
}

/** One deal of the list: ids, codes, counts, times and the link; no customer data */
export interface AttemptListRow {
  /** The CMA's id of the deal, for its attempts */
  dealId: string;
  connectionId: string;
  dealSourceId: string;
  recordUrl: string | null;
  pipelineLabel: string | null;
  stageLabel: string | null;
  market: string;
  createdAt: Instant;
  closedAt: Instant | null;
  orderedAt: Instant | null;
  windowEndReason: AttemptWindowEnd;
  outcome: AttemptOutcome;
  attempts: number;
  conversationAttempts: number;
  firstConversationAttempt: number | null;
  talkSecondsTotal: number;
  talkSecondsConversation: number;
  firstAttemptAt: Instant | null;
  /** Business seconds from the creation to the first attempt; null without one or for a market without business hours */
  speedToLeadSeconds: number | null;
  calledBeforeNextNoon: boolean | null;
  lastAttemptAt: Instant | null;
  /** Open deals only; null for a market without business hours */
  businessDaysSinceLast: number | null;
  sinceLastBucket: string | null;
  loggedWithoutAircall: number;
}

/** One attempt of a deal (cma.attempts_of_deal): never a call id, number, hash or recording */
export interface DealAttempt {
  n: number;
  startedAt: Instant;
  /** The linked telephony call connected: outbound and answered (Connected, 0008zc) */
  connected: boolean;
  talkSeconds: number | null;
  /** A conversation: connected, at least calls.conversation_min_talk_seconds of talk and no tag meaning not reached or incorrect data (0008zc, 0008zd) */
  conversation: boolean;
  /** The outcome's label from the catalog; null without an outcome */
  outcomeLabel: string | null;
  /** The agent's name while the per-person figures for attempts are on and the reader holds performance.team; else null */
  agentName: string | null;
}

/** The settings the hints name, as their effective values */
export interface AttemptSettings {
  maxBucket: number;
  /** attempts.since_last_buckets_business_days, such as "1,2,5" */
  sinceLastBuckets: string;
  /** speed_to_lead.pre_window_minutes: a call this long before the creation counts */
  preWindowMinutes: number;
  /** follow_up.list_rows: the list's cap */
  listRows: number;
  source: AttemptSource;
  /** calls.conversation_min_talk_seconds: a connected call is a conversation at this much talk time, without a tag meaning not reached or incorrect data */
  conversationMinTalkSeconds: number;
  /** attempts.speed_buckets_business_minutes, such as "5,15,60,240,1440" */
  speedBuckets: string;
}

export interface AttemptsReport {
  from: DateKey;
  to: DateKey;
  group: AttemptGroup;
  filter: AttemptFilter;
  current: AttemptFigures;
  /** The previous period's figures, like for like */
  previous: AttemptFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  buckets: AttemptBucket[];
  /** Won against lost, and the deals not decided (open, ordered, unknown) */
  outcomes: { rows: AttemptOutcomeRow[]; notDecided: number; open: number; ordered: number; unknown: number };
  /** The win rate by speed to lead; the decided deals never attempted and those without business hours apart */
  speedBuckets: { buckets: AttemptSpeedBucket[]; none: { won: number; lost: number }; noHours: number };
  groups: AttemptGroupRow[];
  sinceLast: { buckets: SinceLastBucket[]; noHours: number };
  list: { rows: AttemptListRow[]; total: number };
  /** The filter lists, from the period without the filters */
  markets: string[];
  pipelines: { key: string; label: string }[];
  /** The later of intake.start_date and the earliest stored CRM call's date; null without a CRM call */
  historyStart: DateKey | null;
  settings: AttemptSettings;
}

/** A deal owner's figures, the not-linked row (owner ids without a person, or no owner) or the total */
export interface AttemptPerson extends AttemptFigures {
  kind: "person" | "notLinked" | "total";
  userId: string | null;
  name: string | null;
  /** How many owner ids without a person (the not-linked row only), never which */
  unlinkedOwners: number | null;
}

export interface AttemptsPerAgent {
  from: DateKey;
  to: DateKey;
  filter: AttemptFilter;
  /** By name, never ranked; the not-linked row last when there is one */
  rows: AttemptPerson[];
  total: AttemptPerson;
  markets: string[];
  pipelines: { key: string; label: string }[];
  historyStart: DateKey | null;
  settings: AttemptSettings;
}

/** A telephony line's stored calls (cma.telephony_number_stored_calls, 0008y): what switching it off removes */
export interface LineStoredCalls {
  storedCalls: number;
  /** The first stored call's start; null without one */
  firstStartedAt: Instant | null;
}

// ---- Funnel, lost reasons and cancellations (addition 0008zb, 20 October 2026; backlog CMA-043, CMA-048, CMA-049 without CCL) ----

/** How the lost reasons and the cancellations are grouped in time: a business date, or an ISO week by its Monday */
export type FunnelGroup = "day" | "week";

/** The funnel's filters (cma.funnel_filters_check): a market code or unknown, a pipeline (connection id and pipeline id joined by ':'), a source channel; null for all */
export interface FunnelFilter {
  market: string | null;
  pipeline: string | null;
  sourceChannel: string | null;
}

/**
 * The state of a connection's reason field for a record type (cma.reason_state_of): none (not mapped), unchecked (mapped,
 * its data type not read yet), enumeration (its option values are stored) or refused (another data type: nothing is
 * stored, since free text can hold personal data)
 */
export type ReasonState = "none" | "unchecked" | "enumeration" | "refused";

/** A set of sales deals' figures (cma.funnel_figures_from): created by the creation's business date, won and lost by the close's */
export interface FunnelFigures {
  created: number;
  won: number;
  lost: number;
  /** Won over won and lost, of the deals closed in the period, four decimals; null without one */
  winRate: number | null;
  /** The median days from the creation to won and to lost, one decimal; null without one */
  medianDaysToWon: number | null;
  medianDaysToLost: number | null;
}

/** One pipeline's figures in the period and in the previous span, like for like */
export interface FunnelPipelineRow {
  /** '<connection id>:<pipeline id>' */
  key: string;
  label: string;
  current: FunnelFigures;
  previous: FunnelFigures;
}

/**
 * One stage of the funnel (cma.funnel_stages_of): of the deals whose entry (crm_record_stage.entered_at) falls in the
 * period, how many entered, are still there now, moved on, the median days in the stage of those that moved on (exit
 * after entry; the median only, Decision log, 15 October 2026), and how many reached won; entered in the previous span.
 * A stage that reads no times has null figures
 */
export interface FunnelStageRow {
  pipeline: string;
  pipelineLabel: string;
  stageId: string;
  label: string;
  order: number;
  isClosed: boolean;
  outcome: "won" | "lost" | null;
  readsTimes: boolean;
  entered: number | null;
  stillThere: number | null;
  movedOn: number | null;
  /** Of those that moved on, the ones with an exit after their entry: what the days count over */
  timed: number | null;
  medianDays: number | null;
  reachedWon: number | null;
  /** Reached won over entered, four decimals; null without an entry */
  wonShare: number | null;
  enteredPrevious: number | null;
}

/** The filter lists, from the sales deals without the filters */
export interface FunnelLists {
  markets: string[];
  pipelines: { key: string; label: string }[];
  sourceChannels: string[];
}

export interface FunnelReport extends FunnelLists {
  from: DateKey;
  to: DateKey;
  filter: FunnelFilter;
  stages: FunnelStageRow[];
  byPipeline: { rows: FunnelPipelineRow[]; total: { current: FunnelFigures; previous: FunnelFigures } };
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  /** The deals' history (the later of intake.start_date and the first sales deal) and the stage times' (the first stored entry; null before one) */
  historyStart: { deals: DateKey | null; stages: DateKey | null };
  /** How many active deal stages read their times (connection_stage.read_times, 0008za) */
  timedStages: number;
}

/** A set of lost deals' figures (cma.lost_figures_from) */
export interface LostFigures {
  lost: number;
  withReason: number;
  noReason: number;
  /** A reason the catalog flags as data quality: the lead was never a lead */
  dataQuality: number;
  /** A reason that is no data-quality reason */
  real: number;
}

/** A reason option with its lost deals; share of the real lost deals (a real reason) or of every lost deal (a data-quality reason) */
export interface LostReasonRow {
  /** The option's internal value */
  value: string;
  /** The option's label from the catalog, else the value */
  label: string;
  deals: number;
  share: number | null;
}

/** The lost deals of a market or a source channel (null: none) with the top 3 real reasons */
export interface LostGroupRow {
  key: string | null;
  lost: number;
  real: number;
  noReason: number;
  dataQuality: number;
  top: { value: string; label: string; deals: number }[];
}

/** The lost deals of a business date or ISO week (its Monday), each real reason's count by value */
export interface LostPeriodRow {
  key: DateKey;
  lost: number;
  real: number;
  noReason: number;
  dataQuality: number;
  reasons: Record<string, number>;
}

/** A lost deal without a reason: ids, the pipeline, the market, times and the link only */
export interface LostListRow {
  dealId: string;
  dealSourceId: string;
  recordUrl: string | null;
  pipelineLabel: string;
  market: string;
  createdAt: Instant;
  closedAt: Instant;
}

export interface LostReasonsReport extends FunnelLists {
  from: DateKey;
  to: DateKey;
  group: FunnelGroup;
  filter: FunnelFilter;
  current: LostFigures;
  previous: LostFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  reasonState: ReasonState;
  historyStart: DateKey | null;
  reasons: LostReasonRow[];
  dataQualityReasons: LostReasonRow[];
  noReason: { deals: number; share: number | null };
  byMarket: LostGroupRow[];
  bySource: LostGroupRow[];
  byPeriod: LostPeriodRow[];
  list: { rows: LostListRow[]; total: number };
}

/** A set of cancellation requests' figures (cma.cancellation_figures_from): by the creation's business date; open and closed now */
export interface CancellationFigures {
  requests: number;
  open: number;
  closed: number;
  /** The median days from the creation to the close of the closed ones, one decimal; null without one */
  medianDaysToClose: number | null;
}

/** A cancellation request (a ticket of the kind): ids, the pipeline, the market, the state, times, the reason's value and the link */
export interface CancellationListRow {
  recordId: string;
  sourceId: string;
  recordUrl: string | null;
  pipelineLabel: string;
  market: string;
  isClosed: boolean;
  createdAt: Instant;
  closedAt: Instant | null;
  reason: string | null;
}

/** A record kind (cma.record_kind): configuration, never a vendor's or a tenant's name in code */
export interface RecordKind {
  key: string;
  label: string;
  recordType: "deal" | "ticket";
  status: "active" | "archived";
}

/** A set of counted reviews' figures (cma.review_figures): published reviews of counted channels, by the submission's business date */
export interface ReviewFigures {
  reviews: number;
  /** The mean rating, two decimals; null without a review */
  averageRating: number | null;
  /** Rated at or below reviews.negative_max_rating */
  negative: number;
  linkedOrder: number;
  linkedContact: number;
  unlinked: number;
}

export type ReviewLinkLevel = "order" | "contact" | "none";
/** A market's review channel (cma.review_market_states_of): no counted channel, a channel without a published review, or reviews */
export type ReviewMarketState = "no_channel" | "channel_no_reviews" | "has_reviews";

/** Reports → Reviews (addition 0008ze, cma.reviews_page): team figures only, never per person; no review text or reviewer */
/** Reviews' grouping (addition 0008zw): day or week for a period, month for the period All alone */
export type ReviewGroup = FunnelGroup | "month";

/**
 * Reviews' period (addition 0008zw): a period of at most 92 days, or All (from null): from the tenant's first counted
 * review to `to`, exempt from the 92 days, grouped by month, with no previous period
 */
export interface ReviewsRange {
  from: DateKey | null;
  to: DateKey;
}

export interface ReviewsReport {
  /** The period shown: a period's own dates, or All's from the tenant's first counted review (to when none) */
  from: DateKey;
  to: DateKey;
  /** The period All (addition 0008zw): no previous period, grouped by month */
  all: boolean;
  group: ReviewGroup;
  market: string | null;
  current: ReviewFigures;
  /** The previous period's figures; zeros for All, which has none */
  previous: ReviewFigures;
  /** The previous period's dates; null for All, which compares with nothing */
  previousFrom: DateKey | null;
  previousTo: DateKey | null;
  previousPartial: boolean;
  /** Per whole star (a rating rounded up: 4.5 is a 5), 1 to 5, with the previous period */
  distribution: { stars: number; reviews: number; previous: number }[];
  /** Every day, ISO week or month (All) of the period, empty ones too */
  byPeriod: (ReviewFigures & { key: DateKey })[];
  byMarket: { market: string; name: string | null; current: ReviewFigures; previous: ReviewFigures }[];
  byChannel: { channel: string; name: string; market: string; current: ReviewFigures; previous: ReviewFigures }[];
  linkLevels: { level: ReviewLinkLevel; reviews: number; previous: number }[];
  /** Per invite event type (null: none), most reviews first */
  inviteEvents: { eventType: string | null; reviews: number; previous: number }[];
  /** Every active market with its review-channel state, whatever the filter */
  marketStates: { market: string; name: string; state: ReviewMarketState; channels: number; reviews: number }[];
  /** The first counted review's business date; null without one */
  historyStart: DateKey | null;
  negativeMaxRating: number;
  /** Whether the tenant has a reviews connection set up ("set up", never Connected: a call term) */
  isSetUp: boolean;
  /** The markets of the counted channels, for the filter */
  markets: string[];
}

/**
 * Customers → Courtesy (addition 0009a, brief B31; docs/definitions.md, Courtesy terms): a courtesy call per First or
 * Repeat store order from its due day. A courtesy order's state as of now; null for an order without a linked contact (No
 * contact), which has none
 */
export type CourtesyState = "not_due" | "due_no_attempt" | "attempted" | "unreachable" | "completed";
/** A completed courtesy call's outcome: its tag's meaning courtesy_completed_positive, _neutral or _negative */
export type CourtesyOutcome = "positive" | "neutral" | "negative";
/** The state filter (S): a state, due (the three states of an order due without completion) or no_contact */
export type CourtesyStateFilter = CourtesyState | "due" | "no_contact";
/** The grouping per market and period (G) */
export type CourtesyGroup = "day" | "week" | "month";
/** The order cohorts' period */
export type CourtesyPeriod = "week" | "month";

/** The filters, run in the database: a market's code or unknown (K), a segment's code or unknown, a state filter (S) */
export interface CourtesyFilter {
  market: string | null;
  segment: string | null;
  state: CourtesyStateFilter | null;
}

/** Completed courtesy orders by their completion date, split by outcome; one call that completes two orders counts twice (0009d) */
export interface CourtesyCompleted {
  orders: number;
  positive: number;
  neutral: number;
  negative: number;
}

/** Every courtesy order since courtesy.start_date as of now, after the market and segment filters */
export interface CourtesyNow {
  /** With a linked contact */
  orders: number;
  /** Due without completion: due, no attempt + attempted + unreachable */
  dueOpen: number;
  notDue: number;
  dueNoAttempt: number;
  attempted: number;
  unreachable: number;
  completed: number;
  noContact: number;
}

/** The courtesy orders created in a span (by order date): with a contact, of which completed now, Unreachable now, and those without a contact */
export interface CourtesyCounts {
  orders: number;
  /** Of which due (0009d): the due date today or earlier, or completed before it; completed ≤ due ≤ orders */
  due: number;
  /** Of which courtesy completed now */
  completed: number;
  unreachable: number;
  noContact: number;
}

/**
 * Per market: the period's orders by order date beside the courtesy orders completed in the period by completion date,
 * placed on any date, each in its own market (0009d); the rows add up to the tile
 */
export interface CourtesyMarketCounts extends CourtesyCounts {
  completedInPeriod: number;
}

/** One order cohort: the orders with a contact of an ISO week or month, at each age of courtesy.ages_days */
export interface CourtesyCohort {
  key: DateKey;
  /** IYYY-Www or YYYY-MM */
  label: string;
  start: DateKey;
  end: DateKey;
  /** The period cuts the week or month */
  partial: boolean;
  orders: number;
  /** Per age: mature once every order is that old; completed by then (null while not mature) */
  ages: { age: number; mature: boolean; completed: number | null }[];
}

/** One row of the order list: ids, codes, dates and counts only, and the contact's record link; never a name, email, phone or address */
export interface CourtesyListRow {
  orderId: string;
  orderName: string;
  store: string;
  storeName: string | null;
  market: string;
  segment: string;
  createdAt: Instant;
  businessDate: DateKey;
  dueDate: DateKey;
  /** Days since the due date for an order due without completion; null otherwise */
  daysPastDue: number | null;
  /** Null for No contact */
  attempts: number | null;
  lastAttemptAt: Instant | null;
  /** Null for No contact */
  state: CourtesyState | null;
  outcome: CourtesyOutcome | null;
  completedAt: Instant | null;
  /** The CRM connection's contact link (record_url_contact); null without a contact or a template */
  recordUrl: string | null;
}

/** Customers → Courtesy in one read (cma.courtesy_page): reports.view or performance.team; per person for performance.team only */
export interface CourtesyReport {
  from: DateKey;
  to: DateKey;
  period: CourtesyPeriod;
  group: CourtesyGroup;
  filter: CourtesyFilter;
  /** The list's rows at most (follow_up.list_rows) */
  rows: number;
  /** courtesy.start_date is set; without it every figure is null ("Courtesy not set up") */
  setUp: boolean;
  /** The tenant has a store ("No store connected" otherwise, never 0) */
  hasStore: boolean;
  startDate: DateKey | null;
  /** completedTags (0009d): the names of the tenant's telephony tags whose meaning completes an order, in name order */
  settings: { dueDays: number; alertAttempts: number; ages: number[]; orderKinds: string[]; completedTags: string[] };
  now: CourtesyNow | null;
  /** Courtesy orders completed in the period, by completion date, for orders placed on any date (the tile) */
  completed: CourtesyCompleted | null;
  /** The previous period's like for like */
  previous: CourtesyCompleted | null;
  previousFrom: DateKey | null;
  previousTo: DateKey | null;
  previousPartial: boolean;
  /** Per market (unknown last): the period's orders by order date and the orders completed in the period by completion date (0009d) */
  byMarket: (CourtesyMarketCounts & { market: string; name: string | null })[];
  /** Per market's total row (0009c): its completedInPeriod equals the tile's orders (0009d); null while courtesy is not set up */
  marketsTotal: CourtesyMarketCounts | null;
  /** Every day, ISO week or month of the period by order date, empty ones too, each with its markets (no calls: its rows are order dates) */
  byGroup: (CourtesyCounts & { key: DateKey; markets: (CourtesyCounts & { market: string })[] })[];
  /** Newest first */
  cohorts: CourtesyCohort[];
  /** Courtesy orders completed in the period per person who made the completing call, by name, the orders without a person last;
   *  null without performance.team */
  perPerson: ({ userId: string | null; name: string | null } & CourtesyCompleted)[] | null;
  /** The filtered total and its first rows */
  list: { total: number; rows: CourtesyListRow[] };
  /** The filter choices: every courtesy order's market (unknown last); the tenant's segments and unknown */
  markets: string[];
  segments: string[];
}

/**
 * Customers → Active (addition 0009l, brief B35 with addendum A; docs/definitions.md, Active customer terms): the active
 * customer base, its state and its movement, in one read (cma.active_top / cma.active_rest) and its customer list (cma.active_rows).
 * Ids, codes, counts, dates, amounts and links only: no field of these types holds what identifies a customer in words.
 * An acquisition channel: indirect (the call center), direct (self-service) or unknown
 */
export type ActiveChannel = "indirect" | "direct" | "unknown";
/** The customer cohorts' period: the month or the quarter of the Customer start */
export type ActiveGrouping = "month" | "quarter";
export interface ActiveFilter { market: string | null; segment: string | null; channel: ActiveChannel | null }
/** The list's sort keys (cma.active_rows) */
export type ActiveSort = "monthly_amount" | "clv" | "store_customer" | "store" | "market" | "segment" | "customer_start" | "age_months" | "subscriptions"
  | "devices" | "channel" | "level";
/** The placeholders: figures the Workspace cannot compute yet (definition status Pending); a slot never carries a figure */
export type ActiveSlotKey = "churn_rate" | "cac" | "cost_per_subscription" | "clv_projected" | "clv_to_cac" | "payback_months";
/** The comparison's measures (the two segments side by side) */
export type ActiveMeasure = "customers" | "share" | "lifetime_median" | "retention" | "median_age" | "clv_average" | "clv_median" | "clv_per_month"
  | "average_monthly_amount" | "subscriptions_per_customer" | "devices_per_customer" | "devices_from_share" | "indirect_share";
/** A figure at the previous month's end and at the month end twelve months before that; null where the history does not reach */
export interface ActiveChange { prevMonth: number | null; prevYear: number | null }
/** The Monthly recurring amount of one currency: the amount, the active customers with a subscription in it, their average */
export interface ActiveAmount { amount: number; customers: number; average: number | null }
/** Customer lifetime value (realised) of one currency over the active customers: the average, the median and the average per month of Customer age */
export interface ActiveClv { average: number; median: number; perMonth: number; customers: number }
export interface ActiveTiles {
  /** Flash's Active customers, with the split by segment and by acquisition channel (the channel is the stored take's: null while there is no take yet, never "unknown 100 %") */
  activeCustomers: ActiveChange & { value: number; bySegment: Record<string, number>; byChannel: Record<ActiveChannel, number> | null };
  /** Flash's Total subscriptions, with the split by holding status */
  totalSubscriptions: ActiveChange & { value: number; byStatus: Record<string, number> };
  /** The Monthly recurring amount per currency, never added across currencies */
  amounts: (ActiveAmount & ActiveChange & { currency: string; averagePrevMonth: number | null; averagePrevYear: number | null })[];
  /** The indicative euros: only while reports.fx_eur_rates holds a rate for every currency shown; else null */
  eur: (ActiveChange & { amount: number; asOf: string }) | null;
  /** Customer age in whole months over the active customers: the median, and the customers of at least each of the first three ages of customers.age_months */
  /** The stored take's (null while there is no take yet: the history is being prepared, never zeros) */
  customerAge: (ActiveChange & { median: number | null; over: { months: number; customers: number; share: number | null }[] }) | null;
  /** Customer lifetime: Kaplan–Meier over the spells; median null while the curve has not reached 50 % (then: more than longest months); the stored take's */
  lifetime: { spells: number; ended: number; longest: number | null; median: number | null } | null;
  clv: Record<string, ActiveClv> | null;
}
/** One month end of the history; the running month is "now" and carries the present */
export interface ActiveMonth {
  month: DateKey; isNow: boolean; customers: number; bySegment: Record<string, number>; subscriptions: number; inflow: number;
  inflowByChannel: Record<string, number>; outflow: number; net: number; amounts: Record<string, number>; eur: number | null;
}
/** The present figures of a market, of a segment or of everything */
export interface ActiveGroupStat {
  customers: number; bySegment: Record<string, number>; subscriptions: number; devices: number; amounts: Record<string, ActiveAmount>;
  medianAge: number | null; clv: Record<string, ActiveClv>; churned30d: number; net30d: number; indirect: number; direct: number; unknownChannel: number;
  /** Indirect over the customers with a known channel; null without one */
  indirectShare: number | null; subscriptionsPerCustomer: number | null; devicesPerCustomer: number | null;
  /** The share of the active customers that hold at least the count the bands name (ActiveDeviceCustomers.from); absent in a document stored before addition 0009r */
  devicesFromShare?: number | null;
}
/** One band of Devices per active customer: its key (0, 1, 3-5, 11+), the customers and their devices, the shares, and both per segment and per acquisition channel */
export interface ActiveDeviceBand {
  band: string; customers: number; devices: number; share: number | null; devicesShare: number | null;
  bySegment: Record<string, { customers: number; devices: number }>; byChannel: Record<string, { customers: number; devices: number }>;
}
/**
 * Devices per active customer (addition 0009r): the active customers by the devices in the field on their holding
 * subscriptions, in the bands of customers.device_bands (band 0: no linked device), with the average, the median, and
 * the customers that hold at least `from` devices (the bands' third bound) with their share of customers and of devices
 */
export interface ActiveDeviceCustomers {
  bounds: number[]; from: number; customers: number; devices: number; average: number | null; median: number | null; notLinked: number;
  fromCustomers: number; fromDevices: number; fromShare: number | null; fromDevicesShare: number | null; bands: ActiveDeviceBand[];
}
export interface ActiveMarketRow extends ActiveGroupStat { market: string; share: number | null; spark: number[] }
/** One row of the comparison: a the first segment, b the second, unknown beside them, never in the difference */
export interface ActiveComparisonRow {
  measure: ActiveMeasure; months: number | null; currency: string | null; a: number | null; b: number | null; unknown: number | null;
  difference: number | null; ratio: number | null; aLongest: number | null; bLongest: number | null; unknownLongest: number | null;
}
export interface ActiveCurvePoint { age: number; atRisk: number; events: number; survival: number }
/** A Kaplan–Meier curve: its value of the split (absent for the curve over all), the spells, the longest observed age, the median or null */
export interface ActiveCurve { value?: string; spells: number; ended: number; longest: number | null; median: number | null; curve: ActiveCurvePoint[] }
export interface ActiveCohort { cohort: DateKey; started: number; share: number | null; ages: { age: number; stillActive: number; mature: boolean }[] }
/** A split value's pooled retention: per age the customers of the rows Mature at it, and those still active */
export interface ActiveCohortSplit { value: string; started: number; ages: { age: number; started: number; stillActive: number }[] }
export interface ActiveNotes {
  noEndedTime: number; noCreatedTime: number; noAmount: number; unmatchedSubscriptions: number; reconstructionGap: number;
  historyStarts: { store: string; market: string; date: DateKey }[];
  unknownChannel: { customers: number; reasons: Record<string, number> };
  dominantCohort: { cohort: DateKey; share: number } | null;
}
/** The live present of the tiles that state it (cma.active_now, decision D16): it streams in after the stored answer and takes those tiles' places */
export interface ActiveNow {
  /** False while a source is not set up */
  figures: boolean;
  /** Where the present was read from (the tenant's active.present_source): live at the read's moment, or the stored take, as of the take's moment */
  source: "live" | "take";
  /** The read's moment (live) or the take's (take) */
  computedAt: Instant;
  /** Null without a present to state: a source not set up, or a channel filter while there is no take yet (the channel is the take's) */
  tiles: Pick<ActiveTiles, "activeCustomers" | "totalSubscriptions" | "amounts" | "eur"> | null;
  /** The headline's figures as the series' running point (the current point is "now" and equals the headline) */
  now: { customers: number; subscriptions: number; bySegment: Record<string, number> } | null;
}
/** The stored take the history is read from (decision D13): when it was computed (History as of), and whether the page says it is old */
export interface ActiveTake {
  computedAt: Instant; businessDate: DateKey;
  /** A settings change marked it: the next refresh rewrites it */
  stale: boolean; ageMinutes: number;
  /** Stale, or older than customers.history_notice_minutes: the page says so */
  late: boolean;
}
/**
 * Customers → Active's report as its reads answer it (cma.active_top above the fold, cma.active_rest below it, decision
 * D15): reports.view or performance.team; team figures only. One shape for both reads and for the two together (the
 * API): a read fills its own part and leaves the other's empty (null, [] or zero counts), so nothing is ever a guess
 */
export interface ActiveReport {
  setUp: { commerce: boolean; subscriptions: boolean };
  /** False while a source is not set up: every figure below is then null or empty ("Not set up", never zeros) */
  figures: boolean;
  /** False while the tenant has no stored take yet: the history's parts are then absent ("History is being prepared", never zeros); the tiles' present is still there */
  history: boolean;
  take: ActiveTake | null;
  computedAt: Instant; timeZone: string; today: DateKey; month: DateKey; fromMonth: DateKey; grouping: ActiveGrouping; filter: ActiveFilter;
  settings: {
    cohortAgesMonths: number[]; ageMonths: number[]; historyMonths: number;
    /** reports.fx_eur_rates: the rates' date and the euros one unit of a currency is worth; null while empty */
    fx: { asOf: string; rates: Record<string, number> } | null;
    segments: string[];
    statuses: { active: string[]; holding: string[]; ended: string[] };
    attribution: { assistedLevels: string[]; historyStart: DateKey | null };
  };
  /** The filter choices: the markets of the base (unknown last), the tenant's segments and unknown, the three channels */
  filters: { markets: string[]; segments: string[]; channels: ActiveChannel[] };
  tiles: ActiveTiles | null;
  /** The moment the tiles' present is of: the take's while the page shows the stored answer (decision D16), this read's once the live present is in; null without a present */
  presentAt: Instant | null;
  /** Where the present of the four tiles was read from (the tenant's active.present_source): live, or the stored take (then presentAt is the take's moment); absent in a single read's answer */
  presentSource?: "live" | "take";
  /** churned30d is the stored take's: null while there is no take yet (never a zero) */
  unitEconomics: { churned30d: number | null; slots: { key: ActiveSlotKey; status: "pending" }[] } | null;
  /**
   * The Churn rate card (addition 0009zh, D.4): the last complete month's Churn rate and Failed rate parts of the market
   * filter (or every market), from the subscription facts' month take (cma.subscriptions_churn_card), read in the same
   * transaction as the stored answer above the fold; null without a complete month; absent below the fold
   */
  churnCard?: SubscriptionsChurnCard;
  months: ActiveMonth[];
  markets: ActiveMarketRow[];
  marketsTotal: (ActiveGroupStat & { share: number | null }) | null;
  comparison: { a: string | null; b: string | null; rows: ActiveComparisonRow[] } | null;
  survival: { all: ActiveCurve; segment: ActiveCurve[]; channel: ActiveCurve[] } | null;
  ageBands: { band: string; customers: number }[];
  /** The active customers older than the first three bounds of customers.age_months, of the stored take (below the fold) */
  ageOver: { months: number; customers: number; share: number | null }[];
  cohorts: ActiveCohort[];
  cohortSplits: { segment: ActiveCohortSplit[]; channel: ActiveCohortSplit[] } | null;
  mix: {
    billing: { key: string; subscriptions: number }[]; deviceBand: { key: string; subscriptions: number }[];
    model: { key: string; label: string | null; devices: number }[]; paymentState: { key: string; subscriptions: number }[];
  } | null;
  /** Devices per active customer in bands; null above the fold, without figures, and in a document stored before addition 0009r (the next refresh writes it) */
  deviceCustomers: ActiveDeviceCustomers | null;
  notes: ActiveNotes | null;
}
/** One active customer of the list: the store's id of the customer, codes, dates, amounts and the CRM contact's id with its link */
export interface ActiveListRow {
  storeCustomer: string; store: string; market: string; segment: string; customerStart: DateKey | null; ageMonths: number | null;
  subscriptions: number; devices: number; currency: string | null; monthlyAmount: number | null; otherAmounts: Record<string, number>;
  clv: number | null; clvCurrency: string | null; paymentState: string | null; channel: ActiveChannel; level: string | null;
  contactId: string | null; contactUrl: string | null;
}
/**
 * The customer list's page, from the stored take (cma.active_rows): keyset paging, so next and prev are the cursors of
 * the page's ends where there is more (opaque: a row's sort values and ids as the database wrote them). total is null
 * while there is no take yet
 */
export interface ActiveList {
  setUp: boolean; history: boolean; take: ActiveTake | null; timeZone: string; total: number | null; rows: ActiveListRow[];
  next: string | null; prev: string | null;
}
export interface ActiveRowsRequest {
  filter: ActiveFilter; sort: ActiveSort; descending: boolean;
  /** Continue after this cursor (a page's next) or end before this one (a page's prev); never both */
  after?: string | null; before?: string | null;
  limit: number; file?: boolean;
  /** A band of Devices per active customer (a key of the tenant's customers.device_bands, such as 0, 1 or 3-5): the customers of that band alone */
  band?: string | null;
}

/**
 * Customers → Subscriptions (addition 0009zh, brief B39 continued, Part B39d; docs/definitions.md, Subscription terms):
 * how the subscription base moves over months, read from the subscription facts' stored takes (cma.subscriptions_page,
 * cma.subscription_rows). Ids, codes, counts, months, amounts and links only: no field of these types holds what
 * identifies a customer in words. The billing interval group of a subscription
 */
export type SubscriptionsInterval = "monthly" | "quarterly" | "yearly" | "other" | "unknown";
/** The list's count measures (a tile's population): total (the Total subscriptions), active, failed, paused, unmapped (device units unknown) or all */
export type SubscriptionsMeasure = "total" | "active" | "failed" | "paused" | "unmapped" | "all";
/** The list's sort keys (cma.subscription_rows_of's fixed list) */
export type SubscriptionsSort = "monthly_amount" | "subscription" | "market" | "status" | "payment_state" | "interval" | "device_units";
/** A Recurring amount movement's kind, and the month's start and end (the Total subscriptions at the previous and this month end) */
export type SubscriptionMoveKind = "start" | "end" | "new" | "migrated" | "reactivated" | "resumed" | "expansion" | "contraction" | "paused" | "churned"
  | "moved_to_failed";
/** The page's filters: a market (or unknown), a store (its subscriptions connection), a proposition (or none), an interval group */
export interface SubscriptionsFilter { market: string | null; store: string | null; proposition: string | null; interval: SubscriptionsInterval | null }
export interface SubscriptionsPageQuery extends SubscriptionsFilter {
  /** The month range, first days of months: from at most to, to at most the current month */
  from: DateKey; to: DateKey;
  measure: SubscriptionsMeasure; sort: SubscriptionsSort; descending: boolean;
  /** The list's page in the same read (from 1; the first when left out) */
  page?: number;
}
export interface SubscriptionsRowsQuery extends SubscriptionsFilter {
  measure: SubscriptionsMeasure; sort: SubscriptionsSort; descending: boolean;
  /** From 1, 50 a page; a file reads every row up to the tenant's flash.file_max_rows */
  page: number; file?: boolean;
}
/** A month's base (the Total subscriptions at the previous month end) and its churned and moved-to-failed subscriptions */
export interface SubscriptionsRateParts { base: number | null; churned: number; movedToFailed: number }
/**
 * The subscription app's own counts beside the tiles (cma.subscriptions_source_counts_of, addition 0009zh over 0009zg's
 * source figures): each store's latest figures of today or yesterday, summed over the stores in scope (stores of inScope
 * have one, read on from to to), each beside the CMA's value it was compared with when read (null where one figure has
 * none) and the number of those figures that are a Source figure gap one by one (214's rule on each figure: figures
 * among those Data quality lists; null where none is compared). total and paused are null unless every store counted has a figure
 * for each of their statuses; an amount names the stores it covers
 */
export interface SubscriptionsSourceCounts {
  stores: number; inScope: number; from: DateKey; to: DateKey; fetchedAt: Instant | null;
  total: number | null; totalCma: number | null; totalGaps: number | null;
  paused: number | null; pausedCma: number | null; pausedGaps: number | null;
  amounts: { currency: string; amount: number; cma: number | null; stores: number; gaps: number | null }[];
  tolerancePct: number; toleranceMin: number;
}
export interface SubscriptionsTiles {
  /** The Total subscriptions (a device-holding status) with the split per holding status of flash.device_holding_statuses */
  total: { value: number; byStatus: Record<string, number> };
  paused: number;
  /** The Monthly recurring amount per currency over the active statuses, never added across currencies */
  amounts: { currency: string; amount: number; subscriptions: number }[];
  /** The indicative euros, only while reports.fx_eur_rates holds a rate for every currency shown */
  eur: { amount: number; asOf: string | null } | null;
  /** The last complete month's Churn rate and Failed rate parts under the market and store filters; null without a complete month */
  rates: (SubscriptionsRateParts & { month: DateKey }) | null;
  /** Device units over the Total subscriptions, and those among them with device units unknown (a line whose variant is not mapped) */
  devices: { units: number; unmapped: number };
  /** The subscription app's own counts beside the tiles (Source figures, addition 0009zg): null while no store in scope has one, and under a proposition or interval filter; never a zero */
  sourceCounts: SubscriptionsSourceCounts | null;
}
export interface SubscriptionsMonth {
  month: DateKey;
  /** The counts per kind; null for a month before the stores' first events */
  counts: Partial<Record<SubscriptionMoveKind, number>> | null;
  /** The monthly amounts per currency and kind, known from the first load on (the take's amountsFrom); null without any */
  amounts: Record<string, Partial<Record<SubscriptionMoveKind, number>>> | null;
  /** The complete stores' parts of the month (the rates); null where no store's month counts */
  complete: SubscriptionsRateParts | null;
}
export interface SubscriptionsRateRow extends SubscriptionsRateParts { market: string; month: DateKey }
export interface SubscriptionsStoreStart { connectionId: string; handle: string | null; market: string; firstEventMonth: DateKey; rateStartMonth: DateKey; stragglers: number }
export interface SubscriptionsSurvivalCohort { cohort: DateKey; started: number; cells: { renewal: number; eligible: number; survived: number }[] }
export interface SubscriptionsSurvivalGroup { interval: SubscriptionsInterval; cohorts: SubscriptionsSurvivalCohort[] }
export interface SubscriptionsMixRow { key: string; label?: string | null; subscriptions: number }
export interface SubscriptionsMix {
  proposition: SubscriptionsMixRow[]; model: SubscriptionsMixRow[]; interval: SubscriptionsMixRow[]; deviceBand: SubscriptionsMixRow[];
  ageBand: SubscriptionsMixRow[]; instrument: SubscriptionsMixRow[]; paymentState: SubscriptionsMixRow[];
}
/** One subscription of the list: the app's id and number, codes, amounts, its age and the CRM contact's id with its record link */
export interface SubscriptionRow {
  subscriptionId: string; sourceId: string; number: string | null; store: string | null; market: string; status: string; paymentState: string | null;
  interval: SubscriptionsInterval; currency: string | null; monthlyAmount: number | null; deviceUnits: number | null;
  /** Subscription age: whole months since the app created it (the original start (estimated) waits for the hand check, Decision log 20 Nov 2026) */
  ageMonths: number | null; propositions: string[];
  instrument: string | null; contactId: string | null; contactUrl: string | null;
}
export interface SubscriptionRowsPage {
  page: number; pageSize: number; total: number; measure: SubscriptionsMeasure; sort: SubscriptionsSort; descending: boolean; rows: SubscriptionRow[];
}
/** The list's read: setUp false (and nothing more) while no subscriptions connection is set up; history false while no take is stored */
export interface SubscriptionRowsList extends SubscriptionRowsPage { setUp: boolean; history: boolean; timeZone: string; computedAt: Instant | null }
export interface SubscriptionsTake { computedAt: Instant; businessDate: DateKey; amountsFrom: Instant | null }
export interface SubscriptionsPage {
  /** False while the tenant has no subscriptions connection set up: every part below is then empty ("Not set up", never zeros) */
  setUp: boolean;
  /** False while no take is stored yet ("being prepared", never zeros) */
  history: boolean;
  take: SubscriptionsTake | null;
  timeZone: string; today: DateKey; month: DateKey; from: DateKey; to: DateKey; filter: SubscriptionsFilter;
  settings: {
    holding: string[]; active: string[]; ended: string[]; deviceBands: string[]; ageBands: string[];
    fx: Record<string, unknown> | null; propositions: string[];
    /** customers.history_months: a range holds at most this many complete months and the current one */
    historyMonths: number;
  };
  filters: { markets: string[]; stores: { connectionId: string; handle: string; market: string }[]; propositions: string[]; intervals: SubscriptionsInterval[] };
  tiles: SubscriptionsTiles | null;
  months: SubscriptionsMonth[];
  rates: SubscriptionsRateRow[];
  storeStarts: SubscriptionsStoreStart[];
  /** subscriptions.rates_start_month as its first day: the rates and the movements start there for every store; null: no floor */
  ratesStartMonth: DateKey | null;
  survival: { groups: SubscriptionsSurvivalGroup[]; migratedLeftOut: number } | null;
  mix: SubscriptionsMix | null;
  list: SubscriptionRowsPage | null;
}
/** Customers → Active's Churn rate card (cma.subscriptions_churn_card): the last complete month's parts of a market or of every market */
export type SubscriptionsChurnCard = (SubscriptionsRateParts & { month: DateKey }) | null;

/**
 * Customers → Payments (addition 0009zy; docs/definitions.md, Payment state, Amount at risk): the payment state of the
 * subscription base over months, read from the subscription facts' stored takes (cma.payments_page, cma.payment_rows), with
 * Customers → Subscriptions' filters. The page's base is every present subscription in one of the five payment states of
 * PAYMENT_STATES (Paused and Canceled are not on it). Ids, codes, counts, months, amounts and links only
 */
export type PaymentState = "paid" | "in_retry" | "charged_back" | "awaiting_payment" | "failed";
/** The list's state: at_risk (an amount at risk; the default), one payment state, or all (the five) */
export type PaymentsListState = "at_risk" | PaymentState | "all";
/** The list's sort keys (cma.payment_rows_of's fixed list) */
export type PaymentsSort = "amount_at_risk" | "state_since" | "subscription" | "market" | "payment_state";
export interface PaymentsPageQuery extends SubscriptionsFilter {
  from: DateKey; to: DateKey;
  state: PaymentsListState; sort: PaymentsSort; descending: boolean;
  /** The list's page in the same read (from 1; the first when left out) */
  page?: number;
}
export interface PaymentsRowsQuery extends SubscriptionsFilter {
  state: PaymentsListState; sort: PaymentsSort; descending: boolean;
  /** From 1, 50 a page; a file reads every row up to the tenant's flash.file_max_rows */
  page: number; file?: boolean;
}
/** A month's base (the Total subscriptions at the previous month end) and its moved-to-failed subscriptions: the Failed rate's parts */
export interface PaymentsRateParts { base: number | null; movedToFailed: number }
export interface PaymentsTiles {
  /** The page's base: the subscriptions in one of the five payment states */
  total: number;
  /** Per payment state its subscriptions, the five always, zeros included, in cma.payment_states()'s order */
  byState: { key: PaymentState; subscriptions: number }[];
  /** The Awaiting payment subscriptions that are overdue */
  overdue: number;
  /** The Amount at risk: its subscriptions and per currency its amount and subscriptions, never added across currencies; the indicative euros only while every currency has a rate */
  atRisk: { subscriptions: number; amounts: { currency: string; amount: number; subscriptions: number }[]; eur: { amount: number; asOf: string | null } | null };
  /** The last complete month's Failed rate parts under the market and store filters; null without a complete month */
  rates: (PaymentsRateParts & { month: DateKey }) | null;
}
export interface PaymentsMonth { month: DateKey; complete: PaymentsRateParts | null }
export interface PaymentsRateRow extends PaymentsRateParts { market: string; month: DateKey }
export interface PaymentsCrossCell { state: PaymentState; instrument: string; subscriptions: number }
/** One subscription of the list: the app's id and number, codes, its payment state since, the amounts and the CRM contact's id with its record link */
export interface PaymentRow {
  subscriptionId: string; sourceId: string; number: string | null; store: string | null; market: string; status: string; paymentState: PaymentState;
  stateSince: Instant | null; overdue: boolean | null; returnCode: string | null; instrument: string | null; currency: string | null;
  amountAtRisk: number | null; monthlyAmount: number | null; contactId: string | null; contactUrl: string | null;
}
export interface PaymentRowsPage {
  page: number; pageSize: number; total: number; state: PaymentsListState; sort: PaymentsSort; descending: boolean; rows: PaymentRow[];
}
/** The list's read: setUp false (and nothing more) while no subscriptions connection is set up; history false while no take is stored */
export interface PaymentRowsList extends PaymentRowsPage { setUp: boolean; history: boolean; timeZone: string; computedAt: Instant | null }
export interface PaymentsPage {
  /** False while the tenant has no subscriptions connection set up: every part below is then empty ("Not set up", never zeros) */
  setUp: boolean;
  /** False while no take is stored yet ("being prepared", never zeros) */
  history: boolean;
  take: { computedAt: Instant; businessDate: DateKey } | null;
  timeZone: string; today: DateKey; month: DateKey; from: DateKey; to: DateKey; filter: SubscriptionsFilter;
  settings: { states: PaymentState[]; fx: Record<string, unknown> | null; propositions: string[]; historyMonths: number };
  filters: SubscriptionsPage["filters"];
  tiles: PaymentsTiles | null;
  months: PaymentsMonth[];
  rates: PaymentsRateRow[];
  storeStarts: SubscriptionsStoreStart[];
  ratesStartMonth: DateKey | null;
  cross: PaymentsCrossCell[] | null;
  list: PaymentRowsPage | null;
}

/** Reports → Maintenance (addition 0008zi): the scope of the tracked devices, field or stock (null: every tracked device) */
export type MaintenanceScope = "field" | "stock";
/** Reports → Maintenance's grid: the planned exchanges per cell, or the due components and devices at end of life */
export type MaintenanceView = "exchanges" | "components";
/** How a due item's due date is known: the register's recorded expiry, the anchor date plus the rule's interval, or not at all */
export type MaintenanceBasis = "recorded" | "rule" | "unknown";

// ---- Assets → Fleet management (addition 0009t): the devices In the field by postcode area, dummy locations and states
/** A monitoring state (Monitoring state, docs/definitions.md); dummy data until the readiness source is decided (D5) */
export type FleetState = "ready" | "needs_attention" | "no_connection" | "not_monitored";
/** Why a device needs attention: a dummy reason of its state, or items_past_due (real) */
export type FleetReason = "self_test_failed" | "tracker_battery_low" | "items_past_due";
/** Where a device's postcode area comes from: dummy now; the register's postcode or a GPS tracker once decided */
export type FleetLocationSource = "dummy" | "postcode" | "gps";

/** The page's filters: a market's code or unknown, a model's key or unknown */
export interface FleetFilter {
  market: string | null;
  model: string | null;
}

/** One postcode area holding devices In the field (cma.fleet_areas_of), or the row of the devices In the field without an
 * area (areaId null): devices In the field alone (Martin, 16 November 2026, on #285) */
export interface FleetArea {
  areaId: string | null;
  country: string | null;
  areaCode: string | null;
  /** A place name of the area */
  label: string | null;
  lat: number | null;
  lon: number | null;
  inField: number;
  ready: number;
  needsAttention: number;
  noConnection: number;
  notMonitored: number;
  /** The devices past due here */
  pastDue: number;
}

/** The page's read (cma.fleet_areas): setUp false while the tenant's fleet_management.dummy_preview is off, and nothing more */
export interface FleetPage {
  setUp: boolean;
  filter: FleetFilter;
  today: DateKey | null;
  timeZone: string | null;
  /** The markets of the register's devices in the field or tracked, catalog order, unknown last; the name from the catalog */
  markets: { code: string; name: string | null }[];
  models: { key: string; name: string | null }[];
  areas: FleetArea[];
  /** The devices past due that are not In the field (in stock, internal use: not on the map); in Devices past due */
  pastDueNotInField: number;
}

/** The page's query (cma.fleet_page, addition 0009v): the filters, a tile's state and an area; the list's first page */
export interface FleetPageQuery extends FleetFilter {
  state: string | null;
  areaId: string | null;
}

/** The tiles as the database sums them (cma.fleet_page_of): Devices past due split in the field and not in the field (E3) */
export interface FleetPageTiles {
  in_field: number;
  past_due: number;
  past_due_in_field: number;
  past_due_not_in_field: number;
  monitored: number;
  ready: number;
  needs_attention: number;
  no_connection: number;
  not_monitored: number;
}

/**
 * The page's one read (cma.fleet_page, addition 0009v, E6): the areas' document of cma.fleet_areas, the tiles, and the
 * list's first page (the devices that need attention when neither a state nor an area is chosen), from one computation of
 * the devices. setUp false while the tenant's fleet_management.dummy_preview is off, and nothing more
 */
export interface FleetPageDoc extends FleetPage {
  tiles: FleetPageTiles;
  list: FleetRowsPage;
}

/** The list's query: the filters, a tile's state, an area, the devices that need attention only, a page of 50 */
export interface FleetRowsQuery extends FleetFilter {
  state: string | null;
  areaId: string | null;
  attentionOnly: boolean;
  page: number;
}

/** One device of the list (cma.fleet_rows_of): ids, codes, dates and states only, never a customer reference or address */
export interface FleetRow {
  deviceId: string;
  serial: string | null;
  model: string;
  market: string;
  areaId: string | null;
  areaCode: string | null;
  areaLabel: string | null;
  /** Null for a device not In the field (listed because it is past due) */
  state: FleetState | null;
  reason: FleetReason | null;
  lastSelfTestOn: DateKey | null;
  lastContactAt: string | null;
  pastDueItems: number;
  locationSource: FleetLocationSource | null;
}

export interface FleetRowsPage {
  setUp: boolean;
  page: number;
  pageSize: number;
  total: number;
  timeZone: string | null;
  rows: FleetRow[];
}

/** The forecast's horizon and filters: from the first day of a month (the current one or later) for 6, 12 or 24 months */
export interface MaintenanceFilter {
  fromMonth: DateKey;
  months: number;
  /** A market code or "unknown" */
  market: string | null;
  /** A model's key or "unknown" */
  model: string | null;
  scope: MaintenanceScope | null;
  /**
   * The debt status filter (addition 0009zm): unpaused (the page's default: no debt status that pauses maintenance), none
   * (without a debt status), any (with one), a debt status's key, or null for every device. Left out: every device
   */
  debt?: string | null;
}

/** One bucket (past_due or a month as its first day), market and model of the grid (cma.maintenance_page) */
export interface MaintenanceCell {
  bucket: string;
  market: string;
  model: string;
  /** Due items per component kind whose action date falls in the bucket */
  components: Record<string, number>;
  componentItems: number;
  /** Devices whose end of life falls in the bucket */
  endOfLife: number;
  /** Planned exchanges whose first action date falls in the bucket */
  exchanges: number;
}

/** Lead cohorts (addition 0008zm): the lead deals grouped by the ISO week or the month of their creation's business date */
export type CohortPeriod = "week" | "month";
/** A cohort's rows within it: none, per market or per source channel */
export type CohortSplit = "none" | "market" | "source";
/** The figure the table shows per age */
export type CohortMeasure = "attempted" | "conversation" | "ordered" | "lost";

/**
 * One age of a cohort (cohorts.lead_ages_days): mature once every deal of the cohort is that many days old; while it is
 * not, every figure is null. `ordered` is null too at an age above lead_to_order.max_days
 */
export interface CohortAge {
  age: number;
  mature: boolean;
  attempted: number | null;
  conversation: number | null;
  ordered: number | null;
  lost: number | null;
}

/** One cohort, or one market or source channel of it (cma.lead_cohorts_from); counts only */
export interface LeadCohortRow {
  /** The period's first day: the ISO week's Monday or the month's first */
  key: DateKey;
  /** The ISO week as IYYY-Www, the month as YYYY-MM */
  label: string;
  start: DateKey;
  end: DateKey;
  /** The market or source channel of a split row; null without a split, and for the deals without a source channel */
  group: string | null;
  /** The range cuts the period: only the deals created in the range count */
  partial: boolean;
  created: number;
  /** Open deals without an attempt, now */
  notCalledYet: number;
  /** Deals ordered now (lead to order) */
  ordered: number;
  medianDaysToOrder: number | null;
  ages: CohortAge[];
}

/** Reports → Lead cohorts (cma.lead_cohorts_report): ids, codes and counts only, no deal list */
export interface LeadCohortsReport extends FunnelLists {
  from: DateKey;
  to: DateKey;
  period: CohortPeriod;
  split: CohortSplit;
  filter: FunnelFilter;
  /** cohorts.lead_ages_days */
  ages: number[];
  /** lead_to_order.max_days: an order counts up to that many days after the creation */
  leadToOrderDays: number;
  /** intake.start_date: the lead deals' history starts here */
  historyStart: DateKey | null;
  /** Per cohort newest first, never split (the table without a split and the chart) */
  cohorts: LeadCohortRow[];
  /** Per cohort and market or source channel, newest first; empty without a split */
  rows: LeadCohortRow[];
}

/** Reports → Maintenance (addition 0008zi, cma.maintenance_page): team figures only, never per person; ids, codes and counts only */
export interface MaintenanceReport {
  filter: MaintenanceFilter;
  currentMonth: DateKey;
  bundleWindowDays: number;
  /** Whether the tenant has an asset register set up ("set up", never Connected: a call term) */
  isSetUp: boolean;
  /** "past_due", then the first day of every month of the horizon */
  buckets: string[];
  componentKinds: { key: string; name: string }[];
  cells: MaintenanceCell[];
  /** Due items without a due date per market and model */
  unknown: { market: string; model: string; components: Record<string, number>; items: number }[];
  unknownItems: number;
  /** Tracked devices after the filters */
  devices: number;
  /** The markets of the tracked devices, for the filter, unknown last */
  markets: string[];
  /** The models of the tracked devices with their names, for the filter, unknown last */
  models: { key: string; name: string | null }[];
  /** Tracked devices of the scope, market and model whose maintenance is paused (addition 0009zm), whatever the debt filter */
  maintenancePausedDevices: number;
  /** The tenant's debt statuses in their sort order, for the filter (addition 0009zm) */
  debtStatuses: { key: string; name: string; pausesMaintenance: boolean }[];
}

/** One row of the device list of a cell (cma.maintenance_rows): a device's ids and codes, never a name, email, phone or address */
export interface MaintenanceRow {
  bucket: string;
  deviceId: string;
  sourceId: string;
  serial: string | null;
  model: string;
  modelName: string | null;
  market: string;
  deviceStatus: string | null;
  deviceStatusName: string | null;
  /** The component kinds due, device for its end of life */
  components: string[];
  dueOn: DateKey | null;
  bases: MaintenanceBasis[];
  actionOn: DateKey | null;
  exchangeOn: DateKey | null;
  customerRef: string | null;
  subscriptionRef: string | null;
  /** The CRM contact the customer reference's commerce customer is linked to (0008h), an id */
  crmContactId: string | null;
  /** The contact's link from the CRM connection's record_url_contact template; null without one */
  contactUrl: string | null;
  /** The device's debt status's key, null without one (addition 0009zm) */
  debtStatus: string | null;
  /** Its maintenance is paused: in the field under a debt status that pauses maintenance (addition 0009zm) */
  maintenancePaused: boolean;
}

export interface MaintenanceRows {
  /** Every row of the cell, before the limit */
  total: number;
  rows: MaintenanceRow[];
}

// ---- Pledge lists (addition 0009j): Assets → Pledge lists, pledges.view (no default role)
/** A quarter file as the page lists it (cma.pledge_snapshot): its valuation date, when it was taken, its loans and devices */
export interface PledgeFileInfo {
  valuationDate: DateKey;
  takenAt: string;
  loans: number;
  devices: number;
}
/** Today's figures of one active loan with devices: the sums as decimal text with two decimals (EUR) */
export interface PledgeLoanToday {
  number: number;
  /** The lender's label from the loan catalog (an investor's name: shown here and in the file's tab names, never logged) */
  lenderLabel: string;
  devices: number;
  inStorage: number;
  acquisitionValue: string;
  currentValue: string;
  receipts: string;
}
/** A check's devices: serial, the register's record id and the check's value (the loan reference, the model, the label) */
export interface PledgeFindingRow {
  serial: string | null;
  sourceId: string;
  value: string | null;
}
export interface PledgeFindingRows {
  check: string;
  total: number;
  rows: PledgeFindingRow[];
}
/** The page (cma.pledge_page), and a check's devices when one is open (cma.pledge_finding_rows, the same transaction) */
export interface PledgePage {
  files: PledgeFileInfo[];
  today: { valuationDate: DateKey; loans: PledgeLoanToday[] };
  /** Each check's device count, by the keys of cma.pledge_check_keys */
  checks: Record<string, number>;
  /** The register's language labels of pledged devices without a code, with their device counts */
  unmappedLanguages: { label: string; devices: number }[];
  /** The current quarter: its first day, whether its file is held, whether the take was due by now */
  quarter: { start: DateKey; taken: boolean; due: boolean };
  fileNamePrefix: string;
  /** A loan in the catalog */
  isSetUp: boolean;
  checkRows: PledgeFindingRows | null;
}
/** A file's row (cma.pledge_file): the loan's number, labels and layout as the file carries them, and the columns of the file */
export interface PledgeFileRow {
  valuationDate: DateKey;
  takenAt: string | null;
  loanNumber: number;
  lenderLabel: string;
  areaLabel: string;
  nameSuffix: string;
  layout: 1 | 2;
  serial: string | null;
  typeLabel: string | null;
  market: string | null;
  language: string | null;
  /** The customer reference, or In Storage; null for a reference that is no id */
  customerId: string | null;
  startDate: DateKey | null;
  firstShippedOn: DateKey | null;
  monthsDepreciating: number;
  /** Amounts as decimal text (two decimals), null without the model's values */
  depreciationPerMonth: string | null;
  acquisitionValue: string | null;
  receipts: string | null;
  currentValue: string | null;
}
/** A file: its rows, and its name's prefix (the stored file's own, frozen with it; the tenant's setting for today's version) */
export interface PledgeFile {
  fileNamePrefix: string;
  rows: PledgeFileRow[];
}

export interface CancellationsReport {
  from: DateKey;
  to: DateKey;
  group: FunnelGroup;
  market: string | null;
  /** The kind reports.cancellation_kind names; null while none is set */
  kind: RecordKind | null;
  current: CancellationFigures;
  previous: CancellationFigures;
  previousFrom: DateKey;
  previousTo: DateKey;
  previousPartial: boolean;
  byMarket: (CancellationFigures & { market: string })[];
  byPeriod: (CancellationFigures & { key: DateKey; market: string })[];
  reasonState: ReasonState;
  /** Per reason value (null: none) with the catalog's label */
  reasons: { value: string | null; label: string | null; requests: number }[];
  list: { rows: CancellationListRow[]; total: number };
  markets: string[];
  /** The later of intake.start_date and the first request's date; null without a request */
  historyStart: DateKey | null;
}

/** The decided deals' figures (cma.deal_person_figures_from): the amount won per currency, never summed across currencies */
export interface DealPersonFigures {
  won: number;
  lost: number;
  /** Won deals without an amount: counted, adding nothing */
  wonWithoutAmount: number;
  amounts: { currency: string | null; amount: number; deals: number }[];
}

/** A deal owner's figures, the not-linked row (owner ids without a person, or no owner) or the total */
export interface DealPerson extends DealPersonFigures {
  kind: "person" | "notLinked" | "total";
  userId: string | null;
  name: string | null;
  /** How many owner ids without a person (the not-linked row only), never which */
  unlinkedOwners: number | null;
}

export interface DealsPerPerson extends FunnelLists {
  from: DateKey;
  to: DateKey;
  filter: FunnelFilter;
  /** By name, never ranked; the not-linked row last when there is one */
  rows: DealPerson[];
  total: DealPerson;
}

// ---- Sources, markets, alert rules and linked accounts (addition 0008e, night of 13 October 2026) ----

/**
 * The kind of source a connection is in the data model's terms (the tables its data lands in), never
 * a vendor: which sections the Sources screen shows and which id a person can hold come from it
 */
export type SourceKind = "crm" | "telephony" | "commerce" | "automation" | "reviews" | "assets" | "subscriptions";

/** A connection's non-secret settings (cma.integration_connection.settings): a flat object of scalars */
export type SourceSettingValue = string | number | boolean;
export type SourceSettings = Record<string, SourceSettingValue>;

/** One connection as cma.sources() answers it: names of secrets, never their values */
export interface SourceConnection {
  id: string;
  /** The last segment of the ingest address: an identifier, not a secret */
  key: string;
  /** The adapter as a data value (the vendor), shown as it is stored */
  adapter: string;
  name: string;
  accountId: string;
  /** null until set */
  kind: SourceKind | null;
  /** The kinds the connection's rows imply */
  heldKinds: SourceKind[];
  isActive: boolean;
  signingSecretName: string | null;
  tokenSecretName: string | null;
  settings: SourceSettings;
  events24h: number;
  eventsWaiting: number;
  eventsParked: number;
  lastEventAt: Instant | null;
  pipelines: number;
  forms: number;
  callOutcomes: number;
  fields: number;
  lines: number;
  tags: number;
  storeHandle: string | null;
  /** The connection's reads (addition 0008zq): a polled source writes runs, never an event */
  /** The finish of the latest succeeded run of any job, null while none succeeded */
  lastReadAt: Instant | null;
  /** That run's job, in the run vocabulary (reviews_poll, subscriptions_poll, assets_poll, reconcile, backfill, ...) */
  lastReadJob: string | null;
  /** Runs started in the last 24 hours, running ones included */
  reads24h: number;
  /** Of those, the failed ones */
  readsFailed24h: number;
  /** The latest failed run's code of the last 24 hours (a code, never a value), null without one */
  lastReadError: string | null;
}

export interface SourcePipeline {
  recordType: string;
  pipelineId: string;
  label: string;
  isCounted: boolean;
  isRouted: boolean;
  isLead: boolean;
  workType: string | null;
  isActive: boolean;
  /** A ticket pipeline's own response time in business minutes (0008o), null for the tenant's tickets.sla_minutes */
  slaMinutes: number | null;
  /** A deal pipeline whose won deals are orders (0008u) */
  isOrder: boolean;
  /** Its stages with their outcome (0008u), in display order */
  stages: SourceStage[];
}

/** A pipeline stage (0008u): the source's closed flag and the outcome, from the source or a person's choice */
export interface SourceStage {
  stageId: string;
  label: string;
  isClosed: boolean;
  outcome: "won" | "lost" | null;
  outcomeSource: "source" | "person" | null;
  isActive: boolean;
  /** The adapter reads the stage's entry and exit times (0008za): a person's choice, else on for a counted pipeline's stage */
  readTimes: boolean;
  /** A person chose readTimes; false while the default applies */
  readTimesSet: boolean;
}

export interface SourceForm {
  formId: string;
  name: string;
  /** Counted in Intake (lead forms); a counted form is always polled */
  isCounted: boolean;
  /** Read by the poll and the backfill, whether or not it counts (addition 0008p) */
  isPolled: boolean;
  /** A code of the tenant's form categories, or null (addition 0008p) */
  category: string | null;
  leadSource: string | null;
  market: string | null;
  /** The kept choice fields whose answers are stored; kept as they are by every write of this screen */
  keptFields: string[];
  /** The kept field whose answer gives a submission's market when the form has none (addition 0008p) */
  marketField: string | null;
  /** The kept field and the values that make a submission a lead in Intake; null: every submission (addition 0008p) */
  leadCondition: { field: string; values: string[] } | null;
  /** The form's fields as the source describes them: name, kind and a choice field's option values (addition 0008p) */
  fields: SourceFormField[];
  isActive: boolean;
}

/** A field of a source's form: names and option values only */
export interface SourceFormField {
  name: string;
  kind: "dropdown" | "radio" | "multiple_checkboxes" | "single_checkbox" | "other";
  options: string[];
}

export interface SourceCallOutcome {
  outcomeRef: string;
  label: string;
  isConnected: boolean;
  isActive: boolean;
}

export interface SourceLine {
  lineRef: string;
  name: string;
  /** The company's own number, never a customer's */
  digits: string | null;
  market: string | null;
  isCounted: boolean;
  isActive: boolean;
}

/**
 * What a tag means (addition 0008zc; incorrect_data 0008zd; docs/definitions.md, Tag): a fixed set of keys, one per tag,
 * configuration only. not_reached and incorrect_data keep a call from being a conversation; the others are kept for the
 * courtesy figures
 */
export type TagMeaning =
  | "not_reached" | "incorrect_data" | "call_type" | "courtesy_attempt" | "courtesy_completed_positive" | "courtesy_completed_neutral"
  | "courtesy_completed_negative";

export interface SourceTag {
  tagRef: string;
  name: string;
  isCounted: boolean;
  /** null for none */
  meaning: TagMeaning | null;
  isActive: boolean;
}

/**
 * A missed-call reason of a telephony connection (addition 0008i): a code the connection has seen on
 * its unanswered inbound calls or a catalog row of its adapter, with the label and switches in force
 * (the catalog's, or the defaults: the code as label, both switches on)
 */
export interface SourceMissedReason {
  code: string;
  label: string;
  countsInServiceLevel: boolean;
  needsCallback: boolean;
  /** False while only the defaults apply: nobody saved the code yet */
  inCatalog: boolean;
  /** Unanswered inbound calls of this connection with the code */
  seenCalls: number;
  lastSeenAt: Instant | null;
}

export interface SourceMissedReasonInput {
  code: string;
  label: string;
  countsInServiceLevel: boolean;
  needsCallback: boolean;
}

/**
 * A task status of a CRM connection (addition 0008n): a status the connection's tasks carry, with the
 * label and whether it means done (the default: open). Counts only; a task's body or subject never
 * reaches the Workspace.
 */
export interface SourceTaskStatus {
  statusRef: string;
  label: string;
  isDone: boolean;
  /** Tasks of this connection, deleted ones left out, with the status */
  seenTasks: number;
  lastSeenAt: Instant | null;
}

/** A task type of a CRM connection (0008n): whether it is a callback (KPI 5) and whether it counts in Follow-up */
export interface SourceTaskType {
  typeRef: string;
  label: string;
  isCallback: boolean;
  isCounted: boolean;
  seenTasks: number;
  openTasks: number;
  lastSeenAt: Instant | null;
}

/** Which source property feeds which canonical field (read only, but for the reason field since 0008zb) */
export interface SourceField {
  entity: string;
  field: string;
  refSystem: string | null;
  slot: number;
  property: string;
  /** The property's data type as the adapter last read it, and when (0008zb); null until read */
  sourceType: string | null;
  checkedAt: Instant | null;
  /** The reason field's state (0008zb); null for another field */
  state: ReasonState | null;
}

/** An option of a connection's reason property (cma.connection_reason, 0008zb): value and label from the source, the data-quality flag a person's */
export interface SourceReason {
  recordType: "deal" | "ticket";
  value: string;
  label: string;
  order: number;
  isDataQuality: boolean;
  isActive: boolean;
}

/** A field written back to the CRM (0007c; read only here) */
export interface SourceWriteback {
  field: string;
  slot: number;
  property: string;
  mode: string;
  enabled: boolean;
}

export interface SourceStore {
  handle: string;
  name: string;
  market: string;
  currency: string;
  timeZone: string;
}


/** One run of a connection as cma.source_reads answers it (addition 0008zq): the connection page's Reads panel */
export interface SourceRead {
  runId: string;
  /** The job in cma.sync_run's own vocabulary (subscriptions_poll, reconcile, backfill, ...) */
  job: string;
  stream: string | null;
  startedAt: Instant;
  /** null while the run is still going */
  finishedAt: Instant | null;
  status: "running" | "succeeded" | "failed";
  /** The counts the run recorded (whole numbers per key) */
  counts: Record<string, number>;
  /** A code the ingest writes, never a value */
  error: string | null;
}

/** One connection with its catalogs, for its page */
export interface SourceDetail {
  connection: SourceConnection;
  /** The connection's last 20 runs, newest first (addition 0008zq) */
  reads: SourceRead[];
  pipelines: SourcePipeline[];
  forms: SourceForm[];
  callOutcomes: SourceCallOutcome[];
  lines: SourceLine[];
  tags: SourceTag[];
  fields: SourceField[];
  /** The reason properties' options per record type (0008zb); empty until the adapter reads an enumeration */
  reasons: SourceReason[];
  writeback: SourceWriteback[];
  store: SourceStore | null;
  /**
   * The newest record id per record type, for the record link preview (ids only); a telephony
   * connection's newest call id under "call" (addition 0008i), for record_url_call
   */
  sampleIds: Record<string, string>;
  /** A telephony connection's missed-call reasons (addition 0008i); empty for another kind */
  missedReasons: SourceMissedReason[];
  /** A CRM connection's task statuses and types (addition 0008n); empty for another kind */
  taskStatuses: SourceTaskStatus[];
  taskTypes: SourceTaskType[];
  /** A CRM connection's conversations: inboxes, mailboxes and channels (additions 0008m and 0008t); empty for another kind */
  inboxes: SourceInbox[];
  mailboxes: SourceMailbox[];
  inboxChannels: SourceInboxChannel[];
  /** A reviews connection's channels (addition 0008ze); empty for another kind */
  reviewChannels: SourceReviewChannel[];
}

/**
 * A review channel of a reviews connection (addition 0008ze): source id, name and locale from the review platform; market
 * and counted as configuration (a new channel has no market and is not counted); the reviews held and the newest
 */
export interface SourceReviewChannel {
  channelId: string;
  name: string;
  locale: string | null;
  market: string | null;
  isCounted: boolean;
  firstSeenAt: Instant;
  /** When the platform's list no longer held it; null while it does */
  deletedAt: Instant | null;
  reviews: number;
  lastSubmittedAt: Instant | null;
}

export interface SourceReviewChannelInput {
  channelId: string;
  market: string | null;
  isCounted: boolean;
}

/** An inbox of a CRM connection's conversations (0008m): name from the source; counted and market as configuration */
export interface SourceInbox {
  inboxId: string;
  name: string;
  isCounted: boolean;
  market: string | null;
  isActive: boolean;
}

/**
 * A mailbox (0008t): an inbox's channel account. The name is the source's, or its id when the source's name
 * holds an address (the CMA keeps no address); the label is a person's and survives every refresh
 */
export interface SourceMailbox {
  accountId: string;
  name: string;
  label: string | null;
  inboxId: string | null;
  channelId: string | null;
  isCounted: boolean;
  market: string | null;
  isActive: boolean;
}

/** A channel of a CRM connection's conversations (0008m): name and kind from the source; counted as configuration */
export interface SourceInboxChannel {
  channelId: string;
  name: string;
  kind: string;
  isCounted: boolean;
  isActive: boolean;
}

export interface SourceInboxInput {
  inboxId: string;
  isCounted: boolean;
  market: string | null;
}

/** What a line of a product variant is (the variant mapping, addition 0009ze) */
export type VariantLineKind = "device" | "accessory" | "service" | "other";

/**
 * A product variant of a subscriptions connection with its variant mapping (Configuration → Sources, addition 0009ze):
 * the store's catalog texts (merchant text, never a customer's), the active lines (not canceled, of a subscription in a
 * device-holding status) and the mapping, null while it has none
 */
export interface SubscriptionVariant {
  connectionId: string;
  market: string | null;
  variantSourceId: string;
  productSourceId: string | null;
  productTitle: string | null;
  variantTitle: string | null;
  sku: string | null;
  inCatalog: boolean;
  activeLines: number;
  lineKind: VariantLineKind | null;
  modelKey: string | null;
  devicesPerUnit: number | null;
  proposition: string | null;
}

/** A subscriptions connection's variants (unmapped on an active line first), the device models and the tenant's propositions */
export interface SubscriptionVariants {
  variants: SubscriptionVariant[];
  models: { key: string; name: string }[];
  propositions: string[];
}

/** One variant's mapping (cma.set_subscription_variant_mapping, tenant.configure); a line kind of null removes it */
export interface SubscriptionVariantInput {
  connectionId: string;
  variantSourceId: string;
  lineKind: VariantLineKind | null;
  modelKey: string | null;
  devicesPerUnit: number | null;
  proposition: string | null;
}

export interface SourceMailboxInput {
  accountId: string;
  label: string | null;
  isCounted: boolean;
  market: string | null;
}

export interface SourceInboxChannelInput {
  channelId: string;
  isCounted: boolean;
}

/** The connection's own fields a person may change; each only when given */
export interface SourceConnectionInput {
  name?: string;
  isActive?: boolean;
  kind?: SourceKind;
}

export interface SourcePipelineInput {
  recordType: string;
  pipelineId: string;
  isCounted: boolean;
  isLead: boolean;
  /** A deal pipeline whose won deals are orders (0008u); left as it is when not given */
  isOrder?: boolean;
}

/** A deal stage's outcome as a person sets it (0008u) */
export interface SourceStageOutcomeInput {
  pipelineId: string;
  stageId: string;
  outcome: "won" | "lost" | "none";
}

/** Whether a deal stage's times are read (cma.set_stage_read_times, 0008za) */
export interface SourceStageReadTimesInput {
  pipelineId: string;
  stageId: string;
  readTimes: boolean;
}

/** The property a record type's reason comes from (cma.set_connection_field, field reason; 0008zb); null or empty removes the mapping */
export interface SourceReasonFieldInput {
  recordType: "deal" | "ticket";
  property: string | null;
}

/** A person's data-quality flag on a reason option (cma.set_reason_data_quality, 0008zb) */
export interface SourceReasonFlagInput {
  recordType: "deal" | "ticket";
  value: string;
  isDataQuality: boolean;
}

/** A rule that gives a connection's records a kind: a pipeline, a category value or both (cma.connection_record_kind, 0008zb) */
export interface RecordKindRule {
  connectionId: string;
  pipelineId: string | null;
  pipelineLabel: string | null;
  category: string | null;
  isActive: boolean;
}

/** A record kind with its rules, for Configuration → Sources (cma.record_kinds) */
export interface RecordKindConfig extends RecordKind {
  sortOrder: number;
  /** The tenant's reports.cancellation_kind names it */
  isCancellationKind: boolean;
  rules: RecordKindRule[];
}

/** Adds a kind or changes its label and order (cma.set_record_kind); its record type is set once */
export interface RecordKindInput {
  key: string;
  label: string;
  recordType: "deal" | "ticket";
  sortOrder: number | null;
  /** Switches the kind on or off (cma.set_record_kind_status) in the same transaction; null leaves it */
  isActive: boolean | null;
}

/** Adds a rule or puts it back (active), or archives it (cma.set_record_kind_rule) */
export interface RecordKindRuleInput {
  kindKey: string;
  pipelineId: string | null;
  category: string | null;
  active: boolean;
}

/** One form's new configuration; its kept fields stay as they are */
export interface SourceFormChange {
  formId: string;
  isCounted: boolean;
  leadSource: string | null;
  market: string | null;
  /** Polled (addition 0008p); left out: as it is (a counted form is polled anyway) */
  isPolled?: boolean;
  /** A category code or null (addition 0008p); left out: as it is */
  category?: string | null;
}

export interface SourceOutcomeChange {
  outcomeRef: string;
  isConnected: boolean;
}

export interface SourceLineInput {
  lineRef: string;
  market: string | null;
  isCounted: boolean;
}

export interface SourceTagInput {
  tagRef: string;
  isCounted: boolean;
}

/** A tag's meaning (cma.set_telephony_tag_meaning, 0008zc); null clears it */
export interface SourceTagMeaningInput {
  tagRef: string;
  meaning: TagMeaning | null;
}

/** A ticket pipeline's own response time (cma.set_pipeline_sla, 0008o); null for the tenant default */
export interface SourcePipelineSlaInput {
  recordType: string;
  pipelineId: string;
  slaMinutes: number | null;
}

export interface SourceTaskStatusInput {
  statusRef: string;
  label: string;
  isDone: boolean;
}

export interface SourceTaskTypeInput {
  typeRef: string;
  label: string;
  isCallback: boolean;
  isCounted: boolean;
}

export interface MarketConfig {
  code: string;
  name: string;
  timeZone: string;
  languageCode: string;
  languageSkillKey: string | null;
  minLanguageLevel: number | null;
  currency: string;
  isActive: boolean;
  sortOrder: number;
  /** How sources write the market, lower-cased */
  aliases: string[];
  /** The hours market its time is booked under (addition 0009zo, D1); its own code for an hours market */
  hoursMarketCode: string;
}

export interface MarketInput {
  code: string;
  name: string;
  timeZone: string;
  languageCode: string;
  currency: string;
  languageSkillKey: string | null;
  minLanguageLevel: number | null;
  sortOrder: number;
  /**
   * The hours market its time is booked under (addition 0009zo): its own code (or left out) for an hours market, else
   * an active hours market of the tenant
   */
  hoursMarketCode?: string;
}

/** Office hours of one market ("*" is the default) on one weekday (1 Monday … 7 Sunday), as "09:00-12:30,13:00-17:00" */
export interface OfficeHours {
  market: string;
  weekday: number;
  hours: string;
}

export interface MarketHoliday {
  market: string;
  day: DateKey;
  name: string;
}

export interface MarketsConfig {
  markets: MarketConfig[];
  hours: OfficeHours[];
  holidays: MarketHoliday[];
}

/** record_created and record_assigned (0008, 0008a); review_submitted (addition 0008ze): a review of a counted channel */
export type AlertTrigger = "record_created" | "record_assigned" | "review_submitted";

/** One rule of cma.message_rule (0008, 0008a) with its alerts in the last 30 days */
export interface AlertRule {
  id: string;
  name: string;
  trigger: AlertTrigger;
  recordType: string;
  /** Source pipeline ids; empty means every counted pipeline */
  pipelineIds: string[];
  audiencePermission: string;
  matchLanguage: boolean;
  onlyClockedIn: boolean;
  fallbackPermission: string | null;
  urgency: "normal" | "urgent";
  enabled: boolean;
  /** null: the setting alerts.max_age_minutes */
  maxAgeMinutes: number | null;
  alerts30d: number;
  lastAlertAt: Instant | null;
  /** review_submitted only: the highest rating that raises it (1 to 5); null for any rating, and for the other triggers */
  maxRating: number | null;
}

/** A new or changed rule; the audience fields are read for created-record rules only */
export interface AlertRuleInput {
  name: string;
  trigger: AlertTrigger;
  recordType: string;
  pipelineIds: string[];
  urgency: "normal" | "urgent";
  maxAgeMinutes: number | null;
  audiencePermission: string;
  matchLanguage: boolean;
  onlyClockedIn: boolean;
  fallbackPermission: string | null;
  /** review_submitted only: the highest rating that raises it; null for any rating */
  maxRating: number | null;
}

/** A pipeline a rule can name: from the tenant's customer-record connections */
export interface AlertPipelineChoice {
  connectionName: string;
  recordType: string;
  pipelineId: string;
  label: string;
  isCounted: boolean;
}

export interface AlertRulesConfig {
  rules: AlertRule[];
  pipelines: AlertPipelineChoice[];
  /** alerts.max_age_minutes, the age limit of a rule without its own */
  defaultMaxAgeMinutes: number;
  /** reviews.negative_max_rating (addition 0008ze): a new review rule's highest rating */
  negativeMaxRating: number;
}

/** An id a person can hold in another system: <adapter>_owner for a CRM, <adapter>_user for telephony */
export interface LinkedAccountSystem {
  system: string;
  role: "owner" | "user";
  /** The connections that name this system; empty for a system only held ids still name */
  connections: string[];
  isActive: boolean;
}

export interface LinkedAccount {
  userId: string;
  system: string;
  externalId: string;
}

export interface LinkedAccounts {
  systems: LinkedAccountSystem[];
  accounts: LinkedAccount[];
}

// ---- Follow-up (addition 0008o, night run N16-B, 16 October 2026): what is waiting right now. Open lead deals
// not called, open tickets against their response time, open tasks; ids, codes, counts and the names of the
// organisation's own people only. Never a customer's name, number or address, never a task's body or subject.

/** An open ticket against its response time: ok, at risk (past the warning share), breached, or without business hours to count in */
export type SlaState = "ok" | "at_risk" | "breached" | "no_hours";
/** An open task against the tenant's business date: due on an earlier date, today, later, or without a due time */
export type DueState = "overdue" | "today" | "later" | "none";

/** A row of cma.open_leads (0007d's not-called open deals with their age) */
export interface OpenLead {
  dealId: string;
  connectionId: string;
  dealSourceId: string;
  pipelineId: string;
  pipelineLabel: string;
  /** The deal's owner as a person of the Workspace, or null while the owner is not linked or empty */
  ownerUserId: string | null;
  ownerName: string | null;
  /** The owner's id in the source, null for none; shown as Not mapped, never as the id */
  ownerRef: string | null;
  /** A market code, or "unknown" */
  market: string;
  createdAt: Instant;
  /** Business minutes waited so far as seconds; null without business hours (an unknown market) */
  waitingBusinessSeconds: number | null;
  ageBusinessDays: number | null;
  /** The age bucket from leads.age_buckets_business_days: from the previous edge to this one, the last open (to null) */
  bucketFrom: number | null;
  bucketTo: number | null;
  /** True once the target's business minutes have passed, false while within them, null without business hours */
  pastTarget: boolean | null;
  lastCallAt: Instant | null;
  lastCallDays: number | null;
  recordUrl: string | null;
}

/** A row of cma.open_tickets, sorted by the minutes to breach (no business hours last) */
export interface OpenTicket {
  ticketId: string;
  connectionId: string;
  ticketSourceId: string;
  pipelineId: string;
  pipelineLabel: string;
  stageId: string | null;
  stageLabel: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  ownerRef: string | null;
  market: string;
  createdAt: Instant;
  openBusinessSeconds: number | null;
  /** The response time in force: the pipeline's own, else the tenant's */
  slaMinutes: number;
  slaState: SlaState;
  /** Business minutes left, negative once breached; null without business hours */
  minutesToBreach: number | null;
  recordUrl: string | null;
}

/** A row of cma.open_tasks (0008n's tasks, status not done, type counted), sorted by due time */
export interface OpenTask {
  taskId: string;
  connectionId: string;
  taskSourceId: string;
  typeRef: string;
  typeLabel: string;
  isCallback: boolean;
  priorityRef: string | null;
  statusRef: string;
  statusLabel: string;
  ownerUserId: string | null;
  ownerName: string | null;
  ownerRef: string | null;
  /** The deal's or ticket's market, else the contact's country as a code; null when none names a market */
  market: string | null;
  dueAt: Instant | null;
  dueState: DueState;
  /** The record the task belongs to, by id: the deal, else the ticket; never the contact */
  recordType: "deal" | "ticket" | null;
  recordSourceId: string | null;
  createdAt: Instant;
  recordUrl: string | null;
}

/** cma.follow_up_summary: counts only */
export interface FollowUpSummary {
  leadsOpenNotCalled: number;
  leadsPastTarget: number;
  ticketsAtRisk: number;
  ticketsBreached: number;
  ticketsWithoutOwner: number;
  tasksOverdue: number;
  tasksDueToday: number;
  /** Open tasks whose owner is not linked to a person */
  tasksUnmappedOwner: number;
}

/** A row of cma.follow_up_by_owner: a person, or (ownerUserId null, last) everything whose owner maps to nobody */
export interface FollowUpOwner {
  ownerUserId: string | null;
  displayName: string | null;
  openLeads: number;
  leadsPastTarget: number;
  openTickets: number;
  ticketsAtRiskOrBreached: number;
  tasksOverdue: number;
  tasksDueToday: number;
}

/**
 * cma.my_follow_up_counts (addition 0009u): how many of the caller's own rows each list holds, without the rows: what
 * Welcome's Waiting for you shows (the lengths of MyFollowUp's three lists)
 */
export interface MyFollowUpCounts {
  leads: number;
  tickets: number;
  tasks: number;
  /** When the snapshot was computed: at most about a minute ago */
  computedAt: Instant;
}

/** cma.my_follow_up: the caller's own rows, with their record links, as the snapshot computed them */
export interface MyFollowUp {
  leads: OpenLead[];
  tickets: OpenTicket[];
  tasks: OpenTask[];
  /** When the snapshot was computed (addition 0008s): at most about a minute ago */
  computedAt: Instant;
}

/**
 * The courtesy flag the follow-up snapshot keeps (addition 0009a; Unreachable since 0009c): the courtesy orders Unreachable now and the attempts
 * that flag one (courtesy.alert_attempts); both null while courtesy.start_date is unset
 */
export interface CourtesyFlag {
  courtesyUnreachable: number | null;
  courtesyAlertAttempts: number | null;
}

/** The summary as the snapshot computed it, and when (addition 0008s); with the courtesy flag (addition 0009a) */
export type FollowUpSummaryAt = FollowUpSummary & CourtesyFlag & { computedAt: Instant };

/**
 * The Live board in one read (addition 0008zr's web, night N06; the IT audit's 5.6-01): the team now, the current team
 * memberships, today's published shifts, the settings the board needs, today's inbound and outbound and the follow-up counts, read
 * in one transaction and served as GET /api/v1/live/board, which the board polls every 10 seconds while visible.
 */
export interface LiveBoardData {
  now: TeamNow;
  memberships: TeamMembership[];
  shifts: TodayShift[];
  /**
   * roster.adherence_tolerance_minutes, speed_to_lead.target_minutes and tickets.sla_warning_pct as the board reads them,
   * and the two thresholds the outbound hints name (telephony.connected_min_seconds, calls.conversation_min_talk_seconds)
   */
  settings: { adherenceToleranceMinutes: number; targetMinutes: number | null; warningPct: number | null;
    connectedMinSeconds: number | null; conversationMinSeconds: number | null };
  inbound: InboundNow;
  /** Today's outbound (addition 0009h); null when the tenant has no telephony connected: the inbound part says so */
  outbound: OutboundNow | null;
  followUp: FollowUpSummaryAt;
  /** The instant of the read, for the client's clock */
  readAt: Instant;
}

/** Every row of one of the snapshot's lists (the API reads them in full), and when they were computed */
export interface FollowUpRowsAt<T> {
  rows: T[];
  computedAt: Instant;
}

/** The choices of Reports → Follow-up's filters, from every row of the snapshot, so a choice never disappears while it is made */
export interface FollowUpFilterOptions {
  /** Market codes in order, "unknown" last when any row has none */
  markets: string[];
  /** The people who own something, by name */
  owners: { id: string; name: string | null }[];
  /** Some row has no person (OWNER_NONE) */
  hasUnowned: boolean;
}

/** A list after the filters: the filtered total and its first rows (follow_up.list_rows) */
export interface FollowUpList<T> {
  total: number;
  rows: T[];
}

/** Reports → Follow-up in one read (cma.follow_up_page, addition 0008s) */
export interface FollowUpPage {
  computedAt: Instant;
  durationMs: number;
  /** The rows each list shows at most (the tenant's follow_up.list_rows, 1 to 500) */
  rows: number;
  /** Every row waiting, whatever the filters */
  summary: FollowUpSummary;
  /** Per person, for performance.team only (null otherwise) */
  byOwner: FollowUpOwner[] | null;
  options: FollowUpFilterOptions;
  /** The lead target and the warning share the hints name */
  settings: { targetMinutes: number | null; warningPct: number | null };
  /** Every row of each list before the filters */
  counts: { leads: number; tickets: number; tasks: number };
  leads: FollowUpList<OpenLead>;
  tickets: FollowUpList<OpenTicket>;
  tasks: FollowUpList<OpenTask>;
}

// ---- System health (addition 0008r; Configuration → System health) ------------------------------

/** One row of cma.system_health_runs(): per job and connection over the last 30 days (lib/health) */
export type SystemHealthRun = HealthRun;

/** One row of cma.outbox_status(): actions per connection and state (0007c) */
export interface OutboxStatusRow {
  connectionId: string;
  connectionName: string;
  status: string;
  actions: number;
  oldestAt: Instant | null;
  newestAt: Instant | null;
  nextAttemptAt: Instant | null;
}

/** The database answering one trivial query under the tenant context, timed by the application */
export interface DatabaseProbe {
  /** Round trip of the query in milliseconds, including the pool's checkout; null when it failed */
  roundTripMs: number | null;
}

/** A callback's state (addition 0008w): kept, not kept, pending while its window is open; without a contact or a due time apart */
export type CallbackState = "kept" | "not_kept" | "pending" | "no_contact" | "no_due";

/** Callbacks counted (cma.callbacks_kept_figures_of): callbacks = kept + notKept + pending; noContact and noDue apart */
export interface CallbackCounts {
  callbacks: number;
  kept: number;
  notKept: number;
  pending: number;
  noContact: number;
  noDue: number;
}

/** One ISO week of callbacks, from its Monday */
export interface CallbackWeek extends CallbackCounts {
  weekStart: DateKey;
}

/**
 * Callbacks kept (cma.callbacks_kept_report, addition 0008w): the period per ISO week and in total, the previous
 * period's total like for like; connected false while the tenant counts no callback type (said in words, never 0)
 */
export interface CallbacksKept {
  from: DateKey;
  to: DateKey;
  connected: boolean;
  weeks: CallbackWeek[];
  total: CallbackCounts;
  previous: CallbackCounts;
  /** tasks.callback_window_minutes, for the hints */
  windowMinutes: number;
}

/** One row of callbacks kept per person (cma.callbacks_kept_per_owner): a person, the owners without one, the total */
export interface CallbackOwner {
  kind: "person" | "notLinked" | "total";
  userId: string | null;
  name: string | null;
  /** On the not-linked row: how many owner ids without a person (never which) */
  unlinkedOwners: number | null;
  callbacks: number;
  kept: number;
  notKept: number;
  pending: number;
  noContact: number;
}

/** The callbacks kept getFollowUpPage reads with the page (addition 0008w): the span, and per person too (performance.team) */
export interface FollowUpCallbacksRequest {
  range: HoursRange;
  perOwner: boolean;
}

/** The callbacks kept read with the Follow-up page: null when not asked; the per-person rows null when not asked or until a callback type counts */
export interface FollowUpCallbacks {
  callbacks: CallbacksKept | null;
  callbackOwners: CallbackOwner[] | null;
}

/** The counts of Reports → Dashboard's Intake row, read in one transaction: the intake of the period and the callbacks kept */
export interface DashboardIntake {
  intake: Intake;
  callbacks: CallbacksKept;
}

/** Reports → Dashboard's three parts, each a promise of its own (getDashboardReads) */
export interface DashboardReads {
  time: Promise<TeamStatusTime>;
  counts: Promise<DashboardIntake>;
  /** cma.speed_to_lead_summary's one-row total (addition 0009zq): the tile's figures from the database, not the web */
  speed: Promise<SpeedToLeadSummaryRow>;
}

/** A journey's status (addition 0008v): placeholder until its monitor is built; archived journeys never reach the screens */
export type JourneyStatus = "placeholder" | "building" | "live";

/**
 * A journey of Campaign monitoring (addition 0008v): a placeholder for a compliance or campaign monitor, as
 * configuration (cma.journeys()). Code, name, summary and prerequisites as a person set them; no customer data
 */
export interface Journey {
  code: string;
  name: string;
  summary: string | null;
  /** A market code of the catalog, or null */
  market: string | null;
  status: JourneyStatus;
  /** The design's https link, or null until one exists */
  designUrl: string | null;
  /** The data prerequisites, in their order */
  prerequisites: string[];
}

// ---- Reports → Flash (addition 0008zn) --------------------------------------------------------

/** A source's state: set up or not (never "connected"), its active connections' adapters, its last successful read */
export interface FlashSourceView {
  setUp: boolean;
  adapters: string[];
  lastReadAt: string | null;
}

export type FlashSourceKey = "commerce" | "subscriptions" | "assets" | "crm" | "reviews";
export type FlashSourcesView = Partial<Record<FlashSourceKey, FlashSourceView>>;

/** An open finding of the deterministic watch: aggregates and codes only, never a record's id */
export interface FlashWatchItem {
  kind: "jump" | "flow_zero" | "source_stale" | "snapshot_missing" | "dq_rise" | "current_stale";
  overview: string | null;
  dims: Record<string, string>;
  measure: string | null;
  value: number | null;
  previous: number | null;
  threshold: number | null;
  detail: Record<string, unknown>;
  snapshotDate: string;
}

/** A landing card: the overview's headline as stored for As of (null for now: the card reads it live), the figure to compare with */
export interface FlashCardView {
  key: string;
  kind: "stock" | "flow";
  source: FlashSourceKey | null;
  setUp: boolean;
  headline: string;
  value: number | null;
  previous: number | null;
  previousOn: string | null;
  /** The definition the figure follows: now's live, the snapshot's As of a date */
  definitionVersion: string;
  /** The definition the figure it is compared with followed (addition 0008zu); none without one */
  previousDefinitionVersion: string | null;
  /** As of a date, the stored headline's split (Total subscriptions per device-holding status); none live and elsewhere */
  split: FlashSplitItem[] | null;
}

/** The landing (cma.flash_page) */
export interface FlashPageView {
  mode: "live" | "snapshot";
  /** The instant read (now) or the snapshot's business date */
  asOf: string;
  market: string | null;
  from: string | null;
  to: string | null;
  snapshotMissing: boolean;
  nearestBefore: string | null;
  nearestAfter: string | null;
  sources: FlashSourcesView;
  overviews: FlashCardView[];
  markets: { code: string; name: string }[];
  watch: FlashWatchItem[];
  firstSnapshotDate: string | null;
  lastSnapshotDate: string | null;
  /** The tenant's business date today and its time zone: As of is a date before it, whatever the reader's zone */
  today: string;
  timeZone: string;
  /** The statuses the cards' figures count and the tenant's meanings of them, for the hints (addition 0008zt) */
  statusSettings: FlashStatusSettings;
}

/** A grouping set's row: its dims ({} for the totals) and measures (a number, or an amount as currency codes to sums) */
export interface FlashDocRowView {
  dims: Record<string, string>;
  measures: Record<string, number | Record<string, number> | null>;
}

/** An overview's document (cma.flash_overview) */
export interface FlashDocumentView {
  overview: string;
  kind: "stock" | "flow";
  mode: "live" | "snapshot";
  /** The instant read (now) or the snapshot's business date */
  asOf: string;
  /** The snapshot's business date, null for now */
  asOfDate: string | null;
  market: string | null;
  from: string | null;
  to: string | null;
  setUp: boolean;
  source: FlashSourceKey | null;
  sources: FlashSourcesView;
  dims: string[];
  sets: string[][];
  measures: string[];
  countMeasures: string[];
  headline: string;
  sorts: string[];
  totals: Record<string, number | Record<string, number> | null> | null;
  rows: FlashDocRowView[];
  labels: Record<string, Record<string, string>>;
  /**
   * When the stored result the figures come from was computed (Refreshed at): data quality's stored result (addition
   * 0008zr), or now's current take of an overview of flash.current_overviews (addition 0009e: Installed base by default);
   * null when the figures were computed by the read (now live, or as of a date)
   */
  refreshedAt?: Instant | null;
  settings: {
    fileMaxRows: number;
    negativeMaxRating: number | null;
    requiredDeviceRefs: string[];
    requiredContactRefs: string[];
    activeSubscriptionStatuses: string[];
    endedSubscriptionStatuses: string[];
    /** The bands the figures follow (addition 0008zt): now's, or the snapshot's own; null for a snapshot taken before them */
    deviceBands: number[] | null;
    subscriptionAgeMonths: number[] | null;
    customerSegments: string[] | null;
  };
  /** The statuses the figures count and the tenant's meanings of them, for the hints (addition 0008zt) */
  statusSettings: FlashStatusSettings;
  definitionVersion: string;
  firstSnapshotDate: string | null;
  /** The tenant's business date today and its time zone */
  today: string;
  timeZone: string;
  /** A flow read from snapshots: the dates covered and those without a snapshot */
  days: { covered: number; missing: string[] } | null;
  /** Churn: the active subscriptions at the period's end, null when unknown */
  activeAtEnd: number | null;
  /** Data quality: each check's findings per snapshot date (30 dates) */
  history: { date: string; check: string; findings: number }[];
  /**
   * The keys the headline's split shows first, in the database's order (cma.flash_split_order_of, addition 0008zy): the
   * device-holding statuses, the order kinds, the register's models; null for an overview without a split, or a
   * database before 0008zy
   */
  splitOrder: string[] | null;
}

/** The records behind a figure (cma.flash_rows), live or a past month end's frozen list */
export interface FlashRowsView {
  overview: string;
  mode: "live" | "snapshot";
  asOf: string;
  from: string | null;
  to: string | null;
  sort: string | null;
  descending: boolean;
  limit: number;
  offset: number;
  filters: Record<string, string>;
  total: number;
  /** Whether the overview's source is set up: an empty list of a source not set up is no zero */
  setUp: boolean;
  /** The tenant's time zone: a file's instants and its name follow it */
  timeZone: string;
  /**
   * Each record as the API answers it: ids, statuses, codes, amounts with their currency, links; a live list of open
   * deals or open tickets with each pipeline's (queue's) and stage's label beside its id (<dim>_label, lib/flash withLabels)
   */
  rows: Record<string, unknown>[];
}

/**
 * One card of the Flash landing as its overview's stored current take answers it (cma.flash_cards_now, addition 0009p).
 * stored false: no readable take (a flow, data quality, an overview that keeps none, or a take too old or of an earlier
 * definition): the page reads that card live, when setUp says its source is set up. refreshedAt is the take's instant
 * (the card's Refreshed at)
 */
export interface FlashStoredCard {
  overview: string;
  stored: boolean;
  setUp: boolean;
  value: number | null;
  split: FlashSplitItem[] | null;
  definitionVersion: string | null;
  refreshedAt: string | null;
}
/**
 * The landing's cards as one transaction reads them (addition 0009p): the stored cards first, then each card that has no
 * stored figure, one statement after the other, each answer handed over as it comes
 */
export interface FlashCardReads {
  /** Every overview's card in the landing's order, stored or not: the transaction's first statement */
  stored: Promise<FlashStoredCard[]>;
  /** A card's live headline, there when its statement returns; null for a card that is stored or whose source is not set up */
  live(overview: string): Promise<FlashHeadlineView | null>;
  /** The transaction is over, whatever its outcome: never rejects (the request's database cost is whole from here on) */
  done: Promise<void>;
}
/** One overview's live headline (cma.flash_headline), as a landing card reads it */
export interface FlashHeadlineView {
  overview: string;
  headline: string;
  market: string | null;
  asOf: string;
  from: string | null;
  to: string | null;
  setUp: boolean;
  value: number | null;
  /** The headline's split (Total subscriptions per device-holding status, addition 0008zu); none for another overview */
  split: FlashSplitItem[] | null;
  /** The definition the figure follows */
  definitionVersion: string | null;
}

/** The snapshot dates of a period (cma.flash_snapshots) */
export interface FlashSnapshotsView {
  from: string;
  to: string;
  /** Every run of the period: succeeded, failed (its error code), or missed (a date never taken; no figures) */
  dates: { date: string; status: "succeeded" | "failed" | "missed"; missedBefore: number; finishedAt: string; error: string | null }[];
  firstSnapshotDate: string | null;
  lastSnapshotDate: string | null;
  watch: FlashWatchItem[];
}

/** A data-quality check's findings (cma.data_quality_rows) */
export interface DataQualityRowsView {
  check: string;
  description: string | null;
  market: string | null;
  limit: number;
  offset: number;
  total: number;
  rows: Record<string, unknown>[];
  /** When the stored result the rows come from was computed (addition 0008zr; Refreshed at) */
  computedAt?: Instant | null;
}

/** A Flash file read, as the audit log records it (never a row of the file) */
export interface FlashFileRead {
  overview: string;
  part: "rows" | "breakdown";
  filters: Record<string, string>;
  market: string | null;
  asOf: string | null;
  from: string | null;
  to: string | null;
  rows: number;
}

/** The query of a Flash list (lib/api/flash, flashRowsParams) */
export interface FlashRowsRequest {
  overview: string;
  market: string | null;
  asOf: string | null;
  from: string | null;
  to: string | null;
  filters: Record<string, string>;
  sort: string | null;
  descending: boolean;
  limit: number;
  offset: number;
}

export interface CmaData {
  /**
   * The app_user check: who may work, with which role, tenant and employer,
   * matched on the identity provider's stable id. null means "no access yet".
   */
  findPrincipal(identity: Identity): Promise<Principal | null>;
  /**
   * Clock in (increment e, 7 October 2026): an action, never a visit. Returns today's workday,
   * opening it if none exists. An ended day the person may clock in again on (canClockInAgain,
   * addition 0008zp) gets a new session and comes back open; every other existing day is returned
   * unchanged, open or ended (outside that rule an ended day stays ended and resuming is a
   * correction). The database creates a day only for someone whose time is kept (workday.own):
   * CMA06 otherwise.
   */
  startWorkday(me: Principal, now: Instant): Promise<Workday>;
  /** Reading never clocks in: null when there is no day on that date */
  getWorkday(me: Principal, date: DateKey): Promise<Workday | null>;
  endWorkday(me: Principal, now: Instant): Promise<Workday>;
  /** The tenant's active work statuses, in the tenant's order */
  listStatuses(me: Principal): Promise<WorkStatus[]>;
  /** My day's choices (addition 0009zo): the active statuses and the active hours markets, in one statement */
  listMyDayChoices(me: Principal): Promise<MyDayChoices>;
  /**
   * Sets the caller's status, hours market or both on today's workday (cma.set_status, addition 0009zo). No day today
   * is CMA02, an unknown or inactive key is CMA02, an ended day is CMA03 (changing an ended day is a correction); a
   * market of another tenant is CMA02, one that is no active hours market CMA04. Without a key the status in force is
   * booked again under the new market (D3); without a market the market in force is kept.
   */
  setStatus(me: Principal, change: StatusChange, now: Instant): Promise<Workday>;
  /**
   * My day's plan against actual for a date (cma.my_day, addition 0010a) with the day itself, in one transaction: null
   * workday before Clock in. workday.own (CMA06)
   */
  getMyDay(me: Principal, date: DateKey): Promise<{ workday: Workday | null; plan: MyDayPlan; statusChoices: MyDayChoices | null }>;
  /** My hours for the ISO week starting on weekStart (cma.my_hours, addition 0010a, read only). workday.own (CMA06) */
  getMyHoursWeek(me: Principal, weekStart: DateKey): Promise<MyHoursWeek>;
  getHours(me: Principal, range: HoursRange): Promise<HoursSummary>;
  /** Hours per person per day; all people of the tenant, or one. Needs workday.team (CMA06) */
  getTeamHours(me: Principal, range: HoursRange, userId: string | null): Promise<TeamHours>;
  /** The people whose time is kept: active, holding workday.own. Needs workday.team (CMA06) */
  listTeamPeople(me: Principal): Promise<TeamPerson[]>;
  /** One person's day with every event, for the day editor. Needs workday.team (CMA06) */
  getTeamDay(me: Principal, userId: string, date: DateKey): Promise<TeamDayDetail>;
  /**
   * Corrects one person's day in one transaction (cma.correct_workday); on a date without a day
   * this is Add day. The caller is the approver. Own day CMA06 without workday.correct_own (addition 0010e), unknown person or status CMA02,
   * invalid edit CMA04. Answers the day as it now stands.
   */
  correctWorkday(me: Principal, userId: string, date: DateKey, correction: Correction): Promise<TeamDayDetail>;
  /**
   * Remove day (cma.remove_workday, addition 0009g): voids every effective event of one person's day in one
   * correction with the reason; the caller is the approver. Without workday.team, or on one's own day without
   * workday.correct_own (addition 0010e), CMA06; no
   * day CMA02, a reason outside 3 to 500 characters CMA04; a day already removed or still open CMA04 with the
   * message of REMOVE_REFUSAL (lib/corrections). Answers the day as it now stands: day null, every event kept.
   */
  removeWorkday(me: Principal, userId: string, date: DateKey, reason: string): Promise<TeamDayDetail>;
  /** The tenant's effective settings (cma.tenant_settings); any user of the tenant */
  listSettings(me: Principal): Promise<TenantSetting[]>;
  /** Hours per person per day for a file, with the settings. Needs workday.export (CMA06) */
  exportHours(me: Principal, range: HoursRange, userId: string | null): Promise<Export<ExportHoursRow>>;
  /** Status stretches per person per day for a file, with the settings. Needs workday.export (CMA06) */
  exportStatusChanges(me: Principal, range: HoursRange, userId: string | null): Promise<Export<StatusChangeRow>>;
  /** Seconds per person per day per status, for the Dashboard. Needs performance.team (CMA06) */
  getTeamStatusTime(me: Principal, range: HoursRange, userId: string | null): Promise<TeamStatusTime>;
  /**
   * Reports → Dashboard's reads (12 November 2026), on two connections side by side: one transaction reads the time per
   * status of everyone (getTeamStatusTime) and hands it over, then the Intake row's counts (getIntake and getCallbacksKept;
   * since addition 0009zp the deals and tickets come from the intake, no longer from getCrmRecordsPerDay); the other reads the speed to lead's rows (getSpeedToLeadRows without each record's
   * link, which the tile never shows: recordUrl is null), the dearest read, after asking the database for performance.team
   * (cma.speed_to_lead_rows alone takes reports.view too). Each promise settles on its own; a transaction that fails
   * leaves its unanswered parts failed. Needs performance.team (CMA06); at most 92 days (CMA04). Not async: the reads
   * start at once
   */
  getDashboardReads(me: Principal, range: HoursRange): DashboardReads;
  /** The app links the caller may see, in the tenant's order (cma.app_links); any person of the tenant */
  listAppLinks(me: Principal): Promise<AppLink[]>;
  /** Everyone whose time is kept, with today's day and status, for the Live board. Needs monitoring.live (CMA06) */
  getTeamNow(me: Principal): Promise<TeamNow>;
  /** Current team memberships of everyone, for the Live board's team filter. Needs a watching or managing permission (CMA06) */
  listTeamMembersNow(me: Principal): Promise<TeamMembership[]>;

  // ---- Team screen (migration 0004): the database decides who is listed and editable (CMA06)
  /** People with role, employer, teams and skills. Needs users.manage_agents or users.manage_all */
  listDirectory(me: Principal): Promise<DirectoryPerson[]>;
  /** People's page read (addition 0009zo): the directory and the tenant's hours markets in one transaction */
  getPeopleDirectory(me: Principal): Promise<PeopleDirectory>;
  /**
   * Sets or clears a person's Default market (cma.set_person_default_hours_market, addition 0009zo): as the other
   * People writes, the caller manages the person (CMA06); a market of another tenant CMA02, one that is no active
   * hours market CMA04
   */
  setPersonDefaultHoursMarket(me: Principal, userId: string, hoursMarket: string | null): Promise<void>;
  /** The tenant's ladder with whether the caller may assign each role. Needs users.manage_agents or users.manage_all */
  listRoles(me: Principal): Promise<RoleInfo[]>;
  /** The tenant's current teams; any person of the tenant */
  listTeams(me: Principal): Promise<TeamInfo[]>;
  /** The tenant's active employers; any person of the tenant */
  listOrganisations(me: Principal): Promise<OrganisationInfo[]>;
  /** The tenant's skill catalog with the level scale per dimension; any person of the tenant */
  listSkills(me: Principal): Promise<SkillInfo[]>;
  /**
   * Adds a person with a login id and one role (cma.add_person). Rerun-safe for the same person
   * and id; a different id for an existing person, an id of another person or an inactive person
   * is CMA03; a managing role without users.manage_all is CMA06. Answers the person's id.
   */
  addPerson(me: Principal, input: AddPersonInput): Promise<string>;
  /** One role per person; own role or a managing role without users.manage_all is CMA06 */
  setPersonRole(me: Principal, userId: string, roleKey: string): Promise<void>;
  /** Deactivate or reactivate; oneself is CMA06 */
  setPersonActive(me: Principal, userId: string, active: boolean): Promise<void>;
  /** The full list of a person's teams; what is not in it ends. Unknown team CMA02 */
  setPersonTeams(me: Principal, userId: string, teamKeys: string[]): Promise<void>;
  /** The full list of a person's skills with levels; needs skills.manage too. Bad level CMA04 */
  setPersonSkills(me: Principal, userId: string, skills: SkillInput[]): Promise<void>;

  // ---- Invitations (addition 0008l): users.manage_agents or users.manage_all, the role ceiling of Add a person
  /** The invitations the caller may see, with their state; never a token */
  listInvitations(me: Principal): Promise<Invitation[]>;
  /**
   * A new invitation (cma.create_invitation): the token once. A role above the caller's ceiling or the
   * system role CMA06; an unknown employer, role, team or skill CMA02; a person or a pending invitation with
   * the address CMA03; an address outside the domain setting or a bad level CMA04
   */
  createInvitation(me: Principal, input: CreateInvitationInput): Promise<InvitationLink>;
  /** A new link for an open or expired invitation; the old one stops working. Accepted or revoked CMA03 */
  renewInvitation(me: Principal, invitationId: string): Promise<InvitationLink>;
  /** Revokes an open or expired invitation; a revoked one stays revoked. Accepted CMA03 */
  revokeInvitation(me: Principal, invitationId: string): Promise<void>;
  /** For the signed-in identity, before it is a person: what the link shows. Changes nothing */
  previewInvitation(identity: Identity, token: string): Promise<InvitationPreview>;
  /** For the signed-in identity: accepts the invitation in its tenant (cma.accept_invitation) */
  acceptInvitation(identity: Identity, token: string): Promise<InvitationAcceptResult>;

  // ---- Configuration (migration 0005a): the database checks tenant.configure on every call (CMA06)
  /** Every status with its flags, the default, active or retired, and its usage */
  listConfigStatuses(me: Principal): Promise<ConfigStatus[]>;
  /** Adds or changes a status; reactivates a retired key. Frozen flags CMA03, a bad key CMA04 */
  upsertConfigStatus(me: Principal, input: ConfigStatusInput): Promise<void>;
  /** The default must be an active working status (CMA03); unknown CMA02 */
  setDefaultStatus(me: Principal, key: string): Promise<void>;
  /** Retires a status: not the default, not the last working one (CMA03); unknown CMA02 */
  retireStatus(me: Principal, key: string): Promise<void>;
  /** Every app link, active or retired */
  listConfigAppLinks(me: Principal): Promise<ConfigAppLink[]>;
  /** Adds or changes a link; reactivates a retired key. Not https CMA04, unknown permission CMA02 */
  upsertAppLink(me: Principal, input: ConfigAppLinkInput): Promise<void>;
  retireAppLink(me: Principal, key: string): Promise<void>;
  /** The permission catalog, for the link's permission choice */
  listPermissions(me: Principal): Promise<PermissionInfo[]>;
  /** Adds or changes an absence type; reactivates a retired key */
  upsertAbsenceType(me: Principal, input: AbsenceTypeInput): Promise<void>;
  retireAbsenceType(me: Principal, key: string): Promise<void>;
  /** Every coverage target across teams */
  listCoverageTargets(me: Principal): Promise<CoverageTargetRow[]>;
  /** Sets a target; 0 or null clears it. Needs roster.manage as well (the function of 0005) */
  setCoverageTarget(me: Principal, teamKey: string, skillKey: string, weekday: number, minCount: number | null): Promise<void>;
  /** Adds or changes a team; a dissolved key is revived */
  upsertTeam(me: Principal, input: TeamInput): Promise<void>;
  /** Ends a team and its memberships; unknown CMA02 */
  dissolveTeam(me: Principal, key: string): Promise<void>;
  /** Adds or changes a skill; active true reactivates, false retires */
  upsertSkill(me: Principal, input: SkillInputRow, active: boolean): Promise<void>;
  /** Replaces a dimension's level scale; an empty list makes it binary. Levels in use CMA03 */
  setSkillLevels(me: Principal, dimension: SkillDimension, levels: SkillLevel[]): Promise<void>;
  /** Writes one tenant setting; null resets it to the catalog default. Unknown key CMA02, bad value CMA04 */
  setTenantSetting(me: Principal, key: string, value: string | null): Promise<TenantSetting>;

  // ---- Roster (migration 0005): the database checks roster.manage, roster.view or monitoring.live (CMA06)
  /** The planner's week: header, people on the grid, current entries, coverage. Needs roster.manage */
  getRosterWeek(me: Principal, weekStart: DateKey, teamKey: string | null): Promise<RosterWeek>;
  /** The weeks of a team's (or the tenant's) roster between two dates, for browsing. Needs roster.manage */
  listRosterWeeks(me: Principal, teamKey: string | null, range: HoursRange): Promise<RosterWeekSummary[]>;
  /** The tenant's absence types, active ones; any person of the tenant */
  listAbsenceTypes(me: Principal): Promise<AbsenceType[]>;
  /**
   * Sets one cell (cma.roster_set_entry): a new version of the entry, the old one ended; clear ends
   * it. Past dates, a date outside the week, a person not on the grid, bad times are CMA04; another
   * roster's entry on that date CMA03; an unknown absence CMA02. Answers the current entry, null after a clear.
   */
  setRosterEntry(me: Principal, weekStart: DateKey, teamKey: string | null, userId: string, date: DateKey, cell: RosterCellInput, publishOthers?: boolean): Promise<RosterCellResult>;
  /**
   * Replaces a person-date's blocks (cma.roster_set_assignments, addition 0009zx): overlap, off the grid, outside the
   * shift, a market that is no hours market, the past CMA04; an unknown type or market CMA02. Today in a published week
   * publishes at once, or answers confirm with the count of other changes unless publishOthers (D8)
   */
  setRosterAssignments(me: Principal, weekStart: DateKey, teamKey: string | null, userId: string, date: DateKey, blocks: AssignmentBlockInput[], publishOthers: boolean): Promise<RosterAssignmentsResult>;
  /** D12 per slot of the planner zone's day (cma.roster_slot_coverage). Needs roster.manage */
  getRosterSlotCoverage(me: Principal, date: DateKey, teamKey: string | null): Promise<RosterSlotCoverageRow[]>;
  /** D12 per person, date, type and market of the week (cma.roster_planned_hours). Needs roster.manage */
  getRosterPlannedHours(me: Principal, weekStart: DateKey, teamKey: string | null): Promise<RosterPlannedRow[]>;
  /** The tenant's current Standard week of the people on the roster (D9). Needs roster.manage */
  getStandardWeek(me: Principal): Promise<StandardWeekDay[]>;
  /** Save as standard week (D9): the week replaces the Standard week of the people on its grid; answers the report */
  saveStandardWeek(me: Principal, weekStart: DateKey, teamKey: string | null): Promise<RosterReportRow[]>;
  /** Apply standard week (D9): fills the week's empty person-dates only; answers the report */
  applyStandardWeek(me: Principal, weekStart: DateKey, teamKey: string | null): Promise<RosterReportRow[]>;
  /**
   * Configuration → Roster's reads in one transaction (addition 0009zx): the assignment types, the active work statuses a
   * type may book, and the tenant's settings; catalogs any person of the tenant reads (the writes check tenant.configure)
   */
  getRosterConfiguration(me: Principal): Promise<{ types: AssignmentType[]; statuses: WorkStatus[]; settings: TenantSetting[] }>;
  /** The assignment type catalog, active and retired; any person of the tenant */
  listAssignmentTypes(me: Principal): Promise<AssignmentType[]>;
  /** Adds or changes an assignment type by its code (tenant.configure) */
  upsertAssignmentType(me: Principal, input: AssignmentTypeInput): Promise<void>;
  /** Whether an absence type carries over (D10; tenant.configure) */
  setAbsenceCarriesOver(me: Principal, key: string, carriesOver: boolean): Promise<void>;
  /** Publishes the week as it stands: version + 1. Answers the header */
  /** Publish (E5): refused while a shift dated today or later holds no block, naming the people and dates */
  publishRoster(me: Principal, weekStart: DateKey, teamKey: string | null): Promise<RosterPublishResult>;
  /** Copies the current cells of one week into another of the same scope with their blocks (D10); answers the report */
  copyRosterWeek(me: Principal, fromWeekStart: DateKey, toWeekStart: DateKey, teamKey: string | null): Promise<RosterReportRow[]>;
  /** The caller's own schedule, published entries only, one row per date; at most 92 days. Needs roster.view */
  getMyRoster(me: Principal, range: HoursRange): Promise<MyRosterDay[]>;
  /** Today's published entry per person whose time is kept, for the Live board. Needs monitoring.live */
  getRosterToday(me: Principal): Promise<TodayShift[]>;
  /** The caller's own details, role, teams and skills for My account; no permission beyond being an active person */
  getMyProfile(me: Principal): Promise<MyProfile>;

  // ---- Messaging (migration 0008): the caller's own deliveries; sending needs messages.send (CMA06)
  /**
   * The caller's own messages, newest first, expired ones left out; `since` lists only messages created
   * after that instant. The first return of a message sets its delivered time. Any active person.
   */
  listMyMessages(me: Principal, since: Instant | null, limit: number): Promise<MyMessages>;
  /**
   * Marks the caller's own deliveries read; other people's ids and rows already read are left alone. Answers how many
   * changed and the caller's unread count after the write, from the same transaction (night N07, D3)
   */
  markMessagesRead(me: Principal, ids: string[]): Promise<MessagesWritten>;
  /**
   * Acknowledges one of the caller's own messages (reads it too); a message not delivered to the caller is CMA02. Answers
   * the caller's unread count after it, from the same transaction (N07, D3)
   */
  acknowledgeMessage(me: Principal, id: string): Promise<MessagesWritten>;
  /** A manager's message to a target resolved now (cma.send_message). Nobody reached CMA04, an unknown team, skill or person CMA02 */
  sendMessage(me: Principal, input: SendMessageInput): Promise<SentMessage>;
  /** Per message of a business-date range of at most 92 days: recipients, delivered, read, acknowledged. Needs messages.send or performance.team */
  getMessageStats(me: Principal, range: HoursRange): Promise<MessageStat[]>;
  /**
   * Withdraws a message for everyone (cma.withdraw_message, 0008z; messages.withdraw), manual or alert: recipients no longer
   * see it. Answers when it was withdrawn; a second withdrawal changes nothing. CMA02 for a message the tenant does not have
   */
  withdrawMessage(me: Principal, id: string): Promise<{ withdrawnAt: Instant }>;

  // ---- Sources, markets, alert rules (addition 0008e): the database checks tenant.configure on every call (CMA06)
  /** Every connection of the tenant with its kind, settings and catalog sizes */
  listSources(me: Principal): Promise<SourceConnection[]>;
  /** One connection with its catalogs; unknown or another tenant's CMA02 */
  getSource(me: Principal, id: string): Promise<SourceDetail>;
  /** Name (upsert_connection with the stored secret names), status and kind; a kind against the connection's rows CMA03 */
  setSourceConnection(me: Principal, id: string, input: SourceConnectionInput): Promise<void>;
  /** Replaces the non-secret settings (set_connection_settings); a secret-looking key CMA04 */
  setSourceSettings(me: Principal, id: string, settings: SourceSettings): Promise<void>;
  /** Counted (set_connection_pipeline, routed and work type kept), lead (set_pipeline_lead) and, when given, order (set_pipeline_order, 0008u) of one pipeline */
  setSourcePipeline(me: Principal, id: string, input: SourcePipelineInput): Promise<void>;
  /** A deal stage's outcome, a person's choice kept over every later read (set_stage_outcome, 0008u); an unknown stage CMA02 */
  setSourceStageOutcome(me: Principal, id: string, input: SourceStageOutcomeInput): Promise<void>;
  /** Whether the adapter reads a deal stage's times (set_stage_read_times, 0008za); an unknown stage CMA02 */
  setSourceStageReadTimes(me: Principal, id: string, input: SourceStageReadTimesInput): Promise<void>;
  /** The property a record type's reason comes from (set_connection_field, 0008zb); its data type is read by the next sweep */
  setSourceReasonField(me: Principal, id: string, input: SourceReasonFieldInput): Promise<void>;
  /** A reason option's data-quality flag, kept by every refresh (set_reason_data_quality, 0008zb); an option not read CMA02 */
  setSourceReasonDataQuality(me: Principal, id: string, input: SourceReasonFlagInput): Promise<void>;
  /** The tenant's record kinds with their rules (cma.record_kinds, 0008zb) */
  getRecordKinds(me: Principal): Promise<RecordKindConfig[]>;
  /** Adds a kind or changes its label and order (set_record_kind), then on or off when given (set_record_kind_status), in one transaction; a malformed key CMA04, a changed record type CMA03 */
  setRecordKind(me: Principal, input: RecordKindInput): Promise<void>;
  /** A connection's rule for a kind (set_record_kind_rule); an unknown kind or pipeline CMA02, neither value CMA04 */
  setRecordKindRule(me: Principal, id: string, input: RecordKindRuleInput): Promise<void>;
  /**
   * Several forms in one transaction (set_form, kept fields kept; then set_form_reporting when polled or the
   * category is given, addition 0008p); an unknown market or category CMA02 writes nothing, a counted form
   * not polled CMA03
   */
  setSourceForms(me: Principal, id: string, changes: SourceFormChange[]): Promise<void>;
  /** The tenant's form categories with how many forms carry each (addition 0008p) */
  getFormCategories(me: Principal): Promise<FormCategory[]>;
  /** Adds or renames a form category and switches it on or off (set_form_category, set_form_category_status); a malformed code CMA04 */
  setFormCategory(me: Principal, input: FormCategoryInput): Promise<void>;
  /** Several call outcomes in one transaction (set_call_outcome) */
  setSourceCallOutcomes(me: Principal, id: string, changes: SourceOutcomeChange[]): Promise<void>;
  setSourceLine(me: Principal, id: string, input: SourceLineInput): Promise<void>;
  /** The stored calls of a line, which switching it off removes, and the first one's start (tenant.configure; backlog CMA-020) */
  getSourceLineStoredCalls(me: Principal, id: string, lineRef: string): Promise<LineStoredCalls>;
  setSourceTag(me: Principal, id: string, input: SourceTagInput): Promise<void>;
  /** A tag's meaning (set_telephony_tag_meaning, 0008zc; tenant.configure); a key outside the set CMA04 */
  setSourceTagMeaning(me: Principal, id: string, input: SourceTagMeaningInput): Promise<void>;
  /** One missed-call reason of a telephony connection (set_telephony_missed_reason, 0008i); another kind of connection CMA04 */
  setSourceMissedReason(me: Principal, id: string, input: SourceMissedReasonInput): Promise<void>;
  /** The connection's store (upsert_commerce_store); a handle another store holds CMA03 */
  setSourceStore(me: Principal, id: string, store: SourceStore): Promise<void>;
  /** A ticket pipeline's own response time (set_pipeline_sla, 0008o); an unknown pipeline CMA02, out of bounds CMA04 */
  setSourcePipelineSla(me: Principal, id: string, input: SourcePipelineSlaInput): Promise<void>;
  /** One task status of a CRM connection (set_task_status, 0008n); another kind of connection CMA04 */
  setSourceTaskStatus(me: Principal, id: string, input: SourceTaskStatusInput): Promise<void>;
  /** One task type of a CRM connection (set_task_type, 0008n) */
  setSourceTaskType(me: Principal, id: string, input: SourceTaskTypeInput): Promise<void>;
  /** One inbox of a CRM connection (set_inbox, 0008m: counted and market; its work type and channel kept) */
  setSourceInbox(me: Principal, id: string, input: SourceInboxInput): Promise<void>;
  /** A subscriptions connection's product variants with their mapping (cma.subscription_variants, addition 0009ze; tenant.configure) */
  getSubscriptionVariants(me: Principal, connectionId: string): Promise<SubscriptionVariants>;
  /** One variant's mapping (cma.set_subscription_variant_mapping, 0009ze): CMA02 an unknown connection or variant, CMA04 a refused value */
  setSubscriptionVariant(me: Principal, input: SubscriptionVariantInput): Promise<void>;
  /** One mailbox (set_inbox_account, 0008t): label, counted, market; a label with an @ CMA04 */
  setSourceMailbox(me: Principal, id: string, input: SourceMailboxInput): Promise<void>;
  /** One channel of the conversations (set_inbox_channel, 0008m: counted; its tenant channel kept) */
  setSourceInboxChannel(me: Principal, id: string, input: SourceInboxChannelInput): Promise<void>;
  /** A review channel's market and counted flag (cma.set_review_channel, addition 0008ze; tenant.configure) */
  setSourceReviewChannel(me: Principal, id: string, input: SourceReviewChannelInput): Promise<void>;
  /** Markets with their aliases, office hours and holidays */
  getMarkets(me: Principal): Promise<MarketsConfig>;
  /** Adds or changes a market (upsert_market) and its status (set_market_status) */
  upsertMarket(me: Principal, input: MarketInput, active: boolean): Promise<void>;
  /** Adds or moves an alias (set_market_alias); code null removes it (remove_market_alias) */
  setMarketAlias(me: Principal, alias: string, code: string | null): Promise<void>;
  /** Replaces weekdays' office hours of a market or "*" in one transaction (set_business_hours per day); "" closes a day */
  setOfficeHours(me: Principal, market: string, days: { weekday: number; hours: string }[]): Promise<void>;
  /** Adds or renames a holiday (set_business_holiday); name null removes it */
  setHoliday(me: Principal, market: string, day: DateKey, name: string | null): Promise<void>;
  /** The alert rules with the pipelines a rule can name */
  getAlertRules(me: Principal): Promise<AlertRulesConfig>;
  /** Adds or changes a rule by name (upsert_message_rule or upsert_assignment_rule); a name of a rule with the other trigger CMA03 */
  upsertAlertRule(me: Principal, input: AlertRuleInput): Promise<string>;
  setAlertRuleEnabled(me: Principal, id: string, enabled: boolean): Promise<void>;

  // ---- Linked accounts on People (addition 0008e): users.manage_agents or users.manage_all, the directory's scope
  /** The ids a person can hold and the ids held by the people the caller may see */
  getLinkedAccounts(me: Principal): Promise<LinkedAccounts>;
  /**
   * Links (set_user_external_id) or, with null, unlinks (remove_user_external_id) one id of a person the
   * caller may edit on People (not oneself); an id another person holds CMA03
   */
  setLinkedAccount(me: Principal, userId: string, system: string, externalId: string | null): Promise<void>;

  // ---- Intake reports (0007d, 0006): the database checks the permission on every call (CMA06); at most 92 days
  /** One row per lead deal created in the range, with its record link. Needs reports.view or performance.team */
  getSpeedToLeadRows(me: Principal, range: HoursRange): Promise<SpeedToLeadRow[]>;
  /**
   * The rows grouped by day, market, agent or pipeline, narrowed to one market when given (0009zq). Needs reports.view
   * or performance.team; another group CMA04
   */
  getSpeedToLeadSummary(me: Principal, range: HoursRange, group: SpeedToLeadGroup, market?: string | null): Promise<SpeedToLeadSummary>;
  /** The cockpit's figures of the period and the previous one, narrowed to one market when given (0009zu) */
  getSpeedToLeadFigures(me: Principal, range: HoursRange, market: string | null): Promise<SpeedToLeadFigures>;
  /** One view of the cockpit's deals list, limit (1 to 200) from offset, newest first (0009zu) */
  getSpeedToLeadDeals(me: Principal, range: HoursRange, market: string | null, view: SpeedToLeadView, limit: number, offset: number): Promise<SpeedToLeadDeals>;
  /**
   * Sales → Speed to lead's page in one read (0009zu): the figures, every market, the trend, the group's table and a page
   * of 50 of one view of the deals list. Needs reports.view or performance.team; a group other than day, week, market,
   * agent or pipeline CMA04
   */
  getSpeedToLeadPage(me: Principal, range: HoursRange, market: string | null, group: SpeedToLeadGroup, view: SpeedToLeadView, offset: number): Promise<SpeedToLeadPage>;
  /** Intake per business date and market with the tenant's source connections. Needs reports.view or performance.team */
  getIntake(me: Principal, range: HoursRange): Promise<Intake>;
  /** Every data-quality check with its total, in the database's order. Needs reports.view or tenant.configure */
  getDataQuality(me: Principal): Promise<DataQualityCheck[]>;
  /** The Data quality page's read (addition 0008zr): the checks with the stored result's Refreshed at. Needs reports.view or tenant.configure */
  getDataQualityReport(me: Principal): Promise<DataQualityReport>;
  /** CRM records created per business date, type, market and pipeline. Needs performance.team */
  getCrmRecordsPerDay(me: Principal, range: HoursRange): Promise<CrmRecordsDay[]>;

  // ---- Inbound service and callbacks (addition 0008i): the database checks the permission on every call (CMA06)
  /** Inbound calls per group with the total and the catalog. Needs reports.view or performance.team; at most 92 days */
  getInboundService(me: Principal, range: HoursRange, group: InboundGroup): Promise<InboundService>;
  /** Today's inbound and the missed calls not called back, for the Live board. Needs monitoring.live */
  getInboundNow(me: Principal): Promise<InboundNow>;
  /** The Live board's reads in one transaction (addition 0008zr's web): the board, its tiles, inbound and follow-up. Needs monitoring.live */
  getLiveBoard(me: Principal): Promise<LiveBoardData>;

  // ---- Calls overview and calls per agent (addition 0008j): the database checks the permission on every call (CMA06)
  /** Calls per group with the total, the previous period's total and the filter lists. Needs reports.view or performance.team; at most 92 days */
  getCallsOverview(me: Principal, range: HoursRange, group: CallsGroup, filter: CallsFilter): Promise<CallsOverview>;
  /** Conversations per group and current tag, and over the whole period. Needs reports.view or performance.team */
  getCallsTagUse(me: Principal, range: HoursRange, group: CallsGroup, filter: CallsFilter): Promise<CallsTagUse>;
  /**
   * Calls per tag (addition 0009zw). withTotals false leaves totals null (one read of the calls less) and withConnections
   * false skips the connection check (telephony null): Reports → Calls has both from its overview. Both default to true
   */
  getCallsPerTag(me: Principal, range: HoursRange, filter: CallsFilter, opts?: { withTotals?: boolean; withConnections?: boolean }): Promise<CallsPerTag>;
  /** The same figures per person, the not-linked calls as one row, and the total. Needs performance.team */
  getCallsPerAgent(me: Principal, range: HoursRange, filter: CallsFilter): Promise<CallsPerAgent>;
  /** Per person the conversations per counted tag and the untagged ones. Needs performance.team */
  getCallsPerAgentTags(me: Principal, range: HoursRange, filter: CallsFilter): Promise<CallsPerAgentTags>;

  // ---- Forms reporting (addition 0008p): the database checks the permission on every call (CMA06); at most 92 days
  /** Submissions per day or week, form and market, the period's and the previous period's per form and market, the lists. Needs reports.view or performance.team */
  getFormsReport(me: Principal, range: HoursRange, group: FormsGroup, filter: FormsFilter): Promise<FormsReport>;
  /** Submissions per form, market, kept field and value, with the previous period; narrowed by a field and a value. Needs reports.view or performance.team */
  getFormsAnswers(me: Principal, range: HoursRange, filter: FormsFilter, field: string | null, value: string | null): Promise<FormsAnswers>;
  // ---- Email reports (addition 0008t): the database checks the permission on every call (CMA06); at most 92 days
  /** Reports → Email: every section of the period in one read, waiting now and not responding. Needs reports.view or performance.team */
  getEmailReport(me: Principal, range: HoursRange, group: EmailGroup, filter: EmailFilter): Promise<EmailReport>;
  /** Email per agent: per person, the not-linked actions, the total. Needs performance.team and reports.per_person holding email */
  getEmailPerAgent(me: Principal, range: HoursRange, filter: EmailFilter): Promise<EmailPerAgent>;
  // ---- First orders (addition 0008u): the database checks the permission on every call (CMA06); at most 92 days
  /** Reports → First orders: the period per group, level and market, the previous total, the amounts per currency, the list, the history. Needs reports.view or performance.team */
  getFirstOrders(me: Principal, range: HoursRange, group: FirstOrderGroup, filter: FirstOrderFilter): Promise<FirstOrdersReport>;
  /** The first orders of the list for the CSV file, newest first, up to 500. Needs reports.view or performance.team */
  getFirstOrdersExport(me: Principal, range: HoursRange, filter: FirstOrderFilter): Promise<FirstOrderListRow[]>;
  /** Orders per person: the credited first orders per person, the not-linked row, the total. Needs performance.team and reports.per_person holding orders */
  getOrdersPerPerson(me: Principal, range: HoursRange, filter: FirstOrderFilter): Promise<OrdersPerPerson>;
  /** Reports → Attempts per deal (addition 0008y): reports.view or performance.team; one read (cma.attempts_per_deal_page) */
  getAttempts(me: Principal, range: HoursRange, group: AttemptGroup, filter: AttemptFilter): Promise<AttemptsReport>;
  /** Reports → Attempts per agent: performance.team and the tenant's reports.per_person holding attempts (CMA06 otherwise) */
  getAttemptsPerAgent(me: Principal, range: HoursRange, filter: AttemptFilter): Promise<AttemptsPerAgent>;
  /** One sales deal's attempts in time order (cma.attempts_of_deal, 0008z): reports.view or performance.team; CMA02 for a deal that is no sales deal of the tenant */
  getDealAttempts(me: Principal, dealId: string): Promise<DealAttempt[]>;
  // ---- Funnel, lost reasons and cancellations (addition 0008zb): the database checks the permission on every call (CMA06); at most 92 days
  /** Reports → Funnel, the funnel: per stage and per pipeline (cma.deal_funnel_page). Needs reports.view or performance.team */
  getFunnel(me: Principal, range: HoursRange, filter: FunnelFilter): Promise<FunnelReport>;
  /** Reports → Funnel, lost reasons (cma.lost_reasons_page). Needs reports.view or performance.team */
  getLostReasons(me: Principal, range: HoursRange, group: FunnelGroup, filter: FunnelFilter): Promise<LostReasonsReport>;
  /** Reports → Cancellations: the requests of reports.cancellation_kind (cma.cancellations_page). Needs reports.view or performance.team */
  getCancellations(me: Principal, range: HoursRange, group: FunnelGroup, market: string | null): Promise<CancellationsReport>;
  /** Reports → Reviews (cma.reviews_page, addition 0008ze; reports.view or performance.team; at most 92 days) */
  getReviews(me: Principal, range: ReviewsRange, group: ReviewGroup, market: string | null): Promise<ReviewsReport>;
  /** Customers → Courtesy (cma.courtesy_page, addition 0009a; reports.view or performance.team; at most 92 days) */
  getCourtesy(me: Principal, range: HoursRange, period: CourtesyPeriod, group: CourtesyGroup, filter: CourtesyFilter): Promise<CourtesyReport>;
  // ---- Customers → Active (addition 0009l): the database checks the permission on every call (CMA06)
  /** Above the fold from the stored take alone (cma.active_top, decision D16: the table first): the tiles as of the take, the hero series and the filters' choices; fromMonth the history's first month (null: as far back as the tenant keeps) */
  getActiveTop(me: Principal, fromMonth: DateKey | null, filter: ActiveFilter): Promise<ActiveReport>;
  /** The live present of the tiles (cma.active_now): its own transaction, after the stored answer; D2's equality with Flash is this read's */
  getActiveNow(me: Principal, filter: ActiveFilter): Promise<ActiveNow>;
  /** Below the fold, from the stored take alone (cma.active_rest): its own transaction */
  getActiveRest(me: Principal, fromMonth: DateKey | null, filter: ActiveFilter, grouping: ActiveGrouping): Promise<ActiveReport>;
  /** The customer list's page (cma.active_rows); file: every row up to the tenant's flash.file_max_rows */
  getActiveRows(me: Principal, request: ActiveRowsRequest): Promise<ActiveList>;
  /** A file read of the customer list in the audit log (cma.active_file_record): who, which filters, how many rows */
  recordActiveFile(me: Principal, filter: ActiveFilter, rows: number, band?: string | null): Promise<void>;
  // ---- Customers → Subscriptions (addition 0009zh): the database checks the permission on every call (CMA06)
  /** The page in one read from the stored takes (cma.subscriptions_page): tiles, months, rates, stores' starts, survival, mix, the list's first page */
  getSubscriptionsPage(me: Principal, query: SubscriptionsPageQuery): Promise<SubscriptionsPage>;
  /** A page of the list, or the file's rows (cma.subscription_rows) */
  getSubscriptionRows(me: Principal, query: SubscriptionsRowsQuery): Promise<SubscriptionRowsList>;
  /** A file or an API read of the list in the audit log (cma.subscription_file_record): who, which part, filters, range and measure, how many rows */
  recordSubscriptionFile(me: Principal, part: "records" | "months" | "rows", filter: SubscriptionsFilter, measure: SubscriptionsMeasure, rows: number,
    range?: { from: DateKey; to: DateKey }): Promise<void>;
  // ---- Customers → Payments (addition 0009zy): the database checks the permission on every call (CMA06)
  /** The page in one read from the stored takes (cma.payments_page): tiles, months, rates, stores' starts, the cross table, the list's first page */
  getPaymentsPage(me: Principal, query: PaymentsPageQuery): Promise<PaymentsPage>;
  /** A page of the list, or the file's rows (cma.payment_rows) */
  getPaymentRows(me: Principal, query: PaymentsRowsQuery): Promise<PaymentRowsList>;
  /** A file or an API read of the list in the audit log (cma.payment_file_record): who, which part, filters, range and state, how many rows */
  recordPaymentFile(me: Principal, part: "records" | "months" | "rows", filter: SubscriptionsFilter, state: PaymentsListState, rows: number,
    range?: { from: DateKey; to: DateKey }): Promise<void>;
  // ---- Lead cohorts (addition 0008zm): the database checks the permission on every call (CMA06); at most 92 days of creation dates
  /** Reports → Lead cohorts in one read (cma.lead_cohorts_report): reports.view or performance.team, as the funnel */
  getLeadCohorts(me: Principal, range: HoursRange, period: CohortPeriod, split: CohortSplit, filter: FunnelFilter): Promise<LeadCohortsReport>;
  // ---- Maintenance (addition 0008zi): the database checks the permission on every call (CMA06)
  /** Reports → Maintenance in one read (cma.maintenance_page): reports.view or performance.team; a horizon from the current month or later, 1 to 24 months */
  getMaintenance(me: Principal, filter: MaintenanceFilter): Promise<MaintenanceReport>;
  /** The device list of one cell (cma.maintenance_rows): bucket past_due, a month of the horizon, unknown or all; at most limit rows (1 to 5000) */
  getMaintenanceRows(me: Principal, filter: MaintenanceFilter, bucket: string, view: MaintenanceView, limit: number): Promise<MaintenanceRows>;
  // ---- Fleet management (addition 0009t): reports.view or performance.team, checked by the database on every call (CMA06)
  /** Assets → Fleet management's areas (cma.fleet_areas): setUp false while the tenant's preview setting is off */
  getFleetAreas(me: Principal, filter: FleetFilter): Promise<FleetPage>;
  /** A page of 50 of its devices (cma.fleet_rows) */
  getFleetRows(me: Principal, query: FleetRowsQuery): Promise<FleetRowsPage>;
  /** The page's one read (cma.fleet_page, addition 0009v): the areas, the tiles and the list's first page */
  getFleetPage(me: Principal, query: FleetPageQuery): Promise<FleetPageDoc>;
  // ---- Pledge lists (addition 0009j): pledges.view, checked by the database on every call (CMA06)
  /** Assets → Pledge lists in one transaction (cma.pledge_page, and cma.pledge_finding_rows for an open check, at most limit rows) */
  getPledgePage(me: Principal, check: string | null, limit: number): Promise<PledgePage>;
  /** A file's rows (cma.pledge_file): a quarter file by its valuation date (CMA02 when none), or today's version for null; at most 50,000 (CMA04) */
  getPledgeFile(me: Principal, valuationDate: DateKey | null): Promise<PledgeFile>;
  /** Reports → Funnel, deals per person: performance.team and the tenant's reports.per_person holding deals (CMA06 otherwise) */
  getDealsPerPerson(me: Principal, range: HoursRange, filter: FunnelFilter): Promise<DealsPerPerson>;
  // ---- Callbacks kept (addition 0008w): the database checks the permission on every call (CMA06); at most 92 days
  /** The period per ISO week and in total, the previous period's total, whether a callback type counts. Needs reports.view or performance.team */
  getCallbacksKept(me: Principal, range: HoursRange): Promise<CallbacksKept>;
  /** Per person by name, the owners without a person as one row, the total. Needs performance.team */
  getCallbacksPerOwner(me: Principal, range: HoursRange): Promise<CallbackOwner[]>;
  // ---- Campaign monitoring (addition 0008v): the database checks the permission on every call (CMA06)
  /** Every journey of the tenant but the archived ones, in their order. Needs reports.view or performance.team */
  getJourneys(me: Principal): Promise<Journey[]>;
  // ---- Follow-up (addition 0008o): the database checks the permission on every call (CMA06); the person's
  // name comes from app_user, the record link from the connection's template (cma.record_url). Since addition
  // 0008s every read comes from the snapshot the refresh job computes once a minute (computedAt says when)
  /**
   * Reports → Follow-up in one read: the counts, per person (performance.team), the filter choices, the three lists after the filter.
   * Needs reports.view, performance.team or monitoring.live. With callbacks, the callbacks kept of its span in the same statement
   * (getCallbacksKept, and getCallbacksPerOwner when perOwner: reports.view or performance.team, per person performance.team)
   */
  getFollowUpPage(me: Principal, filter: { market: string | null; owner: string | null; state: "attention" | null },
    callbacks: FollowUpCallbacksRequest | null): Promise<FollowUpPage & FollowUpCallbacks>;
  /** Every open lead deal not called, longest waiting first. Needs reports.view, performance.team or monitoring.live */
  getOpenLeads(me: Principal): Promise<FollowUpRowsAt<OpenLead>>;
  /** Every open ticket of a counted pipeline against its response time, the least time left first. The same permissions */
  getOpenTickets(me: Principal): Promise<FollowUpRowsAt<OpenTicket>>;
  /** Every open task, due first. The same permissions */
  getOpenTasks(me: Principal): Promise<FollowUpRowsAt<OpenTask>>;
  /** The counts. Needs monitoring.live, performance.team or workday.team */
  getFollowUpSummary(me: Principal): Promise<FollowUpSummaryAt>;
  /**
   * When the follow-up snapshot was computed (cma.follow_up_computed_at(), one scalar; any follow-up read's permission):
   * Reports → Follow-up's poll (night N07, D3)
   */
  getFollowUpComputedAt(me: Principal): Promise<Instant>;
  /** Per person, the not-linked row last. Needs performance.team */
  getFollowUpByOwner(me: Principal): Promise<FollowUpRowsAt<FollowUpOwner>>;
  /** The caller's own rows. Needs leads.accept or workday.own */
  getMyFollowUp(me: Principal): Promise<MyFollowUp>;
  /** How many of the caller's own rows each list holds (Welcome's Waiting for you). Needs leads.accept or workday.own */
  getMyFollowUpCounts(me: Principal): Promise<MyFollowUpCounts>;

  // System health (addition 0008r). Needs tenant.configure; the database checks again (CMA06)
  /** The jobs' runs per job and connection over the last 30 days (cma.system_health_runs) */
  getSystemHealthRuns(me: Principal): Promise<SystemHealthRun[]>;
  /** The outbox per connection and state (cma.outbox_status, 0007c) */
  getOutboxStatus(me: Principal): Promise<OutboxStatusRow[]>;
  /** One trivial query under the tenant context, timed, so a slow database shows at a glance */
  probeDatabase(me: Principal): Promise<DatabaseProbe>;

  // ---- Reports → Flash (addition 0008zn): every read checks reports.view or performance.team in the database (CMA06);
  // a date without a snapshot is CMA02, a form or date out of range CMA04
  /** The landing in one read of stored figures (cma.flash_page); a live card's headline is getFlashHeadline */
  getFlashPage(me: Principal, market: string | null, asOf: string | null, from: string | null, to: string | null): Promise<FlashPageView>;
  /** An overview's document (cma.flash_overview): live, or a stock as stored for asOf, or a flow over from to to */
  getFlashOverview(me: Principal, overview: string, market: string | null, asOf: string | null, from: string | null, to: string | null): Promise<FlashDocumentView>;
  /** An overview's page in one transaction: its document and, when asked, the first page of its list */
  getFlashView(me: Principal, request: FlashRowsRequest & { withRows: boolean; rowsAsOf: string | null }): Promise<{ document: FlashDocumentView; rows: FlashRowsView | null }>;
  /** The records behind a figure (cma.flash_rows), live or a past month end's frozen list */
  getFlashRows(me: Principal, request: FlashRowsRequest): Promise<FlashRowsView>;
  /** One overview's live headline (cma.flash_headline), as a landing card reads it */
  getFlashHeadline(me: Principal, overview: string, market: string | null, from: string | null, to: string | null): Promise<FlashHeadlineView>;
  /**
   * The landing's cards in one transaction (addition 0009p): cma.flash_cards_now first (every overview, stored or not),
   * then cma.flash_headline for each card without a stored figure whose source is set up: data quality, the flows over
   * from and to, then a stock overview without a readable take. One connection whatever the takes' state; a statement
   * that fails leaves that card and the ones after it without a figure. Not async: the reads start at once and each
   * promise settles on its own
   */
  getFlashCardReads(me: Principal, market: string | null, from: string, to: string): FlashCardReads;
  /** The snapshot dates of a period and the open watch findings (cma.flash_snapshots) */
  getFlashSnapshots(me: Principal, from: string | null, to: string | null): Promise<FlashSnapshotsView>;
  /** A data-quality check's findings (cma.data_quality_rows): reports.view or tenant.configure */
  getDataQualityRows(me: Principal, request: { check: string; market: string | null; limit: number; offset: number }): Promise<DataQualityRowsView>;
  /** A Flash file read in the audit log (cma.flash_file_record): who, which overview, which filters, how many rows */
  recordFlashFile(me: Principal, read: FlashFileRead): Promise<void>;
}
