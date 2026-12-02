# Definitions and naming

Part of the CMA documentation (README.md, Documentation map).

This file defines every term, data point and metric word the CMA uses, so the UI, the API, the SQL, the metric catalog and the docs say one word for one meaning. It starts with the call terms decided on 24 October 2026 and holds the legacy call terms and the review terms of 25 October 2026, the asset terms of 27 October 2026, the subscription terms of 28 October 2026 (Proposed), the cohort terms of 30 October 2026, the courtesy terms of 6 November 2026, the Active customer terms of 11 November 2026 (Proposed), the Flash terms of 1 November 2026 (Proposed), the time terms of 3 November 2026 (Workday, Session, Clocked in) with Remove day of 9 November 2026 and Self-correction of 1 December 2026, and the intake terms of 24 November 2026 (Lead pipeline, Order pipeline, Lead deal in, Lead deal closed, Other deal in, Call center work, Overall); the other domains follow term by term (Domains still to define). The metric catalog (`docs/metrics/catalog.json`) defines figures; this file defines words.

## Conventions

1. **One term, one meaning, everywhere:** UI labels, column headers, hints, API fields, SQL names, settings, catalog entries, docs. A word with a meaning here is never used for another meaning.
2. **The owning system's word and definition.** Where an external system owns a measure, the CMA uses that system's word and that system's definition. For calls the telephony system is the truth: for the same scope, period and time zone, the Workspace shows the same figure as Aircall Analytics. A difference is a bug, never a choice.
3. **Each term has these fields:**
   - **Term**: the English label, plus the Dutch label from `web/src/lib/copy.ts` where one exists.
   - **Key**: snake_case for settings and catalog keys, camelCase for API fields. Two exceptions. The JSON rows of `/api/v1/reports/flash/rows` and `/api/v1/reports/data-quality/rows` keep the database's snake_case field names, as the file headers do, so one field has one name in the API and the file (docs/decisions.md, 2 Nov 2026, "Definitions: Flash's rows answer in snake_case"). The label fields `pipeline_label`, `queue_label` and `stage_label` are added by the application, not the database, and keep their snake_case names in the API and the file (docs/decisions.md, 4 Nov 2026, "Definitions: Flash shows a stage's and a pipeline's label").
   - **Definition**: one or two sentences.
   - **Source**: the system and its fields.
   - **Counts / does not count**.
   - **Unit and display**.
   - **Time rule**: the zone and which day a record belongs to.
   - **Scope**.
   - **Equivalent in the source system**: its name and the help article.
   - **Not to use**: retired words and synonyms.
   - **Status**: Decided, Pending (naming the open question), Proposed or Retired.
   - **Decided**: the date and the docs/decisions.md row.
   - **Used by**: catalog keys and pages.
   - **As built today**: what the code does now, with any gap against the definition.
4. **No history here.** Each change is a docs/decisions.md row starting "Definitions:" plus a CHANGELOG.md line; a term shows only its current definition with its Decided pointer.
5. **Figures and words.** The metric catalog defines figures; this file defines words. A catalog entry's definition uses only terms defined here; a term lists the catalog keys that use it.
6. **Copy.** Copy follows `docs/style/Pulse4all-Style.md` (sentence case, tone of voice). A label that differs from the source system's label for the same measure is not allowed.

**Statuses.** Decided: settled, and the code follows it or the gap is listed below (Gaps against the definitions). Pending: settled in part; the field names the open question, and nothing pending is built as if settled. Proposed: a proposal, not yet a decision. Retired: never used again, see Retired words.

## Rules decided on 24 October 2026

Martin decided these on 24 October 2026; Kira and Yordi cleared them. Each is a docs/decisions.md row of that date starting "Definitions:".

- **R1 Calling comes from the telephony system only.** Attempts, connected, talk time, tags, users, lines and times come from Aircall. No HubSpot call outcome (`hs_call_disposition`), status or duration is used anywhere in the CMA. The CMA is brand-agnostic and these outcomes belong to HubSpot's own calling feature.
- **R2 Aircall is the truth for call figures**, as in convention 2. Acceptance: Friday 23 October 2026, Aircall Overview filtered on the 46 numbers (the 46-number filter), reproduced exactly (the reconciliation). Not Aircall's preset "Subscriptions": it filters on 14 users, so it drops missed calls without a user (docs/decisions.md, 25 Oct 2026, "Definitions: R2's scope").
- **R3 Scope.** The Subscriptions tenant's call figures equal Aircall's Subscriptions account without the Invest lines. The Invest lines are left out. Invest gets its own HubSpot portal and Aircall account; this supersedes the Open decision on an Invest connection on the same Aircall company.
- **R4 Per-person figures are cleared by Yordi and Kira** for the cockpit and the reports.

## Call terms

The keys below follow convention 3. Where the code uses another name today, As built today names it and Gaps against the definitions lists it; a key settles with the code change that adopts it.

The Aircall help articles named below (Aircall Help Center, en-gb) were found and read through web search results on 24 October 2026; their pages could not be opened from the build session, so each wording is checked against Aircall Analytics before a figure relies on it. The reconciliation of 23 October 2026 found the General Performance figures identical (Call, Talk time, Untagged, Day):

- Analytics: Terms, article 13399649077277 (`https://support.aircall.io/hc/en-gb/articles/13399649077277-Analytics-Terms`)
- Analytics: Metrics, article 13400715237277 (`https://support.aircall.io/hc/en-gb/articles/13400715237277-Analytics-Metrics`)
- Analytics: Outbound Dashboard, article 13862663466141 (`https://support.aircall.io/hc/en-gb/articles/13862663466141-Analytics-Outbound-Dashboard`)
- the Analytics article on the tags and missed-call reasons charts, article 10375395266205 (`https://support.aircall.io/en-gb/articles/10375395266205`)
- the article on missed-call reasons, article 10375354440221 (`https://support.aircall.io/en-gb/articles/10375354440221`)

### Call

| Field | Value |
|---|---|
| Term | Call (nl: Gesprek; `calls.calls` "Gesprekken") |
| Key | `call`, `calls`; API `calls` |
| Definition | Any inbound or outbound call on a counted line, internal calls excluded (Aircall). A transferred call is one call, attributed to its last participant. |
| Source | Aircall, the call object (`id`, `direction`, `started_at`, `user`, `number`), through the webhook and the read-back into `cma.telephony_call` (0007a) |
| Counts / does not count | Counts every inbound and outbound call on a counted line, connected or not, answered or not, archived calls included. A missed inbound call without a user counts in the totals, not per person. Does not count internal calls between users of the account, calls on a line that does not count (R3: the Invest lines) or deleted calls |
| Unit and display | A count |
| Time rule | Day |
| Scope | The tenant's telephony connection and its counted lines (R3). For Pulse4all Subscriptions the counted lines equal the 46-number filter in Aircall Analytics (the account's 57 numbers less 8 Invest and 3 inactive), not Aircall's preset "Subscriptions", which filters on 14 users and so drops missed calls without a user |
| Equivalent in the source system | Aircall Analytics' calls: any inbound or outbound call made or received, internal calls (between users of the same company) excluded (Analytics: Terms) |
| Not to use | "CRM call" or "HubSpot call" for a call fact (Retired words) |
| Status | Decided (R2; the reconciliation of 23 October 2026). Pending, untested because that day had none: the attribution of a transferred call to its last participant, and whether internal calls are excluded |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2"; evidence: "Definitions: Aircall reconciliation 23 Oct 2026 identical on every General Performance figure" |
| Used by | `calls.total`, `calls.chart`, `calls.calls_per_tag`, `calls.inbound`, `calls.outbound`, `dashboard.intake.calls`, `intake.calls_in`, `intake.calls_out`; Reports → Calls, Calls per agent, Intake, Dashboard |
| As built today | `cma.calls_of` (`152`, addition 0009b, with `100`'s rule; first in `62`): a telephony call, not deleted, with a start, on a counted line (a line not yet in the catalog counts), either direction; archived calls are not filtered out, which matches. A person's calls are their answered inbound and outbound calls (`cma.calls_per_person_of`, `62`), so a missed inbound call without a user counts in the totals and in no person's row, which matches. Internal calls are not excluded: neither the Aircall adapter (`ingest/src/adapters/aircall/map.mjs`) nor the SQL recognises one, so every call Aircall returns with direction inbound or outbound is stored and counted. A call is attributed to Aircall's `user` of the call object, not to a last participant (Gaps). A line Aircall adds arrives counted (`cma.telephony_number.is_counted` defaults to true), and no screen shows how many lines count (Gaps) |

### Attempt

| Field | Value |
|---|---|
| Term | Attempt (nl: Poging) |
| Key | `attempt`, `attempts`; API `attempts` |
| Definition | Every outbound call an agent places: each press on Call, whatever happens next. Connected or not, conversation or not, any tag. |
| Source | Aircall, the outbound call (`direction` outbound, `user`, `started_at`) |
| Counts / does not count | Counts every outbound call (Call) an agent places. Does not count inbound calls, internal calls, calls on a line that does not count, or a call logged in the CRM without an Aircall call (R1) |
| Unit and display | A count |
| Time rule | Day, by the call's start |
| Scope | As Call. Which attempts a figure counts (a deal's, a person's, a period's, a courtesy order's: Attempt since due) is the figure's rule in the metric catalog |
| Equivalent in the source system | Aircall Analytics' outbound calls: any call a user places to an external recipient, connected or not; internal calls excluded (Analytics: Terms) |
| Not to use | "CRM call" or "logged call" as an attempt (R1); "Call attempt" and, in Dutch, "belpoging" next to "poging" (proposed; both appear today, see Gaps) |
| Status | Decided |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: Attempt" |
| Used by | `attempts.*` (among them `attempts.per_deal`, `attempts.attempted_share`, `attempts.list.attempts`, `attempts.deal.n`), `attempts_per_agent.attempts`, `attempts_per_agent.avg_attempts`, `calls.outbound`, `calls.calls_per_tag`, `live.outbound.attempts`, `calls_per_agent.outbound_calls`, and the first attempt of `speed_to_lead.*`; Reports → Calls, Calls per agent; Live board (Outbound today); Sales → Attempts per deal, Attempts per agent, Speed to lead; Customers → Courtesy through `courtesy.list.attempts` and `courtesy.unreachable` (Attempt since due) |
| As built today | Attempts per deal (`cma.deal_attempts_of`, `94`): under `attempts.source` `telephony` (the default, and Pulse4all's) an outbound telephony call on a counted line, not deleted, with a start, linked to a CRM call associated with the deal or its contacts; under `crm` every outbound CRM call so associated (R1 gap). Attempts per agent counts the attempts on the deals a person owns in the CRM, by whoever placed them. Reports → Calls counts every outbound call as Outbound, which matches. Speed to lead ends at the first Attempt, through `cma.deal_attempts_of` under the same `attempts.source` (`cma.speed_to_lead_of`, `234`). First orders' evidence "attempt" is an outbound telephony call linked to a CRM call with the contact (`100`), which matches. Courtesy counts the same Aircall attempts per courtesy order from the start of its due date (`cma.courtesy_orders_of`; Attempt since due) |

### Connected

| Field | Value |
|---|---|
| Term | Connected (nl: Verbonden) |
| Key | `connected`; setting `telephony.connected_min_seconds`; API `connected` |
| Definition | Aircall's connected: an outbound call answered by the recipient or their voicemail, any duration (`answered_at` set). `telephony.connected_min_seconds` is 0, the default and Pulse4all Subscriptions' value; a tenant that sets it above 0 adds a talk-time condition. |
| Source | Aircall, `answered_at` of an outbound call |
| Counts / does not count | Counts an outbound call with `answered_at` set, also when a voicemail box or an automated responder answered, at any talk time. Does not count an outbound call that was not answered (Not connected) or an inbound call (Answered inbound call, Missed inbound call) |
| Unit and display | A count; as a share, Connected rate |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' connected outbound calls: the recipient or their voicemail system was reached (Analytics: Outbound Dashboard); "connected with a recipient or automated responder" (Analytics: Metrics). The Outbound+ dashboard's minimum talk-time filter defaults to 0 seconds |
| Not to use | connected at 10 seconds of talk (0008j); "answered" for an outbound call; "technically answered"; connected as a HubSpot call outcome (R1) |
| Status | Decided; built in addition 0008zc |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: Connected" (retires the 10-second rule of 14 October 2026, 0008j); built in addition 0008zc ("Definitions: Connected and Conversation built, step 1") |
| Used by | `calls.outbound`, `calls.outbound_connected`, `calls.outbound_connected_rate`, `live.outbound.connected`, `live.outbound.connected_rate`, `calls.outbound_talk`, `calls.outbound_talk_avg`, `calls_per_agent.connected`, `calls_per_agent.outbound_talk_avg`, `calls_per_agent.outbound_talk_total`, `api.calls_per_agent.outbound_talk_seconds_total`, `attempts.deal.connected`, `data_quality.telephony_call_unlinked`; Reports → Calls, Calls per agent, Data quality; Live board (Outbound today); Sales → Attempts per deal |
| As built today | `cma.is_connected` (`100`): outbound with `answered_at` set; with `telephony.connected_min_seconds` above 0 also that much talk time. `cma.calls_of` (built by `152`, addition 0009b, with `100`'s rule), `cma.calls_figures_of` and `cma.calls_per_person_of` read it (columns `is_connected_outbound`, `connected`, `connected_rate`), and so do `cma.deal_calls_of` (`is_connected` from the linked telephony call only, never the CRM call outcome) and one deal's attempts (`connected`). The setting defaults to 0, and `100` moves a tenant value of 10 to 0. The data-quality check `telephony_call_unlinked` skips an outbound call without `answered_at` and without a tag, its own rule (`100`). Matches the definition |

### Not connected

| Field | Value |
|---|---|
| Term | Not connected (nl: Niet verbonden) |
| Key | `not_connected`; API `notConnected` |
| Definition | An attempt that is not connected. |
| Source | Aircall, an outbound call without `answered_at` |
| Counts / does not count | Counts every attempt without `answered_at`. Does not count inbound calls |
| Unit and display | A count |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' outbound calls that did not connect (Analytics: Terms counts outbound calls "connected or not") |
| Not to use | "not reached", "no answer" or "busy" as a HubSpot call outcome (R1) |
| Status | Decided |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: Connected" |
| Used by | No catalog entry shows it on its own; it is attempts minus connected (`calls.outbound` and `calls.outbound_connected`) |
| As built today | Not shown as a figure. Under `cma.is_connected` (`100`) an outbound call without `answered_at` is not connected, which matches. The label "Not connected" ("Niet verbonden") is ready in `docs/definitions.md` for the first figure that shows it |

### Connected rate

| Field | Value |
|---|---|
| Term | Connected rate (nl: Verbindingspercentage) |
| Key | `connected_rate`; API `connectedRate` |
| Definition | Connected ÷ attempts (Aircall's "Connected rate"). |
| Source | Aircall, as Connected and Attempt |
| Counts / does not count | Numerator: connected attempts. Denominator: every attempt |
| Unit and display | A percentage, with its denominator in the detail line |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' "Connected rate" (the label as decided on 24 October 2026; the article to confirm against Aircall Analytics) |
| Not to use | "connected share", "Aandeel verbonden" (convention 6) |
| Status | Decided; built in addition 0008zc |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: Connected" |
| Used by | `calls.outbound_connected_rate`, `live.outbound.connected_rate`; Reports → Calls, Live board (Outbound today) |
| As built today | `connected_rate` of `cma.calls_figures_of` (`100`): connected ÷ all outbound calls, rounded to one decimal, null without an outbound call; labelled "Connected rate" ("Verbindingspercentage"), API `connectedRate`. Matches the definition |

### Conversation

| Field | Value |
|---|---|
| Term | Conversation (nl: Gevoerd gesprek; `calls.conversations` "Gevoerde gesprekken") |
| Key | `conversation`, `conversations`; API `conversations`; setting `calls.conversation_min_talk_seconds` (it replaces `attempts.reached_min_talk_seconds`) |
| Definition | A connected call with at least `calls.conversation_min_talk_seconds` of talk time (30 for Pulse4all Subscriptions) that carries no current tag whose meaning is "not reached" or "incorrect data". An untagged call is decided by talk time alone. It applies to both directions: an answered inbound call is a conversation under the same rule. It is logged on the deal and is the evidence for direct versus indirect orders. |
| Source | Aircall, the talk time and the current tags of a connected outbound or answered inbound call; the tag-meaning mapping of the telephony connection (CMA configuration) |
| Counts / does not count | Counts a connected outbound or an answered inbound call with at least `calls.conversation_min_talk_seconds` of talk and no current tag meaning "not reached" or "incorrect data", an untagged one included. Does not count a call under the threshold, a call carrying a tag meaning "not reached" (a voicemail box, a gatekeeper) or "incorrect data" (a wrong number, incorrect contact data), a call not connected or not answered, or a HubSpot call outcome (R1) |
| Unit and display | A count |
| Time rule | Day |
| Scope | As Call; on a deal or contact through the call link |
| Equivalent in the source system | Aircall Analytics with the minimum connected in-call time at 29 seconds and a tag filter that excludes the tags meaning not reached or incorrect data (for Pulse4all Subscriptions the "Not Reached", "Wrong Number" and "Incorrect Data" tags; Tag); untagged calls stay included (the outbound view; the inbound one to confirm against Aircall Analytics) |
| Not to use | reached (0008z); "spoken to lead"; "in contact" ("talk time in contact"); "Conversation" for an email thread (Gaps) |
| Status | Decided, for outbound and inbound calls; built in addition 0008zc, incorrect data in addition 0008zd |
| Decided | 24 October 2026 (Martin); docs/decisions.md, 24 Oct 2026, "Definitions: Conversation = connected call with ≥ 30 s talk and no tag meaning *not reached*"; incorrect data 25 October 2026 (Martin), docs/decisions.md, 25 Oct 2026, "Definitions: incorrect data as its own tag meaning". Evidence: the outbound connected calls of 1 to 23 October 2026 by talk-time band against the agents' "Not Reached" tags. The share of tagged connected calls tagged "Not Reached" per band: 0–9 s 98 %, 10–19 s 85 %, 20–29 s 72 %, 30–44 s 71 %, 45–59 s 42 %, 60–89 s 27 %, 90 s and more 4 %. Talk time alone at 30 s would count 35 % voicemails; the tag rule removes them while keeping 84 % of the real conversations. Inbound: decided the same day (Martin), under the same rule. Built in addition 0008zc ("Definitions: Connected and Conversation built, step 1") |
| Used by | `calls.conversations`, `live.outbound.conversations`, `calls.tag_bars`, `calls.tags_by_group`, `calls_per_agent.conversations`, `calls_per_agent.tag_split`, `calls_per_agent.total_row`, `attempts.conversation_share`, `attempts.outcomes.conversation_share`, `attempts.outcomes.avg_talk_conversation`, `attempts.first_conversation_per_attempt`, `attempts.list.conversations`, `attempts.list.first_conversation`, `attempts.list.talk_conversation`, `attempts.deal.conversation`, `attempts_per_agent.conversation_share`, `attempts_per_agent.talk_conversation`, `first_orders.*`, `orders_per_person.*`, `email.not_responding.*`; Reports → Calls, Calls per agent, Email; Live board (Outbound today); Sales → Attempts per deal, Attempts per agent, First orders, Orders per person; `courtesy.not_reached`, `courtesy.list.state`; Customers → Courtesy, `speed_to_lead.conversation_share` and `speed_to_lead.conversations_so_far` (Sales → Speed to lead, since addition 0009zu: the share of deals with a Conversation and the Attempts that were one) |
| As built today | One helper, `cma.is_conversation` (`100`): connected outbound (`cma.is_connected`) or answered inbound, talk time of at least `calls.conversation_min_talk_seconds` (0 to 600; 30 by default and for Pulse4all, the value `attempts.reached_min_talk_seconds` held, which `100` retires), and no current tag whose meaning is `not_reached` or `incorrect_data` (`cma.call_not_reached_of`, `102`, which reads `cma.tag_meaning_excludes_conversation`, the one place that names the meanings that exclude a call; a tag that does not count still excludes). Read by `cma.calls_of` (built by `152`, addition 0009b, with `100`'s rule; Reports → Calls and Calls per agent), `cma.crm_call_conversation_of` (in place of 0008t's `cma.crm_call_connected_of`, which `100` drops: a CRM call is a conversation only through its linked telephony call; Email's not-responding deals, `cma.email_not_responding_of`), first orders (`cma.first_orders_of`, evidence `conversation`) and Attempts per deal and per agent (`cma.deal_attempts_of`, `cma.attempt_deal`, `cma_read.attempts_per_deal`: `conversation_attempts`, `first_conversation_attempt`, `talk_seconds_conversation`). No CRM call outcome decides it (R1). Until a tag of the connection has the meaning not reached, Conversation counts on talk time alone, and Configuration → Sources, Tags says so (that notice looks at not reached only). Matches the definition. Courtesy reads it for the courtesy state: an attempt since due that is a Conversation keeps an order Attempted however many attempts it has |

### Talk time

| Field | Value |
|---|---|
| Term | Talk time (nl: Gesprekstijd) |
| Key | `talk_seconds`; API `talkSeconds` |
| Definition | Aircall's talk time for the call: from the answer to the end. An average of talk time is over the answered calls (talk time present). |
| Source | Aircall, `answered_at` and `ended_at` |
| Counts / does not count | Counts the seconds from the answer to the end; ringing and the menu never count. A call not answered or not yet ended has no talk time and is left out of an average |
| Unit and display | Seconds; the screens show a duration |
| Time rule | The call's Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' "In call time (outbound)": the time users spent talking with outbound recipients on connected calls, the outbound leg of a transfer to an external number attributed to the transferring user (Analytics: Metrics); its averages |
| Not to use | duration (Aircall's `duration` includes ringing); "talk in contact" |
| Status | Decided |
| Decided | 24 October 2026; evidence: docs/decisions.md, 24 Oct 2026, "Definitions: Aircall reconciliation 23 Oct 2026 identical on every General Performance figure" |
| Used by | `calls.avg_talk`, `calls.talk_total`, `calls.outbound_talk`, `calls.outbound_talk_avg`, `live.outbound.talk`, `live.outbound.talk_avg`, `live.inbound.talk`, `calls_per_agent.inbound_talk_avg`, `calls_per_agent.outbound_talk_avg`, `calls_per_agent.inbound_talk_total`, `calls_per_agent.outbound_talk_total`, `api.calls_per_agent.inbound_talk_seconds_total`, `api.calls_per_agent.outbound_talk_seconds_total`, `attempts.deal.talk_seconds`, `attempts.list.talk_conversation`, `attempts.outcomes.avg_talk_conversation`, `attempts_per_agent.talk_conversation`; Reports → Calls, Calls per agent; Live board (Inbound today, Outbound today); Sales → Attempts per deal, Attempts per agent |
| As built today | `cma.telephony_call.talk_seconds` is generated by the database: ended − answered in whole seconds, null while unanswered (`34`), which matches. Reports → Calls' total and average run over the answered calls with talk time, in and out (`cma.calls_figures_of`, `100`), which matches; Calls per agent averages per answered inbound and per connected outbound call; Attempts per deal and per agent add the talk time of the attempts that were a conversation. The copy no longer says talk time is shorter than the phone system's own duration on purpose (`calls.intro`, `hints.callsAvgTalk`); the catalog's `calls.avg_talk` still does (Gaps, C6) |

### Inbound call

| Field | Value |
|---|---|
| Term | Inbound call (nl: Inkomend gesprek; `calls.inbound` "Inkomend") |
| Key | `inbound_call`, `inbound`; API `inbound` |
| Definition | A call to a counted Aircall number from an external caller (Aircall). |
| Source | Aircall, `direction` inbound and `number` |
| Counts / does not count | Counts every inbound call on a counted line: answered, missed or still ringing. Does not count internal calls or outbound calls |
| Unit and display | A count |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' inbound calls, internal calls excluded (Analytics: Terms); Aircall tracks an outbound call successfully transferred to another agent as inbound (to confirm against Aircall Analytics) |
| Not to use | "Offered" (proposed; Reports → Inbound uses it today, see Gaps) |
| Status | Decided (R2) |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2" |
| Used by | `calls.inbound`, `calls.calls_per_tag`, `intake.calls_in`, `inbound.*`, `live.inbound.*`; Reports → Calls, Inbound, Intake; Live board |
| As built today | Direction inbound, not deleted, with a start, on a counted line (`cma.calls_of`; `cma.inbound_calls_of`, `60`, `76`). Internal calls are not excluded (as Call). Reports → Inbound labels them "Offered" ("Aangeboden") |

### Answered inbound call

| Field | Value |
|---|---|
| Term | Answered inbound call (nl: Aangenomen) |
| Key | `answered_inbound`; API `answeredInbound` |
| Definition | An inbound call where a user connected with the caller (Aircall). |
| Source | Aircall, `answered_at` of an inbound call |
| Counts / does not count | Counts an inbound call with `answered_at` set. Does not count a missed call or a call still ringing |
| Unit and display | A count |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' answered inbound calls (Analytics: Terms; the label to confirm against Aircall Analytics) |
| Not to use | "Answered" for an outbound call (Connected) |
| Status | Decided (R2) |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2" |
| Used by | `calls.answered_inbound`, `calls_per_agent.answered_inbound`, `inbound.answered`, `inbound.answered_within_target`, `live.inbound.answered`, `live.inbound.answered_within_target`; Reports → Calls, Calls per agent, Inbound; Live board |
| As built today | Inbound with `answered_at` set (`cma.calls_of`, `cma.inbound_calls_of`), which matches |

### Missed inbound call

| Field | Value |
|---|---|
| Term | Missed inbound call (nl: Gemist gesprek; `live.missedTitle` "Gemist, niet teruggebeld") |
| Key | `missed_inbound`; API `missedInbound` |
| Definition | An inbound call that was not answered, with Aircall's missed reason. |
| Source | Aircall, `answered_at` empty and `missed_call_reason` |
| Counts / does not count | Counts an inbound call that ended unanswered. Does not count a call still ringing or in the menu: it has no outcome yet |
| Unit and display | A count, and the count per missed reason |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' missed calls with their missed-call reasons (the article on missed-call reasons; the missed-call reasons chart in the Analytics article on the tags and missed-call reasons charts) |
| Not to use | "unanswered" (proposed; Reports → Inbound and the Live board use it today, see Gaps) |
| Status | Decided (R2) |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2" |
| Used by | `inbound.unanswered_share`, `live.inbound.unanswered_share`, `live.inbound.unanswered_count`, `live.missed.*`, `welcome.needs_attention.missed_callbacks`; Reports → Inbound; Live board; Welcome |
| As built today | `cma.inbound_calls_of` (`60`, `76`): unanswered is inbound, not answered and not waiting (not ended and at most `telephony.waiting_max_minutes` old); the reason is Aircall's `missed_call_reason` (`unknown` without one), with labels and switches in `cma.telephony_missed_reason`. Reports → Inbound says "Unanswered" ("Niet aangenomen"), the Live board's list says "Missed" ("Gemist") Since 0008zx the Live board's list reads the missed calls through `telephony_call_missed_inbound_idx` in `cma.missed_callbacks_of` and counts anonymous ones with `cma.anonymous_missed_calls_of` (`144`); the meaning is unchanged. |

### Tag

| Field | Value |
|---|---|
| Term | Tag (nl: Tag) |
| Key | `tag`, `tags`; API `tagKey`; meaning `meaning` with the keys `not_reached`, `incorrect_data`, `call_type`, `courtesy_attempt`, `courtesy_completed_positive`, `courtesy_completed_neutral`, `courtesy_completed_negative` (API `meaning`) |
| Definition | Aircall's label on a call; it describes the call (type, outcome). It never decides Attempt or Connected; a tag with the meaning "not reached" or "incorrect data" excludes a call from Conversation. Its meaning comes from a tag-meaning mapping per telephony connection, configuration only, with at least the meanings not reached, incorrect data (the contact data is wrong: a wrong number, incorrect data), call type, courtesy attempt, and courtesy completed positive, neutral and negative. A tag keeps one meaning. |
| Source | Aircall, the call's current `tags` and the tag catalog; the meanings from the tag-meaning mapping (CMA configuration) |
| Counts / does not count | Counts the call's current tags. Does not count a tag removed from the call |
| Unit and display | The tag's name from Aircall; counts per tag |
| Time rule | The call's Day |
| Scope | Per telephony connection |
| Equivalent in the source system | Aircall's tags (the tags chart in the Analytics article on the tags and missed-call reasons charts) |
| Not to use | "call outcome" or "disposition" for an Aircall tag; a HubSpot call outcome in its place (R1) |
| Status | Decided; the tag-meaning mapping built in addition 0008zc, incorrect data in addition 0008zd |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R1", "Definitions: Conversation = connected call with ≥ 30 s talk and no tag meaning *not reached*" and "Definitions: tag meanings, one per tag, configuration only"; 25 October 2026 (Martin), docs/decisions.md, 25 Oct 2026, "Definitions: incorrect data as its own tag meaning"; the courtesy tags of the Subscriptions connection, docs/decisions.md, 25 Oct 2026, "The courtesy tags of the Subscriptions Aircall connection got their meanings in prod" |
| Used by | `calls.tag_bars`, `calls.tags_by_group`, `calls.calls_per_tag`, `calls_per_agent.tag_split`, `intake.tagged_calls`, and through the meanings "not reached" and "incorrect data" every Conversation figure; through the courtesy completed meanings `courtesy.completed_calls`, `courtesy.outcomes`, `courtesy.completed`, `courtesy.completion_share`, `courtesy.cohorts`, `courtesy.per_person`; the `meaning` of every Legacy call outcome; Reports → Calls, Calls per agent, Intake; Configuration → Sources, Tags |
| As built today | `cma.telephony_tag` holds each tag's name with `is_counted`, and `cma.telephony_call_tag` the tagging history (`34`). Since `100` each tag has one `meaning` (null or one of the seven keys; `incorrect_data` since `102`), set in Configuration → Sources, Tags by `cma.set_telephony_tag_meaning` (`tenant.configure`, audited, the same gate as `is_counted`); ingest never writes it and a catalog refresh keeps it. Only `not_reached` and `incorrect_data` are read, by Conversation (`cma.tag_meaning_excludes_conversation`, `102`), and `is_counted` has no effect on them; no figure counts the calls tagged incorrect data apart yet (Gaps, D32); the three courtesy completed meanings are read by Courtesy through `cma.courtesy_outcome_of` (Completed courtesy call), `courtesy_attempt` has no effect beyond the meaning, and call type waits for its figure. The labels (Configuration → Sources, Tags, Meaning): None (Geen), Not reached (Niet bereikt), Incorrect data (Onjuiste gegevens), Call type (Gesprekstype), Courtesy attempt (Courtesy-poging), Courtesy completed, positive / neutral / negative (Courtesy afgerond, positief / neutraal / negatief; the Dutch proposed). Matches the definition |

**Pulse4all Subscriptions mapping.** The tag meanings of the Subscriptions Aircall connection, set on Configuration → Sources, Tags (configuration, never code); a tag name with `*` stands for every tag whose name starts with it. Every other tag has the meaning None until a figure needs it. The meaning of the Data Issue Escalate tags is an Open decision (docs/open-decisions.md, the courtesy definitions).

| Aircall tags | Meaning |
|---|---|
| `1.1 Sales - Not Reached` and the other "Not Reached" tags | Not reached (`not_reached`) |
| `1.4 Sales - Wrong Number*`, `1.5 Sales - Incorrect Data*` | Incorrect data (`incorrect_data`) |
| `4.1 Courtesy - Not Reached` | Not reached (`not_reached`) |
| `4.2 Courtesy - Follow Up ∞`, `4.3 Courtesy - Data Issue Escalate*` | Courtesy attempt (`courtesy_attempt`) |
| `4.4 Courtesy - Completed Positive*` | Courtesy completed, positive (`courtesy_completed_positive`) |
| `4.5 Courtesy - Completed Neutral*` | Courtesy completed, neutral (`courtesy_completed_neutral`) |
| `4.6 Courtesy - Completed Negative*` | Courtesy completed, negative (`courtesy_completed_negative`) |

### Untagged

| Field | Value |
|---|---|
| Term | Untagged (nl: Zonder tag) |
| Key | `untagged`; API `untagged` |
| Definition | A call without a current tag; a tag removed makes the call untagged (Aircall). Its share is over all calls in scope, missed inbound calls included. |
| Source | Aircall, the call's current `tags` |
| Counts / does not count | Counts a call without any current tag, missed inbound calls included. Does not count a call with any tag |
| Unit and display | A count and its share of all calls in scope; in Calls per tag its share per direction, over that column's calls (outbound, inbound or all) |
| Time rule | Day |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' untagged calls: the first bar of the tags chart; a call whose tag is removed is untagged again (the Analytics article on the tags and missed-call reasons charts) |
| Not to use | "Untagged conversations" as the measure (As built today) |
| Status | Decided; built in addition 0008zc |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2"; evidence: "Definitions: Aircall reconciliation 23 Oct 2026 identical on every General Performance figure"; built with step 1, "Definitions: Untagged and the talk-time average built with step 1" |
| Used by | `calls.untagged_share`, `calls.calls_per_tag`, `calls_per_agent.untagged`; Reports → Calls, Calls per agent |
| As built today | `untagged` of `cma.calls_figures_of` (`100`): the calls without a current tag, counted or not, missed inbound calls included; `untaggedPct` (`web/src/lib/reports.ts`) divides it by all calls in scope ("{untagged} of {calls} calls"). Calls per agent counts a person's own calls without a tag. The tag use and the tags per person have no untagged row. API `untagged`. Calls per tag shows the same count as its Untagged row, with its share over the column's calls (`cma.calls_per_tag_of`, `246`). Matches the definition |

### Calls per tag

| Field | Value |
|---|---|
| Term | Calls per tag (nl: Gesprekken per tag); the table "Calls per tag, whole period" ("Gesprekken per tag, hele periode") on Reports → Calls |
| Key | `calls.calls_per_tag`; API `callsPerTag` |
| Definition | The calls in scope per current tag, split by direction. A call with two tags counts under each; a call without a current tag counts under Untagged. Any tag, counted or not (as Untagged: a tag that does not count still makes a call tagged). |
| Source | Aircall, the call's current `tags`, the tag catalog (name, `is_counted`) and the tag-meaning mapping |
| Counts / does not count | Counts every Call in scope, missed inbound calls included. Does not count a removed tag |
| Unit and display | Per tag a count and its share of that column's calls (Outbound, Inbound, Total), shown "count · share"; rows by Total, most first; a tag that does not count is in Muted with "(does not count)"; then Untagged (nl: Zonder tag), then the Total row (Totaal), which is the calls in scope, not the sum of the rows |
| Time rule | Day |
| Scope | As Call, with the period, market and line filters; whole period only, Group by does not split it |
| Equivalent in the source system | Aircall Analytics' tags chart (all calls, the untagged calls as the first bar); to confirm against Aircall Analytics (no reconciliation of per-tag counts is recorded) |
| Not to use | "Tag use" for this table (the tag use counts conversations) |
| Status | Decided; built in addition 0009zw |
| Decided | 25 November 2026 (Martin); docs/decisions.md, 25 Nov 2026, "Definitions: Calls per tag" |
| Used by | `calls.calls_per_tag`; Reports → Calls |
| As built today | `cma.calls_per_tag_of` (`246`, one pass over `cma.calls_of`, the window and business-date filter of `cma.calls_tag_use_of` without its conversation filter) and the application's read `cma.calls_per_tag(from, to, market, line, totals)` (`reports.view` or `performance.team`; `row_kind` `tag`, `untagged` or `total`), both over `cma.calls_per_tag_rows_of`, which counts the tag rows, the Untagged row and the total from one set of calls; the total equals `cma.calls_figures_of`'s calls, inbound and outbound (`247` E4 checks it on every active tenant). The page takes the totals from the overview and streams the table after its first paint; the API's fields are `rows` (`tagKey`, `tagName`, `meaning`, `isCounted`, `outbound`, `inbound`, `calls`), `untagged` and `totals`. Day has the same gap as Reports → Calls: the date is the line's market zone, not the tenant's. The Tags card's note says the tag use counts only conversations and Calls per tag every call. Matches the definition |

### Last participant

| Field | Value |
|---|---|
| Term | Last participant (no Dutch label in `copy.ts`) |
| Key | `last_participant`; API `lastParticipant` |
| Definition | The user or line a call is attributed to: the last one involved (Aircall). |
| Source | Aircall, the call's participants; which field holds the last one is confirmed on a day with a transferred call |
| Counts / does not count | One user (or line) per call |
| Unit and display | A person on People through the linked account (`<adapter>_user`, 0008e); never a telephony user id on screen |
| Time rule | Not applicable |
| Scope | As Call |
| Equivalent in the source system | Aircall Analytics' user attribution; the outbound leg of a transfer to an external number goes to the transferring user (Analytics: Metrics) |
| Not to use | None yet |
| Status | Decided (R2); Pending for transferred calls, untested in the reconciliation of 23 October 2026 because that day had none; as built the CMA uses `call.user`, a gap to fix |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2" |
| Used by | `calls_per_agent.*`, `attempts.deal.agent_name`; Reports → Calls per agent; Sales → Attempts per deal |
| As built today | `userRef` is Aircall's `call.user.id` (`ingest/src/adapters/aircall/map.mjs`), stored as `cma.telephony_call.user_ref` and mapped to a person in `cma.calls_per_person_of` (`62`) and `cma.attempts_of_deal` (`94`). On 23 October 2026, a day without transfers, every person's total, inbound and outbound equalled Aircall's; whether `user` is the last participant of a transferred call is not verified |

### Line

| Field | Value |
|---|---|
| Term | Line (nl: Lijn) |
| Key | `line`; API `line`, `lineKey` (not `subscription_line`, `line_count` or `lines_*`: those are Subscription line) |
| Definition | The Aircall number of the call; for a routed call the last number (Aircall). |
| Source | Aircall, the call's `number` and the number catalog |
| Counts / does not count | One line per call; a line that does not count keeps its calls out (R3) |
| Unit and display | The line's name from Aircall; never its digits in a report |
| Time rule | Not applicable |
| Scope | Per telephony connection |
| Equivalent in the source system | Aircall's number (line) filter in Analytics |
| Not to use | "Line" for a line of a subscription: that is Subscription line (Subscription terms), a variant, a quantity and an amount; where both could be meant, say Line (Aircall) or Subscription line |
| Status | Decided (R2); Pending: verify the last number of a routed call |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2" |
| Used by | The line grouping and filter of `calls.*` and `inbound.*`, `live.missed.*`; Reports → Calls, Inbound; Live board; Configuration → Sources, Lines |
| As built today | `numberRef` is Aircall's `call.number.id` (`map.mjs`), stored as `number_ref`; the line key is the connection id ':' the number ref (`62`). Whether `number` is the last number of a routed call is not verified |

### Day

| Field | Value |
|---|---|
| Term | Day (nl: Dag) |
| Key | `day` (group key); SQL `business_date` |
| Definition | A call belongs to the date of its start in the tenant's time zone (Europe/Amsterdam for Pulse4all), as in Aircall's time zone filter. |
| Source | Aircall, `started_at`; the tenant's `timezone` (CMA) |
| Counts / does not count | Every call on one date; the hour and the ISO week follow the same zone |
| Unit and display | A date; Reports → Flash labels a record's business date (`business_date`, its date in the tenant's zone) Day (nl: Dag) in its lists of Churn, Orders, Payments and Reviews |
| Time rule | The tenant's time zone |
| Scope | Every call figure, and the business date of a record on Reports → Flash |
| Equivalent in the source system | Aircall Analytics' time zone filter |
| Not to use | None yet |
| Status | Decided (R2; the reconciliation of 23 October 2026, in Europe/Amsterdam); as built, Reports → Calls uses each line's market zone, a gap to fix |
| Decided | 24 October 2026; docs/decisions.md, 24 Oct 2026, "Definitions: R2"; evidence: "Definitions: Aircall reconciliation 23 Oct 2026 identical on every General Performance figure"; 2 November 2026, "Definitions: Flash's labels after the second review" (addition 0008zn, #214) |
| Used by | `calls.*` (among them `calls.calls_per_tag`), `calls_per_agent.*` (`calls_per_agent.first_last_call` by time of day), `inbound.*`, `intake.calls_in`, `intake.calls_out`, `live.outbound.*`, `live.inbound.talk`, `live.inbound.hours`; Reports → Calls, Calls per agent, Inbound, Intake, Live board (Outbound today, Inbound today's Talk time, Inbound today by hour); Reports → Flash (the Day column of its Churn, Orders, Payments and Reviews lists) |
| As built today | `cma.calls_of` and `cma.inbound_calls_of` date (and hour) each call in its line's market zone, else the tenant's, so a GB line's call at 23:30 in London lands a day earlier than in Amsterdam; `cma.outbound_today_of` (`166`, the Live board's Outbound today) reads `cma.telephony_call` itself and dates today's calls the same way, to equal Reports → Calls; `cma.telephony_history_start_of` (`64`) does the same. Intake (`cma.intake_per_day`) dates calls in the tenant's zone, which matches. The Calls page's like-for-like label uses the viewer's zone (audit finding MA-004) |

### Speed to lead

| Field | Value |
|---|---|
| Term | Speed to lead (nl: Snelheid tot lead) |
| Key | `speed_to_lead`; API `speedToLead`; settings `speed_to_lead.creation_sources`, `speed_to_lead.target_minutes`, `speed_to_lead.pre_window_minutes`, `speed_to_lead.next_day_cutoff`, `speed_to_lead.goal_within_target_pct`, `speed_to_lead.goal_before_cutoff_pct`, `speed_to_lead.stale_business_days`; statuses `called`, `not_called_open`, `closed_before_first_call` |
| Definition | From the creation of an automatically created lead deal to its first Attempt, in business minutes of the deal's market. One definition and one function serve Sales → Speed to lead, the Dashboard tile, Attempts and the cockpit. |
| Source | The deal and its creation from the CRM (HubSpot owns deals); its creation source from the CRM's record-source fields, mapped per CRM connection (HubSpot: `hs_object_source` and `hs_created_by_user_id`, to verify); the first attempt from Aircall through the call link; office hours and holidays from Configuration → Markets (CMA) |
| Counts / does not count | **Deals:** every deal created in a lead pipeline (configured; Pulse4all: Sales Pipeline – Subscriptions) whose creation source counts (`speed_to_lead.creation_sources`; Pulse4all: form, automation), test deals excluded. The creation source is a neutral value per deal: form, automation, user, import or unknown. **Shown apart, out of the measures:** deals created by hand, as "Created by hand, not in speed to lead"; a deal closed (won or lost, for example by a Self Serve order) before any attempt, as closed before first call. **Not called yet:** an open deal without an attempt, shown with its age. The measure Created deals keeps counting every new deal |
| Unit and display | Median business minutes over the called deals, shown with the count not called yet; % within `speed_to_lead.target_minutes` (60); % called before the cutoff the next working day, labelled "Before 12:00 next working day" (nl "Vóór 12:00 volgende werkdag") with the time from the tenant's setting `speed_to_lead.next_day_cutoff` in place of 12:00 (12:00 by default); the count not called yet; the count closed before first call. A deal not called yet counts as late in "% within 1 hour" once past the target, and in the cutoff's percentage once past that moment |
| Time rule | **Start:** the deal's creation; outside the office hours of the deal's market the clock starts at the next opening; holidays from Markets; measured in business minutes. **End:** the first Attempt linked to the deal or its contacts (Call link), before the earliest of the deal's close and its contacts' first order (the window of Attempts per deal); a call within `speed_to_lead.pre_window_minutes` before the creation counts as 0 minutes. A deal whose contact ordered before any attempt is closed before first call. The deal's business date is its creation in the tenant's zone |
| Scope | The tenant's lead pipelines. **Per person:** the person who placed the first attempt (the call's Last participant, Aircall), with no fallback to the deal's owner; the deal's owner is kept apart (for the cockpit and the alerts); a view by deal owner follows with Assignments (0009). This is the basis for the gamification of speed to lead |
| Equivalent in the source system | None: a CMA measure joining the CRM's deal and Aircall's call |
| Not to use | "Mediane speed to lead" and "Speed to lead" in Dutch copy next to "Snelheid tot lead" (one Dutch label; see Gaps); "Open, not called" for Not called yet (decided against, 24 November 2026); "not called closed" for closed before first call |
| Status | Decided |
| Decided | 24 October 2026 (Martin); docs/decisions.md, 24 Oct 2026, "Definitions: Speed to lead = from creation of an automatically created lead deal to its first attempt, in business minutes; uncalled deals count as late; one function for all pages (closes MA-003)"; 24 November 2026 (Martin, addition 0009zq, brief B40a); docs/decisions.md, 24 Nov 2026, "Speed to lead is one function …", "A deal closed before its first call …", "Per person, speed to lead is the first attempt's telephony user …", "`speed_to_lead.next_day_cutoff` is a tenant setting …", ""Not called yet" is the label …", "Definitions: Speed to lead gains the setting …", "Speed to lead's window ends at the earliest of the deal's close and its contacts' first order …", "`first_call_*` are deprecated …" and "The cutoff's label names the tenant's time …"; 24 November 2026 (Martin, addition 0009zu, brief B40b): docs/decisions.md, 24 Nov 2026, "Sales → Speed to lead is a cockpit, as built …", "The goals for the two shares are tenant settings …", "A lead deal not called yet is stale once …", "`cma_read.speed_to_lead` readers now see …", "The cockpit's display values are fixed …" and "Definitions: Speed to lead gains the settings `speed_to_lead.goal_within_target_pct` …" |
| Used by | `speed_to_lead.*` (among them `speed_to_lead.closed_before_first_call`), `api.speed_to_lead.*`, `dashboard.intake.speed_to_lead`, `follow_up.leads_open_not_called`, `follow_up.leads_past_target`, `attempts.median_speed_to_lead`, `attempts.outcomes.median_speed`, `attempts.list.speed_to_lead`, `attempts.win_rate_by_speed`, `attempts_per_agent.median_speed`; Sales → Speed to lead (the cockpit, since addition 0009zu: `GET /api/v1/reports/speed-to-lead/figures` and `/deals`), Follow-up, Attempts per deal, Attempts per agent; Dashboard; Live board |
| As built today | Since addition 0009zq (`234`, `235`) one function, `cma.speed_to_lead_of`, serves Sales → Speed to lead (`cma.speed_to_lead_summary` with groups day, market, agent, pipeline and total, and the optional market filter), the Dashboard's Intake tile (the summary's total row; nothing is computed in the web), Follow-up's open leads (`cma.open_leads_of`, the `not_called_open` rows) and Attempts per deal. **Deals:** every deal of a counted lead pipeline created from `intake.start_date` (`cma.lead_deals_of`, `76`); deals carry no creation source and no test flag, so neither filter exists (Gaps D24, D25). **End:** the first Attempt of the deal or its contacts, read through `cma.deal_attempts_of` under `attempts.source` (`telephony`, Pulse4all's: an outbound Aircall call linked through the call link, on a counted line), in a window from the creation less `speed_to_lead.pre_window_minutes` to the earliest of the deal's close and its contacts' first order (`cma.sales_deals_of`'s window, the one Attempts per deal reads; an open deal without an order: now); an attempt in the pre-window is 0 business seconds, and a CRM call without a telephony call never ends it under `telephony`. **Status:** `called`, `not_called_open` (shown as "Not called yet") or `closed_before_first_call` (was `not_called_closed`); a deal closed, or whose contact ordered, before its first attempt has `within_target`, `before_next_noon` and the waiting time null and stays out of both percentages and the median. An open deal not called is late in `within_target` once past the target and in `before_next_noon` once the cutoff has passed. **Cutoff:** the tenant setting `speed_to_lead.next_day_cutoff` (`time`, `HH:MM`, 00:00 to 24:00 by the generic time rule; default 12:00, which Pulse4all keeps), read by `cma.next_business_noon_in` (its cutoff argument) and `cma.next_business_noon_of`, and so by 0007's `cma.next_business_noon`. The column label and its hint name the tenant's cutoff ("Before 12:00 next working day", nl "Vóór 12:00 volgende werkdag", with the setting's time; the page reads it in the summary's own statement). **Per person:** `agent_user_id` is the first attempt's telephony user mapped through `<telephony>_user` (as `cma.calls_people_of` maps it), `agent_ref` that telephony user's id and `agent_from` `call`; no fallback to the owner, so a deal without an attempt has no agent, and under `attempts.source` `crm`, where an attempt has no telephony user, none either. The summary's agent grouping keys them `no_attempt` (no label; shown "No attempt yet", nl "Nog geen poging") and an attempt by a telephony user without a person `unknown`. `deal_owner_user_id` carries the deal's owner apart (`cma.open_leads_of`'s owner is the deal's owner). **Row:** `cma.speed_to_lead_row` gains `first_attempt_call_id` (the CRM call id of the first attempt, as `cma.deal_attempts_of`'s `call_id`), `first_attempt_at`, `attempts_so_far` and `deal_owner_user_id`; the row has no `first_call_*` (the first outbound CRM call), and `first_any_*` and `first_connected_at` are unchanged. **Elsewhere:** Attempts per deal (`cma.attempts_per_deal_of`) takes `speed_to_lead_seconds` and `called_before_next_noon` from `cma.speed_to_lead_of`; both windows end at the earliest of the close, the first order and now, so both reads answer the same for every deal (235, V8 and V12); the two columns follow `now()`, not the page's `p_now`. **Web:** Sales → Speed to lead shows "Not called yet" (nl "Nog niet gebeld") and a "Closed before first call" column (nl "Gesloten vóór de eerste poging"); the API summary takes `market` and returns `closedBeforeFirstCall`, and the rows route renames the status value and adds `firstAttemptCallId`, `firstAttemptAt`, `attemptsSoFar` and `dealOwnerUserId` (docs/architecture/api.md). The alerts (B40c) are not built yet. **Cockpit (addition 0009zu, `242`, `243`).** The row `cma.speed_to_lead_row` (and `cma_read.speed_to_lead`) gains `last_attempt_at`, `last_call_at` (the latest call of the deal or its contacts from the window's start, any direction), `deal_owner_ref` (the deal's CRM owner reference), `conversations_so_far` (the Attempts that were a Conversation) and `window_end` (the end of the Attempts' window: the earliest of the close, the contacts' first order and now); there is no `cutoff_at` column, `next_business_noon` is that instant (it follows `speed_to_lead.next_day_cutoff`) and the deals list returns it as `cutoff_at`. `cma.speed_to_lead_rows_of` (the body of `cma.speed_to_lead_of`, which stays its wrapper) takes the last call from each deal's calls and the Attempts from `cma.deal_attempts_of` (same answers, 243 W3 and W4) and `cma.open_leads_of` reads the owner reference and last call from the rows (same rows in order, W5). `cma.speed_to_lead_summary` gains `attempts_mean` (2 places), `attempts_median` (1 place), counted as Attempts per deal counts them (every deal, 0 without an attempt), and `conversation_share` (percent of deals with a Conversation, 1 place), and the group `week` (the Monday of the business date's ISO week, in the tenant's zone); for the group `no_attempt` the median, 80th percentile, both shares and `conversation_share` are null, shown as a dash. `cma.speed_to_lead_figures` returns the period and the previous one of the same length (`cma.forms_previous_of`'s rule) with deals, called, % within target, % before the cutoff, median minutes, not called yet with the longest waiting business seconds, closed before first call, attempts mean and median and conversation share, and the settings (target, cutoff, goals, stale days); the previous period's not-called and waiting figures are as of now, not as of that period's end. `cma.speed_to_lead_deals_of` (view `not_called` or `called`, limit 1 to 200, offset, newest first) returns per deal its ids and link, market, pipeline, creation, status, business seconds (waiting, for not called), within target, before the cutoff, `cutoff_at`, the owner as a person with display name, attempts so far, the first 20 attempts from `cma.deal_attempts_of` (start, business seconds after creation, connected, talk seconds, Conversation, tag meaning keys, agent id and name), Stale lead and the timeline's scales; `cma.speed_to_lead_page` is the page in one read. **Goals:** `speed_to_lead.goal_within_target_pct` and `speed_to_lead.goal_before_cutoff_pct` (text: a whole number 0 to 100, or empty for no goal; empty by default, Pulse4all's values pending from Martin): the tile stays white, and under a share with a goal a status line says it in words: "Below goal (80%)" (Error #B8433C) or "At or above goal (80%)" (Success text #1D7A4F); nl "Onder het doel (80%)", "Op of boven het doel (80%)". **Stale lead:** `speed_to_lead.stale_business_days` (integer 1 to 30, default 2), see Stale lead. **Web:** Sales → Speed to lead shows market buttons (All markets and each market with deals; K focuses), six tiles (Within target, Before <cutoff> next working day, Median, Not called yet with the longest waiting, Closed before first call, Attempts per deal) each with the change against the previous period, a card per market with two stacked bars (within and after target, before and after the cutoff) and Deals, Median, Not called yet, Closed before first call, Attempts per deal and With a conversation (the existing terms Attempts per deal and Conversation; a click on a market sets the filter), the trend per day (per week over 31 days) with the goals dashed and the days without office hours of the markets' calendars shaded (no fixed weekend; holidays not shaded), the Group by table (Day, Market, Agent, Pipeline) with the two new columns, and the deals list in the tabs Not called yet and Called (50 per page, a timeline over 1.5 working days with the target and cutoff marks, Show attempts with the columns Attempt, Start, After creation, Connected, Talk time, Conversation, Tag meaning and Agent; the time column is "Waiting" in Not called yet and "Speed to lead" in Called); it refreshes every 60 seconds while the period reaches today. Staff names (owner, agent) are shown, no customer data. Prerequisites (Data first): the owner mapping (`<crm>_owner`) for the owner as a person, tag meanings set for the Tag meaning column and the conversation share. **API:** the summary takes `group=week` and returns `attemptsMean`, `attemptsMedian` and `conversationShare`, the rows route drops `firstCallSourceId`, `firstCallAt` and `firstCallLinked` and adds `lastAttemptAt`, `lastCallAt`, `conversationsSoFar` and `windowEnd` (never the owner reference), and `/figures` and `/deals` are new (docs/architecture/api.md). |


### Stale lead

| Field | Value |
|---|---|
| Term | Stale lead (nl: Verouderde lead) |
| Key | `speed_to_lead.stale_business_days`; the deal's `stale` in `cma.speed_to_lead_deals_of` |
| Definition | A lead deal not called yet that has waited more than `speed_to_lead.stale_business_days` working days of its market since its creation. |
| Source | The Speed to lead measure (`cma.speed_to_lead_of`): the deal's waiting business seconds and its market's office hours and holidays (Configuration → Markets) |
| Counts / does not count | Counts an open deal without an Attempt (status `not_called_open`) whose waiting time passes the setting. Does not count a called deal, a deal closed before first call, or a deal in an unknown market (no office hours: never stale) |
| Unit and display | The setting is a whole number of working days, 1 to 30, 2 by default; Sales → Speed to lead greys the row and says "Waiting more than <n> working days" |
| Time rule | Business days of the deal's market from the creation, to now |
| Scope | The tenant's lead pipelines; a tenant setting |
| Equivalent in the source system | None |
| Not to use | "Stale" alone for a lead: Active's stale take and Flash's `source_stale` mean something else (a snapshot or a source that stopped filling); "Old lead", "Dead lead" |
| Status | Decided |
| Decided | 24 November 2026 (Martin, addition 0009zu, brief B40b); docs/decisions.md, 24 Nov 2026, "A lead deal not called yet is stale once …" and "Definitions: Speed to lead gains the settings …" |
| Used by | Sales → Speed to lead (the deals list, tab Not called yet); `GET /api/v1/reports/speed-to-lead/deals` (`stale`) |
| As built today | `cma.speed_to_lead_deals_of` (`242`): `stale` is true for a not-called deal whose business days waited, in its market's calendar, pass `speed_to_lead.stale_business_days` (checked by `cma.check_tenant_setting`, 1 to 30, default 2); never in market `unknown`. |

### Call link

| Field | Value |
|---|---|
| Term | Call link (no Dutch label in `copy.ts`; Data quality says "Telefoongesprekken zonder gelogd gesprek") |
| Key | `call_link`; methods `external_id`, `hash_time`, `phone_match` |
| Definition | How a call is tied to a contact and deal. Proposed order: `external_id` (the integration's logged call carries the Aircall call id, to verify), then `hash_time` (as built), then `phone_match` (keyed hash of the E.164 number against the contact's phone slots; a value that is not E.164 is not hashed and shows in Data quality). From the CRM's logged call only its associations are used, never its outcome, time or duration. |
| Source | Aircall's call; the CRM's logged call (its associations; for `hash_time` the pairing only) |
| Counts / does not count | One current link per call |
| Unit and display | Not shown as a figure; Data quality counts calls without one |
| Time rule | Not applicable |
| Scope | Per tenant |
| Equivalent in the source system | None: the CMA's own join |
| Not to use | The logged call's outcome, time or duration as a call fact (R1) |
| Status | Proposed |
| Decided | Not yet (Proposed) |
| Used by | Every figure that ties a call to a deal or contact: `attempts.*`, `speed_to_lead.*`, `first_orders.*`, `orders_per_person.*`, `email.not_responding.*`, `callbacks.*`, `data_quality.telephony_call_unlinked` |
| As built today | `cma.call_link` with `method` `hash_time` only (`34`): the equal keyed hash of the other party's number, the same direction, at most 120 seconds apart, nearest first, each side once; the CRM call's time and direction are used for that pairing. The hash normalises a number with a default region (the line's or market's country) before it is hashed, so a national-format number is hashed too, and a number that is not a possible phone number gets none (`ingest/src/core/hash.mjs`). The HubSpot adapter reads no Aircall call id from the logged call (`CALL_PROPERTIES`) |

## Measurement terms

The words of the navigation beacon and the request log line (night N07, 25 November 2026). They measure how long the Workspace takes for the person; they hold no person, no tenant, no path with an id and no query string, and nothing is stored in the database (docs/decisions.md, 25 Nov 2026, "A navigation beacon writes one log line ..."). "Navigation" here is a client navigation, a move to another page; it is not the rail's navigation (the navigation model of `lib/nav`, its groups and items).

### Time to first frame

| Field | Value |
|---|---|
| Term | Time to first frame |
| Key | Beacon and log field `firstFrameMs` (whole milliseconds) |
| Definition | The time from the click on a link (a navigation) or from the navigation's start (a page opened or reloaded, a document) to the destination's first frame, which may be its route skeleton. |
| Source | The browser, measured by `NavigationBeacon` and sent to `POST /api/v1/telemetry/navigation`, which writes one log line with `message` "navigation" |
| Counts / does not count | Not reported when longer than 120 seconds (a tab left in the background); never a person, a tenant, an id or a query string |
| Unit and display | Milliseconds; shown only by `tools/perf/request-percentiles.mjs` as p50, p75 and p95 per route pattern |
| Time rule | None; a duration |
| Scope | One route pattern (`/live/[org]` for any contact center's board, `other` for a path the navigation model does not name) |
| Equivalent in the source system | None |
| Not to use | "Load time", "page speed" |
| Status | Decided |
| Decided | 25 November 2026; docs/decisions.md, 25 Nov 2026, "Definitions: Time to first frame, Time to content, Interaction delay and Request kind ..." |
| Used by | `tools/perf/request-percentiles.mjs`; `web/src/lib/telemetry.ts`; `web/verify/telemetry.mjs` |
| As built today | `NavigationBeacon.tsx` sends the beacon with `fetch` and `keepalive`; the route checks identity only and has no rate limit. Matches the definition |

### Time to content

| Field | Value |
|---|---|
| Term | Time to content |
| Key | Beacon and log field `contentMs` (whole milliseconds, or null) |
| Definition | The time from the same start as Time to first frame to the first frame without the destination's route skeleton (the page's own content is shown). Null when the content was not reached within the beacon's wait. |
| Source | The browser, as Time to first frame; the skeleton is the element `data-route-skeleton` |
| Counts / does not count | Never earlier than the Time to first frame of the same navigation |
| Unit and display | Milliseconds; p50, p75 and p95 per route pattern, with the count of beacons without content |
| Time rule | None; a duration |
| Scope | As Time to first frame |
| Equivalent in the source system | None |
| Not to use | "Load time", "page speed" |
| Status | Decided |
| Decided | 25 November 2026; docs/decisions.md, 25 Nov 2026, "Definitions: Time to first frame, Time to content, Interaction delay and Request kind ..." |
| Used by | `tools/perf/request-percentiles.mjs`; `web/src/lib/telemetry.ts` |
| As built today | Matches the definition |

### Interaction delay

| Field | Value |
|---|---|
| Term | Interaction delay |
| Key | Beacon and log field `interaction`, one of the buckets `none`, `0-100`, `100-200`, `200-500`, `500+` (milliseconds) |
| Definition | The duration of the person's latest interaction before the beacon (the browser's Event Timing duration), in one of five buckets. |
| Source | The browser's Event Timing API |
| Counts / does not count | `none` when the browser gives no interaction or has no Event Timing; a bucket's lower bound is inclusive, its upper bound exclusive |
| Unit and display | The share of beacons per bucket, per route pattern |
| Time rule | None; a duration |
| Scope | As Time to first frame |
| Equivalent in the source system | None |
| Not to use | "Click delay", "lag" |
| Status | Decided |
| Decided | 25 November 2026; docs/decisions.md, 25 Nov 2026, "Definitions: Time to first frame, Time to content, Interaction delay and Request kind ..." |
| Used by | `tools/perf/request-percentiles.mjs`; `web/src/lib/telemetry.ts` |
| As built today | Matches the definition |

### Request kind

| Field | Value |
|---|---|
| Term | Request kind |
| Key | Request log field `kind`, one of `document`, `navigation`, `prefetch`, `api`; the beacon's own `kind` is `document` or `navigation` |
| Definition | What a request is: `api` for a route under `/api/`; `prefetch` for the client router's prefetch (Next-Router-Prefetch); `navigation` for the client router's other requests (the RSC header); `document` for a page opened, reloaded or typed. |
| Source | The server, from the route and the request headers (`requestKindOf`) |
| Counts / does not count | A prefetch is not a navigation: it is counted apart so that prefetching does not read as a person's wait |
| Unit and display | A label in the request log line; `tools/perf/request-percentiles.mjs` groups by route and kind |
| Time rule | None |
| Scope | Every request the server logs |
| Equivalent in the source system | None |
| Not to use | "Navigation" for the rail or its items (the navigation model) |
| Status | Decided |
| Decided | 25 November 2026; docs/decisions.md, 25 Nov 2026, "Definitions: Time to first frame, Time to content, Interaction delay and Request kind ..." |
| Used by | `web/src/lib/telemetry.ts`; `instrumentation.node.ts`; `tools/perf/request-percentiles.mjs` |
| As built today | Matches the definition. Server-Timing's total on a page stops at the first byte |

## Legacy call terms

Decided with addition 0008zg (25 October 2026). The calls a former telephony system made before the current one are not in `cma.telephony_call`; what that system recorded for them is imported once from its export as legacy call outcomes. The current telephony system's calls are never copied: they stay Calls and are read through the tag meanings (Tag).

### Legacy call outcome

| Field | Value |
|---|---|
| Term | Legacy call outcome (no Dutch label in `copy.ts`; nothing shows it yet) |
| Key | `legacy_call_outcome`; tables `cma.legacy_call_outcome` and `cma.legacy_call_batch`; the match methods `email_phone`, `email`, `phone`, `customer_id`, `none`, `conflict`, `forgotten` (the key list below) |
| Definition | What a former telephony system recorded for one of its calls, imported once from its export as a fact of its own: the call's date, the tag meaning of the former system's tag text and, when exactly one CRM contact is found, that contact's id. It is neither an Aircall call nor a HubSpot call outcome; the compound name is Martin's decision. |
| Source | A file exported from the former telephony system (for Pulse4all Subscriptions Steam: the courtesy completions of 14 May 2025 to 31 August 2026), read once by the job `ingest-import-legacy-calls` from a private EU bucket into memory, never stored. The tag meaning of each of the file's tag texts is an argument of the job (the tag meanings of Tag). The contact is found in the CRM by the file's email, phone or customer id, which are never stored or logged |
| Counts / does not count | Counts one row per imported row of a former-system call in a batch that is not withdrawn, matched or not, for volume and outcome; only a row with a contact counts for coverage. Does not count a row of the current telephony system (the import only reconciles those against the Aircall calls and stores nothing), a row of a withdrawn batch, or a row the job refused (dated on or after the cutover date, a date that does not read, a tag text without a meaning) |
| Note | A tenant may import matched rows only (job option `--unmatched skip`, Pulse4all's choice, docs/decisions.md, 26 Oct 2026): then no row of the batch is `none` or `conflict`, and the former system's rows that matched no single contact are not in the CMA at all |
| Unit and display | A count of rows, per meaning and per match method; nothing shows it yet (readers: `cma_read.legacy_call_batch` and `cma_read.legacy_call_outcome`) |
| Time rule | The date the file writes, taken as the tenant's local date (Europe/Amsterdam for Pulse4all); no time of day is kept. A row is dated before the batch's cutover date, the first day of the current telephony system (1 September 2026 for Pulse4all's courtesy calls) |
| Scope | Per tenant and the batch's CRM connection; one live batch per file |
| Equivalent in the source system | The former system's tag on the call (Steam: the tag text); none in Aircall |
| Not to use | "call outcome" alone or "disposition": a HubSpot call outcome is the retired word of R1 and its Retired words row stays as it is; "tag" for the former system's text (Tag is Aircall's label); "call" for a legacy call outcome (Call is Aircall's) |
| Status | Decided; Courtesy does not count legacy call outcomes (they end 31 August 2026, before `courtesy.start_date`) |
| Decided | 25 October 2026 (Martin); docs/decisions.md, 25 Oct 2026, "Steam's courtesy history is imported as legacy call outcomes", "A legacy call outcome is matched to a HubSpot contact by email and phone first", "Legacy call outcomes that match no contact are imported without one" (superseded for Pulse4all on 26 October 2026 by the row "Pulse4all imports only the legacy call outcomes matched to exactly one HubSpot contact") and "Definitions: Legacy call outcome is a new term" |
| Used by | No figure: Courtesy (Completed courtesy call) does not count them. No catalog key and no page; the tables `cma.legacy_call_batch` and `cma.legacy_call_outcome` and their `cma_read` views |
| As built today | Addition 0008zg (`108`): `cma.legacy_call_outcome` holds per row its batch, the file's row number, `occurred_on`, `meaning` (one of the seven keys of `cma.telephony_tag.meaning`), `source_label` (the former system's tag text, at most 100 characters, never an @), the batch's CRM connection, `crm_contact_source_id`, `match_method` and `matched_at` (set exactly with a contact). The job matches each former-system row to at most one contact (the email, the primary then the additional emails; the phone, E.164 only, confirmed by its full number; then the customer id of at least `--min-customer-id-digits` digits, 10 by default) and writes it through `cma.legacy_call_outcomes_upsert`; a rerun never changes a stored row's date, meaning or label and never refills a forgotten row. The CRM's privacy deletion of a contact sets its rows to `forgotten`. No email, phone, name or customer id is stored or logged. Nothing reads the rows yet: no screen, API field or catalog entry. Matches the definition |

**Match methods** (`match_method`; a stored row has exactly one, and a contact exactly when it is one of the first four):

- `email_phone`: the email and the phone each found exactly one contact, the same one.
- `email`: the email found exactly one contact (the primary email, else an additional one) and the phone did not find exactly one, or the row has no phone.
- `phone`: the phone found exactly one contact (searched by its national number, confirmed by the full number) and the email did not find exactly one, or the row has no email.
- `customer_id`: neither found exactly one contact and the customer id did, first among the store customers the CMA already linked (addition 0008h), then in the CRM connection's contact ref fields.
- `none`: no key found exactly one contact; the row is stored without a contact, unless the tenant imports matched rows only (job option `--unmatched skip`).
- `conflict`: the email and the phone each found exactly one contact, but different ones; the row is left unlinked (not stored with `--unmatched skip`).
- `forgotten`: the CRM deleted the contact for privacy; the link is removed and a rerun never sets it again.

## Review terms

Decided with addition 0008ze (brief B18, 25 October 2026). The review platform owns its reviews and the CMA reads them: for Pulse4all Subscriptions that is Trusted Shops (the eTrusted API). The CMA holds no reviewer's name, email or phone and no review title or text (docs/decisions.md, 25 Oct 2026, "Data protection (hard rules)"). A tenant's flag for having a reviews connection is "set up" (`isSetUp`, `is_set_up`), never "connected": Connected is a call term (W19).

### Review

| Field | Value |
|---|---|
| Term | Review (nl: Review) |
| Key | `review`, `reviews`; API `reviews`; settings `reviews.negative_max_rating`, `reviews.history_start_date` |
| Definition | A review the review platform holds of one of the tenant's review channels. It counts when the platform has published it and its review channel is counted. |
| Source | The review platform; for Pulse4all Subscriptions Trusted Shops, the eTrusted API, polled hourly into `cma.review` (the channels into `cma.review_channel`). The adapter decides published from the platform's state (eTrusted: APPROVED), so no vendor word is in SQL |
| Counts / does not count | Counts a published review of a counted review channel. Does not count an unpublished review or one of a channel that is not counted; both stay stored. A review of a counted channel without a market counts, its market unknown. The reviewer and the review's title and text are never stored |
| Unit and display | A count; each review has a rating from 1 to 5 |
| Time rule | Day: the date of the review's submission in the tenant's zone |
| Scope | The tenant's reviews connection and its counted review channels; another business line's channels stay out by their Counted switch |
| Equivalent in the source system | A review in Trusted Shops' eTrusted account; its rate limits and `ignoreStatements` are still to confirm (docs/open-decisions.md) |
| Not to use | The reviewer, the reviewer's email or the review's text in any figure, label, alert or log |
| Status | Decided |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "A review counts when the platform has published it" and "Definitions: review, review channel, average rating (review score), negative review, linked review and link level" |
| Used by | `reviews.count`, `reviews.average_rating`, `reviews.negative`, `reviews.linked`, `reviews.distribution`, `reviews.by_market`, `reviews.by_period`, `reviews.link_levels`, `reviews.invite_events`, `reviews.by_channel`, `reviews.market_states`; Customers → Reviews (`/reports/reviews`) |
| As built today | `cma.reviews_of` (`104`): a review with `is_published` of a counted `cma.review_channel`, its market the channel's else unknown, its business date the submission's in the tenant's zone, its rating a number (a whole star is the rating rounded up). Matches the definition |

### Published review

| Field | Value |
|---|---|
| Term | Published review (nl: no Dutch label in copy.ts) |
| Key | `is_published` (`cma.review.is_published`); the adapter's `isPublished` |
| Definition | A review whose state on the review platform is APPROVED. The CMA counts and alerts on published reviews of counted review channels only. |
| Source | The platform's state, decided by the adapter (eTrusted: APPROVED), so no vendor word is in SQL |
| Counts / does not count | Counts a review in the state APPROVED. Does not count one in MODERATION, REJECTED or any other state; those stay stored and neither count nor alert |
| Unit and display | A flag on each review; no figure of its own |
| Time rule | Day of the review's submission, as Review |
| Scope | As Review |
| Equivalent in the source system | The state APPROVED. The platform's own counts and score follow other rules (Platform facts below) |
| Not to use | A vendor's state word (APPROVED, MODERATION, REJECTED) in SQL; "published" for a review the platform counts but has not approved |
| Status | Decided |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "Definitions: "published review" is a review in the platform's state APPROVED" |
| Used by | `reviews.count`, `reviews.average_rating`, `reviews.negative`, `reviews.linked`, `reviews.distribution`, `reviews.by_market`, `reviews.by_period`, `reviews.link_levels`, `reviews.by_channel`, `reviews.market_states`; the alert trigger `review_submitted` and the rule "Negative review"; Customers → Reviews |
| As built today | `cma.review.is_published`, set by the adapter from the state APPROVED; `cma.reviews_of` (`104`) takes published reviews of counted review channels only, and the alert takes published reviews only. Matches the definition |

### Review channel

| Field | Value |
|---|---|
| Term | Review channel (nl: Reviewkanaal) |
| Key | `review_channel`; API `byChannel`, `channel` |
| Definition | A shop or a country the review platform collects reviews for. Its market and its counted switch are configuration (Configuration → Sources); a new channel arrives without a market and not counted. |
| Source | The platform's channel catalog (eTrusted channels), read hourly into `cma.review_channel` (name, language and country, whether the platform still lists it); the market and the counted switch are people's |
| Counts / does not count | Counts a channel the platform lists, mapped to a market or not. A channel that is not counted is read and its reviews are stored, but they count nowhere and cannot alert (another business line's channels, test channels) |
| Unit and display | A count per market; a channel is shown by its name at the platform and its market. A channel the platform no longer lists shows "Gone at the platform", a new one "New, choose a market" |
| Time rule | Not applicable |
| Scope | Per tenant's reviews connection |
| Equivalent in the source system | A channel of the Trusted Shops account (to confirm on the live account) |
| Not to use | "Channel" alone, which is a customer contact channel (phone, email, chat; the `channel` table); "shop" or "country" for the channel |
| Status | Decided |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "A review counts when the platform has published it" and "Definitions: review, review channel, average rating (review score), negative review, linked review and link level" |
| Used by | `reviews.by_channel`, `reviews.market_states`, `data_quality.review_channel_unmapped`, `data_quality.market_without_review_channel`; Reports → Data quality; Customers → Reviews; Configuration → Sources (Review channels), Alert rules (Every counted review channel) |
| As built today | `cma.review_channel` (`104`): `market` and `is_counted` (default false), set by `cma.set_review_channel` (`tenant.configure`; `PUT /api/v1/configuration/sources/{id}/review-channels`); the ingest writes only name, language and deletion, so a catalog read keeps both. Data quality lists unmapped channels and active markets without a counted one. Matches the definition |

### Average rating

| Field | Value |
|---|---|
| Term | Average rating (nl: Gemiddelde score), also the review score |
| Key | `average_rating`; API `averageRating` |
| Definition | The mean rating, from 1 to 5, of the counted reviews of the scope and period, rounded to two decimals. |
| Source | The ratings of the counted reviews (`cma.review.rating`) |
| Counts / does not count | Counts the published reviews of counted review channels. Does not count unpublished reviews or those of a channel that is not counted. Without a review there is no average |
| Unit and display | A number from 1 to 5 with two decimals ("Out of 5") |
| Time rule | Day of the review's submission |
| Scope | The tenant, the period, optionally one market; per market, per day or week and per review channel |
| Equivalent in the source system | None read: the CMA computes it from the counted reviews; the Control Centre's score is another figure (Platform facts below) |
| Not to use | An average over unpublished reviews or reviews of a channel that is not counted |
| Status | Decided; which window the review score KPI means is open for Kira (Open decisions), the report uses the page's period |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "Definitions: review, review channel, average rating (review score), negative review, linked review and link level" |
| Used by | `reviews.average_rating` and the averages of `reviews.by_market`, `reviews.by_period` and `reviews.by_channel`; `flash.reviews.rating_sum` (the sum of ratings behind Reports → Flash's Reviews, whose average is `rating_sum` / `reviews`); KPI 3; Customers → Reviews and Reports → Flash (Reviews) |
| As built today | `cma.review_figures` (`104`): the mean of the ratings of `cma.reviews_of`, rounded to two decimals over the page's period. Matches the definition |

### Negative review

| Field | Value |
|---|---|
| Term | Negative review (nl: Negatieve review) |
| Key | `negative`; setting `reviews.negative_max_rating`; API `negative`; the alert rule's `max_rating` |
| Definition | A counted review rated at or below `reviews.negative_max_rating` (1 to 4, default 2). |
| Source | The review's rating and the tenant setting, set on Configuration → Sources (Review settings) |
| Counts / does not count | Counts a counted review whose rating, decimals included, is at or below the setting. Does not count unpublished reviews or those of a channel that is not counted |
| Unit and display | A count, with its share of the reviews |
| Time rule | Day of the review's submission |
| Scope | The tenant's setting; the alert rule "Negative review" starts from it as its highest rating |
| Equivalent in the source system | None |
| Not to use | A threshold of the alert rule other than its own Ratings that alert: the rule's highest rating can differ and never changes what the report counts as negative |
| Status | Decided; the threshold (default 2) and the alert audience are for Kira to confirm before the rule is switched on (Open decisions) |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "A review counts when the platform has published it" and "Reports → Reviews shows team figures only" |
| Used by | `reviews.negative`, `flash.reviews.negative`; the alert rule "Negative review" and its highest rating; Customers → Reviews and Reports → Flash (Reviews); Configuration → Alert rules |
| As built today | `cma.reviews_of` flags `is_negative` against the setting, validated 1 to 4 (`cma.check_tenant_setting`, `104`); seed `02` adds the rule "Negative review" switched off with the setting's value as its highest rating. Matches the definition |

### Link level

| Field | Value |
|---|---|
| Term | Link level (nl: Koppelniveau; `reviews.linkCard` "Koppelniveaus") |
| Key | `link_level` with the values `order`, `contact` and `none`; `reviews.link_levels`; API `linkLevels`; the field `link_level` of Reports → Flash's reviews rows (`/api/v1/reports/flash/rows`, snake_case, convention 3's exception) |
| Definition | How a review is tied to the tenant's own records: order (its transaction reference names exactly one of the tenant's orders), contact (no order; the reviewer's email, in memory only, finds exactly one CRM contact) or none. |
| Source | The review's transaction reference against the orders' name, else their source id (a Klaviyo invite's reference is the Shopify order's id, to confirm with the first real data); the CRM contact search by the reviewer's email, the email never stored. The reference itself is kept only when the connection's `transaction_ref_pattern` accepts it and it holds no @; otherwise it is left out and counted as `ref_dropped` |
| Counts / does not count | One level per review. The contact search runs only for reviews without an order or contact and respects the CRM connection's `api_daily_floor_pct`. A reference or an email that finds none or more than one links to nothing. A contact's privacy deletion clears a review's contact link; an order link stays |
| Unit and display | A count per level, as bars: To an order, To a contact, Not linked; a column of Reports → Flash's reviews list, Link level (nl: Koppelniveau) |
| Time rule | Day of the review's submission |
| Scope | Per tenant: its orders and its CRM contacts |
| Equivalent in the source system | None: the CMA's own join (Call link is the call terms' join, another term) |
| Not to use | The reviewer's name, email or the transaction reference as a shown value |
| Status | Decided |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "A review links to an order when its transaction reference names exactly one of the tenant's orders"; 2 November 2026, "Definitions: Flash's labels after the second review" and "Definitions: Flash's rows answer in snake_case" (addition 0008zn, #214) |
| Used by | `reviews.link_levels`, `reviews.linked`; Customers → Reviews; Reports → Flash (Reviews): the `link_level` column of its reviews list (`/api/v1/reports/flash/rows`) and its files |
| As built today | `cma.review.link_level` (`104`), set by `cma.ingest_upsert_reviews` (the order, through `cma.review_order_of`) and `cma.set_review_contact` (the contact), cleared by `cma.forget_review_contact_links`; check constraints keep an order id only with `order` and a contact only with `contact`. Matches the definition |

### Linked review

| Field | Value |
|---|---|
| Term | Linked review (nl: Gekoppelde review; `reviews.linked` "Gekoppelde reviews") |
| Key | `linked`; API `linkedOrder`, `linkedContact`, `unlinked` |
| Definition | A counted review whose link level is order or contact. |
| Source | The review's link level |
| Counts / does not count | Counts counted reviews linked to an order or a contact. A review with the level none is not linked |
| Unit and display | A count, with its share of the reviews ("to an order or a contact") |
| Time rule | Day of the review's submission |
| Scope | As Review |
| Equivalent in the source system | None |
| Not to use | "Connected" for a link or for a tenant's reviews connection ("set up", W19); Call link is another term |
| Status | Decided |
| Decided | 25 October 2026; docs/decisions.md, 25 Oct 2026, "A review links to an order when its transaction reference names exactly one of the tenant's orders" and "Definitions: review, review channel, average rating (review score), negative review, linked review and link level" |
| Used by | `reviews.linked`; Customers → Reviews |
| As built today | `cma.review_figures` (`104`) counts the levels order and contact (`linkedOrder`, `linkedContact`) and none (`unlinked`); the tile shows the first two together with their share. Matches the definition |

### Platform facts

Facts about the review platform's own figures, recorded so nobody mistakes them for CMA metrics (docs/decisions.md, 25 Oct 2026, "Definitions: "published review" is a review in the platform's state APPROVED"). Trusted Shops' Control Centre counts the reviews in the states APPROVED and MODERATION and leaves out REJECTED; its score is the simple average of the APPROVED reviews submitted in the last 12 months, apparently cut to two decimals. Customers → Reviews' average rating is per selected period (Average rating), so the two differ by design; which one the review score KPI means is an Open decision for Kira.

## Asset terms

Decided with addition 0008zi (27 October 2026). The tenant's asset register (nl: Assetregister; docs/decisions.md, 2 Nov 2026, "Definitions: Flash's labels after the second review") owns its devices: for Pulse4all Subscriptions the Airtable base "Airtable 2.0", whose rows carry NetSuite ids (the NetSuite Internal ID, read as the device's `ns_internal_id`, is required once `assets.required_refs` names it, and a missing one is then a data issue the CMA flags, addition 0008zn; for Pulse4all Subscriptions the setting is empty until NetSuite holds its devices, Decision log, 3 Nov 2026; which system owns which other field is an Open decision). The CMA mirrors it read-only through the register's API, read by the ingest (addition 0008zj, 27 October 2026: the records changed every `assets_poll_interval_minutes`, default 15, and a full snapshot nightly), with a snapshot of the register's CSV export (docs/import/devices.md) as the fallback, and forecasts what comes due on Assets → Maintenance. A device holds ids, statuses, dates and codes only, never a customer's name, email, phone or address. A tenant's flag for having an asset register is "set up" (`isSetUp`, `is_set_up`), never "connected", as for reviews.

### Device

| Field | Value |
|---|---|
| Term | Device (nl: Apparaat) |
| Key | `device`; API `devices`, `deviceId`; SQL `cma.device`, `cma_read.device` |
| Definition | One record of the tenant's asset register: a serial-numbered unit with its model, market, device status, language, the loan it secures (`pledge_ref`), references and dates. It is tracked when its device status is tracked and the latest full snapshot holds it. |
| Source | The asset register; for Pulse4all Subscriptions the Airtable base "Airtable 2.0", read through its API by the ingest (addition 0008zj: the changed records by the poll, the full snapshot nightly) and loaded in chunks by `cma.ingest_load_device_chunk`, a full snapshot reading the whole table, never a view, and ending with `cma.ingest_mark_devices_missing` in slices (addition 0008zk), or through its CSV export by a person with `cma.load_device_snapshot` (the fallback); both run the one load, `cma.device_rows_apply`, into `cma.device` (one row per register record id and connection) |
| Counts / does not count | Assets → Maintenance counts tracked devices only: a device in a tracked device status that the latest full snapshot holds. A device missing from the latest full snapshot (`source_deleted_at`) and one in a status that is not tracked stay stored and are not forecast |
| Unit and display | A count (`maintenance.devices`, "{n} tracked devices"); the list shows a device by its serial number and its register record id, never a customer's name |
| Time rule | None of its own; a device's dates are dates as the register writes them |
| Scope | The tenant's asset register connections; the filters market, model and scope (in the field, in stock, every tracked device) |
| Equivalent in the source system | A record of the register's device table (Airtable: one row; its record id is `source_id`) |
| Not to use | "Asset" for one unit in a label (the asset register is the system); "AED" in a label or a key (the model is configuration) |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "The device register is owned by the tenant's asset register", "The asset register is read by scheduled API polling" (addition 0008zj), 28 Oct 2026, "The asset sync reads no view", "A full snapshot's final step runs in slices" and "The Airtable adapter's chunks adapt to the database" (addition 0008zk) and "Definitions: Device" |
| Used by | `maintenance.devices`, `maintenance.list.*`; the data-quality checks `device_serial_missing`, `device_serial_duplicate`, `device_model_unmapped`, `device_status_unmapped`, `device_market_unmapped`, `device_customer_ref_invalid`, `field_device_without_subscription_ref`; Assets → Maintenance (`/reports/maintenance`) |
| As built today | `cma.device` (`112`) with `cma.maintenance_items_of` taking the devices of a status with `is_tracked` and no `source_deleted_at`; filled by `cma.device_rows_apply` (`116`, set-based) from the API in chunks, from `assets_load_chunk` rows and halved while a call is slow (`cma.ingest_load_device_chunk`, then `cma.ingest_mark_devices_missing` in slices for a full snapshot, which reads the whole table: `cma.set_connection_settings` refuses `view_id` on an asset register) or, through `cma.device_snapshot_apply`, from a file. Matches the definition |

### Component

| Field | Value |
|---|---|
| Term | Component (nl: Onderdeel) |
| Key | `component`, `component_key`; API `components`, `componentKinds`; SQL `cma.device_component`, `cma.device_component_kind` |
| Definition | A part of a device that comes due on its own, of a kind from the tenant's catalog (Pulse4all: pads and battery), with its serial and its recorded expiry. A component, or the device itself at its end of life (the reserved kind `device`), is a due item. |
| Source | The register's component columns, mapped per kind into `cma.device_component`: by the asset register connection's `device_component` fields for the API read (addition 0008zj; the kind in `ref_system`, each property the Airtable field's id since addition 0008zk) and by the import's map (`docs/import/devices-map.example.json`) for the file import; the kinds are tenant configuration (`cma.device_component_kind`, seed `02` for Pulse4all) |
| Counts / does not count | A due item counts for every active kind the device carries, its model has a maintenance rule for, or every kind while the model is unknown; and the device itself when the register records its end of life. A replaced component (`replaced_at`) does not count, but a kind the register emptied (serial and expiry both empty), whose component is closed with none current, counts as a due item without a due date (basis `unknown`), also when its model has no rule for it, until the register holds the kind again |
| Unit and display | A count per kind (`maintenance.components`); the list names the kinds due ("Components due"); the device's own item reads "Device, end of life" |
| Time rule | Its due date and action date (below) |
| Scope | As Device |
| Equivalent in the source system | The register's component columns (Airtable: `pads_sn`, `pads_expiry_date_calculated`, `battery_sn`, `battery_expiry_date_calculated`) |
| Not to use | "Part" or "consumable" in a label; a vendor's own component word in a key |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "A component serial that differs from the previous snapshot's is an observed replacement" and "Definitions: Component"; 28 Oct 2026, "The Airtable adapter maps by field id", "A component kind whose serial and expiry the register both empties closes the device's current component", "A kind the register holds again after emptying it" and "Definitions: Due date and Component" (addition 0008zk) |
| Used by | `maintenance.components`, `maintenance.by_month`, `maintenance.list.components`; `component_due_unknown`; `cma_read.device_component`, `cma_read.maintenance_due`; Assets → Maintenance |
| As built today | `cma.device_component` (`112`): at most one current row per device and kind; a serial that differs from the stored one closes the old row (`replaced_at`) and inserts a new one (counted in `components_replaced`). A kind the register emptied (serial and expiry both empty) closes the current row with no new one (`cma.device_rows_apply`, `116`; counted in `components_closed`, which counts these closures only); when the register holds the kind again with none current, the same serial (or a missing one on either side) reopens that row (`replaced_at` cleared, the same row) and a different serial inserts a new one; a kind the source does not stage is left as it is. `cma.maintenance_items_of` builds the due items. Matches the definition |

### Device status

| Field | Value |
|---|---|
| Term | Device status (nl: Apparaatstatus) |
| Key | `device_status`, `device_status_key`; API `deviceStatus`; flags `is_in_field`, `is_in_stock`, `is_tracked` |
| Definition | The register's state of a device, mapped to the tenant's catalog of device statuses, each with the flags in the field (at a customer), in stock and tracked (forecast for maintenance). Reporting reads the flags, never a status name. |
| Source | The register's status column, mapped through the catalog's aliases (`cma.device_status_key_of`); the catalog is tenant configuration (`cma.device_status`, seed `02` for Pulse4all) |
| Counts / does not count | Only devices in a tracked status are forecast; the scope filter takes in the field or in stock from the flags. A label no alias holds leaves the device without a status (`device_status_unmapped`), not forecast |
| Unit and display | The status's name from the catalog. "Operational status" (nl Operationele status) is the label of Assets → Installed base's filter on it (URL parameter `f_status`), whose options are the catalog's names. In Transit is a tenant row of the catalog (key `in_transit`, name In Transit, alias `in transit`, not in the field, not in stock, tracked, ordered after Active/Customer), added by a Studio step (addition 0009f, D8) |
| Time rule | As of the latest read (the poll or the nightly snapshot, or a loaded file); no history is kept |
| Scope | As Device |
| Equivalent in the source system | The register's operational status (Airtable: `aed_operational_status`) |
| Not to use | A status name in SQL or code; "connected" or "active" for a device's state |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "Device status is a catalog with the flags" and "Definitions: Device status" |
| Used by | `maintenance.devices`, `maintenance.list.device_status`, the scope filter; `device_status_unmapped`, `field_device_without_subscription_ref`; Assets → Maintenance; the Operational status filter of Assets → Installed base and of its API (`f_status`) |
| As built today | `cma.device_status` (`112`), its flags read by `cma.maintenance_items_of` and `cma.maintenance_bucketed_of`. Matches the definition |

### Due date

| Field | Value |
|---|---|
| Term | Due date (nl: Vervaldatum) |
| Key | `due_on`, `basis`; API `dueOn`, `bases`; basis values `recorded`, `rule`, `unknown` |
| Definition | The date a due item comes due: the component's recorded expiry (basis `recorded`), else the anchor date plus the maintenance rule's interval for the model and kind (basis `rule`), else none (basis `unknown`). The anchor is the day the current component was first seen when it replaced another of its kind on the device (a replacement restarts the rule), else the device's last shipment, else its first. A kind whose component the register emptied (serial and expiry both empty), closed with none current, has no anchor: its due date is none (basis `unknown`), also when the model has no rule for the kind, until the register holds the kind again; then the same serial back reopens the component and keeps its anchor, and another serial is a replacement and restarts the rule. A device's end of life is its recorded date (basis `recorded`). |
| Source | The register's expiry and shipment dates; for a replacement, when the import first saw its serial (`cma.device_component.first_seen_at` of a component with a replaced predecessor); the rule's interval (`cma.maintenance_rule.interval_months`, tenant configuration) |
| Counts / does not count | Every due item has one basis. An item of basis `unknown` has no due date, no action date and no exchange; it is counted apart (`maintenance.unknown_items`, `component_due_unknown`); a kind the register emptied is one of these until the register holds the kind again. A replacement's anchor is the day an import first saw its serial, so its rule-based due date lags the physical swap by up to the time between reads (since addition 0008zj the poll reads the changed records every `assets_poll_interval_minutes`, 15 for Pulse4all Subscriptions) |
| Unit and display | A date in the tenant's date format; the basis as "Recorded expiry", "By rule" or "No due date" |
| Time rule | A date as the register writes it; a replacement's first sighting as a date in the tenant's zone; a month added as Postgres adds months (the 31st of a month plus one month is the last day of the shorter month) |
| Scope | As Device |
| Equivalent in the source system | The register's calculated expiry dates (Airtable: `pads_expiry_date_calculated`, `battery_expiry_date_calculated`) |
| Not to use | "Expiry" for a date the rule worked out; "deadline" |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "A due item's due date is the recorded expiry" and "Definitions: Due date"; 28 Oct 2026, "A component kind whose serial and expiry the register both empties closes the device's current component", "A kind the register holds again after emptying it" and "Definitions: Due date and Component" (addition 0008zk) |
| Used by | `maintenance.list.due_date`, `maintenance.list.basis`, `maintenance.unknown_items`; `component_due_unknown`; `cma_read.maintenance_due`; Assets → Maintenance |
| As built today | `cma.maintenance_items_of` (`112`): the anchor is `first_seen_at` in the tenant's zone for a current component with a replaced row of the same device and kind, else the shipment. Components of the first load keep the shipment. A kind with a closed component and none current is an item of basis `unknown` (`116`; its model's rule or none); a reopened component keeps its `first_seen_at`, so it keeps its anchor. Matches the definition |

### Action date

| Field | Value |
|---|---|
| Term | Action date (nl: Actiedatum) |
| Key | `action_on`; API `actionOn` |
| Definition | The due date less the maintenance rule's lead days for the model and kind: the day to act on a due item. A due item without a rule, and a device's end of life, have no lead days. The month of a due item on Assets → Maintenance is its action date's month. |
| Source | The due date and `cma.maintenance_rule.lead_days` (tenant configuration; 60 for Pulse4all, to confirm, docs/open-decisions.md) |
| Counts / does not count | Every due item with a due date has one; an item of basis `unknown` has none |
| Unit and display | A date in the tenant's date format |
| Time rule | Its month is the calendar month of the date; the current month is the tenant's, in its zone |
| Scope | As Device |
| Equivalent in the source system | None: the register holds no action date |
| Not to use | "Due date" for the action date; "reminder date" |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "A due item's due date is the recorded expiry" and "Definitions: Action date" |
| Used by | `maintenance.by_month`, `maintenance.list.action_date`; `cma_read.maintenance_due`, `cma_read.maintenance_per_month`; Assets → Maintenance |
| As built today | `cma.maintenance_items_of` (`112`). Matches the definition |

### Past due

| Field | Value |
|---|---|
| Term | Past due (nl: Achterstallig; Reports → Flash's count of its items: Items achterstallig; "achterstallig" in every Dutch hint) |
| Key | `past_due`; API bucket `past_due` |
| Definition | A due item whose action date lies before the first day of the tenant's current month. On Assets → Maintenance the Past due column comes before the months; a planned exchange is past due when its first action date is. |
| Source | The action date and the tenant's date today in its zone (`cma.tenant_today_of`) |
| Counts / does not count | Counts every past-due item of a tracked device that the latest full snapshot holds, whatever the horizon. An item stays past due until a later read (the poll, the nightly snapshot or a loaded file) gives it a later due date: a recorded expiry, a replacement (the rule restarts from the day the new serial was first seen) or a later last shipment for the rule |
| Unit and display | A count in the Past due column (`maintenance.past_due`) |
| Time rule | The tenant's current month, in its zone |
| Scope | As Device |
| Equivalent in the source system | None |
| Not to use | "Overdue" (undefined: it is still to define for tasks and tickets, Domains still to define); "late" or "expired" for a past-due item |
| List badge | "Items past due" (nl "Items achterstallig", the term's own words, as the reason text) on Assets → Fleet management (`fleet.badge_items_past_due`; addition 0009v, E5) marks a device listed only for its items past due (Device past due). Decided: 16 Nov 2026, "Definitions: Fleet management (rail page) and Monitoring state describe the built page …" (this PR) |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "Definitions: Past due"; 2 November 2026, "Definitions: Flash's labels after the second review" (addition 0008zn, #214) |
| Used by | `maintenance.past_due`, the bucket `past_due` of `/api/v1/reports/maintenance/rows`; `cma_read.maintenance_due`, `cma_read.maintenance_per_month` (`past_due`); `flash.installed_base.components_past_due`; Assets → Maintenance; Assets → Installed base and Reports → Flash (Installed base: `components_past_due` and the list's `past_due_items`) |
| As built today | `cma.maintenance_items_of` (`112`): `past_due` when the action date is before the month of the tenant's today. Matches the definition |

### Exchange (planned)

| Field | Value |
|---|---|
| Term | Planned exchange (nl: Geplande wissel) |
| Key | `exchange_key`, `exchange_on`, `exchanges`; API `exchanges`, view `exchanges` |
| Definition | The due items of one device whose action dates fall within the bundling window of the earliest one: one exchange, counted once, in the month of that earliest action date. The next item beyond the window starts the device's next planned exchange. |
| Source | The due items' action dates and the setting `assets.bundle_window_days` |
| Counts / does not count | Counts each planned exchange once, in its first action date's month (or Past due). An item of basis `unknown` belongs to no exchange |
| Unit and display | A count (`maintenance.exchanges`), the grid's default view "Planned exchanges" |
| Time rule | The month of the exchange's first action date |
| Scope | As Device |
| Equivalent in the source system | None |
| Not to use | "Exchange" alone for this term: the exchange form is service intake (docs/decisions.md, 12 Oct 2026) and Exchange is a journey of Campaign monitoring (docs/open-decisions.md); "swap", "visit" |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "A due item's due date is the recorded expiry" and "Definitions: Exchange (planned)" |
| Used by | `maintenance.exchanges`, `maintenance.by_month`, `maintenance.total`; `cma_read.maintenance_due`, `cma_read.maintenance_per_month`; Assets → Maintenance |
| As built today | `cma.maintenance_items_of` (`112`): one ordered pass per device in action-date order. Matches the definition |

### Bundling window

| Field | Value |
|---|---|
| Term | Bundling window (nl: Bundelvenster) |
| Key | `assets.bundle_window_days`; API `bundleWindowDays` |
| Definition | The days after a device's earliest action date within which its other due items join the same planned exchange. |
| Source | Tenant setting `assets.bundle_window_days`, a whole number from 0 to 365, default 0 (only items with the same action date bundle); 90 for Pulse4all Subscriptions (seed `02`, to confirm, docs/open-decisions.md) |
| Counts / does not count | An item whose action date is at most the window after the exchange's first action date joins it; a later one starts a new exchange |
| Unit and display | Days ("bundling window {days} days") |
| Time rule | Calendar days |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | "Grace period" |
| Status | Decided |
| Decided | 27 October 2026; docs/decisions.md, 27 Oct 2026, "Definitions: Bundling window" |
| Used by | `maintenance.exchanges`, `maintenance.devices` (the devices line); Assets → Maintenance |
| As built today | `cma.check_tenant_setting` and `cma.maintenance_items_of` (`112`). Matches the definition |

### Pledge list

| Field | Value |
|---|---|
| Term | Pledge list (nl: Pandlijst) |
| Key | `pledge_list`; API `/api/v1/reports/pledge-lists`; copy group `pledges` |
| Definition | The list of the devices that secure one loan, with their values at a valuation date; one .xlsx file holds the lists of every active loan, three tabs per loan, exactly as the file Pulse4all sends every quarter (the same tabs, columns, headers and formats; the format lives in `web/src/lib/pledges.ts`). |
| Source | `cma.pledge_rows_of(tenant, valuation date)`: the devices of the asset register that are pledged devices, with the subscriptions' link and the per-model values; the one implementation of the page, the take and today's file |
| Counts / does not count | Counts every pledged device of an active loan. A device the register no longer holds, one with no loan reference and one whose loan is unknown or inactive are not in the file; the checks before the next file list the ones that need putting right |
| Unit and display | Assets → Pledge lists (`/reports/pledge-lists`): Quarter files, Today and Check before the next file; downloads as .xlsx (`GET /api/v1/reports/pledge-lists/files/{yyyy-mm-dd or today}`), at most 50,000 rows |
| Time rule | Valued at one date: a Quarter file's valuation date, or today in the tenant's zone for today's version (its name ends in preview) |
| Scope | The tenant; needs `pledges.view`, a permission no default role holds |
| Equivalent in the source system | None; the register holds the devices and their loan reference, not the list |
| Not to use | "Collateral list" or "asset list" in a label; a lender's name in a key |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Assets → Pledge lists: the download is exactly the current file" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Assets → Pledge lists; the checks of that page (`unknown_loan`, `no_model_values`, `no_first_shipped`, `no_language`, `customer_ref_invalid`, `no_start_date`) |
| As built today | `cma.pledge_page()`, `cma.pledge_finding_rows(check, limit)` and `cma.pledge_file(date)` (`168`), read by `web/src/app/(shell)/reports/pledge-lists/page.tsx` and the two API routes. Matches the definition |

### Loan

| Field | Value |
|---|---|
| Term | Loan (nl: Lening); in code a pledge loan |
| Key | `pledge_loan`: `key`, `number`, `lender_label`, `area_label`, `name_suffix`, `layout`, `is_active`; SQL `cma.pledge_loan`, `cma.set_pledge_loan` |
| Definition | A loan whose security the pledge lists show: its key is the register's loan reference (the option name of the device's loan field, such as "2"), its number (1 to 999) is the file's LOAN SPV and tab prefix, its lender label, area label and name suffix make the tab names, its layout (1 or 2) the tab's columns, and an inactive loan is left out of the files. |
| Source | The tenant's loan catalog, set in Studio (`tenant.configure`); no value is seeded. The lender label is an investor's name, which is personal data: it lives only in this table and in a Quarter file's frozen copy, never in the repository, a seed, a fixture, a verify output, a log or an audit image (the audit log writes `lender_label_changed` instead) |
| Counts / does not count | A device counts for the loan whose key equals its loan reference and which is active |
| Unit and display | The loan's number; the lender label shows to `pledges.view` holders on the page and in the file's tab names, nowhere else |
| Time rule | None; a Quarter file keeps the labels as they were at its take |
| Scope | The tenant |
| Equivalent in the source system | The register's loan reference (Airtable: `maatje_id`); the register's `spv_id` is not read |
| Not to use | "SPV" or "maatje" in a label or key (the file's header LOAN SPV is its own word); a lender's name anywhere in the repository |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Which loan a device secures is the register's field maatje_id", "Lender names are investors' personal data" and "The audit log keeps no lender label" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | `cma.pledge_rows_of`, Assets → Pledge lists |
| As built today | `cma.pledge_loan` (`168`); `cma.audit_row` leaves `lender_label` out of its images. Matches the definition |

### Pledged device

| Field | Value |
|---|---|
| Term | Pledged device |
| Key | `pledge_ref` on `cma.device`; API `pledgeRef` |
| Definition | A device the register still holds whose loan reference (`pledge_ref`) is an active loan's key. |
| Source | The register's loan field, `maatje_id` (a single select whose option name is the loan's number; the empty option means no pledge), read by the ingest or the CSV import into `cma.device.pledge_ref`; the register owns it, the CMA reads it and never writes it (README, Source of truth) |
| Counts / does not count | A device missing from the latest full snapshot (`source_deleted_at`) does not count; a loan reference that is no id is dropped (`refs_dropped`) and counts for no loan |
| Unit and display | A serial number (SN AED) and its register record id; never a customer's name |
| Time rule | As of the latest read; the Quarter file freezes it at its take |
| Scope | As Device |
| Equivalent in the source system | The device whose `maatje_id` option is set |
| Not to use | "Secured device" or "collateral" in a label |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Which loan a device secures is the register's field maatje_id" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | `cma.pledge_rows_of`, the pledge checks, Assets → Pledge lists |
| As built today | `cma.device.pledge_ref` and the index `device_pledge_idx` (`168`). Matches the definition |

### Quarter file

| Field | Value |
|---|---|
| Term | Quarter file (nl: Kwartaalbestand) |
| Key | `pledge_snapshot`, `pledge_snapshot_row`; API `files` |
| Definition | The pledge list as it stood on a quarter's first day: taken once, frozen, and downloaded again unchanged at any later time. |
| Source | `cma.pledge_snapshot_take`, run in the Flash snapshot job (`web/jobs/snapshot-flash.mjs`) after Flash's take, every minute, on the tenant's local 1 January, 1 April, 1 July or 1 October from `pledges.snapshot_local_time` (default 00:05); `cma.pledge_snapshot_take_current` takes the current quarter's file by hand (`tenant.configure`) |
| Counts / does not count | One file per valuation date and tenant; the rows copy the loan's number, lender label, area label, name suffix and layout, so a later catalog change never alters an old file. A quarter with no pledged device takes no file (`no_pledges`) |
| Unit and display | A row of the Quarter files card: Valuation date, Taken at, Loans, Devices, Download |
| Time rule | The tenant's zone; the valuation date is the quarter's first day |
| Scope | The tenant; `pledges.view` |
| Equivalent in the source system | None |
| Not to use | "Snapshot" in a label for this file (Flash's snapshots are another thing); "export" |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "A quarter file is taken automatically on the first day of each quarter" and "A quarter file keeps its own frozen copy" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Assets → Pledge lists (Quarter files) |
| As built today | `cma.pledge_snapshot` and `cma.pledge_snapshot_row` (`168`): update, delete and truncate are refused and the application holds no write on them; there is no path to delete a quarter file. Matches the definition |

### Valuation date

| Field | Value |
|---|---|
| Term | Valuation date |
| Key | `valuation_date`; API `valuationDate` |
| Definition | The date a pledge list's Months depreciating and Current value are computed for: a Quarter file's first day of the quarter, or today for today's version. |
| Source | `cma.pledge_snapshot.valuation_date`; the tenant's today for today's version |
| Counts / does not count | Months depreciating counts whole months from First Shipment Date to this date |
| Unit and display | A date; a Quarter file's name carries it |
| Time rule | The tenant's zone |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | "As of" (the period bars' word), "report date" |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "A quarter file is taken automatically on the first day of each quarter" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | `cma.pledge_rows_of`; Assets → Pledge lists |
| As built today | Matches the definition |

### Acquisition value

| Field | Value |
|---|---|
| Term | Acquisition value |
| Key | `acquisition_value`; API `acquisitionValue`; SQL `cma.pledge_model_value.acquisition_value` |
| Definition | The value a device is bought at, configured per model; every device of a model has the same one. |
| Source | The tenant's per-model values, set in Studio (`cma.set_pledge_model_value`); a model without values leaves the device's values empty (check `no_model_values`) |
| Counts / does not count | One amount per model; no per-device exception exists |
| Unit and display | An amount with two decimals, in the file's format |
| Time rule | None |
| Scope | The tenant |
| Equivalent in the source system | The file's column of the same name |
| Not to use | "Price" or "cost" in a label |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Values per model, as in the file" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Current value; Assets → Pledge lists |
| As built today | `cma.pledge_model_value` (`168`). Matches the definition |

### Current value

| Field | Value |
|---|---|
| Term | Current value (pledge lists) |
| Key | `current_value`; API `currentValue` |
| Definition | round(Acquisition value − Months depreciating × Depreciation per month, 2), never below 0; empty when the device's model has no values. |
| Source | `cma.pledge_rows_of` |
| Counts / does not count | Six loan-9 units once valued at €7.76 a month now follow their model's rule; no per-device exception is built |
| Unit and display | An amount with two decimals; the page's hint explains the rule |
| Time rule | As of the Valuation date |
| Scope | The tenant; pledge lists only. The word is not used for another figure |
| Equivalent in the source system | The file's column Current value |
| Not to use | "Book value", "residual value" |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Values per model, as in the file" and "Current value is never below 0" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Assets → Pledge lists (Today, the files) |
| As built today | Matches the definition; the valuation rule is to be confirmed (docs/open-decisions.md) |

### Depreciation per month

| Field | Value |
|---|---|
| Term | Depreciation per month (the file's header: Depreciation / Month) |
| Key | `depreciation_per_month`; API `depreciationPerMonth` |
| Definition | The amount a device of a model loses in value for each whole month from its First Shipment Date, configured per model. |
| Source | The tenant's per-model values (`cma.pledge_model_value`), set in Studio |
| Counts / does not count | One amount per model |
| Unit and display | An amount with two decimals |
| Time rule | Per whole month |
| Scope | The tenant |
| Equivalent in the source system | The file's column Depreciation / Month |
| Not to use | "Amortisation" |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Values per model, as in the file" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Current value; Assets → Pledge lists |
| As built today | Matches the definition |

### Months depreciating

| Field | Value |
|---|---|
| Term | Months depreciating (the file's header spells it "Months Depriciating", verbatim) |
| Key | `months_depreciating`; API `monthsDepreciating` |
| Definition | The whole months from a device's First Shipment Date to the Valuation date (age()'s years × 12 + months); 0 without a First Shipment Date or when it lies after the Valuation date. |
| Source | `cma.device.first_shipped_on` and the Valuation date, in `cma.pledge_rows_of` |
| Counts / does not count | A part of a month does not count; a device without a First Shipment Date counts 0 and is listed in the check `no_first_shipped` |
| Unit and display | A whole number |
| Time rule | Calendar months; the tenant's zone for today's version |
| Scope | Pledge lists |
| Equivalent in the source system | The file's column Months Depriciating |
| Not to use | The header's spelling in any label of the UI or the API (the file keeps it, the format being D1's exception) |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Values per model, as in the file" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Current value; Assets → Pledge lists |
| As built today | Matches the definition |

### Receipts

| Field | Value |
|---|---|
| Term | Receipts (pledge lists) |
| Key | `receipts`; API `receipts` |
| Definition | An amount configured per model that the file shows in its Receipts column; it is never a sum of collected payments. |
| Source | The tenant's per-model values (`cma.pledge_model_value.receipts`), set in Studio |
| Counts / does not count | Does not count any payment, renewal or order; the CMA does not read payments (README, Source of truth) |
| Unit and display | An amount with two decimals |
| Time rule | None |
| Scope | Pledge lists only |
| Equivalent in the source system | The file's column Receipts |
| Not to use | "Payment", "paid" (they mean what NetSuite owns; Paid, paid time of a person, is another term under Time terms) |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Values per model, as in the file" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Assets → Pledge lists |
| As built today | Matches the definition |

### In Storage

| Field | Value |
|---|---|
| Term | In Storage (pledge lists) |
| Key | `in_storage` (the page's count of devices); the file's Customer ID cell |
| Definition | The file's Customer ID of a pledged device for which the register holds no customer reference; otherwise the Customer ID is the customer reference. |
| Source | `cma.device.customer_ref` in `cma.pledge_rows_of` |
| Counts / does not count | A customer reference that is no id gives an empty Customer ID, not In Storage, and the check `customer_ref_invalid`; a Customer ID with a leading zero stays text |
| Unit and display | The words "In Storage" in the file; a count in the Today card's In Storage column |
| Time rule | As of the Valuation date's rows |
| Scope | Pledge lists; not the device status In Stock |
| Equivalent in the source system | The file's own convention |
| Not to use | "In stock" (a device status flag, Device status); "Storage" (the rail page of Assets, which counts devices by the Device status flag in stock) |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Where an AED is: its Customer ID, or In Storage" and "An invalid customer reference gives an empty Customer ID" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | Assets → Pledge lists |
| As built today | Matches the definition |

### Language

| Field | Value |
|---|---|
| Term | Language (device; nl: Taal) |
| Key | `language`; SQL `cma.device.language`, `cma.device_language_alias`, `cma.device_language_code_of` |
| Definition | A device's language as a two-letter code (lower case in the database), mapped from the register's language field through the device language alias catalog; the pledge file writes it in capitals (EN). Null when the label is empty or no alias maps it. |
| Source | The register's language field (a single select such as "English", or text), matched lower-cased and trimmed against the tenant's aliases (`cma.set_device_language_alias`, `tenant.configure`), as models, statuses and markets are mapped; the label stays in `raw` |
| Counts / does not count | An unmapped label leaves the language empty and is counted in the load's answer as `unmapped_language` (not in the run's counts); the page's check `no_language` lists those devices. The register's `language_ns_id` is not read |
| Unit and display | A code in capitals in the pledge file |
| Time rule | As of the latest read |
| Scope | As Device; the Installed base Language filter is not built yet |
| Equivalent in the source system | The register's language field (Airtable: `language`) |
| Not to use | "Locale" for a device's language (a review channel's locale is another term) |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Language is the register's language field" and "Definitions: "Pledge list", "Loan", ..." (addition 0009j) |
| Used by | `no_language`; Assets → Pledge lists |
| As built today | `cma.device.language` and the alias table (`168`); the 0009f D3 data prerequisite is met for the import. Matches the definition |

### Debt status

| Field | Value |
|---|---|
| Term | Debt status (device; nl: Schuldstatus) |
| Key | SQL `cma.device.debt_status_key`, `cma.device_debt_status`, `cma.device_debt_status_alias`; the Installed base's dim `debt_status` (a debt status's key, or `none`); the device import's staging column `debt_status` |
| Definition | The asset register's word for a device whose maintenance waits on a debt: one of the tenant's debt statuses (In debt collection, Write off + restart, To be submitted, Check first for Pulse4all Subscriptions), or none. It is not a payment state. |
| Source | The register's `debt_status` field (Airtable 2.0, Installed Base; a single select), matched lower-cased and trimmed against the tenant's aliases (`cma.set_device_debt_status_alias`, `tenant.configure`) like models and statuses; the register owns it, the CMA only reads it, and the label stays in `raw` |
| Counts / does not count | An empty field is no debt status; a label no alias maps leaves the key empty and is counted in the load's answer as `unmapped_debt_status` (not in the ingest's run counts) and in the finding `device_debt_status_unmapped`. A device not in the field with a label keeps its key but is not counted as Under a debt status |
| Unit and display | The status's name in Reports → Maintenance (the selector and a device's row) and in the Installed base (selector, breakdown, records and files); ids and statuses only, no amount and no name |
| Time rule | As of the latest read of the register |
| Scope | Devices; the processing purpose is the tenant's maintenance planning and installed base, shown per device next to the customer reference to `reports.view` or `performance.team`, pseudonymised and financial |
| Equivalent in the source system | The register's field `debt_status` |
| Not to use | "Payment status", "dunning", "in arrears", "Paused" alone; Juo's Payment state and NetSuite's dunning stage stay their own terms |
| Status | Proposed for Kira |
| Decided | docs/decisions.md, 23 Nov 2026, "All four debt status labels ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `flash.installed_base.under_debt_status`, `maintenance.paused_devices`, `data_quality.device_debt_status_unmapped`; Reports → Maintenance, Reports → Installed base, Flash's Installed base tab, Reports → Data quality |
| As built today | `226` (addition 0009zm); the statuses and aliases are set in Studio (docs/import/devices.md, Debt status), none is seeded. Matches the definition |

### Pauses maintenance

| Field | Value |
|---|---|
| Term | Pauses maintenance (a debt status's setting) |
| Key | `pauses_maintenance`; SQL `cma.device_debt_status.pauses_maintenance` (default true), `cma.set_device_debt_status` |
| Definition | Whether a device under this debt status gets no maintenance until the register empties the field or the device comes back. All four of Pulse4all Subscriptions' labels do. |
| Source | Tenant configuration (Studio), not the register |
| Counts / does not count | A debt status that does not pause maintenance still counts as Under a debt status; it leaves no device out of Maintenance's default |
| Unit and display | A flag; not shown on a page |
| Time rule | As of the latest read |
| Scope | Devices in the field |
| Equivalent in the source system | None |
| Not to use | "Suspended" or "blocked" for the pause |
| Status | Proposed for Kira |
| Decided | docs/decisions.md, 23 Nov 2026, "All four debt status labels ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `maintenance.paused_devices`; Reports → Maintenance |
| As built today | `cma.maintenance_items_of` (`226`). Matches the definition |

### Maintenance paused

| Field | Value |
|---|---|
| Term | Maintenance paused (device; nl: Onderhoud gepauzeerd) |
| Key | `maintenance_paused` (SQL, a row's field), `maintenancePaused` and `maintenancePausedDevices` (API); the page answer's `maintenance_paused_devices`; the metric `maintenance.paused_devices` |
| Definition | A device is Maintenance paused when its debt status pauses maintenance and its device status is in the field; a device that comes back leaves the pause. Its items stay in the forecast; Maintenance's default filter leaves them out. |
| Source | `cma.maintenance_items_of` from `cma.device.debt_status_key`, `cma.device_debt_status.pauses_maintenance` and the device status's `is_in_field` |
| Counts / does not count | The count of tracked devices of the scope, market and model that are paused ignores the debt filter; a device in stock is never paused |
| Unit and display | The mark "Maintenance paused" on a device's row, and the line "{n} devices under a debt status are left out" under the counts while the default filter holds |
| Time rule | As of the latest read of the register |
| Scope | Reports → Maintenance; the forecast's figures keep every item |
| Equivalent in the source system | None |
| Not to use | "Paused" alone; Juo's paused (a subscription's status) and Flash's Paused subscriptions and Paused customers are other terms |
| Status | Proposed for Kira |
| Decided | docs/decisions.md, 23 Nov 2026, "All four debt status labels ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `maintenance.paused_devices`; Reports → Maintenance |
| As built today | `226` and `web/src/lib/maintenance.ts`. Matches the definition |

### Maintenance's Debt status filter

| Field | Value |
|---|---|
| Term | Debt status filter (Reports → Maintenance; nl: Schuldstatus) |
| Key | The address key `debt` and the API parameter `debt`: `unpaused`, `none`, `any`, `all`, or a debt status's key; `cma.maintenance_debt_matches`. Installed base's selector: `none`, `any` or a key (the address key `f_debt_status` on the dim `debt_status`) |
| Definition | Maintenance: All devices (`all`), **Maintenance not paused** (`unpaused`, the default), **Without a debt status** (`none`), With a debt status (`any`), or one status. Installed base: Without a debt status (`none`), With a debt status (`any`) or one status; there is no Maintenance not paused there. **Maintenance not paused** keeps every device that is not Maintenance paused: one without a debt status, one under a debt status that does not pause maintenance, and one under a debt status whose device status is not in the field (in stock, say). **Without a debt status** keeps only the devices without a debt status (`cma.device.debt_status_key` null, an unmapped label included), on both pages in the same meaning. While every debt status pauses maintenance and the register gives labels to devices in the field only, the two hold the same devices; they part as soon as either stops being true. |
| Source | The address or the API's `debt`; checked against the tenant's catalog by `cma.assert_maintenance_debt` (CMA04); the API leaves out `debt` for every device, as before |
| Counts / does not count | Maintenance not paused leaves out only the devices that are Maintenance paused (the line "{n} devices under a debt status are left out" counts them); Without a debt status leaves out every device with a debt status, also one under a status that pauses nothing and one in stock that keeps its label |
| Unit and display | A selector with the keycap B on Maintenance |
| Time rule | As of the latest read |
| Scope | Reports → Maintenance and its API; the Installed base and Flash's Installed base tab for the other selector |
| Equivalent in the source system | None |
| Not to use | "Without a debt status" for Maintenance's default, which is Maintenance not paused; "Unpaused" or "Not paused" alone (the subscription app's paused is another term) |
| Status | Proposed for Kira; the default's name Maintenance not paused, and Without a debt status as its own value on both pages, accepted by Martin on 23 Nov 2026 |
| Decided | docs/decisions.md, 23 Nov 2026, "Maintenance's Debt status selector ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `maintenance.paused_devices`, `flash.installed_base.under_debt_status`; Reports → Maintenance, Reports → Installed base |
| As built today | `maintenance_debt_matches` (`226`) and `web/src/components/MaintenanceFilters.tsx`. Matches the definition |

### Under a debt status

| Field | Value |
|---|---|
| Term | Under a debt status (Installed base; nl: Met een schuldstatus) |
| Key | `flash.installed_base.under_debt_status`; the measure `under_debt_status` |
| Definition | The devices in the field that have a debt status, whatever it pauses. |
| Source | `cma.device.debt_status_key` and the device status's `is_in_field`, in `cma.flash_compute_of` |
| Counts / does not count | A device in stock is never counted, whatever its label; an unmapped label counts as without a debt status |
| Unit and display | A count: a tile on the Installed base and on Flash's Installed base tab, and a breakdown by debt status |
| Time rule | As of the take, or live |
| Scope | The Installed base, in every set; its definition version is `0009zm` |
| Equivalent in the source system | None |
| Not to use | "Paused" for this count |
| Status | Proposed for Kira |
| Decided | docs/decisions.md, 23 Nov 2026, "All four debt status labels ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `flash.installed_base.under_debt_status`; Reports → Installed base, Flash |
| As built today | `226` (`cma.flash_overviews`, `cma.flash_compute_of`). Matches the definition |

### device_debt_status_unmapped

| Field | Value |
|---|---|
| Term | Devices with an unknown debt status (the finding `device_debt_status_unmapped`) |
| Key | `device_debt_status_unmapped`; Data quality sort 305 |
| Definition | A device whose register gives a debt status label that no alias maps; the value is the label. |
| Source | `cma.data_quality_assets_checks`; `cma.device.raw` and `cma.device.debt_status_key` |
| Counts / does not count | An empty field is never a finding; such a device counts as without a debt status until the alias exists and the next load reads it |
| Unit and display | A count and a list on Reports → Data quality |
| Time rule | As of the latest read |
| Scope | Tenants with an asset register set up |
| Equivalent in the source system | None |
| Not to use | "Unknown" for a label that is empty |
| Status | Proposed for Kira |
| Decided | docs/decisions.md, 23 Nov 2026, "All four debt status labels ..." and "Definitions: Debt status (nl Schuldstatus), ..." (addition 0009zm; Martin; this PR) |
| Used by | `data_quality.device_debt_status_unmapped`; Reports → Data quality |
| As built today | `226`; fixed in the asset register (an alias in the CMA's catalog, or the label in the register). Matches the definition |

## Subscription terms

Proposed with addition 0008zl (28 October 2026), for Kira to confirm. The tenant's subscription app owns a store's subscriptions and their events: for Pulse4all Subscriptions that is Juo on each Shopify store, one connection and one key per store, the GB store first. The CMA mirrors them read-only, read by the ingest by polling only (Juo has no webhook topic for a failed renewal), so that it can report churn (KPI 4) and each subscription's payment state; Reports → Flash (Subscriptions) shows them. A subscription holds ids, statuses, codes, counts, amounts and times only, never a customer's name, email, phone, address, payment detail or free-text reason. Payment state is Juo's renewal state of a subscription, not a payment in NetSuite: payments, days to pay and dunning stages stay NetSuite's (README, Source of truth). The mirror also holds each subscription's lines (Subscription line), the store's catalog (Product variant), the billing events (Billing event, with Chargeback, Return code, Refund and Invoice renewal), more event types (Subscription event types) and the CMA's own Observed subscription changes, proposed with addition 0009za (18 November 2026, brief B39 Part A) for Kira to confirm. Placeholder store, a store's connection kept switched off until the store sells, is Decided (20 November 2026, Martin).

### Subscription

| Field | Value |
|---|---|
| Term | Subscription (no Dutch label for the term in `copy.ts`; the connection kind says "Abonnementen") |
| Key | `subscription`; SQL `cma.subscription`, `cma_read.subscription`; columns `source_id`, `customer_source_id`, `status`, `current_cycle`, `next_billing_at`, `billing_interval`, `billing_interval_count`, `amount_per_cycle`, `currency`, `payment_instrument_type`, `source_number`, `min_cycles`, `max_cycles`, `discount_count`, `line_count`, `device_units`; the fields `status`, `amount_per_cycle`, `currency`, `billing_interval`, `billing_interval_count` and `next_billing_at` of Reports → Flash's subscriptions rows (`/api/v1/reports/flash/rows`, snake_case, convention 3's exception) |
| Definition | One subscription of a store's subscription app (Juo), one row per subscription and connection: its store customer's id, status, cycle, next billing time, billing interval, amount per cycle and currency, the type of its payment instrument and its times. A subscription the latest full read no longer returns stays stored and is marked missing (`source_deleted_at`). |
| Source | The subscription app; for Pulse4all Subscriptions Juo's Admin API (`GET /subscriptions`, the payment method expanded for its instrument's type only), read by `ingest-poll-subscriptions` (the subscriptions the store's events touched, every `subscriptions_poll_interval_minutes`, default 5) and by the nightly full read in `ingest-reconcile` (also `ingest-backfill --object subscription`), written by `cma.ingest_upsert_subscriptions`. The store customer's id joins `cma.commerce_customer.source_id` of the store whose handle is the connection's account id up to its first dot. Only whitelisted fields are read: a name, email, phone, address, payment detail or custom attribute never reaches a row |
| Counts / does not count | Counts one row per subscription and connection that the latest full read still returns (`source_deleted_at` empty). A subscription missing from the latest full read stays stored and is not counted. The amount per cycle is the sum of the total prices of the items Juo has not canceled, as Juo states them, in the subscription's currency. A subscription whose customer the store's customers do not hold is still counted (the run's `customers_unmatched`) |
| Unit and display | A count of subscriptions; an amount in the subscription's currency (two decimals); Reports → Flash (Subscriptions) shows them, and a page shows a subscription by its Juo id and its status, never a customer's name or email; Reports → Flash's list labels the next billing Next billing (nl: Volgende verlenging), the billing interval Billing interval (nl: Cyclusinterval) and the amount per cycle Amount per cycle (nl: Bedrag per cyclus), and a billing cycle is "cyclus" in every Dutch label (Cycles: Cycli; Cycle: Cyclus) |
| Time rule | Instants as Juo writes them (`source_created_at`, `next_billing_at`, `canceled_at`, `source_updated_at`); `paused_at` is when the current pause began (Juo's time, else the latest pause event; empty unless paused). The day a report puts a subscription on is decided with the first report |
| Scope | The tenant's connections of the kind `subscriptions`, one per store (the GB store is the pilot). The store is the tenant's commerce store whose handle is the connection's account id up to its first dot; a connection whose handle has no store is refused (`store_not_configured`) |
| Equivalent in the source system | A subscription of Juo's Admin API (`GET /subscriptions`; Juo's admin shows the counts per status). Juo's help article: not checked (juo.dev was out of reach when built) |
| Not to use | "Subscription" for a webhook subscription (Shopify's `webhookSubscriptions`, Aircall's webhook): say webhook, as System health's label "Shop webhooks check" does (Gaps D33, I7); Pulse4all Subscriptions is a business line's name, not this term |
| Status | Proposed (for Kira to confirm) |
| Decided | 28 October 2026 (Proposed); docs/decisions.md, 23 Nov 2026, "Juo's legacy status moves …" (addition 0009zk, this PR); 28 Oct 2026, "Juo is read directly by the ingest for a store's subscriptions and their events", "One Juo connection and one Admin API key per store", "The Juo connection's store is the tenant's commerce store", "No personal data and no free-text reason is read from Juo", "Definitions: the System health label of Shopify's webhook check" and "Definitions: Subscription, Subscription status, Payment state and Failed renewal" (addition 0008zl); 2 November 2026, "Definitions: Flash's labels after the second review" and "Definitions: Flash's rows answer in snake_case" (addition 0008zn, #214); 18 November 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `flash.subscriptions.*` (the Subscriptions overview of Reports → Flash and its files); `cma.subscription`, `cma_read.subscription`, `cma.ingest_upsert_subscriptions`, `cma.ingest_mark_subscriptions_missing`; the job `subscriptions_poll`; the data map's tables `subscription_line`, `subscription_product_variant`, `billing_event` and `subscription_change` (`docs/datamap/catalog.json`); the connection kind `subscriptions`; the data map's domain `subscriptions` (`docs/datamap/catalog.json`) |
| As built today | `cma.subscription` (`118`): one row per `source_id` and connection, unique per tenant; `status` one of the seven of Subscription status; `amount_per_cycle` numeric(14,2); `payment_instrument_type` one of the eight codes of Payment instrument, empty when Juo did not expand the payment method; `raw` a fixed set of keys with scalar values and no @ (`cma.subscription_raw_ok`); ids checked by `cma.subscription_id_ok`; the application never deletes a row. `cma.ingest_upsert_subscriptions` takes at most 500 (a stale guard on Juo's update time) and a full read ends with `cma.ingest_mark_subscriptions_missing` in slices. `119`'s Z1 reads every row for an email pattern. Since `202` (addition 0009za, B39a): `source_number` (Juo's own sequence number such as #2502, so staff can find the subscription in Juo's admin; not a device serial), `min_cycles` and `max_cycles` (the billing policy's, else the highest of its lines'; null when Juo states none), `discount_count` (how many discounts, never a code or a value), `line_count` (its lines Juo has not canceled) and `device_units` (Device units: the facts' refresh fills it from the Variant mapping since addition 0009ze, null while a recurring line is unmapped); the subscription is always read with its lines, canceled ones included (`includeCanceledItems`), stored as Subscription line; `cma.ingest_upsert_subscriptions` has a run-taking form that writes the Observed subscription changes, and the two-argument form stays as its wrapper. Matches the definition |

### Subscription status

| Field | Value |
|---|---|
| Term | Subscription status (no Dutch label in `copy.ts`) |
| Key | `status` of `cma.subscription`; `status_from` and `status_to` of `cma.subscription_event`; values `active`, `paused`, `canceled`, `expired`, `failed`, `merged`, `never-subscribed` |
| Definition | Juo's own status of a subscription, in Juo's words (convention 2): active, paused, canceled, expired, failed, merged or never-subscribed. The CMA stores it as Juo gives it, Juo's `cancelled` written `canceled` and `NEVER_SUBSCRIBED` written `never-subscribed`. |
| Source | Juo's `status` on a subscription (lower case) and on a status event (upper case: `previousStatus`, `data.status` and `data.input.status`; in the legacy shape `data.status` is the new status), read by the poll and the nightly full read; Juo's own move to failed arrives as an update from active to failed by the system |
| Counts / does not count | Every subscription has one status. A subscription with status merged or never-subscribed is stored and has no payment state. The status is Juo's fact: no CMA rule changes it, and a subscription the latest full read no longer returns keeps its last status with `source_deleted_at` set. When Juo sets failed, and whether its retries continue, is an Open decision |
| Pulse4all's meanings | Beside Juo's words, never instead of them: active and failed hold devices, paused holds none, canceled means the devices are returned and the warehouse confirmed receipt, expired is unused (Bas, 5 November 2026). They are tenant configuration (`flash.device_holding_statuses`, `subscription.status_meanings`) and show in Flash's hints; Juo's words are unchanged (addition 0008zt) |
| Unit and display | Juo's word in lower case; no label rewords it |
| Time rule | As of the latest read of the subscription (the poll when an event touched it, else the nightly full read); the events `canceled`, `paused`, `resumed`, `reactivated` and `status_changed` hold the moves (`status_from`, `status_to`, `occurred_at`; a legacy `status_changed` has no `status_from`) |
| Scope | As Subscription |
| Equivalent in the source system | Juo's subscription `status` (Admin API) |
| Not to use | "Cancelled" (Juo's spelling) in a key or a label: the CMA says canceled; Cancellation is another term, still to define (Customers → Cancellations counts cancellation requests, not statuses); "active" for a device's state (Device status) |
| Status | Proposed (for Kira to confirm) |
| Decided | 28 October 2026 (Proposed); docs/decisions.md, 28 Oct 2026, "Juo is read directly by the ingest for a store's subscriptions and their events" and "Definitions: Subscription, Subscription status, Payment state and Failed renewal" (addition 0008zl); 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …" (addition 0008zt, #233) |
| Used by | `cma.subscription.status`, `cma.subscription_event.status_from` and `status_to`, `cma_read.subscription`, `cma_read.subscription_event`, `cma.subscription_payment_state_of`; `flash.subscriptions.active_subscriptions`, `flash.subscriptions.paused_subscriptions`, `flash.subscriptions.holding_subscriptions`; `subscription.status_meanings`; Reports → Flash (Active subscriptions, with the statuses in its hints) and its files |
| As built today | `cma.subscription.status` written by `cma.ingest_upsert_subscriptions`, which refuses a status outside the seven (`CMA04`); the events `canceled`, `paused`, `resumed` and `reactivated` carry `status_from` and `status_to`, a `status_changed` of the new shape has both; one of Juo's legacy shape (every update before 28 January 2026: the new status at the top level, no input) has `status_to` and no `status_from` (an update without a status, or with the same one as its previous, is no event of the CMA). Matches the definition |

### Payment state

| Field | Value |
|---|---|
| Term | Payment state (nl: Betaalstand); Charged back (nl: Teruggeboekt), Awaiting payment (nl: Wacht op betaling), both proposed for Kira |
| Key | `payment_state`; values `paid`, `in_retry`, `failed`, `charged_back`, `awaiting_payment`, `paused`, `canceled`; `retry_cycle`, `retry_since`, `last_attempt`, `state_since`, `overdue`, `chargeback_return_code`, `amount_at_risk`, `currency`; SQL `cma.subscription_payment_state_of` (the tenant, or the tenant with a subscription set), `cma.payment_states()` (the states in their worst-first order), `cma_read.subscription_payment_state`; the field `payment_state` of Reports → Flash's subscriptions rows (`/api/v1/reports/flash/rows`, snake_case, convention 3's exception) |
| Definition | Per subscription, Juo's renewal state of it, one of seven: Paid (status active, nothing open), In retry (status active, with a failed renewal of a cycle that no renewal of that cycle or a later one follows), Charged back (status active, the store order of its latest renewal, the highest cycle, or without a renewal its purchase's order, was charged back), Awaiting payment (status active, the latest invoice placed for a renewal with no paid invoice of it; `overdue` once an overdue invoice came), Failed (status failed), Paused (status paused) and Canceled (status canceled or expired). In that order of precedence for an active subscription: In retry, Charged back, Awaiting payment, Paid. The worst state over several subscriptions is failed, charged_back, in_retry, awaiting_payment, paused, paid. It is Juo's renewal state, not a payment in NetSuite, which still owns payments, days to pay and dunning stages. |
| Source | `cma.subscription`, `cma.subscription_event` (its `renewed` and `renew_failed` events; where either lacks its cycle, a renewal after the failure closes it) and, since 0009ze, `cma.billing_event` (chargebacks linked by store order, and the invoice events), computed at read time by `cma.subscription_payment_state_of(tenant)` (or `(tenant, subscriptions)`, the same derivation for the given subscriptions) with no call to Juo |
| Counts / does not count | One state per subscription the latest full read still returns (`source_deleted_at` empty) whose status is active, paused, canceled, expired or failed; a subscription with status merged or never-subscribed has none, and neither has one missing from the latest full read. Failed stays status-based: Juo moves most charged-back subscriptions to failed itself, so a failed subscription carries the chargeback's return code as `chargeback_return_code` (its reason), and Charged back is only an active subscription Juo left active. Awaiting payment exists only in a store that has invoice events (GB, DE and NL on 20 November 2026); elsewhere no subscription has it. Canceled covers the statuses canceled and expired and is kept apart from Cancellation: Customers → Cancellations counts cancellation requests, and Cancellation stays under Domains still to define. Paid is not a NetSuite payment: an invoice's payment status, days to pay and dunning stage are NetSuite's (README, Source of truth) |
| Unit and display | A count per state; In retry also gives the open failure's cycle, its first failure and its highest attempt; `state_since` is when the state began (the first failure, the chargeback, the invoice placed, or the status change), `overdue` is true for an Awaiting payment with an overdue invoice, and Amount at risk the amount at stake; Reports → Flash (Subscriptions) shows the state per subscription and a count per state, and Customers → Payments shows five of the states (not Paused and Canceled) as tiles with their share, in a cross table by payment instrument and as the list's state filter (nl: Betaalstand, apart from an order's financial status, "Financial status", nl "Financiële status") |
| Time rule | As of now: computed from the stored rows at each read, with no state history (the events are the history). A subscription is as fresh as its last read: every `subscriptions_poll_interval_minutes` (default 5) when an event touched it, else the nightly full read; the take `cma.subscription_take` holds the state as of its last refresh |
| Scope | As Subscription |
| Equivalent in the source system | None: the CMA's own derivation from Juo's status, its renewal events, chargebacks and invoice events. HubSpot's warehouse object `juo_subscription` has a field "Payment state" with another meaning; the CMA never reads or writes it |
| Not to use | "Payment status" and "dunning stage" (NetSuite's words for invoices and payments; README, Source of truth), so an order's payment status as the store states it is labelled Financial status (nl: Financiële status) on Reports → Flash; "failed payment" (Failed renewal); "paid" for a payment in NetSuite, since Paid here is Juo's renewal state; Paid (time), a person's time in paid statuses under Time terms, is another term and never a payment state |
| Status | Proposed (for Kira to confirm); Charged back and Awaiting payment are Proposed with addition 0009ze, and Awaiting payment's meaning changed then from a renewal by draft order (Mollie) to invoice renewals |
| Decided | 28 October 2026 (Proposed); docs/decisions.md, 28 Oct 2026, "Each subscription has a payment state, one of six" and "Definitions: Subscription, Subscription status, Payment state and Failed renewal" (addition 0008zl); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214); 2 November 2026, "Definitions: Flash's labels after the second review" and "Definitions: Flash's rows answer in snake_case" (addition 0008zn, #214); 20 November 2026, "Charged back is built and Failed stays status-based", "Awaiting payment is built from invoice events", "The order of payment states for the worst state is failed, …" and "Definitions: Payment state gains Charged back …" (addition 0009ze, this PR) |
| Used by | `cma.subscription_payment_state_of` (both forms), `cma.payment_states()`, `cma_read.subscription_payment_state`, `cma.subscription_take`; the installed base's records (`cma.flash_rows_of`, the page's subscriptions only); the worst state of Customers → Active's list (`cma.active_rows_of`) and its mix (`cma.active_rest_body_of`); the breakdown by payment state of `flash.subscriptions.*`; Reports → Flash (Subscriptions) and its files (KPI 4 and the device's subscription status come later: docs/open-decisions.md); `cma.payments_page`, `cma.payment_rows`; Customers → Payments |
| As built today | `cma.subscription_payment_state_of(tenant)` and its overload `(tenant, subscriptions)` (`210`, dropped and created from `118` and `148`, four columns more after the old nine): Failed for status failed (with the return code of a linked chargeback), Paused, Canceled, In retry, Charged back and Awaiting payment as above, else Paid; `amount_at_risk` is the amount per cycle while In retry, Failed, Charged back or an overdue Awaiting payment, in the subscription's `currency`. `cma_read.subscription_payment_state` reads it through a `SECURITY DEFINER` reader function and gains the new columns at its end. `cma.flash_rows_of` reads the overload for the page's subscriptions only. `211` A7 proves the result equal to `118`'s and `148`'s row for row but where a new state applies. Matches the definition |

### Failed renewal

| Field | Value |
|---|---|
| Term | Failed renewal (nl: Mislukte verlenging) |
| Key | `renew_failed` (`cma.subscription_event.event_type`); `cycle_index`, `attempt`, `error_code`, `reason_code` |
| Definition | A renewal attempt of a subscription that Juo reports as failed, with its cycle, its attempt, an error code and a reason code (Juo's event `subscription:renew-failed`, stored as `renew_failed`). The error message is never read. |
| Source | Juo's event `subscription:renew-failed`, read by the poll (`GET /events` for the category subscription, after its cursor less five minutes) and by `ingest-backfill --object subscription_event`: `cycleIndex`, `attempt`, `errorCode` (upper case, kept as a code), `reason` (kept only as a code of a fixed list, today `billing-attempt-failed`), the event's id and time |
| Counts / does not count | One row per event, append-only. A failed renewal is open until a renewal of that cycle or a later one follows it, and an open one on an active subscription makes it In retry. On a subscription whose status is not active it changes no payment state: Failed, Paused and Canceled show their status. The error message, a free-text reason and any detail of the payment are not read |
| Unit and display | A count of events per type and cycle; a code shows as the code, never a message; Reports → Flash (Payments, kind renewal) counts them as Failed renewals (nl: Mislukte verlengingen) |
| Time rule | `occurred_at`, the instant Juo reports; the poll reads again from five minutes before its cursor, so the overlap stores nothing twice |
| Scope | As Subscription |
| Equivalent in the source system | Juo's event `subscription:renew-failed` (severity problem); HubSpot's copy of Juo's events stays as it is and is not read for this |
| Not to use | "Failed" alone for it (Failed is the payment state of status failed: a failed renewal on an active subscription is In retry); "failed payment" and "dunning" (NetSuite's words, README, Source of truth) |
| Status | Proposed (for Kira to confirm) |
| Decided | 28 October 2026 (Proposed); docs/decisions.md, 28 Oct 2026, "The ingest polls Juo and takes no webhooks from it", "No personal data and no free-text reason is read from Juo" and "Definitions: Subscription, Subscription status, Payment state and Failed renewal" (addition 0008zl); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214); 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …" (addition 0008zt, #233) |
| Used by | `cma.subscription_event` (`event_type` `renew_failed`), `cma_read.subscription_event`, `cma.subscription_payment_state_of` (In retry with `retry_cycle`, `retry_since` and `last_attempt`); `flash.payments.failed_renewals`; Reports → Flash (Payments) and its files |
| As built today | `cma.subscription_event` (`118`): `event_type` `renew_failed` with `cycle_index`, `attempt`, `error_code` (a code of letters, digits and `_`) and `reason_code` (a lower case code, at most 60), written by `cma.ingest_upsert_subscription_events` (an event already held is left as it is, and the application never updates or deletes one); the adapter reads no error message and counts a reason outside its fixed list as `reason_dropped`. Since `202` (addition 0009za) `cma.subscription_event` holds 21 types (the seven of 0008zl and the fourteen of Subscription event types) and the adapter reads two event families, each with its own query and backfill cursor: the subscription family (`category:subscription`; Juo's renewal notice is not read, Decision log, 19 Nov 2026) and the billing family, stored in `cma.billing_event` (Billing event). `renew_failed` and its payment-state rule are unchanged. Matches the definition |

### Subscription line

| Field | Value |
|---|---|
| Term | Subscription line (nl: Abonnementsregel) |
| Key | `subscription_line`; SQL `cma.subscription_line`, `cma_read.subscription_line`; columns `source_id`, `subscription_source_id`, `product_source_id`, `variant_source_id`, `quantity`, `amount_per_cycle`, `currency`, `billing_interval`, `billing_interval_count`, `min_cycles`, `max_cycles`, `recurring_cycle_limit`, `canceled_at`, `first_seen_at`, `synced_at`, `source_deleted_at`; `line_count` of `cma.subscription`; `recurring_quantity` (a field of Observed subscription change); the run counts `lines_new` and `lines_missing`; Juo's field (adapter only) `recurringCycleLimit` |
| Definition | One line of a subscription: a product variant, a quantity and the line's amount per cycle, billed every cycle (recurring) or, with `recurring_cycle_limit` 1, once (a one-time add-on). A line Juo has canceled stays stored with its `canceled_at`. |
| Source | Juo's subscription `items[]` (`GET /subscriptions` with `includeCanceledItems=true`): the item's id, product and variant ids, quantity, `totalPrice` (the line's amount per cycle, as Juo states it), the billing policy's interval, count, `minCycles` and `maxCycles`, `recurringCycleLimit` and `canceledAt`; the currency is the subscription's. Read with every subscription (the poll for the subscriptions its events touched, the nightly reconcile for all, `ingest-backfill --object subscription`) and written as a set per subscription by `cma.ingest_upsert_subscription_lines`. A line's title, subtitle and custom attributes are never read |
| Counts / does not count | One row per line, subscription and connection, canceled lines included; `line_count` of a subscription counts the lines Juo has not canceled. A line the subscription's latest read no longer holds stays stored and gets `source_deleted_at` (it comes back clearing it); the application never deletes a line. A subscription whose read is stale (older than the stored one) keeps its lines as they were |
| Unit and display | A count of lines; an amount in the subscription's currency (two decimals), never added across currencies; shown by the Juo subscription id and the variant's ids, never a customer's name or email |
| Time rule | `canceled_at` as Juo states it; `first_seen_at` and `synced_at` are the CMA's own read times |
| Scope | As Subscription |
| Equivalent in the source system | An item of a Juo subscription (Admin API `items[]`). Juo's help article: not checked |
| Not to use | "Line" alone for it: Line (key `line`) is the Aircall number of a call (Call terms); say Subscription line wherever both could be meant, and never "item" or "product" for a line in a label (Juo's `items[]` stays in the adapter). The recurring part is Juo's `recurringCycleLimit` null; "add-on" means a line with `recurring_cycle_limit` 1 only |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.subscription_line`, `cma_read.subscription_line`, `cma.ingest_upsert_subscription_lines`; `cma.subscription.line_count`; the data map's table `subscription_line`; no page yet: the Variant mapping and Device units (addition 0009ze) are built from it; Parts D to F of brief B39 build the mix from it |
| As built today | `cma.subscription_line` (`202`): unique per tenant, connection and `source_id`; checks on every column and `raw` (fixed keys, no @); `cma.ingest_upsert_subscription_lines(connection, subscription ids, items, run)` takes the given subscriptions' lines as a set (new inserted, changed updated, absent marked missing, at most 500 subscriptions a call); the application cannot delete a line. A change of a subscription's line count or of the sum of its recurring lines' quantities is written as an Observed subscription change. Matches the definition |

### Product variant

| Field | Value |
|---|---|
| Term | Product variant (nl: Productvariant) |
| Key | `subscription_product_variant`; SQL `cma.subscription_product_variant`, `cma_read.subscription_product_variant`; columns `product_source_id`, `variant_source_id`, `product_title`, `variant_title`, `sku`, `product_status`, `source_deleted_at`; the run count `variants_new` |
| Definition | One variant of a product of the store's catalog as the subscription app holds it: the product's and the variant's ids and titles, the SKU and the product's status. |
| Source | Juo's `GET /products`, every page, each product with its variants, read by the nightly reconcile (after the subscriptions) and `ingest-backfill --object subscription_product`, written as a full set per read by `cma.ingest_upsert_subscription_products` |
| Counts / does not count | One row per variant and connection. A variant the latest full catalog read no longer holds stays stored with `source_deleted_at`; a read that returns no variant fails `empty_snapshot` instead of marking every variant missing. A line's variant may be absent from the catalog (the dry run counts `variantsNotInCatalog`) |
| Unit and display | A count of variants; the ids, titles and SKU as the store wrote them. Catalog text rule: a title or SKU is the merchant's own catalog text, never a customer's, stored when it is 1 to 100 characters and holds no @ and no control character; otherwise it is left out (the row keeps its ids) and the run counts `catalog_text_dropped` |
| Time rule | `first_seen_at` and `synced_at` are the CMA's own read times |
| Scope | As Subscription |
| Equivalent in the source system | A variant of Juo's product catalog (`GET /products`) |
| Not to use | "Model" for it: Model (filter) is a device model of the tenant's model catalog, and the variant to model mapping is tenant configuration, the Variant mapping (addition 0009ze); "product" alone for a variant; "SKU" for a device serial or a subscription's number |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.subscription_product_variant`, `cma_read.subscription_product_variant`, `cma.ingest_upsert_subscription_products`, `cma.catalog_text_ok`; the data map's table `subscription_product_variant`; Configuration → Sources' Variant mapping panel and the check `subscription_variant_unmapped` read it (addition 0009ze) |
| As built today | `cma.subscription_product_variant` (`202`): unique per tenant, connection and `variant_source_id`; `cma.catalog_text_ok` checks each title and SKU (length 1 to 100, no @, no control character; null passes); the adapter leaves a failing text out and counts it before the database sees it; the application cannot delete a row. Matches the definition |

### Billing event

| Field | Value |
|---|---|
| Term | Billing event (nl: Betaalgebeurtenis) |
| Key | `billing_event`; SQL `cma.billing_event`, `cma_read.billing_event`; columns `kind`, `occurred_at`, `subscription_source_id`, `customer_source_id`, `order_source_id`, `renewal_source_id`, `owner_source_id`, `amount`, `currency`, `return_code`, `instrument_type`, `attempt`, `error_code`, `partial`; the run count `billing_events_new`; kinds `chargeback`, `refund_created`, `refund_completed`, `refund_failed`, `invoice_placed`, `invoice_paid`, `invoice_overdue`, `invoice_payment_failed`, `order_placement_failed`, `order_draft_created` |
| Definition | One event of the subscription app about a payment or an order it could not place: a chargeback, a refund (created, completed, failed), an invoice renewal (placed, paid, overdue, payment failed) or an order that failed to place or was created as a draft. It carries ids, codes, an amount in its currency and a time, never a message, a note or a payment detail. |
| Source | Juo's events `chargeback:created`, `refund:created`, `refund:completed`, `refund:failed`, `invoice:placed`, `invoice:paid`, `invoice:overdue`, `invoice:payment-failed`, `order:placement-failed` and `order:draft-created`, read as the billing family (its own query and backfill cursor) by the poll and `ingest-backfill --object billing_event`, written by `cma.ingest_upsert_billing_events`. The event's id, time, subscription (when Juo names it), customer id, order id (digits), renewal id, owner id, amount or total, currency, reason code, instrument type, attempt, error code and a refund's `partial` are read; a `reasonMessage`, an `errorMessage` and a refund's note never |
| Counts / does not count | One row per event and connection, append-only (an event held already is left as it is). The subscription's own copies of a chargeback or refund (`subscription:chargeback-created`, `subscription:refund-*`) are the same event: they are skipped and counted `duplicate_skipped`. `subscription_source_id` may be empty (Juo's chargeback rows carry the customer and the store's order, not always the subscription): a chargeback joins a renewal by the order (`order_source_id` of `cma.subscription_event`) |
| Unit and display | A count of events per kind; an amount per currency, never added across currencies; a code shows as the code. No page shows the events themselves yet (Customers → Payments' monthly part is Pending) |
| Time rule | `occurred_at`, the instant Juo reports; the poll reads again from five minutes before its cursor, so the overlap stores nothing twice |
| Scope | As Subscription |
| Equivalent in the source system | Juo's event types of the same names (`GET /events`); the brief's probes of 18 November 2026 saw them in the GB store |
| Not to use | "Payment status", "failed payment" and "dunning" (NetSuite's words, README, Source of truth); "payment" or "transaction" for a billing event (NetSuite's payments and the store's financial status are other facts) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.billing_event`, `cma_read.billing_event`, `cma.ingest_upsert_billing_events`; the data map's table `billing_event`; Customers → Payments through the payment state (chargebacks and invoices); the monthly renewals, chargebacks and refunds are a Pending part there |
| As built today | `cma.billing_event` (`202`): unique per tenant, connection and `source_id`; checks on `kind` (the ten), the order (digits), the return code (Return code), the instrument (Payment instrument), `partial` only on a refund and `raw` (fixed keys, no @); indexes on the order, on the kind and time and on the subscription; the application can neither update nor delete a row. 203's Z1 reads every row for an email pattern. Matches the definition |

### Chargeback

| Field | Value |
|---|---|
| Term | Chargeback (nl: Terugboeking) |
| Key | `chargeback` (`cma.billing_event.kind`); `amount`, `currency`, `order_source_id`, `return_code`, `instrument_type` |
| Definition | A payment the customer's bank reversed after the subscription app took it, in Juo's word (convention 2): the amount, its currency, the store's order and the Return code. A renewal that Juo reports as renewed can be charged back later. |
| Source | Juo's event `chargeback:created` (typed payload: amount, currency, order id, reason code, instrument type), kept as kind `chargeback`; `subscription:chargeback-created` describes the same chargeback and is counted `duplicate_skipped` |
| Counts / does not count | One row per chargeback event. It does not change a subscription's status; Payment state's Charged back (and the return code of a Failed subscription) is derived from it since addition 0009ze. The reason message is never read |
| Unit and display | A count and an amount per currency; the Return code as a code |
| Time rule | `occurred_at`, the instant Juo reports |
| Scope | As Subscription |
| Equivalent in the source system | Juo's `chargeback:created` event |
| Not to use | "Failed payment" and "dunning" (README, Source of truth); "dispute" for a SEPA reversal; "refund" (Refund is the merchant's own return of money) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.billing_event` (kind `chargeback`), `cma_read.billing_event`; Payment state (Charged back, `chargeback_return_code`) through the order it names; the outcome charged_back of Renewal attempt; no page yet |
| As built today | Stored as a Billing event of kind `chargeback`; the only kind that may carry a return code (a check); the dry run's `billingKinds` and `returnCodes` show them per store. Matches the definition |

### Return code

| Field | Value |
|---|---|
| Term | Return code (nl: Retourcode) |
| Key | `return_code` of `cma.billing_event`; the run count `return_code_dropped`; Juo's field (adapter only) `data.reasonCode` |
| Definition | The payment scheme's reason a chargeback gives, kept as a code: either four upper-case letters or digits, such as MD01 (a SEPA return reason), or a card dispute reason from the adapter's fixed list, such as `fraudulent`. The reason's message is never read. |
| Source | A chargeback event's `data.reasonCode`. The fixed list (`map.mjs` `CARD_DISPUTE_REASONS`): bank_cannot_process, check_returned, credit_not_processed, customer_initiated, debit_not_authorized, duplicate, fraudulent, general, incorrect_account_details, insufficient_funds, noncompliant, product_not_received, product_unacceptable, subscription_canceled, unrecognized |
| Counts / does not count | Only on a chargeback (a check). A code outside both forms, or a word outside the fixed list, is dropped and counted `return_code_dropped` (the value never logged); the dry run's `returnCodes` shows the codes seen, so a new reason is added to the list by a change. Neither form can hold an account number or a name |
| Unit and display | The code as the code; its standard meaning shows in a hint from a tenant catalog only when a later increment builds it; Customers → Payments shows the code as the code |
| Time rule | As its chargeback |
| Scope | As Subscription |
| Equivalent in the source system | Juo's chargeback `reasonCode` (a SEPA reason code such as AM04, MD01 and MD06 was seen, GB, 18 November 2026; a card dispute reason such as `fraudulent` in GB's probe the same day) |
| Not to use | "Reason" or "reason code" for it: `reason_code` of `cma.subscription_event` is Juo's fixed reason of a failed renewal or cancellation, and `error_code` is a failed renewal's error; "reason message" (never read) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" and "The return code form" (confirmed 19 Nov 2026) (addition 0009za, B39a, #294) |
| Used by | `cma.billing_event.return_code`, `cma_read.billing_event`; Customers → Payments (the list's Return code column and the file's, from the payment state's `chargeback_return_code`) |
| As built today | The database check is `^([A-Z0-9]{4}|[a-z][a-z_]{1,39})$` on a chargeback; the adapter admits `^[A-Z0-9]{4}$` or a word of the fixed list. The form is wider than the brief's "upper case, 2 to 10 characters", to take card dispute reasons (decision row). Matches the definition |

### Refund

| Field | Value |
|---|---|
| Term | Refund (nl: Terugbetaling) |
| Key | `refund_created`, `refund_completed`, `refund_failed` (`cma.billing_event.kind`); `amount`, `currency`, `order_source_id`, `partial` |
| Definition | The return of money for a store order that the subscription app starts (created), completes or fails, in Juo's words: its amount, currency, order and whether it is partial. |
| Source | Juo's events `refund:created`, `refund:completed` and `refund:failed`; `subscription:refund-created`, `-completed` and `-failed` are the same refunds and are counted `duplicate_skipped`. A refund's note is never read |
| Counts / does not count | One row per event, so a refund that is created and then completed is two rows of its kinds; `partial` is set on refund kinds only (a check) |
| Unit and display | A count per kind and an amount per currency, never added across currencies |
| Time rule | `occurred_at`, the instant Juo reports |
| Scope | As Subscription |
| Equivalent in the source system | Juo's `refund:*` events |
| Not to use | "Chargeback" for a refund (the bank reverses a chargeback); the store's order "refunded" financial status is Financial status, Shopify's own fact |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.billing_event` (the three refund kinds), `cma_read.billing_event`; no page yet |
| As built today | Stored as Billing events of the three refund kinds. Matches the definition |

### Invoice renewal

| Field | Value |
|---|---|
| Term | Invoice renewal (nl: Factuurverlenging) |
| Key | `invoice_placed`, `invoice_paid`, `invoice_overdue`, `invoice_payment_failed` (`cma.billing_event.kind`); `renewal_source_id`, `owner_source_id`, `amount`, `currency` |
| Definition | A renewal that the subscription app bills by invoice, in Juo's words: the invoice is placed for a renewal, then paid, overdue or its payment failed. It is the subscription app's invoice renewal, not NetSuite's invoice. |
| Source | Juo's events `invoice:placed`, `invoice:paid`, `invoice:overdue` and `invoice:payment-failed` (total, currency, `renewalId`; GB has them), read as billing events |
| Counts / does not count | One row per event. NetSuite keeps its own invoices, payment status, days to pay and dunning stages (Decision log, 1 November 2026; README, Source of truth); a billing event never stands in for them. `invoice_payment_failed` is Juo's word, kept under convention 2, and is never labelled "failed payment". Orders the app could not place or created as a draft (`order_placement_failed`, `order_draft_created`) are billing events but not invoice renewals |
| Unit and display | A count per kind and an amount per currency; no page yet (Payment state's Awaiting payment is built from it, and Renewal attempt's invoice outcomes) |
| Time rule | `occurred_at`, the instant Juo reports |
| Scope | As Subscription |
| Equivalent in the source system | Juo's `invoice:*` events; not a NetSuite invoice |
| Not to use | "Invoice" alone (NetSuite's invoice); "failed payment", "payment status" and "dunning" (README, Source of truth) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.billing_event` (the four invoice kinds), `cma_read.billing_event`; no page yet; Payment state's Awaiting payment is built from it since addition 0009ze |
| As built today | Stored as Billing events of the four kinds; `cma.subscription_payment_state_of` reads them for Awaiting payment (an index `billing_event_renewal_idx` on the renewal, `210`) and `cma.renewal_outcomes_of` for the outcomes invoice_paid and invoice_open. Matches the definition |

### Payment instrument

| Field | Value |
|---|---|
| Term | Payment instrument (nl: Betaalmiddel) |
| Key | `payment_instrument_type` of `cma.subscription` and `instrument_type` of `cma.billing_event`; values `card`, `paypal`, `sepa_direct_debit`, `bacs_direct_debit`, `ideal`, `bancontact`, `invoice`, `other`; the run count `instrument_unknown` |
| Definition | The type of the instrument a subscription pays with or a billing event names, one of eight codes of the CMA. Only the type is read, never a holder, digits, account or billing address. |
| Source | Juo's payment method, expanded for its instrument's type only (`paymentMethod.instrument.type` on a subscription, `data.instrumentType` on a billing event): a type that names a card is `card`, `paypal`, `sepa_direct_debit` (Juo's `SepaDirectDebit`), `bacs_direct_debit` (Juo's `bacs`), `ideal`, `bancontact` and `invoice` map to their codes, and any other type is `other` |
| Counts / does not count | One code per subscription (empty when Juo did not expand the payment method). A type the mapping does not know is stored as `other` and counted `instrument_unknown`, with Juo's type name (a name, never a value) in the log and the dry run's `instrumentTypes` |
| Unit and display | The code; no label rewords it |
| Time rule | As of the subscription's latest read; a billing event's is as of the event |
| Scope | As Subscription |
| Equivalent in the source system | Juo's instrument types (`SepaDirectDebit` and the others as the dry run lists them) |
| Not to use | "Payment method" for the code (Juo's payment method also holds a holder and digits, which the CMA never reads) |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "BACS direct debit is its own payment instrument" and "Definitions: Payment instrument gains the eighth code" (addition 0009zb, B39a2, this PR); earlier "Definitions: Payment instrument widened to seven codes, and Line told apart from Subscription line" (18 Nov 2026) |
| Used by | `cma.subscription.payment_instrument_type`, `cma.billing_event.instrument_type`, `cma.payment_instrument_type_ok`, `cma_read.subscription`, `cma_read.billing_event`; Subscription audit's check `instruments`; Customers → Payments (the cross table Payment state by payment instrument and the list's column) |
| As built today | One check function (`cma.payment_instrument_type_ok`, widened by `204`) holds the eight codes for both columns; the adapter maps Juo's types (`INSTRUMENTS` and `instrumentInfoOf`, `map.mjs`). A subscription stored as `other` changes at its next full read; a billing event stored as `other` keeps it (append-only), so the audit's `instruments` reads a billing event `other` as explain and a subscription `other` as fail. The CMA04 message of `cma.ingest_upsert_subscriptions` still names seven codes (Gaps, D35). Matches the definition |

### Subscription event types

| Field | Value |
|---|---|
| Term | Skip (nl: Overgeslagen), Billing date move (nl: Datumverschuiving), Interval change (nl: Intervalwijziging), Line change (nl: Regelwijziging), Migration (nl: Migratie), Merge and split (nl: Samenvoeging en splitsing); also the types Purchase, Creation, Payment method change, Discount change and Update failure, named by their keys (Juo's renewal notice is not read: Decision log, 19 Nov 2026) |
| Key | `event_type` of `cma.subscription_event`: `skipped`, `billing_date_moved`, `interval_changed`, `lines_changed`, `migrated`, `merged_to`, `merged_from`, `split_to`, `split_from`, `purchased`, `created`, `payment_method_changed`, `discount_changed`, `update_failed`; columns `cause_code`, `billing_from_at`, `billing_to_at`, `interval_from`, `interval_count_from`, `interval_to`, `interval_count_to`, `lines_added`, `lines_removed`, `lines_updated`, `related_subscription_source_id`, `operation_source_id`, `order_source_id` |
| Definition | The fourteen event types besides the seven of 0008zl (renewed, renew_failed, canceled, paused, resumed, reactivated, status_changed): a skipped renewal (the skipped date and the next billing date), a move of the billing date (from, to, cause), a change of billing interval (from and to), a change of lines (how many added, removed, updated), a migration into the subscription app (its current cycle and next billing date), a merge or split with the other subscription's id, a purchase or creation, a change of payment method or discount (never the method, code or value) and an update that failed (an error code). |
| Source | Juo's events `subscription:skipped`, `:next-billing-date-changed` (cause requested, skipped, resumed, reactivated or reconciled), `:frequency-changed`, `:lines-changed`, `:line-added`, `:line-removed`, `:line-updated`, `:migrated` (`currentCycle` to `cycle_index`, `nextBillingDate` to `billing_to_at`), `:merged-to`, `:merged-from`, `:split-to`, `:split-from`, `:purchased`, `:created`, `:payment-method-changed`, `:discount-added`, `:-removed`, `:-updated`, `:-code-applied`, `:-free-shipping-applied` (cause added, removed, updated, code_applied, free_shipping) and `:update-failed`; `renewal:notification-sent` is not read (its payload names a recipient; Decision log, 19 Nov 2026); a renewal's order (`data.orderId`) is `order_source_id`. Customer, login and mail events are not read (Yordi) |
| Counts / does not count | One row per event, append-only; `lines-changed`, `line-added`, `-removed` and `-updated` are all `lines_changed` and the operation id pairs them. The cancellation flow's events and delivery-address changes are read, their subscription is read again by the poll, and they are not stored. A cause, interval, line count, related subscription or order is allowed on its own type only (checks) |
| Unit and display | A count per type; a code shows as the code. No page yet |
| Time rule | `occurred_at`, the instant Juo reports; the dates of a skip or move are Juo's instants |
| Scope | As Subscription |
| Equivalent in the source system | Juo's event types of the same names (`events-types`: 90 types, brief B39 of 18 November 2026) |
| Not to use | "Pause" for a skip (Juo's paused is the status event); "frequency" for Interval change; "failed" for `update_failed` (a failed update of a subscription is not a Failed renewal) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" and the rows on the types read (addition 0009za, B39a, this PR) |
| Used by | `cma.subscription_event`, `cma_read.subscription_event`, `cma.ingest_upsert_subscription_events`; the data map's table `subscription_event`; no page yet (Parts B to D of brief B39) |
| As built today | `cma.subscription_event` (`202`) holds 21 types; the columns are checked against their types (a cause only on `billing_date_moved` or `discount_changed`, an interval only on `interval_changed`, line counts only on `lines_changed`, a related subscription only on merges and splits, an order only on `renewed`); `created` is an extra type beside the brief's list (decision row). Matches the definition |

### Observed subscription change

| Field | Value |
|---|---|
| Term | Observed subscription change (nl: Waargenomen wijziging) |
| Key | `subscription_change`; SQL `cma.subscription_change`, `cma_read.subscription_change`; columns `subscription_source_id`, `field`, `old_value`, `new_value`, `observed_at`, `run_id`; fields `status`, `amount_per_cycle`, `currency`, `billing_interval`, `billing_interval_count`, `line_count`, `recurring_quantity`; the run count `changes_observed` |
| Definition | The CMA's own observation that a known subscription's value differs from the one it stored: one row with the field, the old and the new value, the time observed and the run. History starts with the first read of addition 0009za; Juo's events do not carry the amounts. |
| Source | The CMA's own reads: `cma.ingest_upsert_subscriptions` (status, amount, currency, interval, interval count, line count) and `cma.ingest_upsert_subscription_lines` (`recurring_quantity`, the sum of the quantities of the recurring lines not canceled) |
| Counts / does not count | One row per changed field per read, append-only. A value stored as null is a start, never a change, so the first read after the migration writes none and a rerun writes none. A recurring quantity is not observed for a subscription whose lines were all missing before the read. `new_value` is null when Juo no longer states one |
| Unit and display | A count of changes per field; the values as text (at most 40 characters, no @) |
| Time rule | `observed_at`, when the CMA read it, not when Juo changed it |
| Scope | As Subscription |
| Equivalent in the source system | None: the CMA's own record; Juo's own events (Subscription event types) say when and why |
| Not to use | "Change" for a Juo event (Line change and the other event types are Juo's); "history" of a value before 0009za's first read (none exists) |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "Definitions: the subscription app read whole" and "A value stored as null is a start, never a change" (confirmed 19 Nov 2026) (addition 0009za, B39a, #294) |
| Used by | `cma.subscription_change`, `cma_read.subscription_change`; the data map's table `subscription_change`; the facts' refresh reads it for the amounts of Recurring amount movement (addition 0009ze); no page yet |
| As built today | `cma.subscription_change` (`202`): `run_id` is a soft reference (checked as a running run of the connection when written, no foreign key, because `sync_run` is a busy table); the application cannot update or delete a row. Matches the definition |

### Subscription history start

| Field | Value |
|---|---|
| Term | Subscription history start (nl: Abonnementshistorie vanaf) |
| Key | `subscriptions.history_start_date` (tenant setting) |
| Definition | The date from which the events backfill of the subscription app reads its history when it is given no start: empty means all of the app's history; set, it is that date, even when it lies before `intake.start_date`. |
| Source | The tenant's settings (`cma.tenant_setting`); read by `ingest-backfill --object subscription_event` and `--object billing_event` through the adapter |
| Counts / does not count | A date as YYYY-MM-DD or empty (trimmed; anything else is refused, CMA04). A `--from` before a date that is set is refused (`from_before_history_start`); with it empty any `--from` is allowed. It never changes the poll, which reads the last 24 hours without a cursor |
| Unit and display | A date; the default is empty (Pulse4all Subscriptions has no seed row) |
| Time rule | 00:00 in the tenant's zone, as the other start dates |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | `intake.start_date` for it (the intake's start governs the other sources' backfills); "start date" alone |
| Status | Proposed (for Kira to confirm) |
| Decided | 18 November 2026 (Proposed); docs/decisions.md, 18 Nov 2026, "The events backfill without --from starts at subscriptions.history_start_date" and "Definitions: the subscription app read whole" (addition 0009za, B39a, this PR) |
| Used by | `cma.check_tenant_setting()`, the Juo adapter's `backfillFrom` (`ingest/src/adapters/juo/index.mjs`) |
| As built today | The setting is in the catalog (`202`: text, default empty) and checked by `cma.check_tenant_setting()` (made again, based on `184`); the adapter reads it as `reviews.history_start_date` is read for reviews. Matches the definition |

### Rates start month

| Field | Value |
|---|---|
| Term | Rates start month (nl: Startmaand van de percentages; proposed for Kira) |
| Key | `subscriptions.rates_start_month` (tenant setting, `YYYY-MM` from 2000-01 to 2100-12, or empty: no floor; default empty); `cma.subscription_rate_start_of`, `cma.subscription_store_start` and `cma_read.subscription_store_start` (`rate_start_month`); `rates_start_month` in the page document of `GET /api/v1/reports/subscriptions` (web: `ratesStartMonth`) |
| Definition | The first calendar month, one date for every store, from which Customers → Subscriptions shows the Churn rate, the Failed rate and the movements by month, and Customers → Active's Churn rate card its rate. A store's start month is the later of its own (Migration share) and this month; empty means no floor. |
| Source | The tenant's settings (`cma.tenant_setting`), checked by `cma.check_tenant_setting()`; the subscription facts' refresh holds it in its digest |
| Counts / does not count | Floors the store's rates (so the complete months, the page's rates, Active's card and `cma_read.subscription_churn_month` follow), the page's movements by month and its months file (from this month on), and the tiles' last complete month. A store's own later start still floors that store's rates, not its movements. Renewal survival is not floored. Never a date in code |
| Unit and display | A month; the page names it under "Where each store's rates start" ("For every store, the rates and the movements start in {start} at the earliest." nl "Voor elke winkel beginnen de percentages en de bewegingen op zijn vroegst in {start}."), and nothing when the setting is empty |
| Time rule | Months in the tenant's zone, from the first day of the month |
| Scope | Per tenant, applied to every store (subscriptions connection) |
| Equivalent in the source system | None |
| Not to use | "Cut-off" or "go-live date" for it |
| Status | Proposed (for Kira to confirm) |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "Customers → Subscriptions's churn rate, failed rate and movements, and Customers → Active's Churn rate card, start at 1 June 2026 for every store, …" and "Definitions: Rates start month …" (addition 0009zl, PR #308); a store's own later start floors its rates and not its movements (decided, Martin, 23 November 2026) |
| Used by | `cma.check_tenant_setting()`, `cma.subscription_rate_start_of`, `cma.subscription_store_start`, `cma_read.subscription_store_start`, `cma_read.subscription_churn_month`, `cma.subscriptions_page`, `cma.subscriptions_churn_card`; Churn rate, Failed rate, Recurring amount movement; Customers → Subscriptions, Customers → Payments (the Failed rate and its months), Customers → Active (the Churn rate card); catalog `subscriptions.rates_start_month` |
| As built today | `224`: the setting in the catalog and checked by `cma.check_tenant_setting()`; the store's start is the later of its own and the floor; `225` proves it, and the seed sets 2026-06 for the subscriptions tenant (prod: after the migration, PROD_RUNBOOK 22.2b). Matches the definition |

### Migration share

| Field | Value |
|---|---|
| Term | Migration share (nl: Migratie-aandeel); a month below it after the migration is a Straggler (nl: Nakomer) |
| Key | `subscriptions.migration_bulk_min_pct` (tenant setting, whole percent 1 to 100, default 5); `cma.subscription_rate_start_of`, `cma.subscription_store_start` and `cma_read.subscription_store_start` (`migration_months`, `last_migration_month`, `straggler_months`, `stragglers`, `rate_start_month`) |
| Definition | The share of a store's migrated events (the subscription app's `migrated` events) a calendar month must hold to count toward the store's migration. The store's own start for the Churn rate and Failed rate is the month after the last month that holds it (the later of it and the Rates start month applies); a later month below it is a Straggler, reported and never moving the start; where no month holds it, the busiest month counts as the migration's last; a store without migrated events starts at the first complete month after its first event |
| Source | The tenant's settings (`cma.tenant_setting`) and the app's `migrated` events (`cma.subscription_event`) |
| Counts / does not count | Counts the store's migrated events per month in the tenant's zone, each month's share of the store's total; never a date in code |
| Unit and display | A whole percent; the start month as a month; no page yet (Customers → Subscriptions, Part D) |
| Time rule | Months in the tenant's zone; computed again by the subscription facts' refresh, whose digest holds the setting |
| Scope | Per tenant; applied per store (subscriptions connection) |
| Equivalent in the source system | None |
| Not to use | "Cut-off" or "go-live date" for the start month (it is derived, never set) |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed; Martin, the rule; the share as a tenant setting); docs/decisions.md, 20 Nov 2026, "The Churn rate and the Failed rate of a store start …" and "Definitions: Migration share and Straggler …" (addition 0009ze, PR #303) |
| Used by | `cma.check_tenant_setting()`, `cma.subscription_rate_start_of`, `cma.subscription_facts_inputs_key_of`, `cma.subscription_store_start`, `cma_read.subscription_store_start`, `cma.subscription_month_take` (`complete`), `cma_read.subscription_churn_month`; Churn rate, Failed rate |
| As built today | `210` (addition 0009ze): the setting in the catalog (integer, default 5) and checked by `cma.check_tenant_setting()`; `211` B1 and B8b prove the refusal, a bulk month, a late straggler, a store without migration, a tenant share of 3 % and a share no month holds. Matches the definition |

### Placeholder store

| Field | Value |
|---|---|
| Term | Placeholder store (no Dutch label: not in the UI) |
| Key | None of its own: a `cma.integration_connection` of the subscription app with `status` `inactive` |
| Definition | A store's subscription-app connection kept switched off on Configuration → Sources (status inactive) until the store sells; the ingest reads none of its data. It goes live by Switch on and a backfill for that one connection (`docs/ingest/PROD_RUNBOOK.md` 15.10 (i)). |
| Source | Configuration → Sources (Switch off, Switch on); `cma.integration_connection.status` |
| Counts / does not count | Every job serves active connections only (`--adapter`, `--connection`, the poll, the nightly reconcile), so a placeholder store is never read and never fails a run; `empty_snapshot` stays the rule for every connection, with no exception for an empty store. A connection switched off for another reason is not a placeholder store |
| Unit and display | Not shown as such: Sources shows the connection as switched off |
| Time rule | None |
| Scope | Per connection; today the Juo connections of ES, FI and IT of Pulse4all Subscriptions |
| Equivalent in the source system | None: the store exists in Shopify and Juo; it is the CMA's connection that is off |
| Not to use | "inactive store", "dummy"; "placeholder" alone (a placeholder is a page or card that shows no figure yet) |
| Status | Decided |
| Decided | 20 November 2026; docs/decisions.md, 20 Nov 2026, "Placeholder stores are switched off and the safety rule stays" and "Definitions: Placeholder store" (Martin; brief B39a-F, #300) |
| Used by | docs/decisions.md, `docs/ingest/README.md` (Juo, Placeholder stores), `docs/ingest/PROD_RUNBOOK.md` 15.10 (i) and 17.6, docs/open-decisions.md; no page, API field, setting or SQL name |
| As built today | `servedConnections` (`ingest/src/core/connection.mjs`) filters `status = 'active'` for every job, and `--connection` refuses an inactive connection. Matches the definition |

### Subscription audit

| Field | Value |
|---|---|
| Term | Subscription audit (nl: Abonnementencontrole, proposed for Kira); verdicts ok, explain and fail (nl: in orde, te verklaren, fout; proposed) |
| Key | `cma.subscription_audit_of(p_tenant)` with its helpers `cma.subscription_audit_stores_of` and `cma.subscription_audit_suspect`; columns `check_key`, `store`, `value`, `expected`, `verdict`; check keys `status_mix`, `no_lines`, `lines_histogram`, `line_currency`, `amount_vs_lines`, `variant_missing`, `events_by_month`, `orphan_events`, `status_chain`, `billing_kinds`, `billing_link`, `after_chargeback`, `migration_cycles`, `instruments`, `privacy`, `changes` |
| Definition | A read-only check, run by hand by the owner, of whether the CMA's mirror of a subscription app is complete, linked and clean, one row per check and store. Its verdict is **ok** when the expectation holds, **explain** when it does not and a cause in the source may explain it (the record then names the cause), and **fail** when it does not and a cause in the CMA is likely. |
| Source | The CMA's own mirror (Subscription, Subscription line, Product variant, Subscription event, Billing event, Observed subscription change); the app's own counts are compared with `status_mix` by hand, in the chat, and since addition 0009zg every day by the job, stored (Source figure, Source figure gap) |
| Counts / does not count | The tenant's active subscription connections that have a commerce store: a Placeholder store and a connection without a store are left out, though the check `privacy` still reads their rows as one row 'other connections'. A store is its market (market and handle where a market has several stores; the connection's first 8 characters where two connections name one store; `unknown` without a market). Counts, shares, codes and months only, never an id, a name or an address; `privacy` finds an @, a control character or a phone number's shape in a row's text, not a name or an address. The windows of `after_chargeback` (30 days) and `migration_cycles` (35 days) are the checks' own definitions, not tenant thresholds. `events_by_month` holds a month only while a subscription that renews was held: one paused since before the month (its `paused_at`, else its latest event into paused, else its last update at the source) is not, so a store whose subscriptions are all paused or ended has no hole. `billing_link` puts each chargeback or refund in one bucket: **subscription** (the id is a subscription's), **renewal order** (the id is a renewal's store order), **purchase order** (the id is a purchase's store order, its `raw.orderId`), **first order** (a store order of Order kind First of a customer who holds a subscription of the store, the subscription created nearest the order), **other store order** (a store order of another Order kind of such a customer) or **unlinked**; a test or deleted store order never links, and `after_chargeback` follows the same links. "First order" here is Order kind First only: a purchase's own store order is a purchase order |
| Unit and display | Rows in Studio or a Terminal session as the owner; its output is kept outside the repository (`~/cma-audit/<addition>-prod-<date>-audit.txt`), and the record's README gives each check's verdict and cause. No page, API field or job reads it |
| Time rule | As of the moment it runs; the months of `events_by_month` are by the event's instant |
| Scope | Per tenant, per store |
| Equivalent in the source system | None; `status_mix` is compared with the subscription app's own count per store, by hand here and daily as Source figures |
| Not to use | "First order" for a purchase order (the audit's first order is Order kind First); "Reconciliation" (the nightly `ingest-reconcile` is another thing); "test" or "verify" for it (`db/` verify scripts check the CMA's code); "pass" for ok |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "The subscription audit (`cma.subscription_audit_of`) is a read-only function", "The audit's caller sets `statement_timeout`", "The audit's two windows", "The audit's `events_by_month`", "The audit leaves placeholder stores out" and "Definitions: Subscription audit is a new term" (addition 0009zb, B39a2, this PR); 20 Nov 2026, "The audit's `events_by_month` holds a month only while a subscription that renews was held, …" and "Definitions: Subscription audit's `billing_link` buckets are …" (addition 0009zc, this PR, PR #301) |
| Used by | `cma.subscription_audit_of`, `db/204_subscription_audit.sql`, `db/205_verify_subscription_audit.sql`, `db/206_subscription_full_read_guard.sql` (re-creates it), `db/207_verify_subscription_full_read_guard.sql`, `db/131_time_all.sql` (verify.part 'audit', for information, row 'info', verdict INFO); `docs/ingest/PROD_RUNBOOK.md` Phase 18; no catalog key, page or job |
| As built today | `204` and `206` (0009zc, which re-creates the function): owner-only (no grant to the application, the readers, BigQuery or public), invoker rights, stable, jit off; the caller sets `statement_timeout` to 120 s first. `status_chain`, `after_chargeback` and `migration_cycles` give the shape that settles Part C's rules of brief B39 (records/0009zb-prod-<date>); `status_chain`'s expected text says a pair reads the latest status event's status > the subscription's, and active>paused or paused>active is a pause that began or ended on its date without a paused or resumed event. Matches the definition |

### Source figure

| Field | Value |
|---|---|
| Term | Source figure (nl: Bronwaarde, proposed for Kira) |
| Key | table `cma.source_figure`; column `figure_key`; catalog `cma.source_figure_keys()`; readers `cma_read.source_figure`; the seven keys below (`exits` among them); columns `value` (the source's), `cma_value` and `cma_at` (the CMA's, and the moment it was taken: when the row was written or, for exits and pauses, last counted again), `unit` (`count` or `amount`), `currency`, `dims` (allow-listed keys `status`, `cohort_start`, `period`), `source_metric` (the source's own metric key, for the trace only) |
| Definition | A figure the subscription app computes itself (Juo's analytics), read every day per store and stored beside the CMA's own value of the same scope, so a missed read or a wrong rule shows within a day. The keys, each with its CMA counterpart: `subscriptions_in_status` (the subscriptions in a status now; the CMA's present subscriptions of the connection in that status), `recurring_amount_active` (the active subscriptions' amount per month now, in the store's currency; the CMA's amount per cycle times Customers → Active's month factor, active only), `renewals` and `purchases` (events renewed and purchased on the date), `exits` (Exit (subscription app): the app's own count of moves into canceled, failed or expired, per event, dims `status`; the CMA's moves into that status on the date, an event that sets the status while the subscription was not in it, so a cancellation reported twice counts once; it is not Churn (subscription)), `pauses` (the moves into paused on the date, counted the same way), `renewal_survival` (a cohort grid: subscriptions of a purchase month still renewing at the period, by order sequence, counts not shares; not compared yet, a later increment). |
| Source | The subscription app's analytics API (Juo: `POST /analytics/query`, one read per figure and store), written by the job `ingest-source-figures` through `cma.ingest_upsert_source_figures` and by the backfill object `source_figure` |
| Counts / does not count | Counts and one amount per store, never an id of a customer or a subscription. The amount is stored as the CMA stores amounts (the currency's own unit; Juo labels it minor units but its values read as the unit) and is not compared when the connection's active subscriptions hold more than one currency. A flow's day without a row in the app's answer is 0. A figure the app does not answer (unsupported, analytics off, a filter it ignores, a value that is no number, no value yet) is a counted skip, never a value. A standing count is the state at the read: neither the app nor the CMA can recompute it for a past date, so the CMA's value is stored with each read |
| Unit and display | A count, or an amount in the currency's own unit. Shown on Customers → Subscriptions under Total subscriptions, Paused and each amount as "Subscription app: {n} on {date}" (nl "Abonnementen-app: {n} op {date}"), or "Subscription app: {n}, read {from} and {to}" (nl "Abonnementen-app: {n}, gelezen op {from} en {to}") when the stores were read on two days, with ", {k} of {m} stores" when partial; the total and paused only when every store counted has a figure for every holding status, nothing under a proposition or interval filter or without a figure, never a zero. Reports → Data quality shows the gap (Source figure gap) |
| Time rule | The business date in the tenant's zone: a standing count's day of the read, a flow's day of the events, a cohort cell's first day of the month it was read in. A day's read is due after `source_figures.local_time` (default 05:00, the tenant's zone), once a day per store, for yesterday and today |
| Scope | Per tenant, store (connection) and figure; a Placeholder store is not read |
| Equivalent in the source system | Juo's analytics metrics `subscriptions:count`, `:current-mrr`, `:renewed`, `:purchased`, `:pauses`, `:churned` and the retention cohort; the CMA's words are the keys above, Juo's key travels in `source_metric` only |
| Not to use | "MRR", "dunning", "failed payment" as the CMA's words (Juo's `current-mrr` is the trace in `source_metric`; the CMA's key is `recurring_amount_active`); Juo's `subscriptions:churned` as the CMA's word (it is the source's key kept in `source_metric`; the CMA's key is `exits`); "churn" for `exits` (Churn (subscription) is another measure); "KPI" |
| Status | Proposed (for Kira to confirm; nl proposed in the brief). The key `exits` was decided by Martin, 21 November 2026 (docs/decisions.md, "Definitions: the subscription app's figure …") |
| Decided | 21 November 2026 (Proposed); docs/decisions.md, 21 Nov 2026, "Juo's own figures are stored daily and compared", "The CMA's value is stored with each fetch", "Renewal survival is read as monthly cohorts", "Juo labels `current-mrr` money_minor …" and "Definitions: Source figure (nl Bronwaarde), …" and "Definitions: the subscription app's figure … is renamed exits" (addition 0009zg, brief B39b, this PR) and "The CMA's side of the source figures' exits and pauses counts moves …" and "Definitions: Source figure and Exit (subscription app) change meaning …" (addition 0009zi, #309); 23 Nov 2026, "A source figure's exits and pauses `cma_value` is counted again …" (addition 0009zj, #309); 22 November 2026, docs/decisions.md, 22 Nov 2026, "\"Juo counts n\" is built: …" and "Definitions: Source figure and Source figure gap are now also shown on Customers → Subscriptions, …" (addition 0009zh, PR #308) |
| Used by | `cma.source_figure`, `cma.source_figure_keys`, `cma.source_figure_dims_ok`, `cma.ingest_upsert_source_figures`, `cma.source_figure_rows_of`, `cma.source_figure_compare_of`, `cma.source_figures_due_of`, `cma.source_figure_moves_of`, `cma_read.source_figure`, `db/214_source_figures.sql`, `db/218_source_figure_moves.sql`, `db/219_verify_source_figure_moves.sql`, `db/220_source_figure_late_events.sql`, `db/221_verify_source_figure_late_events.sql`, `ingest/src/adapters/juo/figures.mjs`, `ingest/src/jobs/source-figures.mjs`; Reports → Data quality (through Source figure gap); `cma.subscriptions_source_counts_of`, `db/216_subscriptions_page.sql`, `db/217_verify_subscriptions_page.sql`, `SubscriptionsTiles`, `tiles.sourceCounts`, the metric `subscriptions.source_counts`; Customers → Subscriptions; docs/datamap/catalog.json (`cma.source_figure`) |
| As built today | `214` and `215`; since `218` and `219` (addition 0009zi, planned, not run) the CMA's value of exits and pauses counts moves through `cma.source_figure_moves_of`; since `220` and `221` (addition 0009zj, planned, not run) each write also counts again the stored exits and pauses rows of days holding a status event stored since the previous write, and of the day of such an event's subscription's next status event, among the events held now, `cma_at` now. The job reads Juo only. Known causes of a gap, documented and never hidden: a move the app makes without an event (the audit's `status_chain`) hides the next report into the same status, here as in `cma.subscription_moves_of`, a data prerequisite; `current-mrr` leaves out one-time and virtual lines while the CMA's amount per cycle sums every line not canceled; Juo's standing count is written forward once a day, so a status count differs by the movement between Juo's snapshot and the read; the history's month backfill compares flows only (no standing count, amount or survival). Matches the definition |

### Exit (subscription app)

| Field | Value |
|---|---|
| Term | Exit (subscription app) (nl: Uitstroom (abonnementen-app), proposed for Kira) |
| Key | `exits` (a `figure_key` of `cma.source_figure`); dims `status` (`canceled`, `failed` or `expired`); unit `count`; Juo's own key `subscriptions:churned` travels in `source_metric` only |
| Definition | The subscription app's own count of moves into canceled, failed or expired, per event and business day (Juo's `subscriptions:churned`, grouped by the event's `status_to`). Its CMA counterpart is the connection's moves into that status on the date: an event that sets the status (status_changed, canceled, paused, resumed, reactivated) while the subscription was not in it already, so one cancellation reported by two events counts once. It is not Churn (subscription): that counts subscriptions once per date, in the ended statuses of `flash.ended_subscription_statuses`, and not failed. |
| Source | The subscription app's analytics API (Juo: `POST /analytics/query`), read by the job `ingest-source-figures` into `cma.source_figure` |
| Counts / does not count | The app counts events and the CMA counts moves, so a subscription that moves twice counts twice in both, and a move into failed counts. Never an id of a customer or a subscription |
| Unit and display | A count per store, day and status. Not shown on a page by itself: Reports → Data quality shows the gap (Source figure gap) |
| Time rule | The business date of the event in the tenant's zone; a day without a row in the app's answer is 0 |
| Scope | Per tenant and store (connection); a Placeholder store is not read |
| Equivalent in the source system | Juo's `subscriptions:churned`; the CMA's word is `exits` |
| Not to use | "Churn" for it (Churn (subscription) is another measure); "transitions_to_churn" (the retired key, renamed before anything ran) |
| Status | Proposed (for Kira to confirm; nl proposed) |
| Decided | 21 November 2026; docs/decisions.md, 21 Nov 2026, "Definitions: the subscription app's figure transitions_to_churn is renamed exits …" (Martin; addition 0009zg, this PR); 22 Nov 2026, "The CMA's side of the source figures' exits and pauses counts moves …" (addition 0009zi, #309); 23 Nov 2026, "A source figure's exits and pauses `cma_value` is counted again …" (addition 0009zj, #309) |
| Used by | `cma.source_figure` (`figure_key` `exits`), `ingest/src/adapters/juo/figures.mjs` (`STATUSES_EXIT`), `cma.source_figure_moves_of`, `db/214_source_figures.sql`, `db/215_verify_source_figures.sql`, `db/218_source_figure_moves.sql`, `db/219_verify_source_figure_moves.sql`, `db/220_source_figure_late_events.sql`, `db/221_verify_source_figure_late_events.sql`; Reports → Data quality (through Source figure gap); docs/datamap/catalog.json (`cma.source_figure`) |
| As built today | `214` and `215`; since `218` and `219` (addition 0009zi, planned, not run) the CMA's side counts moves through `cma.source_figure_moves_of` and counts a day again when events of it arrive late (`220`, `221`, addition 0009zj, planned, not run); a move the app makes without an event hides the next report into the same status (a data prerequisite). The job reads Juo only. Matches the definition |

### Source figure gap

| Field | Value |
|---|---|
| Term | Source figure gap (nl: Afwijking bronwaarde, proposed for Kira) |
| Key | data-quality check `source_figure_gap` (sort 400; fixed in subscriptions); `cma_read.dq_source_figure_gap`; settings `source_figures.tolerance_pct` (1), `source_figures.tolerance_min` (2), `source_figures.local_time` (05:00); the finding's id `<figure_key>[:<status>]` and value `<date> source <n> cma <m>` |
| Definition | The difference between a Source figure and the CMA's value of the same scope that exceeds both `source_figures.tolerance_min` (in the figure's unit) and `source_figures.tolerance_pct` percent of the source's value. A gap is a defect or a documented difference; it is never closed by widening a tolerance without a documented cause. |
| Source | `cma.source_figure` through `cma.source_figure_rows_of` at each Data quality refresh |
| Counts / does not count | The latest date per store, figure and status within the last seven days (a flow's latest complete day, so today's partial flow is never compared); a figure the CMA does not compare here (renewal_survival) and an amount without a single currency are not compared. Aggregates and codes only |
| Unit and display | A finding on Reports → Data quality, label "Source figures that differ from the Workspace's" (nl "Bronwaarden die afwijken van die van de Workspace"), per store, with the figure, the date and both values; fixed in subscriptions; a Flash finding takes its store's market. On Customers → Subscriptions the tiles carry "Source figure gaps: {n}" (nl "Afwijkingen bronwaarde: {n}"), a count of figures, each past both tolerances, among those Data quality lists (the rule is applied per figure, never to a sum), a link to the check `source_figure_gap` only for `reports.view` or `tenant.configure`, plain text otherwise |
| Time rule | The business date of the figure in the tenant's zone |
| Scope | Per tenant and store, while subscriptions are set up |
| Equivalent in the source system | None |
| Not to use | "Mismatch", "discrepancy" or "variance" for it; "tolerance" for the setting's meaning other than the two numbers above |
| Status | Proposed (for Kira to confirm) |
| Decided | 21 November 2026 (Proposed); docs/decisions.md, 21 Nov 2026, "Juo's own figures are stored daily and compared" and "Definitions: Source figure (nl Bronwaarde), …" (addition 0009zg, brief B39b, this PR); 22 November 2026, docs/decisions.md, 22 Nov 2026, "Definitions: Source figure and Source figure gap are now also shown on Customers → Subscriptions, …" (addition 0009zh, PR #308) |
| Used by | `cma.data_quality_of`, `cma.data_quality_flash_checks`, `cma.data_quality_fix_in`, `cma.flash_findings_compute_of`, `cma_read.dq_source_figure_gap`, `cma.check_tenant_setting`; Reports → Data quality; Flash's data-quality overview; Customers → Subscriptions (`SubscriptionsTiles`, `tiles.sourceCounts`, `cma.subscriptions_source_counts_of`); docs/ingest/PROD_RUNBOOK.md Phase 19 and 22 |
| As built today | `214`; the labels are in `web/src/lib/copy.ts` (`check_source_figure_gap`, `fix_source_figure_gap`). Matches the definition |

### Subscription app figures

| Field | Value |
|---|---|
| Term | Subscription app figures (nl: Cijfers van de abonnementen-app, proposed for Kira) |
| Key | the System health job `source_figures` (label `job_source_figures`) and the Flash watch's source `source_figures` (label `source_source_figures`); the Cloud Run job `ingest-source-figures` |
| Definition | The label of the job that reads Source figures (hourly at :41, Europe/Amsterdam; one read a day per store after `source_figures.local_time`) and, a second meaning of "source" in Flash's watch, the source the watch follows for that job on its own: stale after one and a half of its cadences instead of three, so a day without figures shows at the next morning's snapshot. |
| Source | `cma.sync_run` (job `source_figures`, stream `source_figure`) |
| Counts / does not count | One run per store and day (a store not due writes no run); counts as every run's: fetched, inserted, updated, unchanged, skipped |
| Unit and display | A row on System health and, when stale, a Watch finding of kind `source_stale` |
| Time rule | The run's start; due after `source_figures.local_time` in the tenant's zone |
| Scope | Per connection |
| Equivalent in the source system | None |
| Not to use | "Analytics sync", "MRR job" |
| Status | Proposed (for Kira to confirm) |
| Decided | 21 November 2026 (Proposed); docs/decisions.md, 21 Nov 2026, "The job `ingest-source-figures` runs hourly at :41", "The Flash watch follows the figures job on its own" and "Definitions: Source figure (nl Bronwaarde), …" (addition 0009zg, brief B39b, this PR) |
| Used by | `web/src/lib/health.ts` (`JOB_ORDER`), `web/src/lib/copy.ts`, `cma.flash_watch_of`, `docs/ingest/deploy.sh` |
| As built today | `214` re-creates `cma.flash_watch_of`; created paused, resumed by PROD_RUNBOOK 19.8. Matches the definition |

### Variant mapping, Proposition and Device units

| Field | Value |
|---|---|
| Term | Variant mapping (nl: Variantkoppeling); Proposition (nl: Propositie); Device units (nl: Apparaateenheden); all proposed for Kira |
| Key | `cma.subscription_variant_mapping` (`connection_id`, `variant_source_id`, `line_kind`, `model_key`, `devices_per_unit`, `proposition`); `cma.set_subscription_variant_mapping`, `cma.subscription_variants_of`, `cma.subscription_variants`; setting `subscriptions.propositions`; `cma.subscription.device_units`; `cma.subscription_take.propositions` and `models`; API `GET` and `PUT /api/v1/configuration/subscription-variants` (`connectionId`, `variantSourceId`, `lineKind`, `modelKey`, `devicesPerUnit`, `proposition`); data-quality checks `subscription_variant_unmapped` and `subscription_device_units_mismatch` |
| Definition | The **Variant mapping** says, per subscriptions connection and Product variant, what a Subscription line of it is: a line kind (`device`, `accessory`, `service`, `other`), for a device the model of the tenant's catalog and the **devices per unit** (0 to 20; 1 by default for a device, 0 for every other kind), and a Proposition. A **Proposition** is a code of the tenant's setting `subscriptions.propositions` (up to twenty lower case codes, empty by default) that names what the subscription sells. **Device units** of a subscription is the sum, over its recurring lines (`recurring_cycle_limit` not 1) that are not canceled, of quantity times devices per unit; it is null while such a line is unmapped. |
| Source | The mapping is tenant configuration, set by hand on Configuration → Sources; the lines and the catalog come from Juo (Subscription line, Product variant); the model catalog is the tenant's (`cma.device_model`) |
| Counts / does not count | A one-time add-on (a line with `recurring_cycle_limit` 1) and a canceled line add no device units. A variant is listed for a connection when its catalog or one of its lines holds it; the check `subscription_variant_unmapped` counts variants on an active line (not canceled, of a present subscription in a device-holding status) without a mapping, fixed in `cma`. The check `subscription_device_units_mismatch` lists a subscription in a device-holding status whose device units differ from the devices in the field the asset register links to it, `more_paid` or `more_placed`, fixed in `assets`; a subscription with no device in the field is left to `active_subscription_without_device`, so none is listed twice, and a subscription with null device units is skipped. The propositions of Pulse4all (`hs1`, `frx`, `buurt_aed`, `outdoor`) are seed data for Kira to confirm, never code |
| Unit and display | Configuration → Sources, panel "Variant mapping" under a subscriptions connection (tenant.configure): the connection's variants with SKU, titles and active lines, unmapped first; device units a whole number or empty; Customers → Subscriptions shows Device units as a tile (the units and the subscriptions with an unmapped variant, which count none), as a band in the mix (`customers.device_bands`) and as a column of the list |
| Time rule | The mapping as of now; device units written by the facts' refresh (every `subscriptions.take_refresh_minutes`, default 15, when the inputs changed) |
| Scope | Per tenant and subscriptions connection (store) |
| Equivalent in the source system | None: the mapping is the CMA's own configuration; Juo's product and variant ids are the keys |
| Not to use | "Model" for a variant (Product variant); "bundle" or "SKU mapping"; "devices" alone for device units (Devices per active customer and the installed base count devices in the field) |
| Status | Proposed (for Kira to confirm), with Pulse4all's propositions and the Dutch labels |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "The variant mapping is tenant configuration …", "The device check is two data-quality checks …" and "Definitions: Variant mapping, Proposition and Device units are new terms" (addition 0009ze, this PR) |
| Used by | `cma.subscription_variant_mapping`, `cma.subscription.device_units`, `cma.subscription_take`; `PUT /api/v1/configuration/subscription-variants`; Configuration → Sources (`SourceVariants`); the data map's table `subscription_variant_mapping`; docs/ingest/PROD_RUNBOOK.md phase 20; Customers → Subscriptions (tile Device units, the mix's Proposition, Model and Device units, the list's Device units and Propositions; catalog `subscriptions.device_units`) |
| As built today | `210`: the mapping audited (`cma.setup_tenant_table`), refusals `CMA04` for a device line without a model or a line kind other than device with devices, `CMA02` for an unknown connection; `cma.subscription_device_units_of` computes the units and the facts' refresh writes them to `cma.subscription` where they read differently. Matches the definition; the propositions' seed is in `02_seed_pulse4all.sql` |

### Amount at risk

| Field | Value |
|---|---|
| Term | Amount at risk (nl: Bedrag met betaalrisico; proposed for Kira) |
| Key | `amount_at_risk`, `currency` (`cma.subscription_payment_state_of`, `cma.subscription_take`, `cma_read.subscription_payment_state`, `cma_read.subscription_take`) |
| Definition | The amount per cycle of a subscription while its Payment state is In retry, Failed, Charged back or an overdue Awaiting payment, in the subscription's currency; empty in every other state. |
| Source | `cma.subscription.amount_per_cycle` and `currency` with the Payment state |
| Counts / does not count | Per currency, never added across currencies. It is the recurring amount at stake, not an amount charged back (the chargeback's own amount is on Chargeback) and not a payment in NetSuite |
| Unit and display | An amount in the subscription's currency, two decimals; Customers → Payments shows it as a tile per currency (with its subscriptions and indicative euros) and as the list's default sort and column |
| Time rule | As of now (the Payment state), and as of the take's last refresh in `cma.subscription_take` |
| Scope | As Subscription |
| Equivalent in the source system | None |
| Not to use | "MRR at risk" (MRR is not the CMA's word: Monthly recurring amount); "unpaid" or "overdue amount" |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "The order of payment states for the worst state is failed, …" and "Definitions: Amount at risk is a new term" (addition 0009ze, this PR) |
| Used by | `cma.subscription_payment_state_of`, `cma.subscription_take`, `cma_read.subscription_payment_state`, `cma_read.subscription_take`; `cma.payments_page`, `cma.payment_rows`; Customers → Payments (tile, list, file) |
| As built today | `210`: the amount per cycle for the four conditions, null otherwise. Matches the definition |

### Renewal attempt, Renewal success and Recovery

| Field | Value |
|---|---|
| Term | Renewal attempt (nl: Verlengingspoging), Renewal success (nl: Betaald bij eerste poging), Recovery (nl: Herstel); proposed for Kira |
| Key | `cma.renewal_outcome` (`renewal_key` `cycle:<n>` or `invoice:<renewal id>`, `cycle_index`, `renewal_source_id`, `first_attempt_at`, `outcome`, `attempts`, `recovered_at`, `days_to_recover`, `error_code`, `instrument_type`, `payment_method_changed_before_recovery`), `cma_read.renewal_outcome`; outcomes `paid_first_attempt`, `recovered`, `not_recovered`, `charged_back`, `invoice_paid`, `invoice_open` |
| Definition | A **Renewal attempt** is the first try to bill a subscription's cycle (a `renewed` or `renew_failed` event of the cycle) or an invoice placed for a renewal. A **Renewal success** is a cycle renewed at its first attempt (`paid_first_attempt`). A **Recovery** is a cycle renewed after a failed attempt (`recovered`, with `days_to_recover`); a cycle with failures and no renewal is `not_recovered`; a renewal whose store order was charged back is `charged_back`; an invoice renewal is `invoice_paid` or `invoice_open`. |
| Source | `cma.subscription_event` (renewed and renew_failed with their cycles; events without a cycle are left out) and `cma.billing_event` (invoices, chargebacks) |
| Counts / does not count | One row per subscription and cycle with an attempt, and one per invoice renewal. The instrument is the subscription's current one, not the one at the attempt. An attempt Juo never reported is not counted |
| Unit and display | A count per outcome; days to recover with one decimal; no page yet (the facts' totals come with Part D) |
| Time rule | `first_attempt_at` as Juo reports it; the take is as of its last refresh |
| Scope | As Subscription |
| Equivalent in the source system | None: Juo has renewal events, not an outcome per cycle |
| Not to use | "Dunning" and "failed payment" (Failed renewal); "payment attempt"; "retry" for a Recovery (Payment state's In retry is another term) |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "Definitions: Renewal attempt, Renewal success and Recovery are new terms with the outcomes of `cma.renewal_outcome`" (addition 0009ze, this PR) |
| Used by | `cma.renewal_outcome`, `cma.renewal_outcomes_of`, `cma_read.renewal_outcome`; the data map's table `renewal_outcome`; no page yet |
| As built today | `210`: computed fresh by `cma.renewal_outcomes_of` and written by the facts' refresh; `211` proves each outcome. Matches the definition |

### Recurring amount movement

| Field | Value |
|---|---|
| Term | Recurring amount movement (nl: Beweging terugkerend bedrag; proposed for Kira) |
| Key | `cma.subscription_month_take` (`connection_id`, `market`, `month`, `kind`, `currency`, `subscriptions`, `amount`, `complete`), `cma_read.subscription_month_take`; kinds `new`, `migrated`, `reactivated`, `resumed`, `expansion`, `contraction`, `paused`, `churned`, `moved_to_failed`, and `start` and `end` for the Total subscriptions at a month's start and end; SQL `cma.subscription_moves_of`, `cma.subscription_amount_at` |
| Definition | Per store and calendar month, the change in the recurring amount of subscriptions, one kind per move: `new` (a subscription enters), `migrated` (it enters as migrated by the app, never `new`), `reactivated` (from an ended status or failed to active), `resumed` (from paused), `expansion` and `contraction` (the monthly amount rose or fell without a status move), `paused`, `churned` (into a status of `flash.ended_subscription_statuses`) and `moved_to_failed`. |
| Source | `cma.subscription_event` (the status events, reconstructed), `cma.subscription` and `cma.subscription_change` (the amounts) |
| Counts / does not count | Counts reach back to the Rates start month (`subscriptions.rates_start_month`; without one, each store's first event); amounts only from each connection's first load (the later of 0009za's `applied_at` and the connection's first subscription `first_seen_at`), because Juo's events carry no amount (rule 12), per currency and never added across currencies. A move exactly at a month's start belongs to that month, and the base at a boundary is the status just before it. A subscription's entry status is the status its first status event names as its previous one, else active (null counts as active; at one instant a report that names a previous status goes first), so a legacy move first, which names none, no longer shifts the entry to a later move's previous status. Amounts use Customers → Active's month factor; a contraction, paused, churned or moved_to_failed amount is a positive size that reduces the base. Rows with currency empty hold the counts |
| Unit and display | Counts per kind and month, amounts per currency; Customers → Subscriptions shows them by month (Movements by month, counts or amounts, with expansion and contraction as "Amount changes without a status change"), the amounts known from the take's `amounts_from` |
| Time rule | The calendar month in the tenant's zone, from the Rates start month (without one, from the store's first event); `complete` marks a month that is over and not before the store's first complete calendar month |
| Scope | Per store (subscriptions connection) and market |
| Equivalent in the source system | None |
| Not to use | "MRR", "net new MRR" (MRR is not the CMA's word); "cancelled" in a key or label; "upsell" for expansion |
| Status | Proposed (for Kira to confirm); `migrated` is an addition beside the brief's kinds |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "Recurring amount movements count from each store's first event …"; 23 Nov 2026, "Juo's legacy status moves …" (addition 0009zk, this PR) and "Definitions: Recurring amount movement is a new term" (addition 0009ze, this PR); 23 November 2026, docs/decisions.md, 23 Nov 2026, "Customers → Subscriptions's churn rate, failed rate and movements, and Customers → Active's Churn rate card, start at 1 June 2026 for every store, …" and "Definitions: Rates start month …" (addition 0009zl, PR #308) |
| Used by | `cma.subscription_month_take`, `cma.subscription_moves_of`, `cma_read.subscription_month_take`, `cma_read.subscription_churn_month`; the data map's table `subscription_month_take`; Customers → Subscriptions (Movements by month; catalog `subscriptions.movements`) |
| As built today | `210`: written by the facts' refresh; `211` proves every kind on a small month grid, the base at each boundary and an amount known from the first load only; `222` re-creates `cma.subscription_moves_of` with the entry status from the first status event, `223` proves it (addition 0009zk). Matches the definition |

### Failed rate

| Field | Value |
|---|---|
| Term | Failed rate (nl: Mislukt-percentage; proposed for Kira) |
| Key | `failed_rate`, `moved_to_failed`, `base` (`cma_read.subscription_churn_month`) |
| Definition | The subscriptions that moved to failed in a month divided by the Total subscriptions at the previous month end, per market, beside the Churn rate and never inside it. |
| Source | `cma.subscription_month_take` (kinds `moved_to_failed` and `start`) |
| Counts / does not count | Complete months only, from each store's start month: the month after the store's last month with migrated events (a straggler under `subscriptions.migration_bulk_min_pct`, default 5 % of the store's migrated events, is reported in `cma_read.subscription_store_start` and never moves the start), else the first complete calendar month after its first event; derived from the data, never a date in code, and never before the Rates start month (the later of the two applies), over the stores whose start month it is or later. Whether failed counts as churn stays `flash.ended_subscription_statuses` (Kira): while it does not, Churn rate does not count a move to failed. For a selection of markets or stores (no market filter: every market; a store filter: that store) it is the same ratio over the summed base of the selected stores whose month counts, as the Churn rate |
| Unit and display | A share of the base (1 is 100 %), four decimals in the reader; Customers → Subscriptions shows it as a tile and by month, Customers → Payments shows the same figure as a tile and by month, and Customers → Active's Churn rate card shows it under the Churn rate |
| Time rule | By calendar month in the tenant's zone |
| Scope | Per market |
| Equivalent in the source system | None |
| Not to use | "Failed payment rate"; "dunning rate"; "Churn rate" for it |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "The Churn rate counts per market from each store's first complete calendar month …" and "Definitions: Churn rate moves from Pending to Proposed …", "The Churn rate and the Failed rate start at the first month whose starting base holds a store's migrated subscriptions …" and "Definitions: the start of the Churn rate and the Failed rate per store …" (addition 0009ze, this PR); 21 November 2026, docs/decisions.md, 21 Nov 2026, "For a selection of markets or stores (no market filter: every market; …" and "Definitions: Churn rate and Failed rate gain the wording for a selection …" (addition 0009zh, this PR); 23 November 2026, docs/decisions.md, 23 Nov 2026, "Customers → Subscriptions's churn rate, failed rate and movements, and Customers → Active's Churn rate card, start at 1 June 2026 for every store, …" and "Definitions: Rates start month …" (addition 0009zl, PR #308) |
| Used by | `cma_read.subscription_churn_month`, `cma_read.subscription_store_start` (the start month per store), `cma.subscription_store_start`; Customers → Subscriptions (tile, months), Customers → Payments (tile, months), Customers → Active (the Churn rate card); `cma.subscriptions_page`, `cma.payments_page`, `cma.subscriptions_churn_card`; catalog `subscriptions.failed_rate` |
| As built today | `210`: `failed_rate` = `moved_to_failed` / `base`, null without a base. `211` checks it against a hand count. Matches the definition |

### Renewal survival

| Field | Value |
|---|---|
| Term | Renewal survival (nl: Verlengingsbehoud; proposed for Kira) |
| Key | `cma.subscription_survival_take` (`connection_id`, `market`, `cohort_month`, `interval_group`, `renewal_number` 1 to 24, `started`, `eligible`, `survived`), `cma_read.subscription_survival` (with `mature`) |
| Definition | Per store, start cohort and billing-interval group (monthly, quarterly, yearly, other), for each renewal number from 1 to 24: of the subscriptions started in the cohort, the share that survived to it (renewed that many times). A cell is mature when every started subscription is eligible, that is when its created date plus that many intervals has passed; until then the cell is a dash. |
| Source | `cma.subscription` and its renewed events (`cma.subscription_event`) |
| Counts / does not count | Only subscriptions purchased in the app: a migrated subscription is left out, because its renewals before the app are not in its events. The cohort is the month of the subscription's created date in the app, not its Original start (estimated), since a customer's earlier order may belong to another subscription. Counts only: started, eligible and survived, never "reached" (a retired word). The interval groups are monthly, quarterly, yearly and other; the take also holds `unknown`, which the page shows as Unknown |
| Unit and display | A share per cell (survived over started), a dash where not mature; Customers → Subscriptions shows it by start cohort and interval group, with the migrated subscriptions left out counted in a note; the interval filter narrows it, the proposition filter does not |
| Time rule | By the calendar month of the created date in the tenant's zone; eligibility as of the business date of the take |
| Scope | Per store (market) |
| Equivalent in the source system | Juo's own renewal survival is not compared with it yet (a later increment, an open decision) |
| Not to use | "Retention" and "reached" for a cell; "cohort" of the original start |
| Status | Proposed (for Kira to confirm) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "Renewal survival is its own take …" and "Definitions: Renewal survival is a new term" (addition 0009ze, this PR) |
| Used by | `cma.subscription_survival_take`, `cma_read.subscription_survival`; the data map's table `subscription_survival_take`; Customers → Subscriptions (Renewal survival; catalog `subscriptions.renewal_survival`) |
| As built today | `210`: written by the facts' refresh; `211` proves migrated subscriptions left out and an immature cell. Matches the definition |

### Original start (estimated)

| Field | Value |
|---|---|
| Term | Original start (estimated) (nl: Oorspronkelijke start (geschat); proposed for Kira) |
| Key | `original_start_at`, `original_start_basis` (`first_order`, `created`) of `cma.subscription_take` and `cma_read.subscription_take` |
| Definition | When a subscription's customer probably started, estimated: the store customer's earliest store order at or before the app's created date (basis `first_order`), else the app's created date (basis `created`). |
| Source | `cma.commerce_order` (the CMA holds orders from 1 October 2026 only) and `cma.subscription.source_created_at` |
| Counts / does not count | An estimate, never a fact: no migrated subscription has a store order the CMA holds, so a migrated subscription has `created`. The basis `migration_cycles` (the migrated event's next billing date less cycle index intervals) is not built until Martin's hand check of migrated subscriptions against the store's first orders; the sample suggests Juo's created date of a migrated subscription is the previous system's import date, not the true start. It does not change Customers → Active's Customer start (`customers.start_basis` is not added) |
| Unit and display | A time and a basis code; Customers → Subscriptions leaves both out of the page and its files until Martin's hand check of migrated subscriptions (Decision log, 20 Nov 2026): the age it shows is Subscription age, from the app's created date |
| Time rule | As of the take's last refresh |
| Scope | Per subscription |
| Equivalent in the source system | None; Juo's created date is the closest field |
| Not to use | "Start date" or "Customer start" for it (Customer start is Active's own term); "real start" |
| Status | Proposed (for Kira to confirm); the basis awaits the hand check (docs/open-decisions.md) |
| Decided | 20 November 2026 (Proposed); docs/decisions.md, 20 Nov 2026, "The original start (estimated) takes the basis `first_order` or `created` …", "Before the basis `first_order` or `created` of the original start goes live, …" and "Definitions: Original start (estimated) is a new term" (addition 0009ze, this PR) |
| Used by | `cma.subscription_take`, `cma_read.subscription_take`; no page shows it yet (Customers → Subscriptions leaves it out until the hand check); Customers → Active is unchanged |
| As built today | `210`: written by the facts' refresh; `211` proves both bases. Matches the definition |

## Cohort terms

Decided with addition 0008zm (30 October 2026, Martin): Sales → Lead cohorts follows the lead deals of one ISO week or one month over time, at fixed ages. Kira confirms Pulse4all's ages and the period (docs/open-decisions.md, Lead cohort). The other cohorts of KPIs 12 (customers, agents) are defined when they are built.

### Lead cohort

| Field | Value |
|---|---|
| Term | Lead cohort (nl: Leadcohort; `nav.leadCohorts` "Lead cohorts", "Leadcohorten") |
| Key | `lead_cohort`; catalog `cohorts.lead.*`; setting `cohorts.lead_ages_days`; SQL `cma.lead_cohorts_of`, `cma.lead_cohort_deal`, `cma.lead_cohorts_report`, `cma_read.lead_cohorts`; API `cohorts`, `rows`, `period` (`week`, `month`), `split` (`none`, `market`, `source`) |
| Definition | Every lead deal created in one ISO week (Monday to Sunday) or one calendar month, by its creation's business date in the tenant's time zone, followed at the ages of `cohorts.lead_ages_days`: per age the share attempted, with a conversation, ordered and lost by then. |
| Source | The deal and its creation from the CRM (HubSpot owns deals; `cma.lead_deals_of`); the attempts and conversations from Aircall through the Call link, as Attempts per deal reads them; the first store order of the deal's contacts from the shop (Shopify), as lead to order reads it; lost from the deal's stage outcome (the CRM); the source channel from the deal's mapped property; the ages from the tenant's setting (CMA) |
| Counts / does not count | **Deals:** every deal of a counted lead pipeline, not deleted, created on or after `intake.start_date`; a pipeline marked both lead and order counts, its deals never attempted and never lost (they are no sales deals). Deals created by hand and test deals count too: deals carry no creation source and no test flag yet. **Attempted:** the deal's first Attempt at or before the age, in Attempts per deal's window (from the creation less `speed_to_lead.pre_window_minutes` to the close, the first order or now). **With a conversation:** the first of those attempts that is a Conversation. **Ordered:** lead to order, the first store order of the deal's contacts (not a test, not cancelled, not deleted) at or after the creation and within `lead_to_order.max_days`; not First orders' attribution, and a won order deal is no store order. **Lost:** the deal closed lost (the stage's outcome lost, and no order ended its window first) at or before the age; a lost deal without a closing time counts at no age. **Not called yet:** open now and no attempt |
| Unit and display | Per cohort the created deals; per age a share of the created deals, its count in the cell's title; the median days to store order (one decimal, from the creation) over the deals ordered; the deals not called yet now. A dash at an age the cohort is not Mature at, and for Ordered at an age above `lead_to_order.max_days`. A cohort is labelled `IYYY-Www` or `YYYY-MM` with its first and last day, and "Part" when the chosen dates cut it |
| Time rule | The creation's business date in the tenant's zone places a deal in its ISO week (Monday) and month, as Day; the figures by Cohort age, as of now |
| Scope | The tenant's lead pipelines; the filters market, pipeline and source channel, as the Funnel's; a split per market or per source channel within each cohort; at most 92 days of creation dates per read. Team figures only, never per person |
| Equivalent in the source system | None: a CMA measure joining the CRM's deals, Aircall's calls and the shop's orders |
| Not to use | "Ordered" for First orders' attributed first order (docs/decisions.md, 30 Oct 2026); "Days to order" for the median from the creation to the store order (First orders' "Days to order" counts from the first touch to the attributed first order; this page says "Days to store order"); "cohort" for a group of a period report (a week of the Funnel is no cohort) |
| Status | Decided; Pulse4all's ages and period for Kira to confirm (docs/open-decisions.md, Lead cohort) |
| Decided | 30 October 2026 (Martin); docs/decisions.md, 30 Oct 2026, "Reports → Lead cohorts (addition 0008zm)", "Ordered in a lead cohort is lead to order" and "Definitions: Lead cohort, Cohort age and Mature" |
| Used by | `cohorts.lead.created`, `cohorts.lead.attempted`, `cohorts.lead.conversation`, `cohorts.lead.ordered`, `cohorts.lead.lost`, `cohorts.lead.median_days_to_order`, `cohorts.lead.not_called_yet`, `cohorts.lead.ordered_by_age`; Sales → Lead cohorts; Configuration → Exports, Lead cohorts; `GET /api/v1/reports/lead-cohorts`; `cma_read.lead_cohorts` |
| As built today | `cma.lead_cohorts_of` (`120`): one row per deal of `cma.lead_to_order_of` (over `cma.lead_deals_of`), its first attempt and first conversation from `cma.deal_attempts_of` under `attempts.source` in `cma.sales_deals_of`'s window (the arguments `cma.attempts_per_deal_of` gives it, so the two pages agree: 121's B3), its outcome and close from `cma.sales_deals_of`, its order and days to order from `cma.lead_to_order_of`, its source channel from `crm_record.source_channel`. `cma.lead_cohorts_report` groups them per ISO week or month (and per market or source channel), newest first, a market unknown and a deal without a source channel last. Deals carry no creation source and no test flag, so neither filter exists (Gaps D24, D25 and I6). Attempts per deal's outcome ordered also counts a won order deal; Ordered here counts store orders only. With the 92-day limit a month view holds at most four cohorts |

### Cohort age

| Field | Value |
|---|---|
| Term | Cohort age (nl: Leeftijd; `leadCohorts.colAge` "{n} days", "{n} dagen"; `leadCohorts.ageAxis` "Days after creation", "Dagen na aanmaak") |
| Key | setting `cohorts.lead_ages_days`; API `ages`, `age`; SQL `age_days` (`cma_read.lead_cohorts`) |
| Definition | n days after a deal's creation: the moment `created_at` + n days. A fact counts at age n when it happened at or before that moment. A tenant's ages are `cohorts.lead_ages_days`, one to six increasing whole numbers, the largest at most `lead_to_order.max_days`. |
| Source | The tenant's setting (CMA); the deal's creation time from the CRM |
| Counts / does not count | Counts calendar days of the creation instant, never business days. An attempt in the pre-window (before the creation) counts at every age |
| Unit and display | Days; a column per age, "1 day", "7 days" |
| Time rule | From the creation instant, as `lead_to_order.max_days` counts its days (`created_at + make_interval(days => n)` in the database's session zone, UTC on Cloud SQL) |
| Scope | Lead cohort and Order cohort (Order cohort's ages are `courtesy.ages_days`, calendar days after the order's creation) |
| Equivalent in the source system | None |
| Not to use | business days for a Cohort age |
| Status | Decided |
| Decided | 30 October 2026 (Martin); docs/decisions.md, 30 Oct 2026, "Definitions: Lead cohort, Cohort age and Mature" |
| Used by | `cohorts.lead.attempted`, `cohorts.lead.conversation`, `cohorts.lead.ordered`, `cohorts.lead.lost`, `cohorts.lead.ordered_by_age`; Sales → Lead cohorts; Configuration → Exports, Lead cohorts |
| As built today | `cma.lead_cohort_figures_from` (`120`) compares each fact with `created_at + make_interval(days => n)`; `age_days` in `cma_read.lead_cohorts` is the whole days of 24 hours since the creation. `cma.check_tenant_setting()` takes one to six increasing whole numbers (spaces dropped), the largest at most `lead_to_order.max_days`, and refuses `lead_to_order.max_days` below the largest age; a reset to a default is no write the check sees, so an age above `lead_to_order.max_days` shows Ordered as a dash. Matches the definition |

### Mature

| Field | Value |
|---|---|
| Term | Mature (no label of its own; `leadCohorts.immature` "Not every deal is {n} days old yet", "Nog niet elke deal is {n} dagen oud") |
| Key | API `mature` |
| Definition | A lead cohort (or one market or source channel of it) is mature at an age once every deal in it is that old. Until then its figures at that age are null and the page shows a dash with the hint. |
| Source | The deals' creation times (the CRM) and now |
| Counts / does not count | Each row on its own: a market of a cohort can be mature at an age where the whole cohort is not. A cohort whose week or month is still running can be mature at an age while later deals may still join it |
| Unit and display | A flag; a dash with "Not every deal is {n} days old yet" |
| Time rule | As of now (the read's time) |
| Scope | Lead cohort and Order cohort (an order cohort is mature at an age once every order in it is that old) |
| Equivalent in the source system | None |
| Not to use | None yet |
| Status | Decided |
| Decided | 30 October 2026 (Martin); docs/decisions.md, 30 Oct 2026, "Definitions: Lead cohort, Cohort age and Mature" |
| Used by | `cohorts.lead.attempted`, `cohorts.lead.conversation`, `cohorts.lead.ordered`, `cohorts.lead.lost`, `cohorts.lead.ordered_by_age`; Sales → Lead cohorts |
| As built today | `cma.lead_cohort_figures_from` (`120`): a row with deals whose every `created_at + n days` lies at or before now. Matches the definition |

## Courtesy terms

Decided on 6 November 2026 (Martin), addition 0009a, brief B31: Customers → Courtesy follows every store order of the courtesy kinds to its courtesy call, per order, in the order's market zone. Settings (Configuration → Exports, Courtesy): `courtesy.start_date` (a date, empty by default = not set up; Pulse4all 2026-09-07, set by hand in prod because Shopify serves the orders of the last 60 days without read_all_orders, so 1 to 6 September is incomplete), `courtesy.order_kinds` (`first,repeat`; a subset of first, repeat, renewal), `courtesy.due_days` (10; 1 to 60), `courtesy.alert_attempts` (3; 1 to 20) and `courtesy.ages_days` (`10,14,21,30`; one to six increasing whole numbers, each at most 90).

### Courtesy order

| Field | Value |
|---|---|
| Term | Courtesy order (nl: Courtesy-bestelling; `courtesy.title` "Courtesy"). The order blocks (Per market, Per day, Per week, Per month) are titled "Orders placed in the period, state now" (nl "Bestellingen geplaatst in de periode, stand nu": bestelling as above, and "stand nu" Martin's own words beside the state "Staat"), by order date (addition 0009c). Since addition 0009d each carries "Of which due" (nl "Waarvan vervallen", after Orders), "Of which courtesy completed" (nl "Waarvan courtesy afgerond"; was "Of which completed") and Completion share (nl "Aandeel afgerond") |
| Key | `courtesy_order`; settings `courtesy.start_date`, `courtesy.order_kinds`; catalog `courtesy.orders`, `courtesy.due`, `courtesy.no_contact`, `courtesy.list`; JSON `due`; SQL `cma.courtesy_orders_of`, `cma_read.courtesy_order`; API `GET /api/v1/reports/courtesy` (`list.rows`) |
| Definition | A store order (`cma.commerce_order`) that is not a test, not deleted, not cancelled, whose `order_kind` is in `courtesy.order_kinds`, created on or after `courtesy.start_date` by its business date. Its market is its store's market; its contact is the CRM contact its store customer is linked to (`commerce_customer.crm_contact_source_id`). An order whose customer has no linked contact is counted apart as "No contact" (nl "Geen contact", a data-quality count) and has no state. |
| Source | The store's orders and customers (Shopify, through `cma.commerce_order` and `cma.commerce_customer`); the contact from the CRM (HubSpot); the settings (CMA) |
| Counts / does not count | Counts every order above, one row per order. Does not count a test, deleted or cancelled order, an order of another kind (Order kind), or an order before the start date. A No contact order is counted apart, with no state and no call from here |
| Unit and display | A count of orders, in every figure of Courtesy (addition 0009d). **Of which due** is the orders placed in the span whose due date is today or earlier, plus those completed before their due date: every state but Not due yet, so an order completed early is due here although its state never was "not due". **Of which courtesy completed** is the orders of the span in the state Completed. **Completion share** is Of which courtesy completed over Of which due, at most 100%; a dash with the hint "No order is due yet" (nl "Nog geen bestelling vervallen") at 0 due. Per market's last column "Completed in the period, any order date" (nl "Afgerond in de periode, elke besteldatum") counts the orders completed in the period, each in its own market, whatever their order date, and a market with such orders and none placed in the period has its own row. The list shows the store, order, placed day, due day, days past due, attempts since due, last attempt, state and a link to the contact in the customer records, never a name, email, phone or address |
| Time rule | The order's business date in the order's zone: its market's, else its store's, else the tenant's |
| Scope | The tenant; per market, segment and state |
| Equivalent in the source system | None: the CMA's own derivation from the store's orders and the CRM link |
| Not to use | "Courtesy call" for the order; "customer" for the order's contact (Customers and orders is pending) |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Courtesy per order" and "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, Attempt since due, Courtesy state (with Not reached) and Order cohort are new terms, and Customers (rail group) gains Courtesy" |
| Used by | `courtesy.orders`, `courtesy.due`, `courtesy.no_contact`, `courtesy.by_market`, `courtesy.by_market.completed_in_period`, `courtesy.by_period`, `courtesy.list`; Customers → Courtesy (`/reports/courtesy`) |
| As built today | `cma.courtesy_orders_of` (`150`). The "now" figures (Due, courtesy not completed; Unreachable; No contact; the order list) cover every courtesy order since `courtesy.start_date`, whatever the period; the period figures (per market, per day, week and month, order cohorts) use the period. `cma_read.courtesy_order` shows the order without a contact id. Since `154` (addition 0009c) each block says its basis in its first hint sentence. By order date: per market's order columns (orders, of which completed, completion share, unreachable, no contact), per day, week and month, and the cohorts. By completion date, counting orders (since `156`, addition 0009d): the tile, Completed courtesy orders by outcome, per market's "Completed in the period, any order date" and per person; the four totals are equal. `due` per market, per group and in the total, and `settings.completed_tags`, come from `cma.courtesy_page_of` (`156`). Matches the definition |

### Courtesy due date

| Field | Value |
|---|---|
| Term | Courtesy due date (nl: Vervaldatum; `courtesy.colDue` "Vervalt"), beside the Asset term "Due date" |
| Key | `courtesy.due_days`; list column `courtesy.list.days_past_due`; API `list.rows[].dueDate` |
| Definition | The order's business date in its market's zone plus `courtesy.due_days` calendar days. |
| Source | The order's creation (Shopify) and the setting (CMA) |
| Counts / does not count | Calendar days, never business days. An order is due from the start of that day |
| Unit and display | A date; "days past due" as a count of days |
| Time rule | The order's zone: its market's, else its store's, else the tenant's |
| Scope | Courtesy order |
| Equivalent in the source system | None |
| Not to use | "Due date" alone for a courtesy order (it is the Asset term's); business days |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, ..." |
| Used by | `courtesy.due_open`, `courtesy.list.days_past_due`, `courtesy.list.state`; Customers → Courtesy |
| As built today | `cma.courtesy_orders_of` (`150`). `cma.check_tenant_setting()` takes a whole number from 1 to 60. Matches the definition |

### Completed courtesy call

| Field | Value |
|---|---|
| Term | Completed courtesy call (nl: Afgerond courtesy-gesprek). The term names the completing call; the figures count the orders it completed. Labels (addition 0009d): the tile "Courtesy orders completed in the period" (nl "Courtesy-bestellingen afgerond in de periode"), its line "By completion date, for orders placed on any date" (nl "Op afrondingsdatum, voor bestellingen van elke datum"), the card "Completed courtesy orders by outcome" (nl "Afgeronde courtesy-bestellingen per uitkomst"), Per market's column "Completed in the period, any order date" (nl "Afgerond in de periode, elke besteldatum") and Per person's column "Completed courtesy orders" (nl "Afgeronde courtesy-bestellingen") |
| Key | `completed_courtesy_call`; catalog `courtesy.completed_in_period`, `courtesy.outcomes`, `courtesy.completed`, `courtesy.completion_share`, `courtesy.per_person`; SQL `cma.courtesy_outcome_of`; API `now`, `completed.orders`, `byMarket[].completedInPeriod`, `perPerson[].orders`, `settings.completedTags` |
| Definition | A call on the order's contact, at or after the order's creation, with a tag meaning `courtesy_completed_positive`, `courtesy_completed_neutral` or `courtesy_completed_negative`. The order's completion is the first such call and its outcome is that call's meaning. One completed call completes every not-yet-completed courtesy order of that contact created at or before it. |
| Source | Aircall, the call and its current tags; the meanings from the tag-meaning mapping (Tag); the call link and attribution as Attempts per deal reads them (R1) |
| Counts / does not count | Counts an Aircall call on a counted line, either direction, attributed to the contact through the call link. Does not count a Legacy call outcome (they end 31 August 2026, before the start), a HubSpot call outcome (R1) or a call before the order's creation. A call before the due date still completes the order |
| Unit and display | A count of orders (since addition 0009d; before, of calls): a call that completes several orders counts once per order, and the call's outcome is each order's outcome. **Completed tags** (nl afgerond-tags; `settings.completed_tags` in the page JSON, `settings.completedTags` in the API): the tenant's telephony tag names whose meaning is `courtesy_completed_positive`, `courtesy_completed_neutral` or `courtesy_completed_negative`, in name order, archived tags included (the completion counts them too), joined "A, B or C" in the hints; none: "no tag is mapped to completed yet; set one on Configuration → Sources, Tags" (nl "nog geen tag betekent afgerond; stel er een in op Configuratie → Bronnen, Tags"). By outcome Positive, Neutral, Negative (nl Positief, Neutraal, Negatief); a completed order's state shows as "Completed" (nl "Afgerond"), and the order blocks' column counting them reads "Of which completed" (nl "Waarvan afgerond") |
| Time rule | The completion's start (`completed_at`, the completing call's), by its day in the order's zone, for the period figures: an order counts in the period of its completion, whatever its order date |
| Scope | Courtesy order; per market and per person who made the completing call (by name, never ranked; orders completed by an unlinked telephony user together, last). Per market, each completed order counts in its own market (the earliest-order rule of 0009c is gone), so the tile, Per market's last column, the outcomes and Per person are equal |
| Equivalent in the source system | Aircall's tags `4.4`, `4.5` and `4.6` (Tag, Pulse4all Subscriptions mapping) |
| Not to use | "Reached" for a completion; "outcome" or "disposition" for a tag (R1); "completed call(s)" or "calls completed" for a Courtesy figure, and the labels "Courtesy calls completed in the period" and "Calls completed in the period", which read as any finished call (addition 0009d) |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Courtesy per order" and "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, ..."; 8 November 2026, addition 0009d: docs/decisions.md, 8 Nov 2026, "The Courtesy period figures count courtesy orders, not calls" and "Definitions: Courtesy's labels name orders and say their basis" |
| Used by | `courtesy.completed_in_period`, `courtesy.outcomes`, `courtesy.completed`, `courtesy.completion_share`, `courtesy.cohorts`, `courtesy.per_person`, `courtesy.by_market.completed_in_period`; Customers → Courtesy |
| As built today | `cma.courtesy_outcome_of` (`150`): the first call with a courtesy completed meaning on the order's contact at or after the order's creation; a call carrying two completed meanings takes the tag set last. Calls are Aircall calls only (Attempt is Aircall's, R1). The period figures, `settings.completed_tags` and Per market's last column and total row: `cma.courtesy_page_of` (`156`, addition 0009d, from `154`) |

### Attempt since due

| Field | Value |
|---|---|
| Term | Attempt since due (nl: Poging sinds vervaldatum; the column `courtesy.colAttempts` "Attempts since due", "Pogingen sinds vervaldatum") |
| Key | `attempt_since_due`, `attempts_since_due`; API `list.rows[].attempts`; catalog `courtesy.list.attempts`, `courtesy.unreachable`; setting `courtesy.alert_attempts` |
| Definition | An Attempt (definitions.md) on the order's contact at or after the start of the order's due date (in the market's zone) and up to and including the completion. Calls before the due date are not attempts, but a completion before the due date still completes the order. |
| Source | Aircall, the outbound calls (Attempt), attributed to the contact through the call link |
| Counts / does not count | As Attempt: an outbound call on a counted line. Does not count a call before the due date or after the completion |
| Unit and display | A count per order; "last attempt" as a date |
| Time rule | From the start of the due date in the order's zone to the completion |
| Scope | Courtesy order |
| Equivalent in the source system | None |
| Not to use | "Courtesy attempt" (nl "Courtesy-poging"): the label of the tag meaning `courtesy_attempt` (Tag), a meaning of a tag and never this count; the tag meaning as the measure (an attempt since due is every Attempt from the due date, whatever its tags) |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, Attempt since due, ..." |
| Used by | `courtesy.list.attempts`, `courtesy.unreachable`; Customers → Courtesy |
| As built today | `cma.courtesy_orders_of` (`150`) counts the attempts as `cma.deal_attempts_of` reads them (Aircall, a counted line). Matches the definition |

### Courtesy state

| Field | Value |
|---|---|
| Term | Courtesy state (nl: Staat; `courtesy.colState`), one of Not due yet (Nog niet vervallen), Due, no attempt (Vervallen, geen poging), Attempted (Geprobeerd), Unreachable (Onbereikbaar) and Completed (Afgerond); and the count Due, courtesy not completed (Vervallen, courtesy niet afgerond; "Due, not completed" before addition 0009d) |
| Key | `state` (`not_due`, `due_no_attempt`, `attempted`, `unreachable`, `completed`); API `now.unreachable`, `list.rows[].state`; settings `courtesy.alert_attempts`; catalog `courtesy.due_open`, `courtesy.unreachable`, `courtesy.list.state`, `welcome.needs_attention.courtesy_unreachable`; SQL `cma.courtesy_page`, `cma.courtesy_unreachable_of` |
| Definition | A courtesy order's state as of now. **Not due yet:** before the due date, not completed. **Due, no attempt:** due, no attempt since due, not completed. **Attempted:** at least one and fewer than `courtesy.alert_attempts` attempts since due, not completed. **Unreachable:** at least `courtesy.alert_attempts` attempts since due, none a Conversation, not completed; this is the flag. **Completed:** a Completed courtesy call, positive, neutral or negative. An order with a Conversation among its attempts but not completed stays Attempted, however many attempts it has. **Due, courtesy not completed** counts the orders due and not completed: due without an attempt, Attempted and Unreachable together. **Of which due** (Courtesy order) is the other count of "due": every state but Not due yet, so Completed counts in it, also an order completed before its due date; Not due yet is "not completed and before the due date". The two never overlap in meaning: Due, courtesy not completed excludes Completed, Of which due includes it. |
| Source | The courtesy order, its Attempts since due, Conversation and its Completed courtesy call; the settings (CMA) |
| Counts / does not count | One state per order. A No contact order has no state |
| Unit and display | A label per order and a count per state; the list puts Unreachable first, then by due date |
| Time rule | As of now, whatever the period |
| Scope | Courtesy order |
| Equivalent in the source system | None |
| Not to use | "reached" alone and "Reached" as a term (a retired word, 0008z; the column is `conversation`); "Not reached" (nl "Niet bereikt") for this state or for a call (that is the tag meaning `not_reached`, a call's tag, and the word is the tag meaning's alone since 0009c) |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Courtesy per order" and "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, Attempt since due, Courtesy state (with Not reached) and Order cohort are new terms, and Customers (rail group) gains Courtesy". Martin named the flagged state "Not reached" (nl "Niet bereikt") in 0009a and renamed it Unreachable (nl "Onbereikbaar", key `unreachable`) on 6 November 2026, addition 0009c, PR #243; docs/decisions.md, 6 Nov 2026, "Courtesy state Not reached renamed Unreachable, so the tag meaning not reached keeps one meaning (Martin)" and "Definitions: Courtesy state's flagged state is Unreachable ..."; "reached" stays retired |
| Used by | `courtesy.due_open`, `courtesy.unreachable`, `courtesy.list.state`, `welcome.needs_attention.courtesy_unreachable`; Customers → Courtesy, Welcome (Needs attention) |
| As built today | `cma.courtesy_page` (`154`, from `150`) for the page; `cma.courtesy_unreachable_of` for the Unreachable count; `cma_read.courtesy_order` with the column `conversation` and no contact id. The follow-up snapshot keeps the count for Welcome (`cma.follow_up_summary` `courtesy_unreachable` and `courtesy_alert_attempts`). Matches the definition |

### Order cohort

| Field | Value |
|---|---|
| Term | Order cohort (nl: Ordercohort; `courtesy.cohortBy` "Ordercohort", `courtesy.cohortCard` "Ordercohorten") |
| Key | `order_cohort`; catalog `courtesy.cohorts`, `courtesy.completion_share`; setting `courtesy.ages_days`; API `cohorts` |
| Definition | Courtesy orders grouped by the ISO week or calendar month of their business date. At each age in `courtesy.ages_days` (calendar days after creation, as in Cohort age) it shows the share completed by then. |
| Source | The courtesy orders and their completions; the ages from the tenant's setting (CMA) |
| Counts / does not count | Counts every courtesy order of the period with a contact; a No contact order is not in it. A completion counts at an age when it happened at or before the order's creation plus that many days |
| Unit and display | Per cohort the orders; per age a share completed; a dash at an age the cohort is not Mature at, with the hint "Not every order is that old yet" |
| Time rule | The order's business date in its zone places it in its ISO week (Monday) or month; the figures as of now |
| Scope | Courtesy order, in the chosen period; the markets within each cohort |
| Equivalent in the source system | None |
| Not to use | "cohort" for a group of a period report; "Lead cohort" for it (that follows lead deals) |
| Status | Decided |
| Decided | 6 November 2026 (Martin); docs/decisions.md, 6 Nov 2026, "Courtesy per order" and "Definitions: Courtesy order, Courtesy due date, Completed courtesy call, Attempt since due, Courtesy state (with Not reached) and Order cohort are new terms, ..." |
| Used by | `courtesy.cohorts`, `courtesy.completion_share`; Customers → Courtesy |
| As built today | `cma.courtesy_page` (`150`). A cohort is Mature at an age once every order in it is that old. The cohorts keep their rule since addition 0009d; the order blocks' Completion share is another figure (Courtesy order: of which courtesy completed over of which due). `cma.check_tenant_setting()` takes one to six increasing whole numbers, each at most 90 |

## Flash terms

Proposed with addition 0008zn (1 November 2026, brief B21), for Kira to confirm. Reports → Flash gives ten overviews and Data quality in one click, live from the mirrors and as of any business date with a snapshot, per market, on screen and as a file. Flash shows ids, statuses, amounts, codes and links only: never a name, email, phone or address. Every figure follows one computation (`cma.flash_compute_of`), live and in the snapshot. "Customer" alone stays under Domains still to define; Active customer below is a store customer with an active subscription.

### Flash

| Field | Value |
|---|---|
| Term | Flash (nl: Flash) |
| Key | `flash`; settings `flash.*`; SQL `cma.flash_*`, `cma_read.flash_*`; page `/reports/flash`; API `/api/v1/reports/flash`, whose `/rows` answer (like `/api/v1/reports/data-quality/rows`) keeps the database's snake_case field names, convention 3's exception |
| Definition | The report of eleven overviews (customers, subscriptions, installed base, churn, orders, payments, open deals, open tickets, open tasks, reviews, data quality), each one click, live or as of a snapshot's business date, per market, on screen and as a file. |
| Source | The CMA's mirrors (commerce, subscriptions, the asset register, the CRM, reviews) and its own data-quality checks; never a source system directly. The page names a source by its kind, never a vendor: Shop, Subscriptions, Asset register (nl: Assetregister), Customer records and Reviews |
| Counts / does not count | An overview whose source the tenant has not set up shows that and no figures, never zeros |
| Unit and display | Per overview: a headline figure, its change line (Change line below), its definition's status (Proposed or Decided) |
| Time rule | Live: as of the instant; a snapshot: its business date in the tenant's zone. Flow overviews take a period of business dates (Flash snapshot) |
| Scope | The tenant; a market filter (a catalog market's code, or unknown) |
| Equivalent in the source system | None |
| Not to use | "Dashboard" (the Dashboard is a surface of the Workspace); "flash report" for one overview |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Flash is a new report" and "Definitions: Flash, Active customer, Open deal, Open ticket, Open task, Ticket queue, Churn (subscription), Flash snapshot and Watch finding" (addition 0008zn); 1 November 2026 (#214), "Flash is first in the Reports group of the rail" and "A figure's definition status badge"; 2 November 2026, "Definitions: Flash's labels after the second review" and "Definitions: Flash's rows answer in snake_case" (addition 0008zn, #214); 4 Nov 2026, "Definitions: a Flash change line compares a complete period only: ..." and "Flash's change line, build choices, accepted by Martin" (#222) |
| Used by | `cma.flash_overviews`, `cma.flash_compute_of`, `cma.flash_overview`, `cma.flash_rows`, `cma.flash_page`; Reports → Flash (`/reports/flash`, B21b) and its files (`flash-<overview>-<market|all>-<stamp>[-breakdown].csv`); the metric catalog's `flash.<overview>.<measure>` entries |
| As built today | `122`: the eleven overviews in `cma.flash_overviews()`, one base set each, `cma.flash_compute_of` per grouping set. B21b adds `/reports/flash`, its API routes (`/api/v1/reports/flash`, `/rows`, `/file`, `/snapshots`) and its files; the JSON rows of Flash and of Data quality keep the database's snake_case field names. Matches the definition |

### Active customer

| Field | Value |
|---|---|
| Term | Active customer (nl: Actieve klant) |
| Key | `active_customers`; settings `flash.device_holding_statuses` and, kept apart from it, `flash.ended_subscription_statuses` (since 0008zu; `flash.active_subscription_statuses` stays the paying statuses) |
| Definition | A store customer the CMA holds (not deleted) with at least one subscription of its store, not missing from the latest full read, whose status is one of `flash.device_holding_statuses` (Device-holding status; Pulse4all: `active` and `failed`; never paused, and never a status of `flash.ended_subscription_statuses`). A customer with only a failed subscription is therefore an Active customer. A customer with a paused subscription and none in a holding status is counted apart as paused, not as active. Before 0008zu (snapshots taken earlier keep their figure and version) only the paying statuses counted. |
| Source | `cma.commerce_customer` (the store), `cma.subscription` (the subscription app, joined by the store customer's id within the store of the subscription's connection) |
| Counts / does not count | Counts each store customer once per store. Does not count a customer whose subscriptions are all paused (counted as paused customers), canceled, expired, merged or never-subscribed (none in a holding status), nor a subscription whose customer the store does not hold (`subscription_customer_unmatched`) |
| Unit and display | A count (`flash.customers.active_customers`); the list shows a customer by the store's customer id, its store and market, and its CRM contact's id with its link; labelled Store customer (nl: Webwinkelklant), never "Customer" alone |
| Time rule | As of the instant (live) or of the take of the snapshot's business date (a snapshot) |
| Scope | The tenant's commerce stores and their subscriptions connections; per market (the store's) and store |
| Equivalent in the source system | None: the CMA's join of the store's customers and the subscription app's statuses |
| Not to use | "Customer" alone for it (Domains still to define); "subscriber" |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Active customer (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Definitions: Churn's ended statuses …" (addition 0008zn); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214); 5 Nov 2026, "Definitions: Total subscriptions and Active customer count device-holding statuses" (addition 0008zu, #234) |
| Dims | Since 0008zt `segment` (Customer segment) beside `market`; no breakdown on the card |
| Used by | `cma.flash_customers_of`, `cma.flash_customer_figures_of`, the overview `customers` (`active_customers`, `paused_customers`, by `segment`), the month end's id list (`record_kind` customer); the catalog's `flash.customers.active_customers` and `flash.customers.paused_customers`; Reports → Flash (`/reports/flash`) (Active customers) and its files; Customers → Active (`active.active_customers`, the population, read through `cma.flash_customer_figures_of`) |
| As built today | `cma.flash_customers_of` (`122`), over `cma.flash_customer_figures_of` (`138`, definition `0008zu`; `cma.flash_store_customers_of` is a wrapper with 0008zt's columns); `139` proves it. Matches the definition |

### Total subscriptions

| Field | Value |
|---|---|
| Term | Total subscriptions (nl: Totaal abonnementen); the Subscriptions overview's headline |
| Key | `holding_subscriptions` (overview `subscriptions`, headline); grouping set [market, status]; `cma.flash_split_of`, `cma.flash_split_dim_of`, `cma.flash_stored_split_of` |
| Definition | The subscriptions whose status is one of `flash.device_holding_statuses` (Device-holding status; Pulse4all: active + failed), split per holding status ("active 44 · failed 7", each status in Juo's own word, in the setting's order). It counts the Holding subscriptions, not every status: "All statuses" (nl "Alle statussen"; `subscriptions`, every status the latest full read returns, merged and never-subscribed included) is a different figure, and `active_subscriptions` (the paying ones) is the "active" part of this one. |
| Source | `cma.subscription` (Juo) |
| Counts / does not count | Counts each holding subscription once; the split has every holding status for each market with a holding subscription, zeros included, and adds up to the market's figure. Does not count paused, canceled, expired, merged or never-subscribed subscriptions. `amount_per_cycle` stays over the paying statuses |
| Unit and display | A count; the card shows the split under the figure, live from the headline read and as of a date from the stored split; the overview shows it under the tile and as a breakdown. The hint ends with "Counts:" and the tenant's holding statuses with their meanings. A card whose compared figure was counted by an earlier definition says "The figure of {date} was counted by an earlier definition." |
| Time rule | As of the instant (live) or of the take of the snapshot's business date; snapshots taken before 0008zu keep their figures and version: their headline was `active_subscriptions` (the paying ones), and those taken before 0008zt hold no `holding_subscriptions` |
| Scope | The tenant's subscriptions connections; per market and holding status |
| Equivalent in the source system | None |
| Not to use | "All statuses" or "Subscriptions" for it (every status); "Active subscriptions" for it |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Total subscriptions and Active customer count device-holding statuses" and "Flash headlines count device-holding statuses" (addition 0008zu, #234) |
| Used by | `flash.subscriptions.holding_subscriptions`; Reports → Flash (the Subscriptions card and overview) and its files; Customers → Active (`active.total_subscriptions`) |
| As built today | `138` (`cma.flash_headline` returns `split` and `definition_version`; `cma.flash_page` the stored split); `139` proves it. Matches the definition |

### Open deal

| Field | Value |
|---|---|
| Term | Open deal (nl: Open deal) |
| Key | `open_deals`, `median_age_days`, `oldest_age_days`; `pipeline_label`, `stage_label` (Flash's rows and files, beside the ids `pipeline` and `stage`) |
| Definition | A deal of a counted pipeline, not deleted, whose stage is not closed, created on or after `intake.start_date` (the mirror's start), with its age in whole days since its creation. |
| Source | `cma.crm_record` (record type deal) through 0008y's `cma.counted_deals_of`: its pipeline's `is_counted`, its stage's closed flag, its market (the deal's own, else its contact's country, else unknown) |
| Counts / does not count | Counts every open deal of a counted pipeline, lead and order pipelines alike (the breakdown is per pipeline). Test deals cannot be left out: deals carry no test flag (Gaps, D25) |
| Unit and display | A count, a median and an oldest age in days. A pipeline and a stage are shown by their label, the id where the CMA holds no label; a stage's label comes from `cma.connection_stage`, keyed by its pipeline and its stage. `pipeline_label` and `stage_label` hold the label, else the id (Flash's own fallback) |
| Time rule | As of the instant; ages in whole days (in a snapshot, at the end of the snapshot's date) |
| Scope | The tenant's CRM connections; per market, pipeline and stage |
| Equivalent in the source system | HubSpot's deals whose stage is not closed won or closed lost |
| Not to use | "Lead" for it (Lead is still to define) |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Open deal, open ticket, open task (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Definitions: a Flash snapshot's stock figures …" (addition 0008zn); 4 Nov 2026, "Definitions: Flash shows a stage's and a pipeline's label" (#221) |
| Used by | `cma.flash_deals_of`, `cma.flash_labels_of`, the overview `open_deals`; `flash.open_deals.open_deals`, `flash.open_deals.median_age_days`, `flash.open_deals.oldest_age_days`; Reports → Flash (`/reports/flash`) (Open deals) and its files |
| As built today | `cma.flash_deals_of` (`122`) over `cma.counted_deals_of` (`92`); the labels from `cma.flash_labels_of` (`122`) in the statement of `cma.flash_rows`. Matches the definition but for test deals (D25) and one gap: the list's Pipeline and Stage columns sort by id (`cma.flash_order_by`) while they show labels |

### Open ticket

| Field | Value |
|---|---|
| Term | Open ticket (nl: Open ticket) |
| Key | `open_tickets`, `median_age_days`, `oldest_age_days`; `queue_label`, `stage_label` (Flash's rows and files, beside the ids `queue` and `stage`) |
| Definition | A ticket of a counted pipeline, not deleted, whose stage is not closed, with its queue (Ticket queue) and its age in whole days since its creation. |
| Source | `cma.crm_record` (record type ticket) through 0008o's `cma.open_tickets_of` |
| Counts / does not count | Counts every open ticket of a counted pipeline; a ticket's market is its own, else its contact's country, else unknown |
| Unit and display | A count, a median and an oldest age in days. A queue and a stage are shown by their label, the id where the CMA holds no label; a stage's label comes from `cma.connection_stage`, keyed by its pipeline and its stage. `queue_label` and `stage_label` hold the label, else the id (Flash's own fallback) |
| Time rule | As of the instant; ages in whole days (in a snapshot, at the end of the snapshot's date) |
| Scope | The tenant's CRM connections; per market, queue and stage |
| Equivalent in the source system | HubSpot's tickets whose stage is not closed |
| Not to use | "Case" |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Open deal, open ticket, open task (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Definitions: a Flash snapshot's stock figures …" (addition 0008zn); 4 Nov 2026, "Definitions: Flash shows a stage's and a pipeline's label" (#221) |
| Used by | `cma.flash_tickets_of`, `cma.flash_labels_of`, the overview `open_tickets`; Sales → Follow-up reads the same tickets (`cma.open_tickets_of`); `flash.open_tickets.open_tickets`, `flash.open_tickets.median_age_days`, `flash.open_tickets.oldest_age_days`; Reports → Flash (`/reports/flash`) (Open tickets) and its files |
| As built today | `cma.flash_tickets_of` (`122`); the labels from `cma.flash_labels_of` (`122`) in the statement of `cma.flash_rows`. Matches the definition but for one gap: the list's Ticket queue and Stage columns sort by id (`cma.flash_order_by`) while they show labels |

### Open task

| Field | Value |
|---|---|
| Term | Open task (nl: Open taak; its overdue: Te laat) |
| Key | `open_tasks`, `overdue` |
| Definition | A CRM task, not deleted, whose status is not one of its connection's done statuses (`cma.connection_task_status.is_done`, 0008n) and whose type counts; overdue when due on an earlier business date of the tenant. |
| Source | `cma.crm_task` through 0008o's `cma.open_tasks_of`; its market from its deal, else its ticket, else its contact, else unknown |
| Counts / does not count | Counts every open task of a counted type; a status the catalog does not hold is open |
| Unit and display | A count and the overdue among them (nl: Te laat) |
| Time rule | As of the instant; overdue against the tenant's business date, in a snapshot against the snapshot's date |
| Scope | The tenant's CRM connections; per market, type and status |
| Equivalent in the source system | HubSpot's tasks whose status is not completed |
| Not to use | "Overdue" for anything but a task (Past due is the asset term); its Dutch label "Te laat" is also on the Live board in another sense (copy key `live.late`: a person late for their shift, "Late" in English, not a defined term), so the two uses are known apart: the task's overdue counts open tasks past their due date and never a person, and the Live board's says nothing of tasks |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Open deal, open ticket, open task (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Definitions: a Flash snapshot's stock figures …" (addition 0008zn); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214) |
| Used by | `cma.flash_tasks_of`, the overview `open_tasks`; Sales → Follow-up reads the same tasks; `flash.open_tasks.open_tasks`, `flash.open_tasks.overdue`; Reports → Flash (`/reports/flash`) (Open tasks) and its files |
| As built today | `cma.flash_tasks_of` (`122`). Matches the definition |

### Ticket queue

| Field | Value |
|---|---|
| Term | Ticket queue (nl: Ticketwachtrij) |
| Key | `queue` (a dim of `open_tickets`); `queue_label` (Flash's rows and files, beside `queue`) |
| Definition | A ticket's queue is its pipeline in the CRM. Inbox queues come later. |
| Source | `cma.crm_record.pipeline_id` of a ticket; its label from `cma.connection_pipeline` (`cma.flash_labels_of`) |
| Counts / does not count | Every open ticket has one queue |
| Unit and display | The pipeline's label, the id where the CMA holds no label; `queue_label` holds the label, else the id (Flash's own fallback) |
| Time rule | As of the instant |
| Scope | As Open ticket |
| Equivalent in the source system | HubSpot's ticket pipeline |
| Not to use | "Queue" alone, which names the CMA's work queue (Feature 8, the queue engine); "inbox" for it |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Queue for tickets is the ticket's pipeline (build choice)" and "Definitions: Flash, …" (addition 0008zn); 4 Nov 2026, "Definitions: Flash shows a stage's and a pipeline's label" (#221) |
| Used by | the overview `open_tickets` (dim `queue`), `cma.flash_labels_of`; Reports → Flash (`/reports/flash`) (Open tickets, its breakdown by queue) and its files |
| As built today | `cma.flash_tickets_of` (`122`), its label from `cma.flash_labels_of` (`122`). Matches the definition but for one gap: the list's Ticket queue column sorts by id (`cma.flash_order_by`) while it shows labels |

### Churn (subscription)

| Field | Value |
|---|---|
| Term | Churn (nl: Uitval; the measure: Uitgevallen) |
| Key | `churned`; dims `reason` (`none` when absent); setting `flash.ended_subscription_statuses` (default `canceled,expired`) |
| Definition | A subscription that moved into an ended status (`flash.ended_subscription_statuses`; default and Pulse4all: canceled and expired) on a business date of the period: a `canceled` event (while canceled is an ended status), or a `status_changed` event to an ended status, of that date in the tenant's zone. A subscription counts once per date, with the reason code of its canceled event, else of the other. It is not Cancellation: Customers → Cancellations counts cancellation requests (tickets). |
| Source | `cma.subscription_event` (the subscription app's events, 0008zl) |
| Counts / does not count | Counts each subscription once per date it churned (a subscription that churned on two dates of a period counts on each, so a period is the sum of its dates). Does not count a pause or a failed renewal |
| Unit and display | A count per market, store and reason code; the active subscriptions at the period's end beside it (the subscriptions snapshot of that date, or now for a live period that runs to today) |
| Time rule | The event's business date in the tenant's zone |
| Scope | The tenant's subscriptions connections |
| Equivalent in the source system | None that is the same: the subscription app's own broader measure Exit (subscription app), key `exits` (Source figure), counts its moves into canceled, failed or expired, per event, so it is broader than Churn (subscription) (it takes failed, and a subscription that moves twice counts twice) and is compared with the CMA's events of the same scope, not with this measure |
| Not to use | "Cancellation" for it (another term, still to define); "lost" |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Churn in Flash (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Definitions: Churn's ended statuses …" (addition 0008zn); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214) |
| Used by | `cma.flash_churn_of`, the overview `churn`; Data quality's check `field_device_on_ended_subscription` (the same setting); `flash.churn.churned`; Reports → Flash (`/reports/flash`) (Churn) and its files; Customers → Active (`active.churned_30d`, Churned, last 30 days, linked to Flash's Churn overview on Custom range, the 30 business dates the figure counts, for the market filter) |
| As built today | `cma.flash_churn_of` (`122`). Matches the definition |

### Flash snapshot

| Field | Value |
|---|---|
| Term | Flash snapshot (nl: Flash-momentopname) |
| Key | `cma.flash_snapshot`, `snapshot_date`; settings `flash.snapshot_local_time`, `flash.id_list_retention_months` |
| Definition | The figures of every Flash overview for one business date as the live computation gave them at the take, stored once and never changed: stock overviews from the mirrors as they were at the take, measured against the date (past due, due within three months, overdue and ages as of that date), flow overviews for the date's own flow. A date is due on the day after it at `flash.snapshot_local_time` in the tenant's zone, and taken by the first run of the job after that (the job runs every minute since addition 0009e; a date is taken once). At a month end also the ids of the active customers, the active subscriptions and every device. |
| Source | `cma.flash_compute_of` at the take (`cma.flash_snapshot_take`, the job `cma-snapshot-flash`) |
| Counts / does not count | One succeeded take per tenant and date, written by the take alone (the application reads and holds no write on the snapshot tables). A take more than an hour after the due time is marked late on its run (`late`, a flag of the run, never a status). A date that stops being the latest due one without a succeeded take is recorded as missed (a run row of status `missed`, no figures; a run's other statuses are `succeeded` and `failed`) and never taken afterwards; the page says "No snapshot for this date". A flow over a period is the sum of its dates' snapshots |
| Unit and display | A business date; "Snapshots start on <date>" before the first |
| Time rule | The business date in the tenant's zone, due the day after it at `flash.snapshot_local_time` (00:00 to 23:59) |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | "Backup", "history" for the figures; "snapshot" alone, which also names the follow-up refresh (`cma.follow_up_snapshot`, 0008s) and the asset register's full read (Asset terms), except on Flash's own page, where Flash is the context and the page says "No snapshot for this date" and "Snapshots start on <date>"; "missed" or "late" for anything but a snapshot date's run (Missed inbound call and Past due are other terms) |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Daily snapshots", "Snapshot time (build choice)" (replaced by "Snapshot timing"), "Month-end id list retention (build choice)" and "Definitions: Flash, …"; 2 Nov 2026, "Writes only through the take", "Snapshot timing" and "Definitions: a Flash snapshot's stock figures …" (addition 0008zn); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214) |
| Used by | `cma.flash_snapshot`, `cma.flash_snapshot_run`, `cma.flash_snapshot_ids`, `cma_read.flash_snapshot*`; Flash's As of; Reports → Flash (`/reports/flash`): As of, its empty and history states and the `as_of` column of its files |
| As built today | `cma.flash_snapshot_take` (`122`); `123` proves a snapshot equals the computation as of its date for all eleven overviews (B8), a month end taken after midnight measures against its own date (B21), and every date is taken once for 00:30, 23:20 and 23:59, a skipped run late, a missed date recorded (B20). Matches the definition |

### Watch finding

| Field | Value |
|---|---|
| Term | Watch finding (nl: Signaal) |
| Key | `cma.flash_watch_finding`; kinds `jump`, `flow_zero`, `source_stale`, `snapshot_missing`, `dq_rise`, `current_stale`; settings `flash.watch_jump_pct`, `flash.watch_jump_min`, `flash.watch_stale_min_minutes` |
| Definition | An unexpected movement the deterministic watch finds after a snapshot (docs/architecture/flash-watch.md): a jump of a stock figure per market, a flow that stopped, a source not read for three of its cadences (the cadence of its most frequent job and stream, each measured on its own runs, at least `flash.watch_stale_min_minutes`), or for one and a half of its cadences where the source is Subscription app figures (a job that runs once a day shows at the next morning's snapshot), a snapshot missing, a data-quality check that rose, a current take older than three times `flash.current_refresh_minutes` (`current_stale`: an overview of `flash.current_overviews` whose take exists and is that old; the value is its age in minutes; no take is no finding). It resolves itself on the first snapshot where its condition no longer holds. |
| Source | `cma.flash_watch_of` at each take, on the stored figures and `sync_run` |
| Counts / does not count | One open finding per kind, overview, dims and measure (two stale connections of one source, adapter and store are one finding with their count); aggregates and codes only, never a record's id. A watch that fails is recorded on the snapshot's run, never in the snapshot's place |
| Unit and display | A line in Flash's watch strip naming the overview, the market or check, the value and the one before |
| Time rule | The snapshot's business date; resolved on a later one |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | "Alert" (an alert is a message, Feature 7); "incident" |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Definitions: Flash, …"; 2 Nov 2026, "The watch runs in a subtransaction of its own" (addition 0008zn); 3 Nov 2026, "Definitions: a Flash source's cadence is measured per job and stream" (addition 0008zo) |
| Used by | `cma.flash_watch_finding`, `cma_read.flash_watch_finding`, `cma.flash_page`'s watch; Reports → Flash (`/reports/flash`): the watch strip, and `GET /api/v1/reports/flash/snapshots` |
| As built today | `cma.flash_watch_of` (`122`; `source_stale`'s cadence per job and stream since `125`; `current_stale` since `158`, evaluated at the dated take, so it opens and resolves at the daily take only and a stopped job shows neither there nor on System health: the page then reads live; since `214` the figures job is watched on its own, source `source_figures`, so the five-minute poll of the same connection does not hide it); `123` raises and resolves each kind, and B28 the cadence per job and stream. Matches the definition |

### Change line

| Field | Value |
|---|---|
| Term | Change line (nl: none of its own; the line's texts are the copy's) |
| Key | Copy keys `flash.changeSince`, `flash.changeFlat`, `flash.noCompare`, `flash.openPeriod`; code `periodComplete`, `changeLineOf`, `FLASH_FLOW_SOURCES` (`web/src/lib/flash.ts`) |
| Definition | A landing card's line under its figure: the change against the figure to compare with (the previous snapshot for a stock; the period of equal length just before for a flow). A flow is compared only when its period is complete: (a) its end has passed in the tenant's time zone and (b) every source feeding the overview was last read after that end; otherwise the card shows the open-period line. |
| Source | `cma.flash_page` (`previous`, `previous_on`, `sources`, `today`, `time_zone`); the sources feeding a flow: Churn, Subscriptions; Orders, Shop; Payments, Shop and Subscriptions (`cma.flash_payments_of` reads the stores' orders and the subscription app's renewals); Reviews, Reviews |
| Counts / does not count | A stock is always compared. A source not set up is ignored; a set-up source never read keeps the period open. As of a date, the stored figures are compared as stored, without (b) |
| Unit and display | The arrow, the size and the date ("↓ 221 since Tue 3 November"), "→ unchanged since ...", "Nothing to compare with yet", or the open-period line "So far; compared once the period is complete" (nl "Tot nu toe; vergeleken zodra de periode compleet is"). Muted text, never a colour that judges |
| Time rule | (a) The period's last business date is before the tenant's today. (b) A read counts as after the end when its business date in the tenant's zone is later than the period's last date |
| Scope | The landing's cards, live (Now) and As of; Customers → Active's tiles compare month ends only (the previous month end and the same month end a year before), and the line is absent where the history does not reach, never 0 |
| Equivalent in the source system | None |
| Not to use | "Open period" as a UI label (Open means not closed in Open deal, Open ticket and Open task) |
| Status | Decided (Martin, 4 November 2026) |
| Decided | 4 Nov 2026, "Definitions: a Flash change line compares a complete period only: ..." and "Flash's change line, build choices, accepted by Martin" (#222) |
| Used by | Reports → Flash (`/reports/flash`), the landing's cards; Customers → Active's tiles (`ActiveChange`, `web/src/lib/active.ts`) |
| As built today | Matches the definition. "Last read" here is the source kind's latest succeeded run of any job and any active connection (Last read below: the per-kind meaning), so one store read after midnight completes the period for every store (a known limit Martin accepted on 4 November 2026; since addition 0008zq the per-connection read exists in `cma.sources()` for the Sources page, and the Change line still reads per kind). The stores' last read is the nightly reconcile (03:30 Amsterdam time, `ingest-reconcile`; webhooks write no `sync_run`), so Yesterday's Orders and Payments compare from about 03:30; a commerce connection without a scheduled read would never compare (data prerequisite: each feeding source needs a scheduled succeeded read after the period's end). The presets This week and This month always contain today on the live landing, so a whole week or month compares only as a custom range that has ended (or As of) |

### Updated

| Field | Value |
|---|---|
| Term | Updated (nl: Bijgewerkt) |
| Key | Copy keys `live.updatedAt` ("Updated {time}"; the Live board's title row) and `active.updated` ("Updated {time}", nl "Bijgewerkt {time}"; Customers → Active's title row) |
| Definition | The instant of the Live board's last successful read, shown as hh:mm:ss with "Updates every 10 seconds while this tab is open". After two failed polls in a row the board says its figures are old: a Warning badge "Not updated since hh:mm:ss" and "Trying again. Reload the page if this stays." |
| Source | The instant the server read the board for the last successful poll (`readAt` in the answer of `GET /api/v1/live/board`, the page's own read at first) |
| Counts / does not count | A successful poll counts; a failed or timed-out one (a poll gives up after 8 seconds) does not move it; the first failed poll shows nothing, the second in a row shows the badge |
| Unit and display | hh:mm:ss in the viewer's zone, on the title row |
| Time rule | As of the last successful poll; the board polls every 10 seconds while the tab is visible |
| Scope | The Live board, for `monitoring.live`; Customers → Active, where it is the instant of the live present's read (the four tiles that state the present) while the tenant setting `active.present_source` is `live` (the default; with `take` the title row says As of instead), for `reports.view` or `performance.team` |
| Equivalent in the source system | None |
| Not to use | "Last read" (a job's read of a source), "Refreshed at" (a stored result's), "Last sync" |
| Status | Decided |
| Decided | 10 November 2026 (Martin); docs/decisions.md, 10 Nov 2026, "Definitions: Updated (nl: Bijgewerkt)..." (#261) |
| Used by | The Live board (`/live/<organisation key>`); Customers → Active's title row ("Tiles as of" until the live present is in, under the setting `live` only) |
| As built today | Matches the definition (`LiveBoardLive.tsx`); on Customers → Active it is the read time of `cma.active_now` when its `source` is `live`, shown once the read is in |

### Last read

| Field | Value |
|---|---|
| Term | Last read (nl: Laatst gelezen) |
| Key | Per connection (Configuration → Sources, addition 0008zq): `cma.sources()` columns `last_read_at`, `last_read_job`, `reads_24h`, `reads_failed_24h`, `last_read_error`; API fields `lastReadAt`, `lastReadJob`, `reads24h`, `readsFailed24h`, `lastReadError`; copy keys `configSources.lastRead`, `lastReadHint`, `noRead`, `readsCaption`, `readCaption`, `readsFailed`, `readFailedTitle`. The runs behind it (the connection's page): `cma.source_reads(connection_id)`, the API field `reads` of `GET /api/v1/configuration/sources/{id}`, copy keys `configSources.sectionReads`, `readsHint`, `readsEmpty`, `readJob`, `readStarted`, `readTook`, `readOutcome`, `readCounts`, `readSucceeded`, `readFailed`, `readRunning`, `readErrorTitle`, `readSeconds`, `readMinutes`. Per source kind (Reports → Flash, addition 0008zn): `cma.flash_sources_of` → `<kind>.last_read_at` |
| Definition | When a job last read a source successfully. On Sources, per connection: the connection's latest started succeeded run of any job (a scheduled poll, the nightly full read, a backfill), shown by its finish, with that job's name; a long run that started before a later one and finished after it is not the last read, the later one is. On Flash, per source kind: the latest succeeded run of any job of any active connection of that kind. |
| Source | `cma.sync_run` (`finished_at`, `job`, `status`, `error`): every backfill, reconcile, poll, subscription check or link run of a connection. A webhook delivery is an event (Last event), never a read |
| Counts / does not count | A succeeded run counts; a failed or running one does not move the last read. The reads of 24 hours count every run started in the window, running ones included; the failed reads are those of them with status failed, and the latest started failed run's code is shown, never a value. A connection switched off keeps its last read |
| Unit and display | Sources: the short weekday, date and time in the viewer's zone, the job's label (System health's words: Subscriptions poll, Reviews poll, Asset register poll, Nightly reconcile, Backfill, ...) and `n reads in 24 hours` as a caption, a warning badge `n failed` with the latest code in its title; a dash when the connection has no succeeded read. Flash: the time alone on the tenant's today, else the short date with the time (`fmtLastRead`) |
| Time rule | As of the read; the window of 24 hours ends at the read of the page |
| Scope | The tenant's connections (Sources, `tenant.configure`); the tenant's source kinds (Flash) |
| Equivalent in the source system | None: a read is the CMA's own act |
| Not to use | "Last sync", "last poll", "last run" as labels; "Never" for a connection that was read (Never stays for a connection with neither an event nor a read) |
| Status | Proposed (night default N8, to confirm by Martin on 5 November 2026) |
| Decided | 4 Nov 2026, "Definitions: \"Last read\" gets its per-connection meaning next to Flash's per-kind one" (addition 0008zq); 4 Nov 2026, "Reports → Flash shows a source's \"Last read\" as the time alone only when the read is on the tenant's today" (#219) |
| Used by | Configuration → Sources (`/configuration/sources`, `SourcesList`), `GET /api/v1/configuration/sources`; a connection's page, whose Reads panel lists the last 20 runs behind the last read (`cma.source_reads`, `GET /api/v1/configuration/sources/{id}` `reads`); Reports → Flash's sources line and its Change line's rule (b) |
| As built today | Matches the definition. `128` derives the five columns from `cma.sync_run` per connection, the latest run by `started_at` on `sync_run_started_idx` (Decision log, 5 Nov 2026, measured), and `cma.source_reads` lists the runs; `129` proves them (events without runs, runs without events, a failed read, a run older than 24 hours, another tenant invisible, the permission). Flash's per-kind read is unchanged (0008zn): one store read after midnight completes a period for every store, the known limit of the Change line |


### Refreshed at

| Field | Value |
|---|---|
| Term | Refreshed at (nl: Ververst om) |
| Key | `cma.data_quality_snapshot.computed_at`, read by `cma.data_quality_computed_at()`, and `cma.flash_current_take.computed_at` (addition 0009e; the document's `refreshed_at`); API fields `computedAt` (`GET /api/v1/reports/data-quality/rows`, the Data quality page's read) and `refreshedAt` (`GET /api/v1/reports/flash` for an overview whose figures are stored: data quality's, or a current take's; null otherwise); copy keys `dataQuality.refreshedAt`, `dataQuality.refreshedHint`, `flash.refreshedAt`, `flash.storedHint`, `flash.storedCardHint`, `flash.rowsLive` |
| Definition | The instant a stored result was computed: a tenant's stored data-quality result (below), or a Flash overview's current take (Current take). A data-quality result: every check of `cma.data_quality_of` evaluated once by the refresh job `cma-refresh-data-quality` (or once on demand when a tenant has no result yet), its findings stored in `cma.data_quality_finding`. Reports → Data quality, Flash's data-quality overview and list, the Flash snapshot take and the watch read that result; the counts and the records they show are those of the last refresh, not of the instant of the page (addition 0008zr, night N06). The meaning widened on 8 November 2026 from data quality's stored result to any stored result (addition 0009e): the figures beside it are those of that instant, whatever the page's own time |
| Source | `cma.data_quality_snapshot` (`computed_at`, `duration_ms`, `findings`), written by `cma.refresh_data_quality_of()`; the job runs every minute and refreshes a tenant whose result is older than its setting `data_quality.refresh_minutes` (5 by default, 1 to 1440) |
| Counts / does not count | A refresh that skipped (the result fresh, another refresh running, or backoff: a computation failed and the next attempt waits `data_quality.refresh_minutes`, not one minute) leaves the instant as it was. A tenant without a result computes one on the first read. A transaction that writes and reads data quality (a verify script) sees its own writes: a result computed earlier in the same transaction is computed again on the next read |
| Unit and display | The weekday, date and time in the viewer's zone ("Refreshed at Thu 5 Nov 2026, 07:14"), under the page's intro on Data quality (its hint says the checks run every few minutes in the background) and under Flash's data-quality card's intro, and under the heading of Assets → Installed base and of Flash's overview whose figures come from a current take (the records' count then says it is read live), and on a stock card of Flash's landing whose figure is stored (the same form, with a hint of its own, `flash.storedCardHint`); absent until a result exists |
| Time rule | The transaction time of the refresh (`now()`), in the tenant's database; shown in the viewer's zone |
| Scope | Per tenant |
| Equivalent in the source system | None: the result is the CMA's own computation over its mirrors |
| Used by | Reports → Data quality, Reports → Flash (data quality, an overview from a current take, and the landing's stock cards), Assets → Installed base, `cma.data_quality()`, `cma.data_quality_rows()`, `cma.flash_findings_of()`, `cma.flash_document_of()` |
| Decided | 5 Nov 2026, "Data quality on stored results" (addition 0008zr, night N06; backlog CMA-087); 8 Nov 2026, "The page shows \"Refreshed at\" beside the stored figures" and "Definitions: \"Refreshed at\" widens ..." (addition 0009e); 11 Nov 2026, "The Flash landing's stock cards are read from the stored current takes" and "Definitions: Current take and Refreshed at ..." (#268); 12 Nov 2026, "Definitions: `follow_up.recompute_minutes` ..." (addition 0009o) |

### Follow-up refresh

| Field | Value |
|---|---|
| Term | Follow-up refresh (no label on screen); its setting `follow_up.recompute_minutes`, the snapshot's computed at, and the job's counts computed, written and unchanged |
| Key | Setting `follow_up.recompute_minutes` (60 by default, 1 to 1440); `cma.follow_up_snapshot.computed_at`; `cma.follow_up_marker`; the answer's and the job log's `computed`, `written`, `unchanged` and `reason` (`unchanged`, `running`); the data-quality job's `reason` `backoff` |
| Definition | The job `cma-refresh-follow-up` keeps the follow-up snapshot and its items. A minute either computes or confirms. `follow_up.recompute_minutes` is the longest the job goes without computing while nothing the figures read changed. The snapshot's `computed_at` is the instant the figures were computed or confirmed unchanged: on a confirming minute only `computed_at` moves and the figures and `duration_ms` stay. Counts of a run: computed (1 when it computed, 0 when it confirmed), written (item rows deleted or inserted) and unchanged (items left as they were). `backoff` is the reason of a data-quality attempt skipped because the last computation failed and `data_quality.refresh_minutes` has not passed since |
| Source | `cma.refresh_follow_up()` and `cma.refresh_follow_up_of()` (`178`); the job `web/jobs/refresh-follow-up.mjs`; `cma.refresh_data_quality_of()` for `backoff` |
| Counts / does not count | A confirming minute is not a computation: no item is written and the figures are not read again. A computation writes only the items that changed. A migration committed since, a clock change reached or an input change in the audit log makes the next run compute whatever the setting says |
| Unit and display | Minutes (the setting); counts in the job's log line and its System health counts; the age of the figures is shown from `computed_at` ("Updated ...") |
| Time rule | The transaction time of the run (`now()`) for the snapshot, the stored states and the counts; the instant of the read (`now()` of the request) for the clock fields of the list rows |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Refreshed" for a confirming minute where the figures were not recomputed (the answer's `refreshed` stays true, `computed` says which) |
| Decided | 12 Nov 2026, "Addition 0009o" and "Definitions: `follow_up.recompute_minutes` ..." (this PR); 16 Nov 2026, "Definitions: the meaning of each follow-up figure ..." (this PR) |
| Used by | Sales → Follow-up, the Live board's Follow-up now, Welcome's Waiting for you, the `follow_up.*` and `live.follow_up_now.*` catalog keys (the counts' time is the snapshot's computed_at; the five row fields' time, `follow_up.leads.waiting_business_minutes`, `follow_up.leads.target_state`, `follow_up.tickets.open_business_minutes`, `follow_up.tickets.sla_state` and `follow_up.tickets.minutes_to_breach`, is the read's now()); Configuration → System health (the job's counts) |
| As built today | Matches the definition once `178` has run: the entry checks the marker (no audit row of an input table since 2 minutes before the last check, no migration committed since, the next clock change not reached, younger than the setting), else computes. Limits: an input change committed more than 2 minutes after its write, and a change of the tenant's zone, are seen at the next computation at the latest. Before `178` every minute rewrites every item. Since `190` (addition 0009u) a list row's clock fields (a ticket's open business time, minutes to breach and `sla_state`, a lead's waiting business time and `past_target`) are derived at the read's `now()` from the stored created_at, market and response time, not stored; the item's state column, the attention filter, the order and the snapshot's counts stay as the refresh stores them, so a row's state words can lead them by up to one job run |

### Job gate

| Field | Value |
|---|---|
| Term | Job gate (no label on screen; nl: Poort van een taak); the waits it gives: Deferred, After a timeout and Nothing to read |
| Key | `cma.job_gate_of(job)`, `cma.web_busy(job)`; the log line's `reason` `deferred`, `after_timeout`, `nothing_to_read`; the run row's counts `defer_wait`, `timeout_wait`, `nothing_to_read`; settings `jobs.defer_web_statements` (2 by default, 1 to 100) and `jobs.defer_max_in_a_row` (5 by default, 0 to 60) |
| Definition | The question a web minute job (`refresh_follow_up`, `refresh_data_quality`, `refresh_active_customers`, `flash_snapshot`) asks for the current tenant before its heavy step: compute now, or wait. Nothing to read: the follow-up of a tenant without an active CRM connection and without stored items. After a timeout: the job's latest runs for the tenant were cancelled by the statement timeout (`57014`), so it waits 5, 10, 20, 40 and at most 60 minutes after the last one; any other outcome resets it. Deferred: the web service has `jobs.defer_web_statements` or more active statements, so the job leaves the database to the pages for this minute, at most `jobs.defer_max_in_a_row` minutes in a row. |
| Source | `cma.job_gate_of(job)`, from the job's own rows in `cma.sync_run` and `cma.web_busy(job)` (the number of active statements of the web service, nothing else) |
| Counts / does not count | A gated run is one run row, `succeeded`, with its wait among its counts (`defer_wait`, `timeout_wait` or `nothing_to_read`, 1); it is never `skipped`, which means another refresh of the tenant held the lock, and never `backoff`, which is the data-quality job's wait after a failed computation (Refreshed at) |
| Unit and display | Counts and a log line per tenant; no screen label |
| Time rule | The transaction time of the run; the waits count from the latest cancelled run |
| Scope | Per tenant and job |
| Equivalent in the source system | None |
| Not to use | "Skipped" or "backoff" for a gated run |
| Status | Decided (Martin, 24 November 2026) |
| Decided | 24 Nov 2026, "D7 The minute jobs defer to the web" and 25 Nov 2026, "Definitions: Job gate" (PR N07a, addition 0009zr) |
| Used by | The four minute jobs (`web/jobs/*.mjs`), docs/OPERATIONS.md 4.1, docs/architecture/api.md (the job paragraphs) |
| As built today | Matches the definition once `236` has run; the jobs compute as before on a database without the gate. `237` proves the waits after timeouts, the deferrals in a row and nothing to read |


### Current take

| Field | Value |
|---|---|
| Term | Current take (no label on screen and none in `copy.ts`: the page shows its instant as Refreshed at) |
| Key | `cma.flash_current_take` (`cma_read.flash_current_take`); settings `flash.current_overviews` (default every stock overview but data quality: customers, subscriptions, installed_base, open_deals, open_tickets, open_tasks; each once, comma-separated, or empty for every now live) and `flash.current_refresh_minutes` (5 by default, 1 to 1440); `cma.flash_current_refresh(tenant)`, `cma.flash_current_state_of(...)`, `cma.flash_cards_now(market)` |
| Definition | The stored "now" of a stock overview: the rows `cma.flash_compute_of` gave for the overview at one instant (the same shape as a Flash snapshot: overview, grouping set, dims, measures, definition version, computed_at), one per tenant and overview, replaced whole when the job refreshes it. The overview's heading, tiles, per-market bars and breakdowns (Assets → Installed base and the six stock overviews' pages) are read from it, shown with Refreshed at, and so is the figure of the stock overview's card on Flash's landing. It is fresh when younger than `flash.current_refresh_minutes` and usable when younger than three times that; a missing, older, other-definition-version or pre-migration take means the live read as before (slow but correct), never silently old figures |
| Source | `cma.flash_compute_of` at the refresh (`cma.flash_current_refresh_of`, called by `cma.flash_current_refresh` from the job `cma-snapshot-flash`, which runs every minute and refreshes the takes that are due) |
| Counts / does not count | The records list (`cma.flash_rows`), its file and As of (the dated snapshots) are not from the take; the Sources line stays live, and so do the landing's flow cards (churn, orders, payments, reviews) and its data-quality card, read on the server. A stock card without a readable take is read live too. The landing's stock card and the Customers overview show the stored figure with its Refreshed at, while Customers → Active's tiles of the present are live (`cma.flash_headline` is unchanged and equals Active's live tile), so they can differ by what changed since the take: at most three times `flash.current_refresh_minutes`, after which the card is read live. The breakdown file follows the document, so its figures, its as_of column and its file name stamp are the take's (Martin, 8 November 2026, #250). A tenant setting written, changed or reset removes that tenant's takes, and so does a change of a column the take reads in one of seven catalogs: device status, device component kind, maintenance rule, connection pipeline, stage, task status and task type (addition 0009f, D9); models, markets and market aliases do not, as the device row stores the mapped keys at the register's read. No take for a flow overview (a flow's now is a period) or data quality (its own stored result) |
| Unit and display | "Refreshed at {time}" under the overview's heading; under the records' count "Read live: this count can differ from the figures above until their next refresh." |
| Time rule | The instant of the refresh; the document's `as_of` is that instant |
| Scope | Per tenant and overview |
| Equivalent in the source system | None |
| Not to use | "Cache" (no request cache, no per-user data) and "snapshot" for it (a snapshot is a dated, never-changed take) |
| Status | Decided (Martin, 8 November 2026) |
| Decided | 8 Nov 2026, "The \"now\" of an overview ... is read from a stored current take" and "Definitions: \"Refreshed at\" widens ..." (addition 0009e); 11 Nov 2026, "The Flash landing's stock cards are read from the stored current takes" and "Definitions: Current take and Refreshed at ..." (#268) |
| Used by | Assets → Installed base (`/reports/installed-base`), Reports → Flash's six stock overviews and the landing's stock cards (`cma.flash_cards_now`), `GET /api/v1/reports/flash` (`refreshedAt`), the watch kind `current_stale`; docs/metrics/catalog.json `flash.*` (refresh) |
| As built today | `158` (table, settings, functions, trigger), `159` proves a take equals the live document row for row, keeps tenants apart, covers the fallback states and `current_stale`; `180` (default of the setting, `cma.flash_cards_now`, the set-up guard of `cma.flash_compute_of`), `181` proves the cards equal `cma.flash_headline` after a refresh |

### Device-holding status

| Field | Value |
|---|---|
| Term | Device-holding status; a subscription in one is a Holding subscription (no Dutch label of its own in `copy.ts` beyond the hints) |
| Key | Setting `flash.device_holding_statuses`; `cma.flash_holding_statuses_of(tenant)`; measure `holding_subscriptions` |
| Definition | A subscription status in which, by the tenant's operational meaning of Juo's statuses, the subscription holds devices. Pulse4all (confirmed by Bas, 5 November 2026): active and failed hold devices, paused holds none, canceled means the devices are returned and the warehouse confirmed receipt, expired is unused. A Holding subscription is a subscription whose status is one of them. |
| Source | The tenant setting (default `active`, seed `02` `active,failed`: one to six of Juo's seven statuses, never `paused`, none of `flash.ended_subscription_statuses`); the status is Juo's (Subscription status) |
| Counts / does not count | Since 0008zu the holding statuses drive Active customer, Total subscriptions (`holding_subscriptions`, split per status), the device figures and the data-quality checks `active_subscription_without_device` and `field_device_on_non_holding_subscription`; `flash.active_subscription_statuses` stays the paying statuses (active) and drives `active_subscriptions` and `amount_per_cycle` only |
| Unit and display | A count of subscriptions (`holding_subscriptions`); the hint's "Holds devices: …" ends with the tenant's statuses, each with its meaning |
| Time rule | As of the instant (live) or of the take of the snapshot's business date |
| Scope | The tenant's subscriptions connections; per market and store |
| Equivalent in the source system | None: Juo has statuses, not this meaning |
| Not to use | "Active" for a subscription that holds devices (active is the paying status); "paused" in the setting |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Device-holding statuses (Bas, 5 Nov 2026)" (addition 0008zt, #233); 5 Nov 2026, "Definitions: Total subscriptions and Active customer count device-holding statuses" (addition 0008zu, #234) |
| Used by | `flash.customers.active_customers`, `flash.subscriptions.holding_subscriptions`, `flash.subscriptions.devices_on_holding`, `flash.installed_base.in_field_on_holding`, `device_band`; `cma.data_quality_of` (`active_subscription_without_device`); Reports → Flash (Active subscriptions, Installed base) and its files |
| As built today | `cma.flash_holding_statuses_of` and the setting's check (`136`); `137` proves them. Matches the definition |

### In the field on a holding subscription

| Field | Value |
|---|---|
| Term | In the field on a holding subscription (nl: as the page shows it) |
| Key | `in_field_on_holding` (overview `installed_base`); dim `subscription_status` |
| Definition | A device in a status flagged in the field (Device status) whose linked subscription, matched within the device's market, is a Holding subscription. The dim `subscription_status` gives the Juo status of that subscription, else `not_found` (the link names no subscription the CMA holds of that market), else `none` (the device has no link). In the field = `in_field_on_holding` plus the devices in the field on non-holding, ended, `not_found` and `none` subscriptions, per market too. |
| Source | `cma.device` (the register), `cma.subscription` (Juo) |
| Counts / does not count | Devices in the field only; a device in stock or another status is in `devices` and never here. A device on a non-holding or ended subscription is also a data-quality finding (`field_device_on_non_holding_subscription`, `field_device_on_ended_subscription`) |
| Unit and display | A count |
| Time rule | As of the instant or of the snapshot's date |
| Scope | The tenant; per market and subscription status |
| Equivalent in the source system | None: the CMA's join of the register and Juo |
| Not to use | "Active devices" |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Device measures count devices in the field only" (addition 0008zt, #233) |
| Used by | `cma.flash_devices_of`, `flash.installed_base.in_field_on_holding`; Assets → Installed base and Reports → Flash (Installed base) and their files |
| As built today | `cma.flash_devices_of` and `cma.flash_compute_of` (`136`); `137` reconciles the parts to in the field. Matches the definition |

### In the field, split by model

| Field | Value |
|---|---|
| Term | In the field, split by model (nl: In het veld, per model) |
| Key | `installed_base.in_field` headline split: dim `model`, set [market, status, model, warehouse, link]; `split_order` in `cma.flash_overview`; copy `flash.unknownModel` |
| Definition | The In the field tile's figure divided over the models of the asset register: "HS1 n · FRx n", one part per active model in the register's order (`sort_order`, then key), zeros shown, "Unknown model" (nl Onbekend model) only above 0, so the parts add up to In the field, per market too. The names are the register's own, read from the document's labels, never typed in code. |
| Source | `cma.flash_split_dim_of`, `cma.flash_split_set_of`, `cma.flash_split_order_of`, `cma.flash_headline_split_of` over the stored rows of the set |
| Counts / does not count | Live and as of a date; none for a snapshot stored without those rows. Hidden while a Model filter is set |
| Unit and display | A count per model on the tile |
| Time rule | As In the field |
| Scope | The tenant; per market |
| Equivalent in the source system | None: the register's `model_key` |
| Not to use | A model name typed into a label |
| Status | Proposed (for Kira to confirm) |
| Decided | 6 November 2026 (Proposed, Martin's brief); docs/decisions.md, 6 Nov 2026, "In the field on Installed base is split by model" and "Definitions: In the field, split by model and Model (filter)" (migration 146, addition 0008zy, #238) |
| Used by | `flash.installed_base.in_field`; Assets → Installed base and Reports → Flash (Installed base), the landing card |
| As built today | `db/146` (0008zy), proved by `147`; the definition version of Installed base stays 0008zt. Matches the definition |

### Model (filter)

| Field | Value |
|---|---|
| Term | Model (nl: Model), the Installed base's page filter; "All models" (nl Alle modellen) first, "Unknown model" (nl Onbekend model) last |
| Key | URL parameter `f_model` (`data-testid` `flash-model`); API `GET /api/v1/reports/flash?overview=installed_base&f_model=<key>`; copy `flash.modelFilter`, `allModels`, `unknownModel`, `modelUnavailable`, `modelUnavailableSet` |
| Definition | A select next to Market, as on Maintenance, whose options are the models of the document's labels and rows. One model narrows the tiles, per-market bars, breakdowns, records and the breakdown file; the file's filters cell names `model=`. A measure or breakdown that a stored snapshot holds without the model reads "Not available with a Model filter" (nl "Niet beschikbaar met een modelfilter"). |
| Source | `cma.flash_overviews()`'s Installed base set [market, model, subscription_status]; `filterDocument` in `src/lib/flash.ts` |
| Counts / does not count | The month-end frozen list cannot filter by model: As of a month end its records are not narrowed and the dropped-filters notice names Model. The split by model is hidden while it is set |
| Unit and display | A select; the URL keeps it |
| Time rule | As the page |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | A model key typed into a label |
| Status | Proposed (for Kira to confirm) |
| Decided | 6 November 2026 (Proposed, Martin's brief); docs/decisions.md, 6 Nov 2026, "The Installed base gets a Model filter" and "Definitions: In the field, split by model and Model (filter)" (migration 146, addition 0008zy, #238) |
| Used by | `flash.installed_base.*` (every tile), Assets → Installed base (its own "now" view since addition 0009f, where it also narrows the donut and Per market, and "Not available with this filter" names a tile or chart the take cannot give) and Reports → Flash (Installed base), their files and the Flash API |
| As built today | `db/146` (0008zy), `147`; the web narrows the stored document. Matches the definition |

### Device past due

| Field | Value |
|---|---|
| Term | Device past due (nl: Apparaat achterstallig); the list's title "Devices past due" (nl "Apparaten achterstallig") |
| Key | Panel `past_due` of `/reports/installed-base` (`panel=past_due`); measure `components_past_due` of the records read (`GET /api/v1/reports/flash/rows?overview=installed_base&measure=components_past_due`); copy section `installedBase` |
| Definition | A tracked device (Device status) with at least one item past due (Past due). The list's count is of devices and the list states it, so it differs from the Items past due tile, which counts items: a device with two items past due is one device and two items. |
| Source | `cma.flash_rows_of` over `cma.flash_devices_of` |
| Counts / does not count | A device in an untracked status has no due items and is not listed |
| Unit and display | A count of devices; 50 rows a page, without the columns References, Missing references and Subscription linked; the file keeps every column |
| Time rule | The page's "now": the records read live |
| Scope | The tenant; narrowed by the page's Market, Model and Operational status filters |
| Equivalent in the source system | None |
| Not to use | "AEDs overdue" or "Overdue" in the label ("AED" is not used in a label, Device; "Overdue" is tasks' word) |
| Status | Decided (Martin, 8 November 2026) |
| Decided | 8 Nov 2026, "\"Device past due\" ... counts devices" and "Definitions: \"Device past due\" ..." (addition 0009f, this PR) |
| Used by | `flash.installed_base.components_past_due`; Assets → Installed base (`panel=past_due`) |
| As built today | `db/160`, proved by `161`; the web list in `web/src/components/InstalledBase.tsx`. Matches the definition |

### In the field without a linked subscription

| Field | Value |
|---|---|
| Term | In the field without a linked subscription (nl: In het veld zonder gekoppeld abonnement) |
| Key | Panel `unlinked` of `/reports/installed-base` (`panel=unlinked`); records filter `without_subscription_ref=true` (`f_without_subscription_ref`); `cma.field_devices_without_subscription_ref_of(tenant)`; the data quality check `field_device_without_subscription_ref` |
| Definition | The devices in the field (Device status) that carry no subscription link. One rule for the list and the data quality check `field_device_without_subscription_ref`, implemented once (`cma.field_devices_without_subscription_ref_of`), which `cma.data_quality_of` and the records read both use, so the list and the check always agree. |
| Source | `cma.field_devices_without_subscription_ref_of`, read by `cma.flash_rows_of` and `cma.data_quality_of` |
| Counts / does not count | The filter takes `true` alone (CMA04 else) and applies on the installed base only (400 `invalid_filter` elsewhere) |
| Unit and display | A list of devices, 50 rows a page, with the Records columns but not References, Missing references and Subscription linked |
| Time rule | The page's "now": the records read live |
| Scope | The tenant; narrowed by the page's filters |
| Equivalent in the source system | None |
| Not to use | A second implementation of the rule in the web or in SQL |
| Status | Decided (Martin, 8 November 2026) |
| Decided | 8 Nov 2026, "\"Device past due\" ... counts devices" (D6) and "Definitions: \"Device past due\" ..." (addition 0009f, this PR) |
| Used by | `field_device_without_subscription_ref`; Assets → Installed base (`panel=unlinked`), `/flash/rows` and `/flash/file` |
| As built today | `db/160`; `161`'s A1 and D1 prove the list equals the check's devices. Matches the definition |

### Devices on holding subscriptions

| Field | Value |
|---|---|
| Term | Devices on holding subscriptions |
| Key | `devices_on_holding`; the subscriptions list's column `devices_in_field` (its `devices` column is unchanged) |
| Definition | The devices in the field (Device status) linked to Holding subscriptions. A subscription's `devices_in_field` is its own devices in the field. |
| Source | `cma.device`, `cma.subscription` |
| Counts / does not count | Devices in the field only, on a Holding subscription only |
| Unit and display | A count |
| Time rule | As of the instant or of the snapshot's date |
| Scope | The tenant; per market |
| Equivalent in the source system | None |
| Not to use | "Devices" alone for it (Device), except on Customers → Active, where the label "Devices" is Devices per active customer, which sums this term per customer (Martin, 12 November 2026, "One meaning: D1's"); before addition 0009r that page's Devices counted the register's devices carrying the customer's id in any status |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …" |
| Used by | `flash.subscriptions.devices_on_holding`; Reports → Flash (Subscriptions) and its files |
| As built today | `cma.flash_subscriptions_of(tenant, date)` and `cma.flash_compute_of` (`136`). Matches the definition |

### Devices per holding subscription

| Field | Value |
|---|---|
| Term | Devices per holding subscription |
| Key | `devices_per_holding_subscription`; a measure of kind ratio (`web/src/lib/flash.ts`), never in `count_measures` |
| Definition | Devices on holding subscriptions divided by Holding subscriptions, to two decimals; left out of a row without a holding subscription. A subscription briefly holds one device more while an exchange runs (the new device before the old one is returned); no check flags this, so the figure can sit slightly above the contracted number. |
| Source | The two counts above |
| Counts / does not count | A ratio: the watch's jump never compares it, and a total is the ratio of the totals, never a sum of rows |
| Unit and display | A number with two decimals |
| Time rule | As of the instant or of the snapshot's date |
| Scope | The tenant; per market and device band |
| Equivalent in the source system | None |
| Not to use | "Average devices per customer" |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …" |
| Used by | `flash.subscriptions.devices_per_holding_subscription`; Reports → Flash (Subscriptions) |
| As built today | `cma.flash_ratio_of` (`136`); `137` checks every row against the quotient. Matches the definition |

### Device band

| Field | Value |
|---|---|
| Term | Device band |
| Key | Dim `device_band`; setting `flash.device_bands` (default `1,2,3`) |
| Definition | The group a Holding subscription falls in by its devices in the field: `0`, each listed value, and the last one open-ended (`1,2,3` gives `0`, `1`, `2`, `3+`; `1,3` gives `0`, `1-2`, `3+`). The setting holds strictly increasing positive whole numbers, one to six, no spaces. Every band has its row per market, zeros included. |
| Source | The setting and the Devices on holding subscriptions of each Holding subscription |
| Counts / does not count | Holding subscriptions only |
| Unit and display | The band's label; with `holding_subscriptions`, `devices_on_holding` and the ratio |
| Time rule | As of the instant or of the snapshot's date |
| Scope | The tenant; per market |
| Equivalent in the source system | None |
| Not to use | "Tier", "bucket" |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Bands and segments are tenant settings" (addition 0008zt, #233) |
| Used by | `cma.flash_count_band_of`, `cma.flash_count_bands_of`; Reports → Flash (Subscriptions). Customers → Active applies the same banding rule to Devices per active customer under its own setting `customers.device_bands` (default `1,2,3,6,11`: `0`, `1`, `2`, `3-5`, `6-10`, `11+`; one to eight increasing whole numbers from 1, each at most 1000), in the panel "Customers by number of devices" and the customer list's band filter; "Customers with n or more devices" takes its n from the third bound of `customers.device_bands`, or the last bound of a shorter list (Martin, 12 November 2026) |
| As built today | `136`; `137` proves the default and a custom setting. Matches the definition. For Customers → Active, `184` (addition 0009r); `185` proves the bands by hand |

### Subscription age

| Field | Value |
|---|---|
| Term | Subscription age |
| Key | Dim `age_band`; setting `flash.subscription_age_months` (default `12,24,36,48,60`); `cma.flash_age_months_of` |
| Definition | The whole months, as PostgreSQL's `age()` counts them, from the subscription's creation in Juo (`source_created_at`, Juo's `createdAt`) up to the business date: live, today in the tenant's zone; a snapshot, its own date. Juo's created date is the subscription's start (Juo owns subscriptions); a subscription moved into Juo carries the date it was moved. The bands over the active subscriptions are `<12`, `12-24`, …, `60+` and `unknown` without a creation date. The page also shows the cumulative "More than N months", derived from the bands; it includes subscriptions of exactly N whole months. |
| Source | `cma.subscription.source_created_at`, the setting |
| Counts / does not count | Active subscriptions only (`flash.active_subscription_statuses`); one to ten values in the setting |
| Unit and display | The band's label with `active_subscriptions`; "More than N months" per value |
| Time rule | Against the business date |
| Scope | The tenant; per market |
| Equivalent in the source system | Juo's subscription `createdAt` |
| Not to use | "Tenure"; "lifetime" for an age: Customer lifetime is a term of its own (the length of an active spell, Active customer terms) and is never an age |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Juo's created date is the subscription's start for age" (addition 0008zt, #233) |
| Used by | `flash.subscriptions.active_subscriptions` by `age_band`; Reports → Flash (Subscriptions); Customers → Subscriptions (the mix's Subscription age and the list's column: the same bands `flash.subscription_age_months`, applied to the Total subscriptions (the holding statuses), not to the active subscriptions alone as above) |
| As built today | `cma.flash_age_months_of`, `cma.flash_age_band_of`, `cma.flash_age_bands_of` (`136`); `137` checks the bands against the business date. Matches the definition |

### Customer segment

| Field | Value |
|---|---|
| Term | Customer segment |
| Key | Dim `segment` (overview `customers`); `cma.crm_contact.segment`; field `segment` of entity `contact` in `cma.connection_field`; setting `crm.customer_segments` (default empty) |
| Definition | The segment of an Active customer: the value of a mapped CRM contact property (Pulse4all: HubSpot `customer_type`) on the linked contact, when it equals one of the codes of `crm.customer_segments` (case-insensitively, shown in the setting's spelling), else `unknown`; never inferred from anything else. Pulse4all's codes are `B2B` (a business customer) and `B2C` (a consumer), the values of its HubSpot `customer_type`; with this term B2B and B2C leave Domains still to define. |
| Source | The CRM contact's mapped property, of any type (free text or a dropdown; no enumeration is required), read by the ingest and stored trimmed in `cma.crm_contact.segment` (1 to 100 characters, no @ or control character; never kept in `raw`; cleared when the contact is deleted or forgotten) |
| Counts / does not count | A customer without a linked contact, with an empty or unlisted value, or whose contact is deleted counts as `unknown` |
| Unit and display | The code, or `unknown`, with `active_customers` |
| Time rule | As of the instant or of the snapshot's date (the contact as the CMA holds it) |
| Scope | The tenant; per market |
| Equivalent in the source system | The mapped contact property |
| Not to use | "Customer type" as the CMA's word; "B2B" for a rule of the CMA |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Customer segment comes from a mapped CRM contact property"; "The customer segment's mapped CRM property may be of any type" (addition 0008zt, #233) |
| Used by | `cma.flash_store_customers_of`, `cma.flash_segment_of`; `flash.customers.active_customers` by `segment`; Reports → Flash (Active customers); Customers → Active (the segment filter, the comparison B2B versus B2C) |
| As built today | `136` (column, trigger, ingest, bands); seed `02` maps the property and sets `B2B,B2C`; `137` proves them. Matches the definition |

### Status meaning

| Field | Value |
|---|---|
| Term | Status meaning (nl: Betekenis van de status) |
| Key | Setting `subscription.status_meanings` (JSON, default `{}`); `cma.flash_status_settings_of`; copy keys `mh_<measure>` |
| Definition | A tenant's own words for what a Juo status means for its business line, per status an `en` and/or `nl` text of 1 to 200 characters without an @. Flash's hints on the status measures end with the tenant's statuses, each with its meaning in the reader's language or the word alone. Juo's words stay the status itself (Subscription status). |
| Source | The tenant setting (seed `02` holds Bas's meanings for active, failed, paused, canceled and expired); keys only from Juo's seven statuses |
| Counts / does not count | Not a figure. A second tenant never sees another's meanings; a hint on an older snapshot uses today's statuses and meanings |
| Unit and display | A hint line: "Counts: …" (since 0008zu Active customers, Total subscriptions and their cards, each with the tenant's holding statuses and their meanings; Active subscriptions as before), "Active statuses: …" on amount_per_cycle, "Holds devices: …" (the holding measures and `device_band`), paused, "Ended: …" (churned); also the overview cards and headings of customers, subscriptions and installed base |
| Time rule | As of today's configuration |
| Scope | The tenant |
| Equivalent in the source system | None |
| Not to use | A meaning in code or in copy |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Status meanings in Flash's tooltips come from tenant configuration" (addition 0008zt, #233) |
| Used by | `cma.flash_page` (`settings`), `cma.flash_document_of` (`settings`); Reports → Flash (hints) |
| As built today | `136`; `137` proves two tenants never share meanings. Matches the definition |

### Data-quality check field_device_on_non_holding_subscription

| Field | Value |
|---|---|
| Term | Field device on a non-holding subscription |
| Key | `field_device_on_non_holding_subscription` (order 370); `cma_read.dq_field_device_on_non_holding_subscription` |
| Definition | A device in the field on a subscription whose status neither holds devices (Device-holding status) nor is ended (`flash.ended_subscription_statuses`); Pulse4all: paused, merged, never-subscribed. Fixed in the asset register. `field_device_on_ended_subscription` is unchanged, so no device is listed twice; `active_subscription_without_device` now reads the holding statuses (its key kept). |
| Source | `cma.device`, `cma.subscription` |
| Counts / does not count | Devices in the field with a linked subscription the CMA holds; a `not_found` link is `device_subscription_ref_unknown` |
| Unit and display | Findings per check and market |
| Time rule | As of the stored data-quality result (Refreshed at) |
| Scope | The tenant; per market |
| Equivalent in the source system | None |
| Not to use | "Orphan device" |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …"; "Device-holding statuses (Bas, 5 Nov 2026)" (addition 0008zt, #233) |
| Used by | `cma.data_quality_of`, `cma.data_quality_flash_checks`; Reports → Data quality and Flash's data-quality overview |
| As built today | `136`; `137`. Matches the definition |

### Flash overview measures

| Field | Value |
|---|---|
| Term | Flash overview measures (the figures of each overview; nl as the page shows them) |
| Key | `cma.flash_overviews()` (`measures`, `count_measures`, `headline`); a figure's key in the metric catalog is `flash.<overview>.<measure>`; the fields of a record in the JSON rows keep the database's snake_case names (convention 3's exception) |
| Definition | The figures each Flash overview gives, per grouping set (the totals, per market, the breakdowns), live or as of a snapshot. Every one follows the overview's base set (`cma.flash_<overview>_of`), so a figure and its list hold the same records. See the table below |
| Source | As each overview's base set (docs/architecture/data-model/0008.md, Data model: Flash) |
| Counts / does not count | Deleted records and records the latest full read no longer returns never count; a source not set up gives no figure, never a zero; a measure that does not apply (its setting empty: `with_required_refs` while `commerce.required_contact_refs` is empty) is left out, never 0 or all |
| Unit and display | A count, a number of days, or an amount per currency (never summed across currencies); a measure left out reads "Not applicable" (nl "Niet van toepassing") on screen, an empty cell in a file, and is absent from the JSON |
| Time rule | Stock overviews as of the instant (live) or measured against the snapshot's date (as of a date); flow overviews over the business dates of a period in the tenant's zone |
| Scope | The tenant; per market (a catalog market's code, or unknown). A breakdown's value a source writes freely (a SKU, a warehouse, a payment status, a pipeline, a stage, a task's type or status) is `other` when it holds an @ or a control character or runs over 100 characters, in the figures and their lists alike |
| Equivalent in the source system | None: each figure is the CMA's count over its mirror |
| Not to use | "Failed payment", "dunning" (Payments: Failed renewal); "connected" for a source (a source is set up or not); "customer" alone (Active customer) |
| Status | Proposed (for Kira to confirm) |
| Decided | 1 November 2026 (Proposed); docs/decisions.md, 1 Nov 2026, "Definitions: Flash, …"; 2 Nov 2026, "Definitions: a Flash snapshot's stock figures …", "The watch runs in a subtransaction of its own" (the value `other`), "Definitions: Churn's ended statuses …" and "Definitions: amount_per_cycle and contact_deleted"; 3 Nov 2026, "Definitions: a Flash measure that does not apply is left out, never 0" (addition 0008zn); 1 November 2026, "Definitions: the Dutch labels of Flash" (addition 0008zn, #214); 2 November 2026, "Definitions: Flash's labels after the second review" and "Definitions: Flash's rows answer in snake_case" (addition 0008zn, #214); 5 Nov 2026, "Definitions: Device-holding status, Holding subscription, …" (addition 0008zt, #233) |
| Used by | `cma.flash_compute_of`, `cma.flash_snapshot`, `cma.flash_rows` (a count measure filters the list to its records); `cma.data_quality_of` (the check `field_device_on_ended_subscription` reads `flash.ended_subscription_statuses`, `active_subscription_without_device` and `field_device_on_non_holding_subscription` read `flash.device_holding_statuses`); every measure has a hint (copy key `mh_<measure>`, Status meaning); the metric catalog's `flash.<overview>.<measure>` entries; Reports → Flash (`/reports/flash`) and its files |
| As built today | `122`, `136` (0008zt's dims and measures), `138` (0008zu: the split set, the definition version); `123`, `137` and `139` check every measure against hand-computed figures (B2, B3) and a measure that does not apply (B27). Matches the definition |

| Overview | Measure | Meaning |
|---|---|---|
| Active customers (`customers`) | `customers_held` | Store customers the CMA holds |
| | `active_customers` | Active customer (by dim `segment`, Customer segment) |
| | `paused_customers` | Store customers with a paused subscription and none in a device-holding status |
| | `linked_to_contact` | Store customers linked to a CRM contact (0008h) |
| | `with_required_refs` | Of those linked, whose contact the CMA holds and carries every ref of `commerce.required_contact_refs`. Not applicable while that setting is empty (no reference is required, so none is met or missed): left out live and in the snapshot, absent from the JSON, an empty cell in a file, "Not applicable" (nl "Niet van toepassing") on screen, never 0 or all |
| Subscriptions (`subscriptions`; titled "Active subscriptions" before 0008zu) | `subscriptions` | All statuses (nl Alle statussen; labelled "Subscriptions" before 0008zu, renamed so it never reads as a figure larger than the headline): subscriptions the latest full read returns in every status, merged and never-subscribed included (payment state `none`). Total subscriptions is the headline; All statuses counts every status |
| | `holding_subscriptions` | Total subscriptions (nl Totaal abonnementen), the overview's headline: of those, a status in `flash.device_holding_statuses` (Pulse4all: active + failed); split per holding status by the set [market, status] (zeros included, adding up to the market's figure). It is not `subscriptions` (All statuses), which counts every status |
| | `active_subscriptions` | Of those, a status in `flash.active_subscription_statuses` (the paying ones; the "active" part of Total subscriptions) |
| | `paused_subscriptions` | Of those, status paused |
| | `amount_per_cycle` | The active subscriptions' amounts, each for its own billing cycle, summed per currency: a store selling monthly and yearly plans adds both, so it is no monthly figure (the list shows each subscription's interval; nl: Bedrag per cyclus) |
| | `devices_on_holding`, `devices_per_holding_subscription` | Device-holding status, Devices on holding subscriptions, Devices per holding subscription (a ratio); by dim `device_band`; `active_subscriptions` by dim `age_band` (Subscription age) |
| Installed base (`installed_base`) | `devices` | Devices the asset register holds, in any status (the installed base) |
| | `in_field`, `in_stock` | Of those, in a status flagged in the field, or in stock (Device status) ; the In the field tile is split by model (In the field, split by model) and the page takes a Model filter (Model (filter)) |
| | `in_field_on_holding` | Of those in the field, on a Holding subscription (by dim `subscription_status`; In the field on a holding subscription) |
| | `components_past_due` | The maintenance items past due of those in a tracked status (Past due, Asset terms; nl: Items achterstallig) |
| | `items_due_3m` | Their items not past due whose due date falls within three months of today (live) or of the snapshot's date |
| Churn (`churn`) | `churned` | Churn (subscription) (nl: Uitgevallen) |
| Orders (`orders`) | `orders` | Store orders created in the period, test and deleted orders left out; split by Order kind (First, Renewal, Repeat, Unknown only above 0), which add up to it |
| | `units` | The quantities of their lines |
| | `amount` | Their totals less refunded, per currency |
| Payments (`payments`) | `orders` | Kind order: those store orders, each with its financial status as the store states it (Financial status, nl: Financiële status; never "Payment status", Payment state) |
| | `amount` | Kind order: their totals less refunded, per currency |
| | `renewals` | Kind renewal: renewals (renewed) of the subscription app in the period |
| | `failed_renewals` | Kind renewal: Failed renewal (nl: Mislukte verlengingen) |
| Open deals, Open tickets (`open_deals`, `open_tickets`) | `open_deals`, `open_tickets` | Open deal, Open ticket |
| | `median_age_days`, `oldest_age_days` | Their median and highest age in whole days since creation |
| Open tasks (`open_tasks`) | `open_tasks`, `overdue` | Open task and its overdue (nl: Te laat) |
| Reviews (`reviews`) | `reviews` | Published reviews of counted channels submitted in the period (0008ze) |
| | `negative` | Of those, negative (`reviews.negative_max_rating`) |
| | `rating_sum` | The sum of their ratings; the average is `rating_sum` / `reviews` |
| Data quality (`data_quality`) | `findings` | Data-quality findings: the records a check of `cma.data_quality_catalog()` finds, `field_device_on_ended_subscription` flags a device in the field on a subscription in a status of `flash.ended_subscription_statuses`, and `customer_required_ref_missing` says `contact_deleted` for a contact the CRM deleted; per check and market ("data quality" itself stays under Domains still to define) |

### Order kind

| Field | Value |
|---|---|
| Term | Order kind (nl: Ordersoort), one of First (nl: Eerste), Renewal (nl: Verlenging), Repeat (nl: Herhaal) and Unknown (nl: Onbekend) |
| Key | `order_kind` (`cma.commerce_order.order_kind`: `first`, `renewal`, `repeat`, `unknown`); dim `kind`; copy `flash.kind_first`, `kind_renewal`, `kind_repeat`, `kind_unknown` |
| Definition | What kind of order a store order is, computed when the order is stored (migration 0007b): Renewal when its source name or app id is named in `commerce.renewal_source_names` or `commerce.renewal_app_ids`, else First when the store holds no earlier order of that store customer, Repeat when it holds one, and Unknown when that count is missing. |
| Source | `cma.commerce_order.order_kind`, computed in the order's upsert and reclassified when either setting changes (`cma.reclassify_orders()`) |
| Counts / does not count | Flash's Orders headline is split by it: First, Renewal and Repeat always (zeros included) and Unknown only above 0, so the parts add up to Orders; per market when one is chosen; none for a snapshot without the rows of the set [market, store, kind]. Test and deleted orders never count |
| Unit and display | "First n · Renewal n · Repeat n", plus "Unknown n" only when above 0, on the landing card and in the overview's totals; the kind dim and the records' kind column show the same words (the code on hover), files keep the codes |
| Time rule | As Orders: the order's business date in the tenant's zone |
| Scope | The tenant; per market |
| Equivalent in the source system | None: the CMA's own derivation from the store's orders and the two settings |
| Not to use | "First" or "First order" for Sales → First orders' attributed first order (pending, Customers and orders: that is the CRM's attribution, this is the store-order count); "first order" in the Subscription audit means Order kind First only (a purchase's own store order is its purchase order); "New" or "Reorder" for Repeat |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed, Martin's brief); docs/decisions.md, 5 Nov 2026, "Flash's Orders headline is split by order kind" and "Definitions: Assets (rail group), Order kind, Renewal (order) and Reviews' All" (addition 0008zw, #236) |
| Used by | `courtesy.orders` and the rest of `courtesy.*` (setting `courtesy.order_kinds` selects the courtesy population among first, repeat and renewal; Courtesy order); `flash.orders.orders` (the split), `cma.flash_split_set_of`, `cma.flash_split_order_of`, `cma.flash_headline_split_of`, `cma.flash_headline`, `cma.flash_stored_split_of`; `cma.subscription_audit_of`'s `billing_link` and `after_chargeback` (first order, other store order; `206`); Reports → Flash (Orders: the landing card, the overview's totals, the [market, store, kind] breakdown and the records' kind column) |
| As built today | `db/142` (0008zw): the split read from the set [market, store, kind] summed over stores, live and as of a date; the definition version of Orders stays 0008zn. Matches the definition |

### Renewal (order)

| Field | Value |
|---|---|
| Term | Renewal (nl: Verlenging), an order kind |
| Key | `order_kind` value `renewal`; copy `flash.kind_renewal` |
| Definition | A store order of the kind Renewal: an order whose source name or app id is named as the subscription app's in the two settings of Order kind. |
| Source | `cma.commerce_order.order_kind` `renewal` |
| Counts / does not count | A count of store orders, one of the parts of Orders' split. It is not Payments' renewals (the subscription app's renewed events, Flash's Payments, kind renewal) and not a Failed renewal (Juo's failed attempt); the three come from different systems and are never added |
| Unit and display | "Renewal n" in the split of Orders; Payments keeps "Renewals" (nl: Verlengingen) |
| Time rule | As Orders |
| Scope | The tenant; per market |
| Equivalent in the source system | None: the CMA's classification (Order kind) |
| Not to use | "Renewal" alone for Payments' renewals or a failed renewal |
| Status | Proposed (for Kira to confirm) |
| Decided | 5 November 2026 (Proposed); docs/decisions.md, 5 Nov 2026, "Definitions: Assets (rail group), Order kind, Renewal (order) and Reviews' All" (addition 0008zw, #236) |
| Used by | `flash.orders.orders` (the Renewal part); Reports → Flash (Orders) |
| As built today | As Order kind. Matches the definition |

## Active customer terms

Proposed on 11 November 2026 (Martin; Kira confirms), addition 0009l, brief B35 with addendum A: Customers → Active follows the active customer base: who the active customers are, in which markets and segments, how they were acquired, how long they stay, what they are worth, how the base grows and shrinks, and how cohorts retain. The population is Flash's (Active customer, Total subscriptions); the history is reconstructed from the subscriptions the CMA holds and stored by a refresh (the Take), so a figure of the past is an estimate, and a past pause counts as holding. Time rules: the four tiles of the present (Active customers, Total subscriptions, Monthly recurring amount and its average) are live, as of the page's Updated; Customer age, Customer lifetime, CLV realised, Churned last 30 days, the Acquisition channel and every series are as of the take (History as of). On this page "customer" in a label means an Active customer (a store customer of the population), as in "Subscriptions per customer"; the term "customer" alone stays pending (Domains still to define, Customers and orders). Settings (tenant; no Configuration screen yet): `customers.cohort_ages_months` (default `3,6,12,24,36`; one to eight increasing whole numbers, each at most 120), `customers.age_months` (default `12,24,36,48,60`; one to ten), `customers.history_months` (60; 12 to 120), `customers.refresh_minutes` (5; 1 to 1440), `customers.history_notice_minutes` (15; 1 to 1440) and `reports.fx_eur_rates` (default `{}`; a JSON object of currency codes with the euros one unit is worth, and `as_of`). Labels are written out in the UI because the style allows no all-caps word (`verify:copy`): CLV, CAC and EUR are what sales says, in hints at most.

### Active (rail page)

| Field | Value |
|---|---|
| Term | Active (nl: Actief; copy key `nav.active`); the page title is "Active customers" (nl: Actieve klanten) |
| Key | Page key `active`; href `/reports/active`; catalog `active.*` |
| Definition | The label of Customers → Active, the first page of the Customers group. It defines no figure: the figures carry their own terms. |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Shown to `reports.view` or `performance.team`; team figures only, never per person. The Customers group's breadcrumb leads to it |
| Unit and display | First in the group, which runs Active, Courtesy, Reviews, Cancellations; the digit keys of the group's pages follow that order |
| Time rule | None |
| Scope | The rail of every tenant |
| Equivalent in the source system | None |
| Not to use | None yet |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Customers → Active (`/reports/active`) is a new page, first in the Customers group, …" and "Definitions: Active (rail page), Customer start, …" (addition 0009l); 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (this PR) |
| Used by | Customers → Active; `GET /api/v1/reports/active`, `/rows` and `/file` |
| As built today | Matches the definition |

### Customer start

| Field | Value |
|---|---|
| Term | Customer start (nl: Klant sinds; `active.colCustomerStart`) |
| Key | `customer_start` (the list's column and the file's); `customerStart` in the API |
| Definition | The earliest of the store customer's creation in the store (`commerce_customer.source_created_at`) and the creation of any of its subscriptions in the store's subscription connection (`subscription.source_created_at`). |
| Source | `cma.commerce_customer` (Shopify), `cma.subscription` (Juo) |
| Counts / does not count | Counts the customer's own subscriptions of its store, whatever their status. A subscription moved into the subscription app carries the date it was moved, so a customer of that migration starts then unless the store knows the customer earlier |
| Unit and display | A date, in the tenant's zone |
| Time rule | The creation instant's business date in the tenant's zone |
| Scope | The Active customers of the tenant; per store |
| Equivalent in the source system | None: the earlier of Shopify's customer `createdAt` and Juo's subscription `createdAt` |
| Not to use | None yet |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.customer_age_median`, `active.customer_age_bands`, `active.cohort_retention`, `active.list`; Customers → Active (the list, Customer age, Cohorts) |
| As built today | `cma.active_base_of` (`172`) takes the least of the two; the data note names a dominant cohort, because migrated subscriptions carry the move date. Whether the old CRM's or Shopify's created date is better is an Open decision |

### Customer age

| Field | Value |
|---|---|
| Term | Customer age (nl: Klantduur; `active.customerAge`) |
| Key | `age_months` (the list's column), API `ageMonths`, `customerAge`, `ageBands`; setting `customers.age_months`; catalog `active.customer_age_median`, `active.customer_age_bands` |
| Definition | The whole months, as PostgreSQL's `age()` counts them (`cma.flash_age_months_of`), from Customer start to the business date. The bands over the Active customers are `<12`, `12-24`, … from the setting; the page also shows the cumulative "More than 12 / 24 / 36 months" (the first three values), counted per customer here and per subscription in Flash (Subscription age). |
| Source | Customer start; the setting |
| Counts / does not count | Active customers only. "More than N months" includes a customer of exactly N whole months |
| Unit and display | Months; the median, the bands and the three shares |
| Time rule | Against the business date in the tenant's zone |
| Scope | The Active customers of the tenant; per market, segment and Direct / Indirect |
| Equivalent in the source system | None |
| Not to use | "Tenure" and "lifetime" (Customer lifetime is a different term: the length of an active spell, never an age); "Subscription age" for it (the age of one subscription) |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "The new terms of the page are Proposed for Kira to confirm, …" and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.customer_age_median`, `active.customer_age_bands`; Customers → Active (tile, Customer age, the comparison, the list) |
| As built today | `cma.active_base_of` (`172`) uses `cma.flash_age_months_of`. Matches the definition |

### Monthly recurring amount

| Field | Value |
|---|---|
| Term | Monthly recurring amount (nl: Maandelijks terugkerend bedrag; `active.monthlyAmount`) |
| Key | `monthly_amount` (the list), API `amounts`, `monthlyAmount`; catalog `active.monthly_recurring_amount`; SQL `cma.active_month_factor_of`, `cma.active_billing_of`, `cma.active_eur_of`, `cma.active_fx_ok`; setting `reports.fx_eur_rates` |
| Definition | Per currency, the sum over the Holding subscriptions in a paying status (`flash.active_subscription_statuses`, as Flash's `amount_per_cycle`) of the amount per cycle turned into one month: day 365.25/12, week 365.25/84, month 1, year 1/12, each divided by `billing_interval_count`. It is Juo's contracted amount, not revenue. |
| Source | `cma.subscription` (`amount_per_cycle`, `currency`, `billing_interval`, `billing_interval_count`, `status`) |
| Counts / does not count | Counts a holding subscription that pays. Does not count a failed subscription's amount (Flash's amount rule), a pause, or an ended subscription; never summed across currencies. The indicative euro line is shown only while `reports.fx_eur_rates` holds a rate for every currency shown, labelled "≈ euros, indicative" with the rates' date (nl: "≈ euro, indicatief"), and is otherwise absent, never computed from a guess |
| Unit and display | An amount per currency, one line each; the average per active customer beside it (Average monthly amount per active customer) |
| Time rule | Live for the present tile (Updated); per month end for the history, as of the take (History as of), by the reconstruction (a past pause counts as holding) |
| Scope | The Active customers of the tenant; per market, segment and Direct / Indirect |
| Equivalent in the source system | Juo's price per billing cycle; sales often calls the figure MRR |
| Not to use | "Revenue" (invoices and payments stay NetSuite's); "MRR" as the CMA's word |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Amounts are per currency and never summed across currencies; …" (D4) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.monthly_recurring_amount`, `active.average_monthly_amount`; Customers → Active (tile, the amounts over time, Markets, the comparison, the list) |
| As built today | `cma.active_month_factor_of` and `cma.active_base_of` (`172`); `173` proves the factors and that no currencies are added |

### Average monthly amount per active customer

| Field | Value |
|---|---|
| Term | Average monthly amount per active customer (nl: Gemiddeld maandbedrag per actieve klant; `active.averageAmount`) |
| Key | API `average` of an amount; catalog `active.average_monthly_amount` |
| Definition | Per currency, the Monthly recurring amount divided by the Active customers that have a holding subscription in that currency. |
| Source | Monthly recurring amount, Active customer |
| Counts / does not count | A customer with subscriptions in two currencies counts in each, in its own amounts; a currency with no customer shows no average (an empty cell, never 0) |
| Unit and display | An amount per currency |
| Time rule | As Monthly recurring amount |
| Scope | The Active customers of the tenant; per market, segment and Direct / Indirect |
| Equivalent in the source system | None |
| Not to use | "Revenue" (as Monthly recurring amount) |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.average_monthly_amount`; Customers → Active (tile, Markets, the comparison) |
| As built today | `cma.active_top` and `cma.active_rest` (`172`). Matches the definition |

### Ended time (subscription)

| Field | Value |
|---|---|
| Term | Ended time (no label of its own; used in the data note) |
| Key | SQL `cma.active_spells_of`; API `notes.noEndedTime` |
| Definition | The moment a subscription ended: its `canceled_at`; else the `occurred_at` of its latest event into a status of `flash.ended_subscription_statuses`; else unknown. |
| Source | `cma.subscription` (`canceled_at`), `cma.subscription_event` |
| Counts / does not count | A subscription in an ended status with an unknown Ended time is left out of the history and counted in a data note, never guessed. A current pause ends the holding interval at `paused_at`; past pauses are not in Juo's data and count as holding |
| Unit and display | An instant; shown only as the count in the data note |
| Time rule | The instant, placed in a month end by the tenant's zone |
| Scope | The tenant's subscriptions |
| Equivalent in the source system | Juo's cancellation time |
| Not to use | None yet |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "The history is reconstructed per request from the subscriptions the CMA holds, …" (D3) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.base_over_time`, `active.inflow`, `active.outflow`, `active.net_change`; Customers → Active (the data note above the base over time) |
| As built today | `cma.active_base_of` (`172`). Juo's events exist only since late October and early November 2026, so an older expiry has no Ended time until a later read finds one |

### Inflow, Outflow and Net change

| Field | Value |
|---|---|
| Term | Inflow, Outflow and Net change (nl: Instroom, Uitstroom, Netto verandering; in the UI a spell is an "active period", nl "actieve periode") |
| Key | `inflow`, `outflow`, `net` (API `months`, `inflowByChannel`); catalog `active.inflow`, `active.outflow`, `active.net_change`; SQL `cma.active_spells_from`, `cma.active_month_cube_from`, `cma_read.active_customer_month` |
| Definition | An active spell of a store customer starting (Inflow) or ending (Outflow) in a month. A spell is a maximal stretch in which at least one of the customer's subscriptions holds by the reconstruction (created to Ended time, or the start of a current pause). Net change = Inflow − Outflow, which equals the difference of two month ends. |
| Source | `cma.subscription`, `cma.subscription_event` (Ended time) |
| Counts / does not count | A customer whose subscriptions overlap or leave a gap counts as one spell or two, by the reconstruction; a reactivation starts a new spell. It is not Churn (subscription), which counts subscription events, and not a "new customer", which stays in Domains still to define |
| Unit and display | Customers per month; Inflow split by Direct / Indirect in the bars, Outflow in one colour, Net change as the line |
| Time rule | The month of the spell's start or end, in the tenant's zone |
| Scope | The Active customers' stores; per market, segment and Direct / Indirect |
| Equivalent in the source system | None |
| Not to use | "Churn" for Outflow; "New customers" for Inflow |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.inflow`, `active.outflow`, `active.net_change`, `active.base_over_time`; Customers → Active (Inflow and outflow, Markets' net change); `cma_read.active_customer_month` |
| As built today | `cma.active_spells_of` and `cma.active_month_cube_from` (`172`); `173` A3 proves Net change = month end − previous month end = Inflow − Outflow |

### Customer cohort

| Field | Value |
|---|---|
| Term | Customer cohort (nl: Klantcohort; `active.cohortsCard` "Customer cohorts", "Klantcohorten") |
| Key | `cohort`, API `cohorts`, `cohortSplits`, `grouping` (`month`, `quarter`); setting `customers.cohort_ages_months`; catalog `active.cohort_retention`; SQL `cma.active_cohorts_of`, `cma.active_cohort_cube_from`, `cma_read.customer_cohort` |
| Definition | The active spells grouped by the month or quarter of the customer's Customer start, followed at the ages of `customers.cohort_ages_months`. The share at an age is the share of the cohort still in a spell at its start plus the age. Mature as in Cohort terms: a cell is a dash until every customer in the cohort is that old. |
| Source | Customer start; the spells (Ended time) |
| Counts / does not count | A cohort that holds more than 40% of the customers in the range gets a note: subscriptions moved into the subscription app carry the date they moved. |
| Unit and display | A heatmap with the share and the number in every cell, and the curves of the last six mature cohorts; a split (none, segment, Direct / Indirect) pools the cohorts in range per value |
| Time rule | The Customer start's month or quarter in the tenant's zone; Mature as of now |
| Scope | The Active customers' stores; per market, segment and Direct / Indirect |
| Equivalent in the source system | None |
| Not to use | "Cohort" for a group of a period report; "Lead cohort" or "Order cohort" for it |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.cohort_retention`; Customers → Active (Cohorts); `cma_read.customer_cohort` |
| As built today | `cma.active_cohort_cube_from` (`172`); `173` A5 checks sizes, shares and maturity against hand counts |

### Acquisition channel

| Field | Value |
|---|---|
| Term | Acquisition channel (nl: Acquisitiekanaal). The column and filter label is "Direct / Indirect" (nl: Direct / Indirect); the values are "Indirect · call center" (nl: Indirect · callcenter), "Direct · self-service" (nl: Direct · selfservice) and "Unknown" (nl: Onbekend) |
| Key | API `channel` (the filter `&channel=`, the list row), `byChannel`, `inflowByChannel`, `unknownChannel`, `level`; reader views `acquisition_channel`; values `indirect`, `direct`, `unknown`; catalog `active.acquisition_channel_share`; SQL `cma.active_channel_of`. These keys are this page's: Review channel's `byChannel` and `channel` are another term's on another page |
| Definition | How the store customer's first order was acquired, by the attribution Sales → First orders gives it (`cma.first_orders_of`, the `attribution.*` settings, no second rule): Indirect when the attribution is `call_center`, Direct when it is `self_service`, Unknown when the first order is not attributed. It is attributed exactly as Sales → First orders attributes: every first order from the first order deal the CRM holds, over every order deal and not from the attribution's history start. A customer with several attributed first orders takes the earliest by T. |
| Source | `cma.first_orders_of` over the attribution's history (the order's deal, contact and calls), the store customer of its linked order; the settings `attribution.*` |
| Counts / does not count | Unknown is shown with its count and a data note of its reasons, never folded into Direct. Five reasons as built: `no_contact` (no CRM contact, or First orders' kind no_contact), `before_history` (the Customer start lies before the date of the first order deal the CRM holds; UI label "Started before the first order deal on record", nl "Gestart vóór de eerste bekende besteldeal"), `no_first_order`, `no_order_deal` (no first order deal) and `order_not_matched` (a first order that matches no store order of the customer; a fifth case, derived, beside the four of the decision). Changing `attribution.assisted_levels` moves a customer between Indirect and Direct with no other change |
| Unit and display | A count and a share per value; "Indirect n% · Direct n% · Unknown n%" under Active customers, in whole percents that add up to 100 (largest remainder); the Indirect share is over the customers with a known channel (n known in its title); in the list the Direct / Indirect cell holds First orders' level code under the channel, with its label ("Acquired through") on hover |
| Time rule | As First orders' (every order deal; the attribution's history start only dates the note: before it the attribution sees no touches older than the intake start, so some orders count as Direct that may have been Indirect); the Customer start against the first order deal for `before_history` |
| Scope | The Active customers of the tenant; every panel, the list and the file take the filter |
| Equivalent in the source system | None: First orders' attribution, read per customer |
| Not to use | "Channel" alone (Review channel; the CMA's channel rows); "assisted" in a label |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Every active customer has an Acquisition channel: …" (D8), "The labels are the column and filter "Direct / Indirect" …" (D9) and "Definitions: Acquisition channel, Direct order, Indirect order, …" (this PR, addition 0009l); 12 November 2026 (Martin), "Customers → Active attributes as Sales → First orders ..." and "Definitions: Acquisition channel is attributed as Sales → First orders ..." (#267, addition 0009n) |
| Used by | `active.acquisition_channel_share`; Customers → Active (the filter, tiles, Inflow, Markets, the survival split, Cohorts' split, the list and the file); `cma_read.active_customer_month`, `cma_read.customer_cohort` |
| As built today | `cma.active_channel_of` reads `cma.first_orders_of` once over every order deal (from `-infinity` to now) and re-implements no evidence; `177` A2 proves it against First orders' attribution rows over every order deal, both ways, in each database it runs in. The note's date is `cma.active_take.attribution_start`. Read live: at three times prod's volume the page's read misses its 500 ms target (Open decisions) |

### Direct order and Indirect order

| Field | Value |
|---|---|
| Term | Direct order and Indirect order (no Dutch label yet) |
| Key | `self_service` (Direct order), `call_center` (Indirect order), the attribution of `cma.first_orders_of` |
| Definition | A first order whose attribution is `self_service` (Direct order) or `call_center` (Indirect order), by Sales → First orders. |
| Source | `cma.first_orders_of` |
| Counts / does not count | Counts attributed first orders only; renewals, repeat orders and orders without a contact are counted apart, never attributed (KPIs 2) |
| Unit and display | Sales → First orders keeps its own labels (self-service, call center); Customers → Active says Direct and Indirect for the customer |
| Time rule | As First orders |
| Scope | The tenant's attribution |
| Equivalent in the source system | None |
| Not to use | "Assisted" in a label (Acquisition channel) |
| Status | Proposed (for Kira to confirm with the attribution rules open in docs/open-decisions.md, Indirect sales) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Acquisition channel, Direct order, Indirect order, …" (this PR, addition 0009l) |
| Used by | `first_orders.*`, `active.acquisition_channel_share`; Sales → First orders; Customers → Active |
| As built today | Matches the definition; the First orders hints say the call center is Indirect and self-service is Direct on Customers → Active |

### Customer lifetime

| Field | Value |
|---|---|
| Term | Customer lifetime (nl: Klantlevensduur; `active.lifetimeMedian` "Customer lifetime (median)") |
| Key | API `lifetime`, `survival`, `median`; catalog `active.customer_lifetime_median`; SQL `cma.active_km_from`, `cma.active_km_json`, `cma.active_survival_of`, `cma.active_spell_lengths_of` |
| Definition | The expected length of an active spell, estimated as the median of a Kaplan–Meier survival curve over all spells in whole months: an ended spell is an event at its length, an active spell is censored at its age today. At an age the survival is the product over the ages up to it of (1 − events ÷ spells at risk), at risk being the spells with length at least the age. |
| Source | The spells (Customer start, Ended time) |
| Counts / does not count | Every spell, ended or running. No mean is shown, because ended spells in a short history are biased towards short ones. When the curve has not fallen to 50% within the observed history the page says "Not reached yet: more than N months" (nl: "Nog niet bereikt: langer dan N maanden"), N the longest observed age, never a number |
| Unit and display | Whole months, the median and the curve per segment or per Direct / Indirect, the 50% line marked, each median labelled where reached |
| Time rule | The spells as of the take, on a monthly age grid |
| Scope | The Active customers' stores; per market, segment and Direct / Indirect |
| Equivalent in the source system | None |
| Not to use | "Lifetime" for Customer age or Subscription age (Customer lifetime is never an age); "average lifetime"; "tenure" |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Customer lifetime is a new term: …" (D10) and "Definitions: Acquisition channel, Direct order, Indirect order, Customer lifetime, …" (this PR, addition 0009l) |
| Used by | `active.customer_lifetime_median`, `active.retention`; Customers → Active (tile, the comparison, Survival) |
| As built today | `cma.active_km_from` and `cma.active_survival_of` (`172`); `173` A12 checks a hand-computed table (ties, censoring at an event's age, a split value with one spell, not reached) |

### Retention (customer)

| Field | Value |
|---|---|
| Term | Retention (customer) (nl: Retentie; `active.m_retention` "Retention at {n} months", "Retentie na {n} maanden") |
| Key | API comparison measure `retention`; catalog `active.retention`; settings `customers.age_months` (its first three values are the ages shown) |
| Definition | At an age, the Kaplan–Meier survival at that age: the product through that age (Customer lifetime), so the curve crosses 50% at its median. The cells of Customer cohort's heatmap are another figure, the share of the cohort still active at an age. |
| Source | The spells |
| Counts / does not count | Spells running or ended, as Customer lifetime counts them; a dash with a hint where no spell is that old |
| Unit and display | A share at 12, 24 and 36 months in the comparison |
| Time rule | As Customer lifetime |
| Scope | Per segment (B2B, B2C, Unknown) and for all |
| Equivalent in the source system | None |
| Not to use | None yet; a heatmap cell of Customer cohort is that term's share, not this one |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Definitions: Acquisition channel, Direct order, Indirect order, Customer lifetime, Retention (customer) …" (this PR, addition 0009l) |
| Used by | `active.retention`; Customers → Active (the comparison) |
| As built today | `cma.active_survival_of` (`172`); the survival at the age, not the age minus one |

### Customer lifetime value (realised)

| Field | Value |
|---|---|
| Term | Customer lifetime value (realised) (nl: Klantwaarde, gerealiseerd; CLV realised is what sales says; the UI writes it out) |
| Key | `clv` (the list), API `clv`, `clvCurrency`; catalog `active.clv_realised_average`, `active.clv_realised_median`, `active.clv_realised_per_month` |
| Definition | The store's lifetime amount spent of a store customer (`commerce_customer.amount_spent`, Shopify's `amountSpent`), in the store's currency. The average and the median are over the Active customers; "per month of customer age" is the average of each customer's value divided by its Customer age in months (age 0 counts as 1). It covers the store's history only. |
| Source | `cma.commerce_customer.amount_spent` (Shopify) |
| Counts / does not count | Per currency, never summed across currencies; a customer without an amount counts in no average. Open decisions keeps Shopify versus NetSuite as the source of value |
| Unit and display | An amount per currency: the average with the median under it, per customer in the list |
| Time rule | As of the CMA's last read of the store at the take (History as of) |
| Scope | The Active customers of the tenant; per market, segment and Direct / Indirect |
| Equivalent in the source system | Shopify's customer `amountSpent` |
| Not to use | "Customer value (realised)" (renamed, D11); "revenue" |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "\"Customer value (realised)\" is renamed Customer lifetime value (realised) …" (D11) and "Definitions: Acquisition channel, Direct order, Indirect order, Customer lifetime, …" (this PR, addition 0009l) |
| Used by | `active.clv_realised_average`, `active.clv_realised_median`, `active.clv_realised_per_month`, `active.segment_difference`; Customers → Active (tile, the comparison, the list) |
| As built today | `cma.active_top`, `cma.active_rest` and `cma.active_rows` (`172`). Matches the definition |

### Churn rate

| Field | Value |
|---|---|
| Term | Churn rate (nl: Uitvalpercentage; `active.slot_churn_rate`); built in the data layer since addition 0009ze, per market, and shown since addition 0009zh on Customers → Subscriptions (a tile and by month) and on Customers → Active's Churn rate card. The card alone carries one related figure under its figure, the subscriptions churned in the last 30 days, linked to Flash's Churn overview over the same 30 days |
| Key | `churn_rate` (`cma_read.subscription_churn_month`, with `base`, `churned`); catalog `active.churn_rate`; tenant settings `subscriptions.migration_bulk_min_pct` (default 5: the share of a store's migrated events a month needs to count toward its migration) and `subscriptions.rates_start_month` (the floor of every store's start) |
| Definition | The subscriptions churned in a month (Churn (subscription)) divided by the Total subscriptions at the previous month end, per market. |
| Source | `cma.subscription_month_take` (kinds `churned` and `start`, from the subscription app's status events, reconstructed) |
| Counts / does not count | Complete months only, per market, from each store's start month, derived from the data and never a date in code: the first month whose starting base already holds the store's migrated subscriptions, that is the month after the store's last month with migrated events (a month counts toward the migration when it holds at least `subscriptions.migration_bulk_min_pct` of the store's migrated events, default 5; a later month below that share is a straggler (nl: Nakomer), reported in `cma_read.subscription_store_start` and never moving the start; a store whose migration is spread so thin that no month holds the share takes its busiest migration month as the last); a store without migrated events starts at the first complete calendar month after its first event; no store starts before the Rates start month (`subscriptions.rates_start_month`, one date for every store, the later of the two applies), over the stores whose start month it is or later; a move to failed counts as churn only where `flash.ended_subscription_statuses` holds failed (Kira), and the Failed rate stands beside it. For a selection of markets or stores (no market filter: every market; a store filter: that store) it is the same ratio over the summed base: the churned subscriptions of the selected stores whose month counts, divided by the sum of their Total subscriptions at the previous month end; a store whose rates have not started in that month adds to neither. The Churn rate card shows the last complete month's rate of the market filter (or of every market), and no figure under a segment or channel filter, where it says the rate is per market; with no complete month it says so, never a zero. Beside it the real figure "Churned, last 30 days", Churn (subscription), links to Flash |
| Unit and display | A share of the base (1 is 100 %); one decimal on the card and the page's tile, with the month and the churned count over the base |
| Time rule | By month |
| Scope | The tenant; per market |
| Equivalent in the source system | None |
| Not to use | "Churn rate" for Churned, last 30 days (Churn (subscription)'s count) |
| Status | Proposed (the card is no longer a placeholder; for Kira to confirm Churn (subscription), whether failed counts, and the start month per store); Martin's rule of 20 November 2026 answers GB's first month: GB moved into Juo in May 2025 (2 events in April, about 5,900 in May), so its rates start in June 2025 (docs/open-decisions.md) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Placeholders reserve the slot, …" (D5) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l); 20 November 2026, docs/decisions.md, 20 Nov 2026, "The Churn rate counts per market from each store's first complete calendar month …" and "Definitions: Churn rate moves from Pending to Proposed …", "The Churn rate and the Failed rate start at the first month whose starting base holds a store's migrated subscriptions …" and "Definitions: the start of the Churn rate and the Failed rate per store …" (addition 0009ze, this PR); 21 November 2026, docs/decisions.md, 21 Nov 2026, "For a selection of markets or stores (no market filter: every market; …" , "Customers → Active's Churn rate card shows the last complete month's …" and "Definitions: Churn rate and Failed rate gain the wording for a selection …" (addition 0009zh, this PR); 23 November 2026, docs/decisions.md, 23 Nov 2026, "Customers → Subscriptions's churn rate, failed rate and movements, and Customers → Active's Churn rate card, start at 1 June 2026 for every store, …" and "Definitions: Rates start month …" (addition 0009zl, PR #308) |
| Used by | `cma_read.subscription_churn_month`, `cma_read.subscription_store_start`, `cma.subscription_store_start`, `cma.subscription_rate_start_of`, `cma.subscription_month_take`; `active.churn_rate`; Customers → Active (the Churn rate card, Unit economics); Customers → Subscriptions (tile, months, rates); `cma.subscriptions_churn_card`, `cma.subscriptions_page`; catalog `subscriptions.churn_rate` |
| As built today | `210`: `cma_read.subscription_churn_month` gives, per tenant, market and complete month, `base`, `churned`, `moved_to_failed`, `churn_rate` and `failed_rate` (four decimals), from `cma.subscription_month_take`; `cma.subscription_store_start` (and its reader `cma_read.subscription_store_start`) holds per store its migrated events per month, the last month of its migration, its stragglers and the month its rates start (`cma.subscription_rate_start_of`, setting `subscriptions.migration_bulk_min_pct`, default 5); `211` checks both rates against a hand count and a store's start month with a bulk migration month, a late straggler and a store without migration. `216`: `cma.subscriptions_churn_card(market)` gives the last complete month's `base`, `churned` and `moved_to_failed` from `cma.subscription_month_take`, read in the same statement as the stored answer above the fold of Customers → Active, and `cma.subscriptions_page` the rates by market and month; `217` checks the card and the page against the month take. `224`: a store's `rate_start_month` is the later of its own and `subscriptions.rates_start_month`, and `225` proves it. Matches the definition |

### Cost of acquisition

| Field | Value |
|---|---|
| Term | Cost of acquisition (nl: Acquisitiekosten; `active.slot_cac`); a placeholder. CAC is what sales says |
| Key | `cac`; catalog `active.cac` |
| Definition | As intended: the acquisition cost of a month divided by the Inflow of that month. |
| Source | Marketing spend per market and month (the ad platforms) and the call center's cost (paid hours from the CMA × an hourly rate per employer, configuration): neither is connected |
| Counts / does not count | Never computed yet; no number, zero or dash that reads as zero |
| Unit and display | An amount per currency, once defined |
| Time rule | By month |
| Scope | The tenant; per market once defined |
| Equivalent in the source system | None |
| Not to use | "CAC" in a label |
| Status | Pending: the sources and their owners (ad spend per market and month; an hourly rate per employer) are open |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Placeholders reserve the slot, …" (D5) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.cac`; Customers → Active (Unit economics) |
| As built today | A placeholder card with no figure |

### Cost per subscription

| Field | Value |
|---|---|
| Term | Cost per subscription (nl: Kosten per abonnement; `active.slot_cost_per_subscription`); a placeholder |
| Key | `cost_per_subscription`; catalog `active.cost_per_subscription` |
| Definition | As intended: the acquisition cost of a month divided by the subscriptions created in that month. |
| Source | As Cost of acquisition, and `cma.subscription` (creation) |
| Counts / does not count | Never computed yet; no number, zero or dash that reads as zero |
| Unit and display | An amount per currency, once defined |
| Time rule | By month |
| Scope | The tenant; per market once defined |
| Equivalent in the source system | None |
| Not to use | None yet |
| Status | Pending: as Cost of acquisition |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Placeholders reserve the slot, …" (D5) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.cost_per_subscription`; Customers → Active (Unit economics) |
| As built today | A placeholder card with no figure |

### Customer lifetime value (projected)

| Field | Value |
|---|---|
| Term | Customer lifetime value (projected) (nl: Klantwaarde, verwacht; `active.slot_clv_projected`); a placeholder |
| Key | `clv_projected`; catalog `active.clv_projected` |
| Definition | As intended: the Average monthly amount per active customer divided by the Churn rate. |
| Source | Average monthly amount per active customer and Churn rate |
| Counts / does not count | Never computed yet; no number, zero or dash that reads as zero. The comparison panel shows its row as "Not connected yet" |
| Unit and display | An amount per currency, once defined |
| Time rule | As Churn rate |
| Scope | The tenant; per segment once defined |
| Equivalent in the source system | None |
| Not to use | "Projected customer value" (renamed, D11) |
| Status | Pending: it waits for Kira's confirmation of the Churn rate, which Customers → Active's card shows since addition 0009zh |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "\"Customer value (realised)\" is renamed Customer lifetime value (realised) …" (D11) and "Definitions: Acquisition channel, Direct order, Indirect order, Customer lifetime, …" (this PR, addition 0009l) |
| Used by | `active.clv_projected`; Customers → Active (Unit economics, the comparison) |
| As built today | A placeholder card and row with no figure; no formula in code |

### Customer lifetime value to cost of acquisition

| Field | Value |
|---|---|
| Term | Customer lifetime value to cost of acquisition (nl: Klantwaarde ten opzichte van acquisitiekosten; `active.slot_clv_to_cac`); a placeholder. "CLV to CAC" is what sales says |
| Key | `clv_to_cac`; catalog `active.clv_to_cac` |
| Definition | As intended: Customer lifetime value (projected) divided by Cost of acquisition. |
| Source | The two figures it divides |
| Counts / does not count | Never computed yet; no number, zero or dash that reads as zero |
| Unit and display | A ratio, once defined |
| Time rule | By month |
| Scope | The tenant; per market once defined |
| Equivalent in the source system | None |
| Not to use | "Customer value to CAC" (renamed, D11) |
| Status | Pending: it waits for both figures |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "\"Customer value (realised)\" is renamed Customer lifetime value (realised) …" (D11) and "Definitions: Acquisition channel, …" (this PR, addition 0009l) |
| Used by | `active.clv_to_cac`; Customers → Active (Unit economics) |
| As built today | A placeholder card with no figure |

### Payback

| Field | Value |
|---|---|
| Term | Payback (months) (nl: Terugverdientijd (maanden); `active.slot_payback_months`); a placeholder |
| Key | `payback_months`; catalog `active.payback_months` |
| Definition | As intended: Cost of acquisition divided by the Average monthly amount per active customer. |
| Source | Cost of acquisition and Average monthly amount per active customer |
| Counts / does not count | Never computed yet; no number, zero or dash that reads as zero |
| Unit and display | Months, once defined |
| Time rule | By month |
| Scope | The tenant; per market once defined |
| Equivalent in the source system | None |
| Not to use | None yet |
| Status | Pending: it waits for Cost of acquisition |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, "Placeholders reserve the slot, …" (D5) and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l) |
| Used by | `active.payback_months`; Customers → Active (Unit economics) |
| As built today | A placeholder card with no figure |

### History as of

| Field | Value |
|---|---|
| Term | History as of (nl: Geschiedenis per; `active.historyAsOf` "History as of {time}", `active.historyLate` "History as of {time}, {minutes} min old", `active.historyStale` "History as of {time}, being recomputed after a settings change") |
| Key | `take.computedAt` of `GET /api/v1/reports/active` (with `businessDate`, `stale`, `ageMinutes`, `late`) |
| Definition | The moment the Take that Customers → Active reads its history from was last computed or found unchanged against its inputs' change markers (a quiet run moves it without computing). It is Customers → Active's form of Refreshed at: the page shows its take as History as of, and the figures beside it are those of that instant, whatever the page's own time. The markers hold the subscriptions, their events, the devices, the stores' customers with their link to a contact, the orders, the CRM's contacts, the stores, the device statuses and models, the markets, the connections' kind and account and the tenant's time zone. They do not hold the CRM's deals, calls, emails and associations, nor the telephony behind the acquisition channel and the courtesy calls: those follow at the next change of a marker or at the next business date, at most a day. |
| Source | `cma.active_take.computed_at`, written by `cma.active_refresh_of` |
| Counts / does not count | The tiles of the present are not as of it (Updated). A take that is stale (a setting changed) or older than `customers.history_notice_minutes` shows a notice beside it |
| Unit and display | hh:mm in the viewer's zone, on the title row, next to Updated |
| Time rule | The transaction time of the refresh that last computed the take or found it unchanged, shown in the viewer's zone |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Refreshed at" on this page (it is the same idea, with the page's own label) and "Last updated" |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, D13 and "Definitions: History as of, Tiles as of, ..." (#267); 12 Nov 2026, "Definitions: History as of ..." (#267) |
| Used by | Customers → Active (title row, the notices); `GET /api/v1/reports/active` (`take`) |
| As built today | `172`; `174` (the quiet run, `cma.active_take.inputs_key`); `173` proves the stale and late states, `175` the quiet run |

### Tiles as of

| Field | Value |
|---|---|
| Term | Tiles as of (nl: Tegels per; `active.tilesAsOf` "Tiles as of {time}") |
| Key | `presentAt` of `GET /api/v1/reports/active` (the stored tiles' instant) |
| Definition | The moment the stored tiles of Customers → Active are of. It is shown until the live present's read is in, and then replaced by Updated: the four tiles of the present take their places without a shift in the layout. |
| Source | The Take's document (`cma.active_top`) until `cma.active_now` answers |
| Counts / does not count | A page where the live read fails keeps the stored tiles and this label |
| Unit and display | hh:mm in the viewer's zone, on the title row |
| Time rule | As of the take |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Cached" |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, D16 and "Definitions: History as of, Tiles as of, ..." (#267) |
| Used by | Customers → Active (title row) |

### As of

| Field | Value |
|---|---|
| Term | As of (nl: Per; `active.tilesFromTake` "As of {time}", nl "Per {time}") |
| Key | `presentSource` (`live` or `take`) and `presentAt` of `GET /api/v1/reports/active`; `source` and `computed_at` of `cma.active_now`; the tenant setting `active.present_source` |
| Definition | The moment the four present tiles of Customers → Active are of when the tenant's setting `active.present_source` is `take`: the Take's moment, not the read's. With `live` (the default) the title row says Updated and the tiles are of the read. |
| Source | `cma.active_now`, from the Take's own present rows (`cma.active_present_stored_of`); a tenant without a take yet is answered live |
| Counts / does not count | D2's equality with Flash's Active customers is checked at the take's moment. Choosing take changes D13 for the tiles (they are no longer live). The choice is Martin's, after the 08:10 measurement of both paths (`tools/perf/active-present-breakdown.sql`); no default is changed in code |
| Unit and display | hh:mm in the viewer's zone, with the take's date when the take is not of today, on the title row |
| Time rule | As of the take |
| Scope | Per tenant, for `reports.view` or `performance.team` |
| Equivalent in the source system | None |
| Not to use | "Cached" |
| Status | Proposed (for Kira to confirm) |
| Decided | 12 November 2026 (Martin); docs/decisions.md, 12 Nov 2026, "The tiles' present of Customers → Active can be read from the take ..." and "Definitions: Acquisition channel is attributed as Sales → First orders ..." (#267, addition 0009n) |
| Used by | Customers → Active (title row) |
| As built today | `176`; `177` T1 and T2 prove the tiles from the take equal the live ones at the take's moment |

### Attribution history note

| Field | Value |
|---|---|
| Term | Attribution history note (nl: no label of its own; `active.noteAttributionStart` on Customers → Active and `firstOrders.historyMeaning` on Sales → First orders: "Before {date} the attribution sees no touches older than the intake start, so some orders count as {direct} that may have been {indirect}.", nl "Vóór {date} ziet de toerekening geen contactmomenten van vóór de start van de intake, dus sommige bestellingen tellen als {direct} die mogelijk {indirect} waren.") |
| Key | `cma.active_take.attribution_start`; `cma.first_orders_history_start_of`; `settings.attribution` |
| Definition | The attribution's history start (`intake.start_date` plus `attribution.window_days`) stated as a note, with what it means: before it the attribution sees no touches older than the intake start, so some orders count as Direct (Sales → First orders: self-service) that may have been Indirect (call center). It does not bound the attribution: every first order from the first order deal is attributed. |
| Source | `cma.first_orders_history_start_of` |
| Counts / does not count | The same sentence in en and nl on both pages, each filling in its own two words; Customers → Active shows it whenever a history start exists |
| Unit and display | A date and the sentence, as a note |
| Time rule | The date is the history start |
| Scope | Customers → Active; Sales → First orders |
| Equivalent in the source system | None |
| Not to use | "Unknown until" (the attribution is no longer Unknown before it) |
| Status | Proposed (for Kira to confirm) |
| Decided | 12 November 2026 (Martin); docs/decisions.md, 12 Nov 2026, "Customers → Active attributes as Sales → First orders ..." (#267, addition 0009n) |
| Used by | `active.acquisition_channel_share`; Customers → Active; Sales → First orders |
| As built today | `177` A3 proves the note's date is the history start |
| As built today | `ActivePending.tsx` (Streamed) swaps the tiles when `cma.active_now` is in |

### History is being prepared

| Field | Value |
|---|---|
| Term | History is being prepared (nl: De geschiedenis wordt voorbereid; `active.historyPreparing`) |
| Key | `history` of `GET /api/v1/reports/active` (the state without a take) |
| Definition | The state of Customers → Active while its tenant has no Take: the page says so and shows no figure of the history, never zeros. |
| Source | No row in `cma.active_take` for the tenant |
| Counts / does not count | The tiles of the present stay live. No churn count, no split by acquisition channel and no tile under a channel filter until a take exists; `tiles.activeCustomers.byChannel` and `unitEconomics.churned30d` are null; the list's total is null and the file answers 409 `history_not_ready` |
| Unit and display | A notice in place of the history panels |
| Time rule | Until the first refresh has run |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | A zero, a dash that reads as zero |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, D13 (#267) |
| Used by | Customers → Active; `GET /api/v1/reports/active`, `/rows`, `/file` |
| As built today | `172`; `173` proves that no figure appears without a take |

### Take (Customers → Active)

| Field | Value |
|---|---|
| Term | Take (the stored results of Customers → Active; no label of its own: the page shows its instant as History as of; Flash's is Current take) |
| Key | `cma.active_take`, `cma.active_base`, `cma.active_customer`, `cma.active_spell`, `cma.active_month`, `cma.active_cohort`, `cma.active_document`; settings `customers.refresh_minutes`, `customers.history_notice_minutes`, `active.present_source`; `cma.active_refresh()` |
| Definition | The stored results the history of Customers → Active is read from: the active customer base, its customers, spells, months and cohorts, and the page's answers per filter (the documents), as one refresh computed them at one instant. One take per tenant, kept by the job `cma-refresh-active-customers` every minute for a tenant whose take is older than `customers.refresh_minutes` or marked stale. |
| Source | `cma.active_refresh_of` over the CMA's mirrors (`cma.active_base_of` and the fresh reads) |
| Counts / does not count | A change of a setting the stored rows depend on marks the take stale in the setting's own transaction and never refreshes there; a mark set while a refresh runs is kept. The four tiles of the present are not in it (they are live) unless the tenant setting `active.present_source` is `take`, when they are read from its own present rows and say As of |
| Unit and display | Shown as History as of; no customer data, ids, codes, amounts and times only |
| Time rule | The instant of the refresh |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Cache" (no request cache; it is a stored result) and "snapshot" (a dated, never-changed take) |
| Status | Proposed (for Kira to confirm) |
| Decided | 11 November 2026 (Martin); docs/decisions.md, 11 Nov 2026, D13 and D16 (#267) |
| Used by | Customers → Active; `GET /api/v1/reports/active`, `/rows`, `/file`; `cma_read.active_customer_month`, `cma_read.customer_cohort` |
| As built today | `172` (tables, refresh, stale mark); `173` proves the take equals a fresh computation row for row |

### Devices per active customer

| Field | Value |
|---|---|
| Term | Devices per active customer (nl: Apparaten per actieve klant; `active.devicesTerm`, `active.devicesCard` "Customers by number of devices"); on Customers → Active the label "Devices" (the list's column, the markets' column, "Devices in the band") is this term |
| Key | The document part `device_customers` of `GET /api/v1/reports/active` (`deviceCustomers`); `cma.active_customer.devices`; setting `customers.device_bands`; catalog `active.devices_per_customer`, `active.device_band_customers`, `active.device_from_share` |
| Definition | The devices in the field (a Device status that counts as in the field) of the asset register whose subscription reference is a Holding subscription of the customer, in the subscription's market, per Active customer: what Flash counts as Devices on holding subscriptions, summed per customer. A customer with Holding subscriptions and no such device counts 0 and is never left out (band `0`). Devices per customer on the page is this term averaged over the Active customers. Beside the bands the panel shows the average, the median and the customers with n or more devices (Device band). |
| Source | `cma.active_customer.devices`, written by `cma.active_refresh_of` from `cma.active_base`'s `devices_in_field` of the customer's holding rows |
| Counts / does not count | Devices in the field on Holding subscriptions only; not the devices that carry the customer's id in any status (Flash's customer figure, `cma.active_base.customer_devices`, which no read of the page uses any more); devices without a subscription reference are Data quality's check |
| Unit and display | A count; bands as in Device band; the average to two decimals |
| Time rule | As of the take (History as of) |
| Scope | Per tenant; per Active customer; narrowed by the page's filters |
| Equivalent in the source system | None |
| Not to use | "AED" in a label or a key (Device); "Average devices per customer" |
| Status | Proposed (for Kira to confirm) |
| Decided | 12 November 2026 (Martin); docs/decisions.md, 12 Nov 2026, "Definitions: Devices per active customer ..." (#273, brief B36, addition 0009r) |
| Used by | Customers → Active (the panel after Subscription mix, the markets' and the comparison's figures, the customer list and its band filter); `GET /api/v1/reports/active` (`deviceCustomers`, `devicesFromShare`), `/rows` and `/file` (`band`) |
| As built today | `184`; `185` proves it by hand and against a fresh computation. Matches the definition |

## Rail terms

Decided by Martin on 5 November 2026 (addition 0008zv, #235; the Assets group and the order Time before Team, addition 0008zw, #236): the left rail's groups and the Live board's unit. These are words of the navigation, not figures. The rail pages with no figure yet (Subscriptions, Payments, Compliance, Quality monitoring, Fulfillment, Storage, Purchase orders; Fleet management while its setting is off) are placeholders (Decision log, 13, 14 and 15 Nov 2026).

### Contact-center organisation

| Field | Value |
|---|---|
| Term | Contact-center organisation (nl: Contactcenterorganisatie; the rail shows the organisation's own name) |
| Key | SQL `cma.organisation.is_contact_center` (`cma_read.organisation.is_contact_center`); the web's `Principal.contactCenters`; the organisation key in `/live/<organisation key>` and in `?organisation=<key>` |
| Definition | An organisation of the tenant (an employer) that the tenant flags as a contact center: its people have a Live board of their own. |
| Source | The CMA: tenant configuration on `cma.organisation`, set by seed `02` or in Studio; no screen writes it |
| Counts / does not count | Counts an active, flagged organisation. Does not count an inactive or an unflagged one; a person belongs to the organisation their user record names |
| Unit and display | A name in the rail's Live group, one item per organisation; a tenant with none flagged has no Live group |
| Time rule | None (configuration, read with every request) |
| Scope | One tenant; Pulse4all's value is seed `02`'s (Newco of Pulse4all Subscriptions), never code |
| Equivalent in the source system | None |
| Not to use | "Call center" alone for the organisation (the Live board's people are the organisation's users, its lines are not tied to it yet); "department" |
| Status | Decided |
| Decided | 5 November 2026 (Martin); docs/decisions.md, 5 Nov 2026, "Live is per contact-center organisation" and "Definitions: Live board (per contact-center organisation), Contact-center organisation, Sales and Customers (rail groups)" (addition 0008zv, #235) |
| Used by | The Live group and the Live board; `live.people.*`, `live.tiles.*` (the people of one organisation); `GET /api/v1/live/board?organisation=<key>`; Welcome's Needs attention (the missed callers line shows only where a contact center exists) |
| As built today | The identity read returns the tenant's active flagged organisations by name (`findPrincipal`, one statement); `/live/<key>` of an unknown or unflagged key renders the not-found page with status 200 (a soft 404, to keep the loading skeleton). The filter is a view, not an access boundary: every `monitoring.live` holder may read the whole tenant |

### Live board

| Field | Value |
|---|---|
| Term | Live board (nl: Live-bord) |
| Key | `/live/<organisation key>`; `GET /api/v1/live/board`; `live.*` catalog keys; the page key `/live/board` in the metric catalog |
| Definition | The screen of one contact-center organisation's people right now: their status groups, clock times and shifts, with the day's inbound calls (Inbound today: Inbound, Answered, Unanswered, Service level, Talk time, Average to answer), the day's outbound calls (Outbound today: Attempts, Connected, Connected rate, Conversations, Talk time, Average talk time), the missed callers, the Follow-up now strip and the chart Inbound today by hour. Inbound today, Outbound today and Follow-up now are each one panel of six figures in one row; the Team panel is one row too, a figure per group tile (six or seven columns, as many as the groups shown) and Paid today after them; the order of the parts is Inbound, Outbound, Follow-up, Team, the chart, Missed last. The title row says when the board read last (Updated). It is per contact-center organisation. |
| Source | `cma.team_now()`, `cma.team_members_now()`, `cma.roster_today()`, `cma.inbound_now()`, `cma.outbound_now()` (`164`, over `cma.outbound_today_of`, `166`; read in the same statement as the inbound part), `cma.follow_up_summary()`, in one transaction; for the chart, `GET /api/v1/reports/inbound?group=hour` (`cma.inbound_service`, the figures of Reports → Inbound) |
| Counts / does not count | The people, their team memberships and today's shifts are those of the organisation's users. The status flags, the inbound and outbound tiles, the missed callers and the Follow-up now strip cover the whole tenant: a line is not tied to an organisation yet, and every counted line is answered by the one flagged organisation today, so the caption on the call parts names it as answering all counted lines; it holds only while one organisation answers them all. The Follow-up now strip has its own caption, saying it covers the whole business line |
| Unit and display | One board per flagged organisation, labelled with its name; breadcrumbs Welcome › Live › the organisation's name; without `?organisation` the API answers the whole tenant |
| Time rule | Today in each person's own zone; only Outbound today dates each call in its line's zone, as Reports → Calls does (Day, gap D34), while Inbound today, its Talk time included, counts the tenant's day (Day); the chart's hours are each line's zone (Day, gap D4, through `cma.inbound_calls_of`); polled every 10 seconds while the tab is visible; the chart is read a minute after each read while the tab is visible, not in the poll |
| Scope | One contact-center organisation (people); the tenant (calls); needs `monitoring.live`; the chart also needs `reports.view` or `performance.team` |
| Equivalent in the source system | None; the call figures follow Aircall's definitions (Inbound call, Missed inbound call) |
| Not to use | "Team board" (a team is a group of people inside an organisation, a different term) |
| Status | Decided |
| Decided | 5 November 2026 (Martin); docs/decisions.md, 5 Nov 2026, "Live is per contact-center organisation" (addition 0008zv, #235); 19 November 2026, "Definitions: Paid (nl: Betaald) and Paid today on the Live board" (addition 0009z) |
| Used by | `live.*` (`live.outbound.*` for Outbound today, `live.inbound.talk` for Inbound today's Talk time, `live.paid_today_minutes` for the Team panel's Paid today, copy keys `live.paidToday` and `live.paidTodayHint`); the Live group; `GET /api/v1/live/board`; `live.inbound.hours` for the chart (copy key `live.hoursTitle`); the title row's Updated (`live.updatedAt`) |
| As built today | `boardOfOrganisation` in `web/src/lib/live.ts` filters the one read; the call parts' caption (copy key `live.callsAllLines`; Inbound today, Outbound today, Inbound today by hour and Missed, not called back) is "All counted {organisation} lines" (nl: "Alle meetellende lijnen van {organisation}"). The Follow-up now strip's caption is "The whole business line, not only {organisation}'s." (nl: "De hele businesslijn, niet alleen die van {organisation}."; copy key `live.followUpWholeBusinessLine`). The mapping of lines to an organisation is an Open decision. The Team panel (`data-testid` `team-tiles`) has a column per group tile and, after them, Paid today (Paid today): the grid is `repeat(N, minmax(0, 1fr))` for the tiles and `minmax(9.5rem, auto)` for Paid today, which has its own width, and its hint sits behind the info mark |

### Team (rail group)

| Field | Value |
|---|---|
| Term | Team (nl: Team), a rail group label |
| Key | Copy key `nav.team`; group id `team` |
| Definition | The rail group of the pages about the people of the contact center: People and Quality monitoring, in that order (Roster sits last in the Time group). The word names a group of pages; "team" for a group of people inside an organisation is Team (Live board's Not to use). |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Every page keeps its href and its permission; a group with no page the person may see is absent. A person with `quality.manage` and no other permission of the group sees Quality monitoring alone (an analyst); a supervisor holds none of the group's permissions in the default ladder and sees no Team group |
| Unit and display | A group after Time and before Reports. The group's breadcrumb leads to the first page of it the person may see: People for a manager, Quality monitoring for an analyst. The digit keys of its pages follow the visible order |
| Time rule | None |
| Scope | The rail of every tenant; agents and supervisors hold none of the group's permissions in the default ladder and see no Team group |
| Equivalent in the source system | None |
| Not to use | "Team" for one group of people (a team inside an organisation is a different term) |
| Status | Decided (the label and the order) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (#278); 14 Nov 2026, "Quality monitoring's permission is `quality.manage`, …" and "Definitions: Fulfillment and Storage (rail pages), …" (#278); 25 Nov 2026, "Definitions: Roster moves …" (this PR) |
| Used by | `nav.team`, `nav.people`, `nav.qualityMonitoring`; Team → People (`users.manage_agents` or `users.manage_all`), Quality monitoring (`quality.manage`) |
| As built today | Matches the definition |

### Time (rail group)

| Field | Value |
|---|---|
| Term | Time (nl: Time), a rail group label |
| Key | Copy key `nav.time`; group id `time` |
| Definition | The rail group of the pages about time worked and planned: My day, My hours, My schedule, Team hours and Roster, in that order. |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Every page keeps its href and its permission (My day and My hours `workday.own`, My schedule `roster.view`, Team hours `workday.team`, Roster `roster.manage`); a group with no page the person may see is absent |
| Unit and display | A group after Live and before Team. The group's breadcrumb leads to the first page of it the person may see; Roster's breadcrumb is Welcome › Time › Roster. For a manager and an admin the digit keys are Welcome 1, Messages 2, Live board 3, My day 4, My hours 5, My schedule 6, Team hours 7, Roster 8, People 9, and Quality monitoring has no key |
| Time rule | None |
| Scope | The rail of every tenant; an agent sees My day, My hours and My schedule, a supervisor adds Team hours |
| Equivalent in the source system | None |
| Not to use | "Team" for the group that holds Roster |
| Status | Decided (the order) |
| Decided | 25 November 2026 (Martin); docs/decisions.md, 25 Nov 2026, "Roster moves …" and "Definitions: Roster moves …" (this PR) |
| Used by | `nav.time`, `nav.roster`; Time → My day, My hours, My schedule, Team hours, Roster (`roster.manage`) |
| As built today | Matches the definition |

### Sales (rail group)

| Field | Value |
|---|---|
| Term | Sales (nl: Verkoop), a rail group |
| Key | Copy key `nav.sales`; group id `sales` |
| Definition | The rail group of the pages about leads and orders: Speed to lead, Follow-up, Funnel, Attempts per deal, Attempts per agent, Lead cohorts, First orders and Orders per person. |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Every page keeps its href (`/reports/...`), its permission and its per-person key; a group with no page the person may see is absent |
| Unit and display | A group with a trend icon, in the rail order Welcome, Messages, Live, Time, Team, Reports, Sales, Customers, Assets, Campaigns, Configuration (Time before Team and Assets after Customers since addition 0008zw, #236) |
| Time rule | None |
| Scope | The rail of every tenant |
| Equivalent in the source system | None |
| Not to use | "Sales" for a figure or for the HubSpot sales pipeline |
| Status | Decided |
| Decided | 5 November 2026 (Martin); docs/decisions.md, 5 Nov 2026, "Reports splits into Reports, Sales and Customers" and "Definitions: Live board (per contact-center organisation), Contact-center organisation, Sales and Customers (rail groups)" (addition 0008zv, #235) |
| Used by | `speed_to_lead.*`, `follow_up.*`, `funnel.*`, `attempts.*`, `attempts_per_agent.*`, `cohorts.*`, `first_orders.*`, `orders_per_person.*`; Sales → the eight pages above |
| As built today | Matches the definition; the first page of the group a person may see is the target of its breadcrumb |

### Customers (rail group)

| Field | Value |
|---|---|
| Term | Customers (nl: Klanten), a rail group label |
| Key | Copy key `nav.customers`; group id `customers` |
| Definition | The rail group of the pages about customers: Active, Subscriptions, Payments, Courtesy, Compliance, Reviews and Cancellations, in that order. Compliance is a placeholder; Subscriptions is built (addition 0009zh) and Payments (addition 0009zy). The word is a label for a group of pages; it does not define "customer", which is still pending (Domains still to define, Customers and orders). |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Every page keeps its href, its permission and its per-person key; a group with no page the person may see is absent |
| Unit and display | A group with a person icon, after Sales and before Assets |
| Time rule | None |
| Scope | The rail of every tenant |
| Equivalent in the source system | None |
| Not to use | "Customers" or "Klanten" for a count of people or as the term "customer" (see Active customer: Store customer, Webwinkelklant) |
| Status | Decided (the label only; the term "customer" stays pending) |
| Decided | 5 November 2026 (Martin); docs/decisions.md, 5 Nov 2026, "Reports splits into Reports, Sales and Customers" and "Definitions: Live board (per contact-center organisation), Contact-center organisation, Sales and Customers (rail groups)" (addition 0008zv, #235); 11 Nov 2026, "Customers → Active (`/reports/active`) is a new page, first in the Customers group, …" and "Definitions: Active (rail page), Customer start, …" (this PR, addition 0009l); 21 Nov 2026, "Definitions: Subscriptions (rail page) moves from Pending to Proposed, …" (this PR, addition 0009zh) |
| Used by | `active.*`, `courtesy.*`, `reviews.*`, `cancellations.*`, `nav.subscriptions`, `nav.payments`, `nav.compliance`, `placeholders.*`; Customers → Active (`/reports/active`), Subscriptions, Payments, Courtesy (`/reports/courtesy`), Compliance, Reviews, Cancellations |
| As built today | Matches the definition: Subscriptions is `/reports/subscriptions` (addition 0009zh); the group's breadcrumb leads to Active, and the digit keys of its pages follow the visible order |

### Assets (rail group)

| Field | Value |
|---|---|
| Term | Assets (nl: Assets), a rail group label |
| Key | Copy key `nav.assets`; group id `assets` |
| Definition | The rail group of the pages about the devices the asset register holds: Installed base, Fulfillment, Maintenance, Storage, Purchase orders, Pledge lists and Fleet management, in that order. Fulfillment, Storage and Purchase orders are placeholders; Fleet management is a placeholder until its tenant setting is on. The word names a group of pages, not one device: "Asset" for one unit in a label stays retired (Asset terms, Device). |
| Source | `web/src/lib/nav.ts` (`navEntries()`) |
| Counts / does not count | Every page keeps its href (`/reports/installed-base`, `/reports/fulfillment`, `/reports/maintenance`, `/reports/storage`, `/reports/purchase-orders`, `/reports/pledge-lists`, `/reports/fleet-management`) and its permission (`reports.view` or `performance.team`; `pledges.view` for Pledge lists; Fleet management is last); a group with no page the person may see is absent |
| Unit and display | A group with a box icon, after Customers. Installed base is a "now" view of its own with no As of, light by default (the filters, the tiles, In the field per model as a donut, Per market stacked per model, from the stored current take) and its breakdowns, lists and serial search loaded only when asked as address state (`panel=`, `serial=`; addition 0009f); Flash keeps its own Installed base overview, with As of and history |
| Time rule | None |
| Scope | The rail of every tenant |
| Equivalent in the source system | None |
| Not to use | "Assets" for one device or a count of devices (Device); "Customers → Maintenance" (Maintenance moved here) |
| Status | Decided |
| Decided | 5 November 2026 (Martin); docs/decisions.md, 5 Nov 2026, "Assets is a rail group with its own Installed base page" and "Definitions: Assets (rail group), Order kind, Renewal (order) and Reviews' All" (addition 0008zw, #236); 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (#278); 14 Nov 2026, "Two more placeholder pages in Assets: Fulfillment and Storage, …" and "Definitions: Fulfillment and Storage (rail pages), …" (#278); 15 Nov 2026, "Fleet management is a new placeholder rail page, …" and "Definitions: Fleet management (rail page) …" (this PR); 16 Nov 2026, "Definitions: Fleet management (rail page) changed …" (addition 0009t, this PR) |
| Used by | `flash.installed_base.*`, `maintenance.*`, `nav.fulfillment`, `nav.storage`, `nav.purchaseOrders`, `nav.fleetManagement`, `placeholders.*`; Assets → Installed base, Fulfillment, Maintenance, Storage, Purchase orders, Pledge lists, Fleet management |
| As built today | Matches the definition: Installed base is `/reports/installed-base` (`web/src/components/InstalledBase.tsx` and `web/src/lib/installed-base.ts`; building blocks stay shared with Flash); its lists show a device's dims by the breakdown's names, the files keep the keys |

### Subscriptions (rail page)

| Field | Value |
|---|---|
| Term | Subscriptions (nl: Abonnementen), a rail page |
| Key | Copy key `nav.subscriptions`; `/reports/subscriptions` |
| Definition | The page, in the Customers group, that shows how the subscription base moves over months, from the subscription facts' stored takes: the movements by month (what came in and what moved out), the Churn rate and the Failed rate, Renewal survival, the mix of the Total subscriptions and the list of subscriptions. It is the movement view; Flash's Subscriptions overview is the stock per market and date, and the page's Total subscriptions and Paused equal Flash's for the same market as of the take's Refreshed at. |
| Source | The subscription facts' stored takes (`cma.subscription_take`, `cma.subscription_month_take`, `cma.subscription_store_start`, `cma.subscription_survival_take`, `cma.subscription_take_state`); the list's 50 rows, the file and the mix add the subscription number, the payment instrument and the matched CRM contact from the mirror `cma.subscription` by the take's key. No event is read on the page |
| Counts / does not count | Ids, codes, counts, months, amounts and links only, never a name or an email address, and no number, zero or dash that reads as zero where a figure is not known (an amount before the first load, a rate before a store's start, a rate without a base; the rates and the movements start at the Rates start month at the earliest, named on the page). Amounts are per currency and never added across currencies; the indicative euro line appears only while every currency has a rate in `reports.fx_eur_rates`. The proposition and billing interval filters narrow what is per subscription (the tiles, the mix, the list; the interval also Renewal survival), not the months and the rates (the month take is per store), and the page says so. Changes in the period and Who ended them are Pending parts: no take holds the change events or the churn's actor type (docs/open-decisions.md, The facts refresh). Under Total subscriptions, Paused and each amount the page shows the subscription app's own figure and its Source figure gaps (`tiles.sourceCounts`; Source figure, Source figure gap), nothing and null where no figure is known, never a zero; the links to Data quality and to the unmapped variants show only for `reports.view` or `tenant.configure`. The Original start (estimated) and its basis are left out until Martin's hand check of migrated subscriptions |
| Unit and display | `/reports/subscriptions` (`web/src/components/SubscriptionsReport.tsx`, copy section `subscriptions`): filters Market, Store, Proposition and Billing interval (nl Cyclusinterval) and a range From and To of at most `customers.history_months` complete months and the current one (default the last twelve complete months and the current one); six tiles (Total subscriptions with its split per holding status, Paused, Monthly recurring amount, Churn rate, Failed rate, Device units); Movements by month (counts or amounts); Churn rate and failed rate by month with where each store's rates start; Renewal survival; the Mix of the Total subscriptions (Proposition, Model, Billing interval, Device units, Subscription age, Payment instrument, Payment state); Changes in the period and Who ended them as Pending parts; the list (50 a page, sortable, by measure) with a list file and a months file, each recorded in the audit log |
| Time rule | As of the take's Refreshed at (the stored takes, refreshed by the facts' job); months are calendar months in the tenant's zone and only complete months carry a rate |
| Scope | Per tenant and per market or store; for `reports.view` or `performance.team`, a person without it is refused |
| Equivalent in the source system | None |
| Not to use | "Subscriptions" for a count of people; Flash's Subscriptions overview as this page (it is the stock per market and date); "MRR" for the Monthly recurring amount; "Devices on subscriptions" for Device units |
| Status | Proposed (for Kira to confirm); Changes in the period and Who ended them are Pending (docs/open-decisions.md, The facts refresh) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (this PR); 21 November 2026, docs/decisions.md, 21 Nov 2026, "Customers → Subscriptions (`/reports/subscriptions`) is the movement view …" and "Definitions: Subscriptions (rail page) moves from Pending to Proposed, …" (addition 0009zh, this PR); 23 November 2026, docs/decisions.md, 23 Nov 2026, "Customers → Subscriptions's churn rate, failed rate and movements, and Customers → Active's Churn rate card, start at 1 June 2026 for every store, …" and "Definitions: Rates start month …" (addition 0009zl, PR #308) |
| Used by | `nav.subscriptions`, `subscriptions.*` (copy section, en and nl), catalog keys `subscriptions.total_subscriptions`, `subscriptions.paused`, `subscriptions.monthly_recurring_amount`, `subscriptions.churn_rate`, `subscriptions.failed_rate`, `subscriptions.device_units`, `subscriptions.movements`, `subscriptions.renewal_survival`, `subscriptions.mix`, `subscriptions.list`; `GET /api/v1/reports/subscriptions`, `/rows` and `/file`; `cma.subscriptions_page`, `cma.subscription_rows`, `cma.subscription_file_record`; Customers → Subscriptions (the rail and its breadcrumb) |
| As built today | `216` (`cma.subscriptions_page`, `cma.subscription_rows`, `cma.subscription_file_record`); `217` checks the page against the takes and against Flash's headline. Matches the definition |

### Payments (rail page)

| Field | Value |
|---|---|
| Term | Payments (nl: Betalingen), a rail page |
| Key | Copy key `nav.payments`; `/reports/payments` |
| Definition | The page, in the Customers group, that shows the payment state of the subscription base and what is at risk, from the subscription facts' stored takes: the five payment states with each one's share, the Amount at risk, the Failed rate, the Failed rate by month, the Payment state by payment instrument and the list of subscriptions in a payment state. It is the state of the subscription base over months; Flash's Payments overview is the flow per market and day. It is not NetSuite's payments. |
| Source | The subscription facts' stored takes (`cma.subscription_take`, `cma.subscription_month_take`, `cma.subscription_store_start`, `cma.subscription_take_state`); the list, the file and the cross table add the subscription number, the payment instrument and the matched CRM contact from the mirror `cma.subscription` by the take's key. No event is read on the page |
| Counts / does not count | Ids, codes, counts, months, amounts and links only, never a name or an email address, and no number, zero or dash that reads as zero where a figure is not known. The base is every present subscription in one of the five payment states (Paid, In retry, Charged back, Awaiting payment, Failed), not the Total subscriptions under `flash.device_holding_statuses`; Paused and Canceled are not on the page. The shares are of that base. Amounts are per currency and never added across currencies; the indicative euro line appears only while every currency has a rate. The Failed rate is Customers → Subscriptions' own figure (the last complete month, from the Rates start month at the earliest). An order's Financial status is not on the page (it stays on Flash's Payments overview). Renewals, failed renewals, chargebacks and refunds by month are a Pending part (docs/open-decisions.md, The facts refresh) |
| Unit and display | `/reports/payments` (`web/src/components/PaymentsReport.tsx`, copy section `payments`): the filters of Customers → Subscriptions (Market, Store, Proposition, Billing interval, From, To); seven tiles (Paid, In retry, Charged back, Awaiting payment with its overdue, Failed, each with its share of the base; the Amount at risk per currency with its subscriptions and indicative euros; the Failed rate of the last complete month); Failed rate by month (per market, from each store's start and the Rates start month); Payment state by payment instrument (a cross table); the list (50 a page; state at risk by default, one of the five or all five; sorts Amount at risk by default, State since, Subscription, Market, Payment state; ids, codes, times, amounts and a contact link) with a list file and a months file, each recorded in the audit log; a Pending part "Renewals, chargebacks and refunds by month"; a link to Flash: Payments for this month to today. While no subscriptions connection is set up the page shows the placeholder (`placeholders.*`, `intro_payments`, `fedBy_payments`) instead |
| Time rule | As of the take's Refreshed at (the stored takes, refreshed by the facts' job); months are calendar months in the tenant's zone and only complete months carry a rate |
| Scope | Per tenant and per market or store; for `reports.view` or `performance.team`, a person without it is refused |
| Equivalent in the source system | None |
| Not to use | "Failed payment" (Failed renewal); "dunning"; "payment status" (Payment state; an order's is Financial status); Flash's Payments overview as this page (it is the flow per market and day); NetSuite's payments (out of scope, Decision log, 1 Nov 2026) |
| Status | Decided; the monthly renewals, chargebacks and refunds are Pending (docs/open-decisions.md, The facts refresh) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (this PR); 25 November 2026 (Martin), docs/decisions.md, 25 Nov 2026, "Customers → Payments (`/reports/payments`) is the payment state of the subscription base over months …", the three choices "Laten staan", "Alleen abonnementen" and "Eerst Pending part" and "Definitions: Payments (rail page) moves from Pending to Proposed …" (addition 0009zy, #334); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "Customers → Payments' four build choices are confirmed" (#334); 26 November 2026, Decided: confirmed by Martin on 26 November 2026, verified in prod on 26 November 2026 (`250`/`251`, PASS, A ONLY), merged in #334; docs/decisions.md, 26 Nov 2026, "Definitions: Payments (rail page) moves from Proposed to Decided" (this PR) |
| Used by | `nav.payments`, `payments.*` (copy section, en and nl), `placeholders.*` (while no subscriptions connection is set up); `GET /api/v1/reports/payments`, `/rows` and `/file`; `cma.payments_page`, `cma.payment_rows`, `cma.payment_file_record`; Customers → Payments (the rail and its breadcrumb) |
| As built today | `250` (`cma.payments_page`, `cma.payment_rows`, `cma.payment_file_record`, with `cma.assert_payment_list`, `cma.payment_rows_of` and `cma.payments_page_of`); `251` checks the page against the takes and the Failed rate against Subscriptions' (B3, B3b). Matches the definition |

### Compliance (rail page)

| Field | Value |
|---|---|
| Term | Compliance (nl: Compliance), a rail page |
| Key | Copy key `nav.compliance`; `/reports/compliance` |
| Definition | The page, in the Customers group, that will hold complaint and vulnerable-case follow-up and the checks a market's regulator requires on calls. It is tenant-neutral: no regulator is named in code. |
| Source | Will be fed by complaint and vulnerable-case tickets in the CRM (HubSpot ticket category and contact field) and the checks a market's regulator requires on calls (Aircall) |
| Counts / does not count | Shows no number, no zero and no dash that reads as zero, and no customer data. When built, a case shows only its status and a link to the CRM (README, Source of truth; KPI 6). |
| Unit and display | A placeholder page (`web/src/components/PlaceholderPage.tsx`): the page's purpose in one sentence, a neutral "Not connected yet" badge, what will feed it, its definition status (Pending) and the banner "Placeholder: this page is not built yet. Nothing here is real data." |
| Time rule | None until built |
| Scope | Per tenant, for `reports.view` or `performance.team`; a person without it is refused |
| Equivalent in the source system | None |
| Not to use | "Complaint" or "vulnerable customer" as defined terms (neither is defined yet) |
| Status | Pending: which regulated checks apply per market; whether vulnerable cases need a narrower permission than the report permissions; the definitions of complaint and vulnerable case (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (this PR) |
| Used by | `nav.compliance`, `placeholders.*`; Customers → Compliance (the rail and its breadcrumb) |
| As built today | Matches the definition; no read, no transaction |

### Quality monitoring (rail page)

| Field | Value |
|---|---|
| Term | Quality monitoring (nl: Kwaliteitsmonitoring), a rail page |
| Key | Copy key `nav.qualityMonitoring`; `/team/quality-monitoring` |
| Definition | The page, in the Team group, that will hold the quality of calls and tickets: the telephony system's AI and tags, reopened tickets and repeat contacts, and the scorecards and coaching the CMA keeps (KPI 10, docs/product/kpis.md). |
| Source | Will be fed by the telephony system's AI (transcripts, sentiment, playbook results) and tags (Aircall), reopened tickets and repeat contacts (HubSpot), and scorecards and coaching kept in the CMA |
| Counts / does not count | Shows no number, no zero and no dash that reads as zero, and no customer data. An analyst sees the Team group with this page alone; a supervisor, who does not hold `quality.manage` in the default ladder, sees no Team group and is refused here with "This page needs a permission your role does not have". |
| Unit and display | A placeholder page (`web/src/components/PlaceholderPage.tsx`): the page's purpose in one sentence, a neutral "Not connected yet" badge, what will feed it, its definition status (Pending) and the banner "Placeholder: this page is not built yet. Nothing here is real data." |
| Time rule | None until built |
| Scope | Per tenant, for `quality.manage` (Quality scorecards and coaching notes; manager, admin and analytics in the default ladder, not supervisor); a person without it is refused |
| Equivalent in the source system | None |
| Not to use | "QA score" or a per-person ranking before whether per-person figures sit under `reports.per_person` is decided |
| Status | Pending: access to Aircall's AI; whether per-person figures sit under `reports.per_person` (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (#278); 14 November 2026 (Martin), the permission: docs/decisions.md, 14 Nov 2026, "Quality monitoring's permission is `quality.manage`, …" (#278) |
| Used by | `nav.qualityMonitoring`, `placeholders.*`; Team → Quality monitoring (the rail and its breadcrumb) |
| As built today | Matches the definition; gated by `quality.manage`; no read, no transaction. The dev-only mock gives the mock manager and admin `quality.manage`, as the default ladder (db/94) does |

### Purchase orders (rail page)

| Field | Value |
|---|---|
| Term | Purchase orders (nl: Inkooporders), a rail page |
| Key | Copy key `nav.purchaseOrders`; `/reports/purchase-orders` |
| Definition | The page, in the Assets group, that will hold the purchase-order reference of each device. It is the register's reference, not a NetSuite record. |
| Source | Will be fed by the asset register's purchase-order reference on each device (Pulse4all: Airtable 2.0 Installed Base) |
| Counts / does not count | Shows no number, no zero and no dash that reads as zero, and no customer data. NetSuite is out of scope (Decision log, 1 Nov 2026). |
| Unit and display | A placeholder page (`web/src/components/PlaceholderPage.tsx`): the page's purpose in one sentence, a neutral "Not connected yet" badge, what will feed it, its definition status (Pending) and the banner "Placeholder: this page is not built yet. Nothing here is real data." |
| Time rule | None until built |
| Scope | Per tenant, for `reports.view` or `performance.team`; a person without it is refused |
| Equivalent in the source system | None |
| Not to use | NetSuite's purchase order; "purchase order" for a record the CMA holds |
| Status | Pending: whether the register's purchase-order field is complete enough; the register adapter maps no purchase-order field today (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 13 November 2026 (Martin); docs/decisions.md, 13 Nov 2026, "Five rail pages are placeholders, …" and "Definitions: Team (rail group), …" (this PR) |
| Used by | `nav.purchaseOrders`, `placeholders.*`; Assets → Purchase orders (the rail and its breadcrumb) |
| As built today | Matches the definition; no read, no transaction |

### Fulfillment (rail page)

| Field | Value |
|---|---|
| Term | Fulfillment (nl: Fulfilment), a rail page |
| Key | Copy key `nav.fulfillment`; `/reports/fulfillment` |
| Definition | The page, in the Assets group, that will show which ordered devices are shipped, on their way or delivered. It is the store's fulfillment status of each order and the asset register's devices that are in transit, not an order count. |
| Source | Will be fed by the store's fulfillment status of each order (Shopify; stored as `commerce_order.fulfillment_status`) and the asset register's devices in transit (Pulse4all's catalog row `in_transit`, In Transit) |
| Counts / does not count | Shows no number, no zero and no dash that reads as zero, and no customer data. Orders and Order kind stay Flash's; this page counts no orders. The page's copy says "the asset register's devices that are in transit", never a status name (Device status: reporting reads flags). |
| Unit and display | A placeholder page (`web/src/components/PlaceholderPage.tsx`): the page's purpose in one sentence, a neutral "Not connected yet" badge, what will feed it, its definition status (Pending) and the banner "Placeholder: this page is not built yet. Nothing here is real data." |
| Time rule | None until built |
| Scope | Per tenant, for `reports.view` or `performance.team`; a person without it is refused |
| Equivalent in the source system | The store's fulfillment status (Shopify); the register's In Transit status |
| Not to use | "Orders" or "Order kind" for this page's content (Flash's terms); a status name in code or copy |
| Status | Pending: whether the CMA reads Shopify's fulfillments; the catalog has no in-transit flag (only `is_in_field`, `is_in_stock`, `is_tracked`), so a flag or a decision is needed before the page can be built (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 14 November 2026 (Martin); docs/decisions.md, 14 Nov 2026, "Two more placeholder pages in Assets: Fulfillment and Storage, …" and "Definitions: Fulfillment and Storage (rail pages), …" (#278) |
| Used by | `nav.fulfillment`, `placeholders.*`; Assets → Fulfillment (the rail and its breadcrumb) |
| As built today | Matches the definition; no read, no transaction |

### Storage (rail page)

| Field | Value |
|---|---|
| Term | Storage (nl: Opslag), a rail page |
| Key | Copy key `nav.storage`; `/reports/storage` |
| Definition | The page, in the Assets group, that will show which devices are in stock, in which warehouse and of which model. It counts devices by the Device status flag in stock (`is_in_stock`); it is not the pledge lists' In Storage. |
| Source | Will be fed by the asset register's devices in a status flagged in stock (Device status flag `is_in_stock`), per warehouse and model |
| Counts / does not count | Shows no number, no zero and no dash that reads as zero, and no customer data. Counts by the flag in stock, never by a device with no customer reference (In Storage's rule). |
| Unit and display | A placeholder page (`web/src/components/PlaceholderPage.tsx`): the page's purpose in one sentence, a neutral "Not connected yet" badge, what will feed it, its definition status (Pending) and the banner "Placeholder: this page is not built yet. Nothing here is real data." |
| Time rule | None until built |
| Scope | Per tenant, for `reports.view` or `performance.team`; a person without it is refused |
| Equivalent in the source system | The register's statuses flagged in stock |
| Not to use | "In Storage" (the pledge lists' term: a device with no customer reference); "In stock" as a status name (Device status) |
| Status | Pending: whether the register holds a reliable warehouse per device (docs/open-decisions.md, Placeholder pages to build). The page's copy uses the flag's words ("in stock", nl "op voorraad"), never "in storage", which is the pledge lists' term |
| Decided | 14 November 2026 (Martin); docs/decisions.md, 14 Nov 2026, "Two more placeholder pages in Assets: Fulfillment and Storage, …" and "Definitions: Fulfillment and Storage (rail pages), …" (#278) |
| Used by | `nav.storage`, `placeholders.*`; Assets → Storage (the rail and its breadcrumb) |
| As built today | Matches the definition; no read, no transaction |

### Fleet management (rail page)

| Field | Value |
|---|---|
| Term | Fleet management (nl: Vlootbeheer), a rail page |
| Key | Copy key `nav.fleetManagement` and section `fleet.*`; page key `fleet-management`; `/reports/fleet-management`; tenant setting `fleet_management.dummy_preview`; `GET /api/v1/reports/fleet-management`, `.../page` and `.../rows` |
| Definition | The page, last in the Assets group, for the remote monitoring of the devices' readiness: the devices In the field on a map, clustered by postcode area, with a tile per Monitoring state and the list of the devices that need attention. The map is how the page shows the monitoring. "Readiness" and "self-test" are pending words, not defined terms; "readiness" is not READINESS.md's soft-launch gates. |
| Source | Devices: the asset register (In the field is Installed base's rule, and Device past due is Installed base's rule, both called and not copied, so the figures cannot drift). Location (Postcode area) and Monitoring state: dummy data until a real source is decided, derived per device by a hash of its id (docs/open-decisions.md, Placeholder pages to build). Last contact and Self-test date are dummy too; Location source says so per row (`dummy` today). |
| Counts / does not count | Counts the devices In the field once, in one Postcode area or under "No postcode area" (a device In the field whose market has no area; it is not on the map); that row holds no device outside the field. Devices past due is a tracked device with at least one item past due, as Installed base counts it, so the tile equals Installed base's; the devices past due that are not In the field (stock, internal use) are not on the map and show in the note "n devices past due that are not in the field (not on the map)" under it. Shows no customer data, no full postcode, no coordinates of a device and no address. |
| Unit and display | Setting off: a placeholder page (`web/src/components/PlaceholderPage.tsx`) with the banner "Placeholder: this page is not built yet. Nothing here is real data." Setting on: tiles (In the field, Devices past due, Monitored, Ready, Needs attention, No connection, Not monitored), the map with markers grouped by postcode area, the side panel "Devices that need attention" (or an area's counts and devices when one is selected) and the banner and the Dummy and Voorbeeld badges. Filters Market and Model, a Monitoring state tile and an area narrow the map and the list; 50 rows a page. Colours: Ready Deep Blue, Needs attention Warning amber, No connection Muted, Not monitored `#C3CAD3`, always with the label (Pulse4all-Style 2.3, 7.5). Markers never cover each other or their count: areas group when their markers would overlap on screen at the current zoom, and the attention badge sits outside the circle (top right) and never covers the count. The start view fits the devices In the field under the Market and Model filters (12% padding, square, at least 300 km) and the button that returns to it is "All markets" (nl "Alle markten"). Under the Devices past due figure the tile says "of which n not in the field" (nl "waarvan n niet in het veld") when n > 0. The list leads with why a device is there: the badge "Items past due" (nl "Items achterstallig", Warning surface) for a device listed only for its items past due, with its monitoring state as text in the meta line; a device listed for its monitoring state keeps that state's badge. No "None": see Monitoring state. |
| Time rule | The tenant's today; a dummy date is relative to it |
| Scope | Per tenant, for `reports.view` or `performance.team`; a person without it is refused. The dummy never reaches `cma_read`, BigQuery or NocoDB. |
| Equivalent in the source system | None decided |
| Not to use | "Installed base" (the Assets page of the devices in the field); "Maintenance" (the Assets page of components due); "AED" in a label |
| Status | Pending: the location and readiness sources, and Self-test and Nightly check-in as words (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 15 November 2026 (Martin); 16 November 2026 (Martin), addition 0009t: docs/decisions.md, 15 Nov 2026, "Fleet management is a new placeholder rail page, …" and "Definitions: Fleet management (rail page) is a new term, …"; 16 Nov 2026, "Fleet management shows the devices In the field on a map, …" (D1), D2, D6 and "Definitions: Fleet management (rail page) changed …" (#285); 16 Nov 2026, "D6 amended: …", E1 to E6 and "Definitions: Fleet management (rail page) and Monitoring state describe the built page …" (addition 0009v, this PR) |
| Used by | `nav.fleetManagement`, `fleet.*`, `placeholders.*`; Assets → Fleet management |
| As built today | `db/188`, proved by `189`, and `db/192`, proved by `193`: `cma.fleet_settings_of`, `cma.fleet_devices_of`, `cma.fleet_areas`, `cma.fleet_rows`, and the page's one read `cma.fleet_page` over `cma.fleet_page_of` (settings, tiles, areas and the first 50 rows from one device-set computation; `.../page` answers it, `.../rows` serves paging and an area's list); the web page `web/src/components/FleetManagement.tsx` and `FleetMap.tsx`. With the setting off the API answers `setUp: false` and nothing more and the page is the placeholder. Dev's seed and prod (since 16 November 2026, set in Studio) have it on for Pulse4all Subscriptions; the banner stays as long as any figure on the page is dummy. The map's outlines are `web/src/lib/fleet-map-outlines.ts` (Natural Earth, built by `tools/fleet/build-map.mjs`, no tiles, no request leaves the app) and cover Europe only (the start view falls back to a Europe frame when no area has a device In the field and the tenant's markets have no outline). `cma.fleet_areas` answers `areas` (the area rows and the row without an area) and `past_due_not_in_field`; `189` proves the row without an area holds devices In the field alone and that in-field plus not-in-field past due equals Installed base's Devices past due. |

### Postcode area

| Field | Value |
|---|---|
| Term | Postcode area (nl: Postcodegebied) |
| Key | Table `cma.postcode_area`; API `areaId`, `areaCode`, `label`, `lat`, `lon` (the area's centre, never a device's); copy `fleet.*` |
| Definition | The part of a postcode that names an area, per market: NL, BE and AT 4 digits; GB the outward code; IE the Eircode routing key; DE the 2-digit Leitregion; FR the département; SE the first 3 digits. Other markets use an area of comparable size: DK 4 digits, NO the first 2 digits (4 is too fine in rural areas), FI the first 3, ES and IT the first 2. Areas are seeded only for markets in a tenant's market catalog. |
| Source | `cma.postcode_area`: geography reference data without a tenant, filled by migration 188 (place name, centre, weight) |
| Counts / does not count | Never a customer's address: the CMA stores no full postcode, no coordinates of a device and no address. A device's area is dummy today (a hash of its id, weighted by the area's weight, within the market of `cma.device.market`) |
| Unit and display | Area code with its place name ("Postcode area"); a device In the field whose market has no area counts under "No postcode area" and is not on the map |
| Time rule | None |
| Scope | Read by the application role; written by migrations only; no row-level security |
| Equivalent in the source system | None |
| Not to use | "Location", "address" or "zip code" for the area |
| Status | Decided (Martin, 16 November 2026) |
| Decided | 16 Nov 2026, "A postcode area is per market: …" (D3), "`cma.postcode_area` is geography reference data …" and "Definitions: Fleet management (rail page) changed, Postcode area, Monitoring state …" (addition 0009t, #285) |
| Used by | `fleet.*`; `GET /api/v1/reports/fleet-management` (`areas`) and `.../rows` (`areaId`, `areaCode`, `areaLabel`); Assets → Fleet management |
| As built today | `db/188` creates and fills `cma.postcode_area`; `189` proves the area is the weighted hash's pick, of the device's own market, stable across reads and a register's reload |

### Monitoring state

| Field | Value |
|---|---|
| Term | Monitoring state (nl: Bewakingsstatus), with the values Ready (nl Gereed), Needs attention (nl Aandacht nodig), No connection (nl Geen verbinding) and Not monitored (nl Niet bewaakt); Monitored (nl Bewaakt) is every value but Not monitored |
| Key | API `state` (`ready`, `needs_attention`, `no_connection`, `not_monitored`), tile counts `ready`, `needs_attention`, `no_connection`, `not_monitored`, `monitored`; address state `f_state`; copy `fleet.*` |
| Definition | Where a device In the field stands in the remote monitoring: Ready (self-test passed today or yesterday and last contact today), Needs attention (self-test failed or tracker battery low), No connection (last contact 2 to 11 days ago) or Not monitored (no monitoring). Last contact is the date and time of the device's latest sign of life; Self-test date is the day of its latest self-test. |
| Source | Dummy until decided: `hashtextextended(device.id::text \|\| ':fleet-state-v1', 0)` mod 1000 (0-369 Not monitored, 370-391 Needs attention, 392-423 No connection, 424-999 Ready), the reason, the self-test date and the last contact from further hash bits relative to the tenant's today. Real: a device past due (Device past due) shows the reason "Items past due" next to its dummy state |
| Counts / does not count | Each device In the field has exactly one state. "Needs attention" here is the monitoring state of a device: not the Welcome block "Needs attention" and not the Sources health state of that name |
| Unit and display | A tile per value with its count, the colour with the label beside it (Ready Deep Blue, Needs attention Warning amber, No connection Muted, Not monitored `#C3CAD3`); the list's rows carry state, reason, last self-test, last contact and Location source (`dummy`). Last contact shows its date and time, "Not monitored" (nl "Niet bewaakt") for a Not monitored device, and "—" otherwise; a missing value never reads "None" or a zero. A not-monitored device listed for Items past due shows no state in the meta text, since "Not monitored" already stands in the Last contact place |
| Time rule | The tenant's today |
| Scope | The devices In the field; per tenant; narrowed by Market, Model, the state tile and the area |
| Equivalent in the source system | None decided |
| Not to use | "Healthy", "Online" or "Offline" as the state's words; Leaf Green for Ready (on the Live board it reads as Available) |
| Status | Pending: the readiness source, and Self-test and Nightly check-in as words (docs/open-decisions.md, Placeholder pages to build) |
| Decided | 16 Nov 2026, "The dummy monitoring state is …" (D5), "The state colours are …" (D8) and "Definitions: Fleet management (rail page) changed, Postcode area, Monitoring state …" (addition 0009t, #285); 16 Nov 2026, E4 and "Definitions: Fleet management (rail page) and Monitoring state describe the built page …" (addition 0009v, this PR) |
| Used by | `fleet.*`; `GET /api/v1/reports/fleet-management` (`tiles`, `areas`), `.../page` (`tiles`, `list`) and `.../rows` (`state`, `reason`, `lastSelfTestOn`, `lastContactAt`, `locationSource`); Assets → Fleet management |
| As built today | `db/188` (`cma.fleet_devices_of`); `189` proves the state is the hash's bucket, stable across reads and a register's reload, and that the four states add up to In the field; the row without a postcode area counts devices In the field alone (the devices past due outside the field are the note under the map) |

## Time terms

Proposed in the brief of 3 November 2026 and decided by Martin that day (addition 0008zp, #217, split shifts). A person's day is one or more sessions: after their own log out they can clock in again on the same business day, where the tenant allows it. The time between two sessions belongs to no status and counts in no figure. Paid and Paid today (addition 0009z), Work area and the status groups (addition 0009zn) and Hours market, Default market and No market (addition 0009zo) are defined below; hours worked, status, working status and the other time words stay under Domains still to define.

### Workday

| Field | Value |
|---|---|
| Term | Workday (nl: Werkdag) |
| Key | `workday`; SQL `cma.workday`; API `Workday`; status `open` or `ended` (API `working` or `ended`); settings `workday.*` |
| Definition | One per person and business date in the person's zone, made of one or more sessions. `started_at` is the first session's start and `ended_at` the last session's end (empty while the last session is open). Clock in starts the day on the published block of that moment (before the first block, on the first; a late Clock in on the block of that moment), and an absence block that starts while the session is open ends the workday with source `roster` (E4, E9). |
| Source | The CMA: the person's clock-in, status changes and clock-out events (`cma.time_event`, read through `cma.time_event_effective`), corrections included |
| Counts / does not count | Counts the time of its sessions in working statuses; the time between sessions counts in no figure (Session) |
| Unit and display | A date with a start and an end time in the person's zone; status open or ended |
| Time rule | The person's zone; the business date it started on (a shift belongs to the business day it started on) |
| Scope | One person, one business date, one tenant |
| Equivalent in the source system | None |
| Not to use | "Shift" for the clocked time (a shift is the rostered plan, Rostering); "day" alone for this meaning (Day is defined under Call terms), except in the day editor's action labels Add day, Correct a day and Remove day (Martin's wording, addition 0009g), where the day is a Workday |
| Status | Decided |
| Decided | 3 November 2026 (Martin, D1 to D4; the night defaults N1 to N7 and the build choices B1 to B7 confirmed 4 Nov 2026); docs/decisions.md, 3 Nov 2026, "Split shifts: ..." and "Definitions: Workday, Session and Clocked in defined (Time terms)" (#217); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E4. One button, ...", "E9. Absence blocks ..." and "Definitions: Switch, Scheduled, Actual, ..." (this PR, addition 0010a) |
| Used by | `cma.workday`, `cma.open_workday`, `cma.refresh_workday`; Welcome, My day, My hours, Team hours, Live board; API `/api/v1/me/day`, `/api/v1/me/day/plan`, `/api/v1/me/hours`, `/api/v1/me/hours/week`, `/api/v1/team/hours` |
| As built today | `126`: `started_at` is the first start and `ended_at` the last end when the last effective event is an end, else empty; the events are validated start, status changes, end, start, and so on, in the views' order (CMA04 otherwise). Columns and views are unchanged. `254` (addition 0010a): `cma.open_workday` starts on `cma.clock_in_choice` and `cma.roster_switch_due` ends a day at an absence block with source `roster`; the source check allows `roster`; a correction carries the assignment only while the type's whole rule still holds (a Switch-only type re-pointed since gives no assignment, never a refusal) |

### Session

| Field | Value |
|---|---|
| Term | Session (nl: Sessie; copy "{n} sessions" / "{n} sessies") |
| Key | API `sessions` (the count of clock-ins), `sessionStartedAt` (the latest session's start), `clockInAgain`, `canClockInAgain`; setting `workday.clock_in_again`; SQL `cma.workday_can_clock_in_again` |
| Definition | One stretch of a workday from a clock-in to the next clock-out; the last one may be open. A new session starts only after the person's own log out. |
| Source | The CMA: the workday's effective clock-in and clock-out events |
| Counts / does not count | The time between one session's end and the next session's start counts in no figure: not worked, not paid, not billable, not productive, and not a pause. A new session needs the person's own log out (the last effective end has source `user`), a start strictly after that end, on the day's business date, within the workday window, and the person's time kept; it starts in the tenant's default status. No maximum number per day |
| Unit and display | A count ("2 sessions") next to the date on My hours and as a neutral chip on Team hours; on an open day "Started at" is the first start and "Back since" the latest |
| Time rule | The person's zone; the workday window of the business date (`workday.window_start`, `workday.window_end`) |
| Scope | One workday; allowed per tenant by `workday.clock_in_again` (default false; Pulse4all Subscriptions true). A supervisor's correction may write several sessions in every tenant |
| Equivalent in the source system | None |
| Not to use | "Shift" or "split" as the label; "re-open" (the day is not reopened: a new session is a new clock-in); the code names `sessionExpired` and `SessionExpiredNotice` mean the end of the person's sign-in to the Workspace, never a Session |
| Status | Decided |
| Decided | 3 November 2026 (Martin, D1 to D4; night defaults confirmed 4 Nov 2026: N1 the setting and its defaults, N2 no maximum, N3 strictly after the end, N4 the default status, N5 an unchanged answer outside the conditions); docs/decisions.md, 3 Nov 2026, "Split shifts: ..." and "Definitions: Workday, Session and Clocked in defined (Time terms)" (#217) |
| Used by | `workday.clock_in_again`; `cma.workday_can_clock_in_again`; Welcome, My day, My hours, Team hours, Log out and signed-out pages; API `/api/v1/me/day`, `/api/v1/me/day/start`, `/api/v1/me/day/end`, `/api/v1/team/now`, `/api/v1/me/hours`, `/api/v1/team/hours` |
| As built today | `126` and `127` (31 checks) and the web: the Clock in card shows again on an ended day that can take another session; Clock in answers the day in every case, and an ended day that cannot take one stays unchanged (no new error). The hours export keeps its columns |

### Clocked in

| Field | Value |
|---|---|
| Term | Clocked in (nl: Ingeklokt) |
| Key | SQL `cma.is_clocked_in`; Live board groups |
| Definition | A person is clocked in while their workday has an open session. Not during the gap between sessions. |
| Source | The CMA: the workday's last effective event is not an end |
| Counts / does not count | Counts every Live board group other than "Clocked out" and "Not clocked in"; a person between two sessions is clocked out |
| Unit and display | Live board groups by status; "Not clocked in" for a person with no workday today |
| Time rule | Today in the person's own zone |
| Scope | One person, now |
| Equivalent in the source system | None |
| Not to use | "Online" or "logged in" (signing in opens nothing; only Clock in does) |
| Status | Decided |
| Decided | 3 November 2026 (Martin, D1 to D4); docs/decisions.md, 3 Nov 2026, "Split shifts: ..." and "Definitions: Workday, Session and Clocked in defined (Time terms)" (#217) |
| Used by | `cma.is_clocked_in`; Live board; the `only clocked in` filter |
| As built today | Matches the definition; the gap between sessions reads as clocked out |

### On the roster

| Field | Value |
|---|---|
| Term | On the roster (nl: Op het rooster); the permission `roster.planned` is "Planned on the roster" (nl: "Op het rooster gepland worden") |
| Key | Permission `roster.planned`; SQL `cma.on_roster(user)`; copy key `allow.roster.planned`; TypeScript `onRoster` in `web/src/lib/roster.ts` |
| Definition | A person is on the roster when their time is kept (`cma.time_is_kept`: active, holding `workday.own`) and they hold `roster.planned`. Roles combine, so a person holding admin and agent is on the roster |
| Source | The CMA: `cma.user_permission` through `cma.has_permission` and `cma.time_is_kept` |
| Counts / does not count | Counts agents, supervisors and managers in the default ladder (`cma.seed_default_roles`; migration 198 gave the permission to the system roles agent, supervisor and manager of existing tenants). Does not count a person whose role lacks `roster.planned` (admin and analytics in the default ladder) or a deactivated person. A tenant's own role changes stay as they are |
| Unit and display | A person; no label of its own. Decides who the planner's grid lists (`cma.roster_people`), who `cma.roster_set_entry` accepts and Copy week (`cma.roster_copy_week_report`) copies, whose entries `cma.roster_entries` and `cma.roster_coverage` show and count, and who has a row in `cma.roster_today` |
| Time rule | Now: a person's permissions and activity as they stand when read |
| Scope | One person, one tenant |
| Equivalent in the source system | None |
| Not to use | A role key (agent, supervisor) for who is planned: surfaces follow permissions (Role and surface); "has a roster" or "rostered" for this meaning (a shift is the planned entry, Rostering) |
| Status | Decided |
| Decided | 17 November 2026 (Martin, D1 and D2); docs/decisions.md, 17 Nov 2026, "Roster: only people on the roster …" and "Definitions: On the roster …" (addition 0009y, #293) |
| Used by | `live.people.shift_today`, `roster.planner.planned_minutes_per_person`, `roster.planner.headcount_per_day`, `roster.planner.coverage`; Time → Roster (the planner), the Live board's shift line |
| As built today | Matches the definition. A person who leaves the roster keeps stored entries (they are not shown, counted or copied); My schedule (`roster.view`) still shows a person's own published entries |

### Remove day

| Field | Value |
|---|---|
| Term | Remove day (nl: Dag verwijderen; copy "Remove day", "Why is this day removed?") |
| Key | API route `POST /api/v1/team/days/{userId}/{date}/remove`; SQL `cma.remove_workday`; permission `workday.team`; API errors `day_removed`, `day_open` |
| Definition | Voiding every event of a Workday by correction, with a reason and the caller as approver (the caller may be the day's person only with `workday.correct_own`). The day then counts 0 and is not listed. It is not a deletion: the events and the voids stay |
| Source | The CMA: one void per effective event of the day, all at one instant, source `correction` (`cma.time_event`) |
| Counts / does not count | A removed day counts 0 worked and 0 paid and is not listed in Team hours, My hours, My day, the hours export or the Live board; no stretch, so time per status reads nothing. Not allowed on the caller's own day unless the caller holds `workday.correct_own` (Self-correction), on an open day (end it first) or on a day already removed. Add day on the date brings it back with the new times only, and Clock in starts it again |
| Unit and display | A destructive secondary button in the Correct dialog of Team hours, with a confirmation and a required reason (3 to 500 characters) |
| Time rule | The person's zone; the workday's business date |
| Scope | One person, one business date, one tenant; for people holding workday.team |
| Equivalent in the source system | None |
| Not to use | "Delete" for it (nothing is deleted); "day" alone beyond the day editor's labels (Workday) |
| Status | Decided |
| Decided | 9 November 2026 (Martin); docs/decisions.md, 9 Nov 2026, "An admin can remove a whole day (Remove day)" and "Definitions: "Remove day" (nl Dag verwijderen) is a new term" (this PR) |
| Used by | Team hours (the Correct dialog); API `POST /api/v1/team/days/{userId}/{date}/remove`; `cma.remove_workday` |
| As built today | `162` (`cma.remove_workday`, invoker rights; `cma.open_workday` remade so Clock in starts a removed day again, also a withdrawn import's day) and `163` (21 checks), and the web (Correct dialog, copy in English and Dutch). The two 409 texts are the database's own, kept in `REMOVE_REFUSAL` (`web/src/lib/corrections.ts`) |

### Self-correction

| Field | Value |
|---|---|
| Term | Self-correction (nl: Zelfcorrectie); chip "Self-corrected" (nl "Zelf gecorrigeerd"), hint "The person corrected their own day" (nl "De persoon heeft de eigen dag gecorrigeerd"); the permission `workday.correct_own` is "Correct and remove the own day" (Account: "Correct and remove your own day") |
| Key | Permission `workday.correct_own`; API `TeamDay.selfCorrected` and `TimeEvent.isSelfCorrection`; SQL `cma.correct_workday`, `cma.correct_time_event`, `cma.remove_workday`, `cma.void_import_batch` |
| Definition | A correction or Remove day where the approver and the day's person are the same, allowed only with `workday.correct_own`. Add day on one's own date is one (it is a correction). An import withdrawal by a person whose own imported days it voids is one as well |
| Source | The CMA: `cma.time_event` rows whose `approved_by` is the day's person; computed by the web in the same statement as `cma.team_hours` and `cma.team_day`, no column of its own |
| Counts / does not count | Marks a day or an event; changes no figure: hours, paid and worked count as for any correction. Without the permission the own day is refused (CMA06 "nobody corrects their own day"), `workday.team` is still required first and every other refusal stands. A removed day is not listed in Team hours, so a self-removal shows only in the day's history. My hours is unchanged (a corrected end still shows corrected) |
| Unit and display | A neutral chip on Team hours rows and on each self-correction in the day editor's history, visible to everyone with `workday.team` |
| Time rule | The correction's instant; the day's business date |
| Scope | One person, one business date, one tenant |
| Equivalent in the source system | None |
| Not to use | "Own correction" or "self-approved" for it; the four-eyes rule still holds for everyone without `workday.correct_own` |
| Status | Decided |
| Decided | 1 December 2026 (Martin); docs/decisions.md, 1 Dec 2026, "Admins hold workday.correct_own ..." and "Definitions: Self-correction ..." (#343, addition 0010e) |
| Used by | Team hours (Correct on the own row, the chip); the day editor (Add day, Remove day, history); API `GET /api/v1/team/hours`, `GET /api/v1/team/days/{userId}/{date}`; Account (What your role allows) |
| As built today | `262` (`cma.correct_workday`, `cma.correct_time_event`, `cma.remove_workday` check the permission; the default ladder gives it to the admin only, every tenant's system admin role and `cma.seed_default_roles`) and `263`, and the web |

### Paid

| Field | Value |
|---|---|
| Term | Paid (nl: Betaald), the time of a person |
| Key | SQL `cma.team_hours` `paid_minutes` and `paid_seconds`; `cma.team_now` `paid_closed_seconds` and `paid_running_since`; TypeScript `paidSeconds` in `web/src/lib/live.ts`; the Paid column of Team hours |
| Definition | Per person and business day, the seconds in stretches whose status has the flag `is_paid`, summed over all of the day's sessions and capped at the workday window's end. The time between two sessions is not paid. |
| Source | The CMA: the day's stretches (`cma.time_interval`) joined to the statuses' `is_paid` flag (`cma.work_status`) |
| Counts / does not count | Counts every status flagged paid, paid pauses included, in every session of the day. Does not count the time between sessions or the time after the window's end. A removed day counts 0 (Remove day). Worked is another figure: it counts the statuses flagged `is_working` alone |
| Unit and display | Whole minutes in the Paid column of Team hours (each person floored, the 7 October 2026 rule) |
| Time rule | The person's zone; the business date |
| Scope | One person, one business date, one tenant; Team hours for `performance.team` or `workday.team` as before |
| Equivalent in the source system | None |
| Not to use | "Hours worked" or "worked" for it (Worked counts `is_working` only). Payment state's Paid (Juo's renewal state of a subscription) and Receipts' "paid" are other terms: a status's `is_paid` flag has nothing to do with a payment |
| Status | Decided |
| Decided | 19 November 2026 (Martin); docs/decisions.md, 19 Nov 2026, "Definitions: Paid (nl: Betaald) and Paid today on the Live board" (addition 0009z) |
| Used by | `cma.team_hours` (`paid_minutes`), the Paid column of Team hours, `cma.team_now` (`paid_closed_seconds`, `paid_running_since`), Paid today |
| As built today | Team hours' `paid_minutes` is the definition. `cma.team_now` answers the same time as stable inputs (`200`, addition 0009z): the seconds of the closed or capped stretches that are paid and the start of the open, uncapped stretch when its status is paid; `201` proves that at one instant they equal `cma.team_hours`' paid seconds for the person's day |

### Paid today

| Field | Value |
|---|---|
| Term | Paid today (nl: Betaald vandaag), on the Live board's Team panel |
| Key | `live.paid_today_minutes` (metric); copy keys `live.paidToday` and `live.paidTodayHint`; `paidTodayMinutes` in `web/src/lib/live.ts`; API `day.clock.paidClosedSeconds` and `day.clock.paidRunningSince` of `GET /api/v1/team/now` and `GET /api/v1/live/board` |
| Definition | The sum, over the rows the table currently shows (the group, team and employer filters apply), of each person's Paid today, each person floored to whole minutes first (the 7 October 2026 rule), so the figure matches Team hours for today. A person Clocked out counts the ended day; a person Not clocked in counts 0; a removed day counts 0. Each person's today is their own business date in their own time zone, as the board. |
| Source | `cma.team_now()` (`paid_closed_seconds`, `paid_running_since`), computed in `web/src/lib/live.ts` from the clock's inputs and the person's `dayEndsAt` |
| Counts / does not count | Counts the shown rows only, not the tenant: a filter changes the figure. Not a toggle. Stops growing at each person's day's end (`dayEndsAt`); Worked is unchanged and ticks as before |
| Unit and display | Hours and minutes ("12h 05m") as the last column of the Team panel, after the group tiles, with a hint behind the info mark; ticks each second on the client between two polls |
| Time rule | Each person's own business date in their own zone; ticks between reads, re-read every 10 seconds |
| Scope | The people the Live board shows; needs `monitoring.live`. In the default ladder every holder of `monitoring.live` also holds `performance.team`, which shows paid time on the Dashboard; a custom role with `monitoring.live` alone newly sees each person's paid total per row in `GET /api/v1/team/now` and `GET /api/v1/live/board` |
| Equivalent in the source system | None |
| Not to use | "Hours worked" or "worked" for this figure (Worked counts `is_working` only); Payment state's Paid (another term) |
| Status | Decided |
| Decided | 19 November 2026 (Martin); docs/decisions.md, 19 Nov 2026, "Definitions: Paid (nl: Betaald) and Paid today on the Live board" and the three build choices of addition 0009z (this PR); the verification query's session rule, 19 Nov 2026, "The metric catalog's verify_sql never depends on the session" (this PR) |
| Used by | `live.paid_today_minutes`; copy keys `live.paidToday`, `live.paidTodayHint`; the Live board's Team panel; `GET /api/v1/team/now` and `GET /api/v1/live/board` (`day.clock.paidClosedSeconds`, `day.clock.paidRunningSince`, for `monitoring.live` only) |
| As built today | `200` (`cma.team_now` dropped and created from `134` with `paid_closed_seconds` and `paid_running_since` last) and `201` (addition 0009z); `paidSeconds` and `paidTodayMinutes` in `web/src/lib/live.ts`. `WorkdayClock`'s `paidClosedSeconds` and `paidRunningSince` are optional and only the Live board's read fills them: `GET /api/v1/me/day`, My day and the own-day read never carry them, because whether a pause is paid is not shown to agents. The metric's verification query takes time kept for `:tenant_id` from base tables, has an optional `:organisation_key` and returns `paid_today_minutes` and `people_with_a_day`. Matches the definition |

### Work area

| Field | Value |
|---|---|
| Term | Work area (nl: Werkgebied), a setting of a work status |
| Key | SQL `cma.work_status.work_area` and `cma_read.work_status.work_area` (last column), checks `work_status_work_area_ok` and `work_status_work_area_flags`; API `workArea` (`sales`, `operations` or null) on `GET /api/v1/me/statuses`, `GET` and `PUT /api/v1/configuration/statuses`, the team now and Live board payload (`status.workArea`, `statusFlags[].workArea`); the Work area column of the status-changes CSV; copy `configStatuses.workArea` and its options |
| Definition | An optional label of a work status that splits its working and productive time into the groups Sales and Operations: `sales`, `operations` or none (null). Only a status that is working and productive can carry one. It is tenant configuration, set in Configuration → Statuses; no migration, seed or code names a tenant or a status key. |
| Source | The CMA: `cma.work_status`, written by `cma.upsert_work_status` for `tenant.configure` |
| Counts / does not count | Changes the group and the colour only, never a figure: worked, paid, billable and productive time read the flags alone. Not frozen when time is booked on the status (the four flags are); the change is audited like any status edit. Views show the status's current work area, history included |
| Unit and display | Sales, Operations or None in the status dialog; the colour and group of the status everywhere the group colours show (the Status group term) |
| Time rule | None: the current value, not the value when the time was booked |
| Scope | Per tenant and status; every place that uses the group colours: Reports → Dashboard, the Live board, My day and the Welcome card |
| Equivalent in the source system | None |
| Not to use | "Work type" (the skills term), "department" or "team" for it; "Sales" or "Operations" as a status name in code or seed |
| Status | Decided |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "A work status gets an optional Work area …" and "Definitions: Work area, Status group, Sales (work area and status group), Operations (work area and status group) and Productive (status group) are new terms" (this PR, addition 0009zn) |
| Used by | `live.people.group`, `live.tiles.group_count`, `dashboard.time.groups`, `welcome.clock.status`, `my_day.current_status`; Configuration → Statuses, Reports → Dashboard, the Live board, My day, Welcome; `GET /api/v1/me/statuses`, `/api/v1/configuration/statuses`, `/api/v1/team/now`, `/api/v1/live/board`, `/api/v1/team/exports/status-changes` |
| As built today | `228` (column, checks, `cma.upsert_work_status` with `p_work_area` last, `work_statuses_all`, `team_status_time`, `team_now` and `export_status_changes` returning `work_area` last; `CMA04` for an unknown value or a work area on a status not working and productive) and `229` (verify); `web/src/lib/dashboard.ts` (`groupOf`, `agentGroupOf`). Matches the definition |

### Status group

| Field | Value |
|---|---|
| Term | Status group (nl: Groep), the group a work status belongs to, with its colour |
| Key | TypeScript `Group` and `AgentGroup` in `web/src/lib/dashboard.ts` (`groupOf`, `agentGroupOf`); copy keys `dashboard.groupSales`, `groupOperations`, `groupProductive`, `groupOtherProductive`, `groupOtherWork`, `groupPaidPause`, `groupUnpaidPause` and their hints |
| Definition | Derived from a status's flags and Work area, never from its key or name: working and productive with work area Sales is Sales (Leaf Green); with work area Operations is Operations (Deep Blue); without a work area is Productive, labelled Other productive when any of the tenant's statuses has a work area (Leaf Green); working and not productive is Other work (Inkt); not working and paid is Paid pause (Light Blue); not working and unpaid is Unpaid pause (Soft Rose). |
| Source | `cma.work_status` flags and `work_area`, read through `cma.team_status_time`, `cma.team_now` and `cma.export_status_changes` |
| Counts / does not count | The order, bottom to top in a stack and first to last in a legend, on the Live board's tiles and rows: Sales, Operations, Productive, Other work, Paid pause, Unpaid pause, then Clocked out and Not clocked in on the Live board. A Live tile for Sales or Operations appears only when an active status has that work area; the Dashboard legend shows Sales and Operations only with time in the period. On My day the agent sees Sales, Operations, Productive and Other work, and the two pauses as one group (whether a pause is paid is not agent information, 7 October 2026) |
| Unit and display | A colour with its label or title, never the colour alone; white text is allowed on Inkt and Deep Blue |
| Time rule | None; the status's current flags and work area |
| Scope | Reports → Dashboard (Time per status, the day chart, Per person, legends and swatches), the Live board (tiles, rows, dots, group filter), My day and the Welcome card |
| Equivalent in the source system | None |
| Not to use | A group's name for a figure: Productive, as the group, is not the Dashboard's Productive tile or figure (all working and productive time, work areas included; `copy.dashboard.productive`, `dashboard.time.productive_share`); "Other work" in Deep Blue (it is Inkt since 23 November 2026) |
| Status | Decided |
| Decided | 7 October 2026 (Martin), amended 23 November 2026 (Martin); docs/decisions.md, 7 Oct 2026, "Four groups from flags with fixed palette colours …" and 23 Nov 2026, "A work status gets an optional Work area …" (this PR, addition 0009zn) |
| Used by | `dashboard.time.groups`, `live.people.group`, `live.tiles.group_count`, `welcome.clock.status`, `my_day.current_status`; Reports → Dashboard, the Live board, My day, Welcome |
| As built today | Matches the definition. Deep Blue marks Operations by derivation: the style guide's agent-state colours name Deep Blue for On call, the CMA has no On call state, and Deep Blue already served a working group since 7 October 2026 (CLAUDE.md, Style; named in the PR) |

### Sales (work area and status group)

| Field | Value |
|---|---|
| Term | Sales (nl: Sales), a Work area value and the status group it makes; not the rail group Sales (nl Verkoop) |
| Key | `work_area` value `sales`; group id `sales` in `web/src/lib/dashboard.ts`; copy keys `dashboard.groupSales`, `configStatuses.workAreaSales` |
| Definition | The Work area of a working and productive status whose time is sales work, and the group of such statuses: Leaf Green, first in the group order. |
| Source | `cma.work_status.work_area` |
| Counts / does not count | Counts the time of statuses working, productive and with work area `sales`; all of it stays in worked, paid, billable and productive. Does not count a status without a work area (Productive) |
| Unit and display | Hours and minutes in the legend and charts; hint "Working and productive, work area Sales" (nl "Werkend en productief, werkgebied Sales") |
| Time rule | None |
| Scope | As Status group |
| Equivalent in the source system | None |
| Not to use | The HubSpot sales pipeline; the rail group Sales (Sales → Speed to lead and the other pages) |
| Status | Decided |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "A work status gets an optional Work area …" and "Definitions: Work area, Status group, Sales (work area and status group), Operations (work area and status group) and Productive (status group) are new terms" (this PR, addition 0009zn) |
| Used by | `dashboard.time.groups`, `live.people.group`, `live.tiles.group_count`; Reports → Dashboard, the Live board, My day, Welcome |
| As built today | Matches the definition |

### Operations (work area and status group)

| Field | Value |
|---|---|
| Term | Operations (nl: Operations), a Work area value and the status group it makes |
| Key | `work_area` value `operations`; group id `operations` in `web/src/lib/dashboard.ts`; copy keys `dashboard.groupOperations`, `configStatuses.workAreaOperations` |
| Definition | The Work area of a working and productive status whose time is operations work, and the group of such statuses: Deep Blue, second in the group order. |
| Source | `cma.work_status.work_area` |
| Counts / does not count | Counts the time of statuses working, productive and with work area `operations`; all of it stays in worked, paid, billable and productive. Does not count a status without a work area (Productive) |
| Unit and display | Hours and minutes in the legend and charts; hint "Working and productive, work area Operations" (nl "Werkend en productief, werkgebied Operations") |
| Time rule | None |
| Scope | As Status group |
| Equivalent in the source system | None |
| Not to use | "Back office" or a team name for it |
| Status | Decided |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "A work status gets an optional Work area …" and "Definitions: Work area, Status group, Sales (work area and status group), Operations (work area and status group) and Productive (status group) are new terms" (this PR, addition 0009zn) |
| Used by | `dashboard.time.groups`, `live.people.group`, `live.tiles.group_count`; Reports → Dashboard, the Live board, My day, Welcome |
| As built today | Matches the definition |

### Productive (status group)

| Field | Value |
|---|---|
| Term | Productive (nl: Productief), the status group of working and productive statuses in a tenant where no status has a work area |
| Key | Group id `productive`; copy key `dashboard.groupProductive` and its hint "Working and productive statuses" (nl "Werkende en productieve statussen"); the label rule `productiveGroupName` in `web/src/lib/dashboard.ts` |
| Definition | The group of statuses that are working and productive, in a tenant where no status, active or retired, carries a Work area (for example Invest's statuses): Leaf Green, third in the group order. Where any status of the tenant has a work area, the same group (working, productive, no work area) is Other productive. |
| Source | `cma.work_status` flags and `work_area` |
| Counts / does not count | Counts the time of those statuses only. Does not count Sales or Operations time: the Productive tile and figure of the Dashboard (`copy.dashboard.productive`, `dashboard.time.productive_share`, the flag `is_productive`) count all working and productive time, work areas included, and are unchanged |
| Unit and display | Hours and minutes in the legend and charts |
| Time rule | None |
| Scope | As Status group |
| Equivalent in the source system | None |
| Not to use | "Productive" for Sales or Operations time inside the group; "Productive" as the group's label in a tenant with a work area (that group is Other productive); the group's name for the Dashboard's Productive figure |
| Status | Decided |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "A work status gets an optional Work area …", "Definitions: Work area, Status group, Sales (work area and status group), Operations (work area and status group) and Productive (status group) are new terms" and "Definitions: Other productive" (this PR, addition 0009zn) |
| Used by | `dashboard.time.groups`, `live.people.group`, `live.tiles.group_count`; Reports → Dashboard, the Live board, My day, Welcome |
| As built today | Matches the definition |

### Other productive (status group)

| Field | Value |
|---|---|
| Term | Other productive (nl: Overig productief), the label of the status group of working and productive statuses without a work area, in a tenant where any status has a work area |
| Key | Group id `productive` (one group, two labels by tenant); copy keys `dashboard.groupOtherProductive` and `dashboard.groupOtherProductiveHint` ("Working and productive statuses without a work area", nl "Werkende en productieve statussen zonder werkgebied"); the label rule `productiveGroupName` in `web/src/lib/dashboard.ts` |
| Definition | The group of statuses that are working and productive and carry no Work area, named Other productive when at least one of the tenant's statuses, active or retired, has a work area, so that it reads beside Sales and Operations: Leaf Green, third in the group order. In a tenant without any work area the same group is Productive. |
| Source | `cma.work_status` flags and `work_area`; whether any status has a work area is read in the same statement as the Dashboard's time (`cma.team_status_time`) and the Live board's status flags (`tenantHasWorkArea`) |
| Counts / does not count | Counts the time of working, productive statuses without a work area only. Does not count Sales or Operations time. Not the Dashboard's Productive tile and figure (`copy.dashboard.productive`, `dashboard.time.productive_share`), which keep their meaning: all working and productive time, work areas included |
| Unit and display | Hours and minutes in the legend and charts; a count on the Live board's tile |
| Time rule | None; the tenant's statuses as they are now |
| Scope | As Status group: Reports → Dashboard and the Live board, where groups carry labels |
| Equivalent in the source system | None |
| Not to use | "Productive" for this group in a tenant with a work area; "Other work" (working, not productive) |
| Status | Decided |
| Decided | 23 November 2026 (Martin); docs/decisions.md, 23 Nov 2026, "Definitions: Other productive" (this PR, addition 0009zn) |
| Used by | `dashboard.time.groups`, `live.people.group`, `live.tiles.group_count`; Reports → Dashboard, the Live board; `GET /api/v1/team/status-time` and `GET /api/v1/team/now` (`tenantHasWorkArea`) |
| As built today | `web/src/lib/dashboard.ts` (`productiveGroupName`, `hasWorkArea`), `web/src/components/DashboardCharts.tsx` (`groupLabels`); verified by `verify:dashboard`. Matches the definition |

### Hours market

| Field | Value |
|---|---|
| Term | Hours market (nl: Urenmarkt), the market under which time is registered and billed |
| Key | SQL `cma.roster_assignment.hours_market_code` (the plan's block; a work block names its market, written without one it gets the person's Default market since 0010a; a pause or an absence block has none), `cma.time_event.hours_market_code` (nullable, an hours market of the tenant), `cma.market.hours_market_code` (the mapping; not null, its own code by default), `cma_read.time_event.hours_market_code`, `cma_read.market.hours_market_code` and `cma_read.time_interval.hours_market_code` (each last); `cma.hours_markets()`, `cma.resolve_hours_market`, `cma.clock_in_hours_market`; API `hoursMarket` (`code`, `name`, `isActive` in `GET /api/v1/me/hours-markets`; the body of `POST /api/v1/me/status`; each stretch in `GET /api/v1/me/day/plan` and the rows in `GET /api/v1/me/hours/week`), `plannedHoursMarket` and `nextHoursMarket` (the block in force and the next, in `cma.my_day`, `GET /api/v1/me/day/plan`), `hoursMarket` in `cma.my_hours`, `hoursMarketCode` on a market; copy `myDay.marketFor`, `myDay.chooseHoursMarket`, `myDay.hoursMarket`, `dayEditor.hoursMarket`, `live.hoursMarket`, `exports.hoursMarket`, `configMarkets.hoursMarket` |
| Definition | A market of the tenant that maps to itself and under which time is booked and billed. A tenant maps each market to an hours market in Configuration → Markets (Pulse4all: BE → NL, AT → DE; every other market maps to itself). The mapping is configuration, never code: no migration or seed names a tenant's market. Every start and status event of a work assignment carries the hours market it was booked under, a pause carries its type and no market, and Training, Meeting and Coaching carry no assignment and no market (E1); a status interval carries the hours market of the event that opened it. A work block of the plan always names its market (E10). |
| Source | The CMA: `cma.time_event`, written by the agent on My day (`cma.set_status`), by clock-in (on the block of that moment with its market; opening a day without blocks: the person's Default market, else the market of the person's last day, else none; clocking in again: the day's own market first), by the roster job (`cma.roster_switch_due`, source `roster`) and by a manager's correction (Correct day's Hours market column) |
| Counts / does not count | A dimension of the time figures, never a figure: worked, paid, billable and productive time do not change, and a status with time under two markets on one day is two rows whose sums equal the one before. Time without a market is counted under No market, never dropped. A market that is no hours market is not offered on My day or as a Default market |
| Unit and display | A market code with its name; the Hours market select on a work row of My day's Switch panel (preselected with the Default market), the Hours market column of Correct day and of the Live board's table, the Default market field on People, the last column of the Team hours and status-changes CSVs |
| Time rule | The market in force at the moment of the event: a status change keeps it until the agent picks another, and picking another books a new status event with the same status and the new market, so time counts for the new market from that moment. A kept market books as it books now (`cma.resolve_hours_market`), so remapping a market never blocks a day; a correction row added without a market keeps the market in force at its time |
| Scope | Per tenant; every start and status event; the mapping per market |
| Equivalent in the source system | None |
| Not to use | "Market" for it: Market keeps its meaning, the country (the deal's, the line's, the customer's); "billing market" or "country" for an hours market; "activity" or "work type" for the work area; for an hours market an Assignment's market is called `hoursMarket` in the API, never "market" |
| Status | Decided |
| Decided | 23 November 2026 (Martin and Kira); docs/decisions.md, 23 Nov 2026, "Hours market (nl Urenmarkt) is …" and the rows that follow it, and "Definitions: Hours market, Default market and No market are new terms" (this PR, #314, addition 0009zo); 25 November 2026 (Martin, D11), docs/decisions.md, 25 Nov 2026, "From brief B the CMA sets the agent's activity from the plan …" (this PR, addition 0009zx), which reverses "My day has no activity choice"; 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "A pause block has no Hours market …" (this PR, addition 0009zz); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E1. Time events carry the assignment type ...", "E6. My day has a Switch and an End workday button ..." and "E10. Every work block names its market ..." (this PR, addition 0010a) |
| Used by | No catalog key: no metric reads it. Pages: Time → Roster (an Assignment's market), My schedule, My day, Correct day (Team hours), People, the Live board, Configuration → Markets; `GET /api/v1/me/hours-markets`, `POST /api/v1/me/status`, `GET /api/v1/me/day`, `GET /api/v1/me/day/plan`, `GET /api/v1/me/hours/week`, `GET /api/v1/team/now`, `GET /api/v1/live/board`, `GET /api/v1/team/days/{userId}/{date}`, `POST .../corrections`, `GET` and `PUT /api/v1/configuration/markets`, `GET /api/v1/team/status-time`, `GET /api/v1/team/exports/hours` and `/status-changes` |
| As built today | `230` (columns, foreign keys to a market of the same tenant, the kind check on `time_event`, triggers for the mapping rules serialised per tenant, the functions and reads) and `231` (verify); the rules hold in the tables, so a direct write cannot break them. `cma.open_workday` keeps its one-argument signature (an explicit market at clock-in is a market change right after). `254` (addition 0010a): `cma.time_event.assignment_type_id`, the trigger `cma.time_event_assignment_ok` (a work type books its status under a market, a pause without one), `cma.set_status` with an assignment code, the planner's market stored on every work block and the backfill of older blocks. The capture is built; the billing statement is not (backlog CMA-137). Matches the definition |

### Default market

| Field | Value |
|---|---|
| Term | Default market (nl: Standaardmarkt), a setting of a person |
| Key | SQL `cma.app_user.default_hours_market_code` and `cma_read.app_user.default_hours_market_code` (last column), `cma.set_person_default_hours_market`; API `defaultHoursMarket` on `GET /api/v1/team/directory`, `PUT /api/v1/team/directory/{userId}/default-market`; copy `team.defaultMarket` and `team.noDefaultMarket` |
| Definition | An optional Hours market of a person, set on People. Clock-in opens the day on the block of that moment (the plan's market; a work block written without one has the person's Default market), and where the shift has no blocks in the default status with that market (`roster.fallback_status` when set); without a Default market, with the market of the person's last day; otherwise with none. A work block written in the planner without a market gets this market (E10), and a work row of My day's Switch panel preselects it. Clocking in again on a day that already has events continues under that day's own market (the one in force at its last event) and uses the Default market only when the day has none. It is never a market change on its own. Two readers use it: clock-in, and the hourly forgotten-day sweep, which (where the tenant's `workday.auto_close_office_hours` is true and no shift is published) closes a forgotten day at the end of the Default market's office hours. |
| Source | The CMA: `cma.app_user`, written by `cma.set_person_default_hours_market` for whoever may manage the person (the other People writes' rule) |
| Counts / does not count | Counts only an active hours market of the tenant; one that was remapped or deactivated since is skipped at clock-in, which then falls back to the market of the last day or none. Changes no figure |
| Unit and display | A market code with its name, or "No default market", in the People dialog (nl "Geen standaardmarkt") |
| Time rule | Read at clock-in; changing it does not change a day already open. The auto-close sweep reads it at sweep time, not at clock-in: a change before the sweep changes where that day closes |
| Scope | Per person and tenant |
| Equivalent in the source system | None |
| Not to use | "Home market" or "country of the person" for it: a person's zone and employer are other fields, and Market keeps its meaning, the country |
| Status | Decided |
| Decided | 23 November 2026 (Martin and Kira); docs/decisions.md, 23 Nov 2026, "People gets a Default market per person …" and "Definitions: Hours market, Default market and No market are new terms" (this PR, #314, addition 0009zo); 25 November 2026 (Martin), docs/decisions.md, "The Default market is read at sweep time …" and "Definitions: Office hours is a new term …" (this PR, addition 0009zv); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E10. Every work block names its market ..." (this PR, addition 0010a) |
| Used by | No catalog key for the market itself; the forgotten-day close's catalog keys name the sweep (docs/metrics/catalog.json, the entries that cite `cma.close_forgotten_workdays`). People, clock-in (Welcome, My day), the hourly auto-close sweep; `GET /api/v1/team/directory`, `PUT /api/v1/team/directory/{userId}/default-market`, `POST /api/v1/me/day/start` |
| As built today | `230`: a trigger checks an active hours market when the column is set or changed, a market that a person's Default market names keeps mapping to itself (the conflict a market change answers with 409), `cma.clock_in_hours_market(person)` applies the rule when a day opens, and `cma.open_workday` takes the day's own market first when clocking in again. `244` (addition 0009zv): `cma.close_forgotten_workdays` reads the Default market at sweep time and skips it without error when the person has none or it is no longer an active hours market. Matches the definition |

### No market

| Field | Value |
|---|---|
| Term | No market (nl: Geen markt), the label of time without an Hours market |
| Key | `hours_market_code` null on `cma.time_event`, `cma_read.time_interval` and the reads built on them; `hoursMarket` null in the API; a null element of `hoursMarkets` on a day of the hours export; copy `myDay.noMarket`, `dayEditor.noMarket`, `live.noMarket`, `exports.noMarket`, `assignmentsDay.noMarket`, `assignmentsDay.pauseNoMarket`, `assignments.meterNoMarket` |
| Definition | The label shown where an event or a stretch has no Hours market, for example before anyone chose one on a day of a person without a Default market. Such time is counted under the label, never dropped. In the planner it is also the label of a pause block ("No market: a pause", nl "Geen markt: een pauze"), which has no Hours market, and of a person without a Default market. |
| Source | The CMA: a start or status event booked without a market, and every stretch it opens |
| Counts / does not count | Counts all time without a market in worked, paid, billable and productive time as any other time; it is its own row in a split per market. A day's end and a void carry no market and are not time under No market |
| Unit and display | The words "No market" (nl "Geen markt"), in the Hours market select, the Hours market column of Correct day, the Live board's table and the CSVs' last columns; the hours CSV's cell lists the day's markets in order and "No market" for time without one, joined by " + " |
| Time rule | None: the market of the event that opened the stretch |
| Scope | Per event and stretch |
| Equivalent in the source system | None |
| Not to use | "Unknown market", "Other" or "None" for it; an empty cell where a label is shown; a stretch without a market is never left out of a sum |
| Status | Decided |
| Decided | 23 November 2026 (Martin and Kira); docs/decisions.md, 23 Nov 2026, "People gets a Default market per person …" and "Definitions: Hours market, Default market and No market are new terms" (this PR, #314, addition 0009zo); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "A pause block has no Hours market …" (this PR, addition 0009zz) |
| Used by | No catalog key. My day, Correct day, the Live board, the Team hours and status-changes CSVs, Time → Roster (the Day view's market dropdown, the planner's panel and meter) |
| As built today | `web/src/lib/copy.ts` (`noMarket` in the myDay, dayEditor, live and exports groups), `web/src/lib/csv.ts` (`hoursMarketsCell`). Matches the definition |

### Office hours

| Field | Value |
|---|---|
| Term | Office hours (nl: Kantooruren), the ranges of time per market and weekday in which the market's office is open |
| Key | SQL `cma.business_hours` and `cma.business_holiday`, `cma.set_business_hours`, `cma.business_calendar_of`, `cma.business_seconds` and `cma.business_seconds_of`, `cma.next_business_noon`, `cma.office_hours_end_in`; API `GET /api/v1/configuration/markets`, `PUT /api/v1/configuration/markets/hours` and `/markets/holidays` |
| Definition | Per market and weekday, one or more ranges of local time. A market with hours of its own uses only those; a market without follows the default row (market `*`). Holidays are kept per market or for `*` and count as days without office hours. Tenant configuration, never code. |
| Source | The CMA: `cma.business_hours` and `cma.business_holiday`, edited on Configuration → Markets through `cma.set_business_hours` |
| Counts / does not count | Counts only time inside a range of a day that is no holiday; a weekday without ranges is closed. Changes no worked, paid, billable or productive time |
| Unit and display | Ranges as HH:MI to HH:MI per weekday on Configuration → Markets |
| Time rule | Read in the zone as found: the market's own `time_zone`, and the `*` row too is read in the market's zone. Speed to lead's business time reads them for the deal's market; the auto-close sweep reads the Default market's hours when the sweep runs, and closes a forgotten day without a published shift at the end of the last range of that weekday (closed weekdays, holidays, a person without a Default market and a Default market that is no longer an active hours market fall to the default time) |
| Scope | Per market and tenant |
| Equivalent in the source system | None |
| Not to use | "Opening hours" or "shift" for it: a shift is a person's published planned time (the roster), office hours belong to a market. A telephony line's opening hours (the missed-call reason "Outside opening hours") are another thing and keep their word |
| Status | Decided |
| Decided | 25 November 2026 (Martin); docs/decisions.md, 25 Nov 2026, "Definitions: Office hours is a new term …" and the rows of this PR's auto-close order (this PR, addition 0009zv) |
| Used by | No catalog key of its own. Speed to lead (the keys that read business time in docs/metrics/catalog.json), the hourly auto-close sweep (the forgotten-day close keys citing `cma.close_forgotten_workdays`), Configuration → Markets, Configuration → Exports (the setting `workday.auto_close_office_hours`) |
| As built today | `cma.business_hours` and `cma.business_holiday` (32, with the overlap check); `cma.business_calendar_of` (178) resolves each market's schedule (its own rows, else `*`) with its zone and holidays, and Speed to lead's functions and, since `244`, `cma.close_forgotten_workdays` (through `cma.office_hours_end_in`) take their hours from it; the older `cma.business_seconds`, `cma.business_seconds_of` and `cma.next_business_noon` apply the same resolution. Matches the definition |

### Assignment

| Field | Value |
|---|---|
| Term | Assignment (nl: Inzet), a planned block inside a person's shift: of one Assignment type, or an absence block (an absence type) |
| Key | SQL `cma.roster_assignment` (`cma_read.roster_assignment`), `cma.roster_published_assignment` (the published blocks), `cma.roster_assignments`, `cma.roster_set_assignments`, `cma.roster_cell`, `cma.roster_assignment.absence_type_id`, `cma.time_event.assignment_type_id` (the assignment a time event booked); API `assignments` (`code`, `start`, `end`, `hoursMarket`, `note`; a block `{absence}`) on `GET /api/v1/roster/weeks/{monday}`, `PUT .../assignments` and `PUT .../cells`; copy groups `assignments`, `assignmentsDay` |
| Definition | One block of one Assignment type with a start and an end inside a person's shift on one business date, and an Hours market (a work block names one, the person's Default market when written without; a block of kind pause has none). It can also be an absence block (an absence type of the tenant, never together with an Assignment type: exactly one of the two, E9), which has no market. A start or status event of the time kept carries the Assignment it booked (E1), so the plan and the actual compare. Within a shift the unit is the Assignment; two Assignments of one person and date never overlap (an exclusion constraint on the table), and gaps inside a shift are allowed and shown. |
| Source | The CMA: `cma.roster_assignment`, written by the planner (`cma.roster_set_assignments`, the one writer is `cma.roster_put_assignments`), Copy week and Apply standard week |
| Counts / does not count | Counts the current version of a block, and for every reader outside the planner the version as of the week's latest publication. A shift cleared, changed to an absence or shortened ends the blocks outside it; ended versions stay as history, nothing is deleted. A person-date with a shift and no blocks is planned on the day level only |
| Unit and display | A bar in the planner's Day view (and, as text, in the week's cell): consecutive slots of one Assignment draw as one bar reading CODE · MARKET once (an absence block a Background Blue bar with the absence's name), hovering shows the type's name; My schedule lists the published blocks with the Hours market's time in brackets |
| Time rule | Local times in the person's zone on the person-date's business date, on the Slot grid and inside the shift; the Day view shows them in the Planner zone. The past is locked. A change to today in a published week publishes the week at once, a block or the cell's shift, absence or clear alike, after asking when other changes wait (D8); a future date stays draft until Publish |
| Scope | Per tenant, person and business date; the week of the shift's roster |
| Equivalent in the source system | None (Pulse4all plans these in Excel today) |
| Not to use | "Activity", "task", "skill" or "shift" for it (a shift is the planned day, Rostering; a skill is a proficiency, Teams and skills); "slot" for a block (a Slot is one grid cell) |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D1, D6, D7); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); docs/decisions.md, 25 Nov 2026, "The unit within a shift is an Assignment …"; 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "A pause block has no Hours market …" and "The Assignment field is a dropdown …" (this PR, addition 0009zz); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E1. Time events carry the assignment type ...", "E9. Absence blocks ..." and "E10. Every work block names its market ..." (this PR, addition 0010a) |
| Used by | No catalog key: no metric reads it yet. Time → Roster (the planner, week and Day view), My schedule, My day and My hours (the Scheduled and Actual lanes), `cma.roster_today` (assignments last, for the Live board of a later brief), `cma.my_day`, `cma.my_hours`; `GET /api/v1/roster/weeks/{monday}`, `PUT /api/v1/roster/weeks/{monday}/assignments` and `/cells`, `GET /api/v1/roster/weeks/{monday}/assignments`, `GET /api/v1/me/roster` |
| As built today | `248` (tables, triggers for the grid and the hours market, the exclusion constraint, versioning, the functions and reads) `252` (a pause has no Hours market) and `249`, `253` (verifies). `254` (addition 0010a, brief B): `absence_type_id` and its checks, the assignment on the time events and every work block's market. Brief C (plan against actual in Live and Team hours) is not built and needs no schema change. Matches the definition |

### Assignment type

| Field | Value |
|---|---|
| Term | Assignment type (nl: Inzettype), the kind of work a block is planned for |
| Key | SQL `cma.assignment_type`, `cma.assignment_types()`, `cma.upsert_assignment_type`; API `GET /api/v1/roster/assignment-types` (active types, any person), `GET` and `PUT /api/v1/configuration/assignment-types` (`code`, `name`, `kind`, `statusKey`, `isExtra`, `sortOrder`, `active`); copy group `configAssignments` |
| Definition | Tenant configuration: a code (1 to 6 characters, A-Z and 0-9, unique per tenant, never changed), a name, a sort order, a status (active or inactive), a kind (work or pause), the work status it books (`cma.work_status`, none for an extra type) and the flag is_extra. It has no colour and no skill of its own: its colour follows from what it books and its Work area from the status it books. A work type books a working status, a pause type a status that is not working; once a block or the Standard week holds a type, its kind, status and extra flag are frozen (CMA03) |
| Source | The CMA: `cma.assignment_type`, set in Configuration → Roster; Pulse4all Subscriptions' types are seed data in db/02 (SL, MC, CC, GO, PR, RET, OPC, MEX, SB, LB, X), never code or migration |
| Counts / does not count | A retired type is not offered to the planner and keeps its history; blocks that hold it stay readable |
| Unit and display | The code as text in the bar, the name on hover and in Configuration → Roster. Colours (Pulse4all-Style, the status group colours of 23 November 2026): Sales Leaf Green with Inkt text, Operations Deep Blue with white text, kind pause Soft Rose with Inkt text, an extra type white with a dashed Inkt border; an absence a Background Blue bar with the absence name in Deep Blue; an empty slot is the page background |
| Time rule | None: configuration read when a block is planned and shown |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Activity" or "work type" for it (a work type is a skill dimension, Teams and skills; the Work area is Sales or Operations); "project" or "task" |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D2, D3, D13); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); docs/decisions.md, 25 Nov 2026, "An Assignment type is tenant configuration …" and "Assignment codes are 1 to 6 characters …" |
| Used by | No catalog key. Configuration → Roster, Time → Roster, My schedule; `GET /api/v1/roster/assignment-types`, `GET` and `PUT /api/v1/configuration/assignment-types` |
| As built today | `248` (`cma.assignment_type`, trigger `cma.assignment_type_rules`, the freeze of kind, status and extra flag once a plan holds the type) and `02` (Pulse4all's seed). Matches the definition: 1 to 6 characters, as Martin decided on 25 Nov 2026 over the brief's 2 to 6 (the seeded X has one) |

### Extra hours (X)

| Field | Value |
|---|---|
| Term | Extra hours (nl: Extra uren), code X in Pulse4all Subscriptions: an Assignment type without a status |
| Key | SQL `cma.assignment_type.is_extra` true, `status_key` null; API `isExtra`; copy `configAssignments.extra` |
| Definition | An Assignment type of kind work that books no status of its own: time in an X block counts under the status, and so the Work area and Hours market, the agent is on during it. A Switch to an X block books the status the agent is on and the chosen market (E1, E6); brief C marks those hours as extra |
| Source | The CMA: `cma.assignment_type` (Pulse4all's X is seed data) |
| Counts / does not count | Counts as planned work in Working and Planned hours per assignment; adds no worked, paid or billable time by itself: the time booked is that of the status the agent is on |
| Unit and display | A white bar with a dashed Inkt border and the code X |
| Time rule | As an Assignment's |
| Scope | Per tenant; a tenant may have none or several extra types |
| Equivalent in the source system | None |
| Not to use | "Overtime" for it: overtime is a pay rule, which the CMA does not model here |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D3 and D4); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E1. Time events carry the assignment type ..." (this PR, addition 0010a) |
| Used by | No catalog key. Configuration → Roster, Time → Roster, My day (Switch) |
| As built today | `248`: the trigger lets an extra type be of kind work with no status; `254`: `cma.time_event_assignment_ok` lets an extra type book a working status under an hours market. Matches the definition |

### Own market

| Field | Value |
|---|---|
| Term | Own market (nl: Eigen markt) |
| Key | None any more: `assignmentsDay.ownMarket` is gone from `web/src/lib/copy.ts`; `hours_market_code` null on `cma.roster_assignment` stays readable only for a block that was never filled |
| Definition | Retired. It was the planner's label for a work block without an Hours market, counted under the person's Default market. Every work block now names its market (E10): written without one it gets the person's Default market, and the planner's select reads "Each person's default". |
| Source | None |
| Counts / does not count | None |
| Unit and display | None |
| Time rule | None |
| Scope | None |
| Equivalent in the source system | None |
| Not to use | The word in the planner, the API or the docs; use Hours market, Default market and Each person's default |
| Status | Retired |
| Decided | 26 November 2026 (Martin, E10); docs/decisions.md, 26 Nov 2026, "E10. Every work block names its market ..." and "Definitions: Switch, Scheduled, Actual, ..." (this PR, addition 0010a) |
| Used by | None |
| As built today | Retired in `web/src/lib/copy.ts` (`assignmentsDay.eachDefault` replaces `ownMarket`); `254` fills the market of every older work block |

### Standard week

| Field | Value |
|---|---|
| Term | Standard week (nl: Standaardweek), the tenant's template week |
| Key | SQL `cma.standard_week_entry`, `cma.standard_week_assignment`, `cma.standard_week()`, `cma.save_standard_week`, `cma.apply_standard_week`; API `GET /api/v1/roster/standard-week`, `POST /api/v1/roster/weeks/{monday}/standard-week` (Save as standard week), `POST /api/v1/roster/weeks/{monday}/apply-standard-week`; copy `assignments.saveStandard` and `assignments.applyStandard` |
| Definition | One per tenant: per person and ISO weekday, the shift or an absence that carries over and the Assignments, without dates. Save as standard week replaces the rows of the people on the chosen roster's grid from a chosen week (other people's rows stay); Apply standard week fills a week's empty person-dates only and never overwrites. Both report what they did and what they skipped and why |
| Source | The CMA: the two `standard_week_*` tables, versioned like the roster (valid_to, superseded_by) so a replaced Standard week stays readable |
| Counts / does not count | Counts a shift, and an absence only when its type Carries over. Does not touch the past, a person not on the roster or a person planned on another roster; Apply never publishes |
| Unit and display | The Save as standard week and Apply standard week buttons in the planner's header, each answering a report (days done, days skipped with reasons, blocks left out) |
| Time rule | Weekdays, not dates; applied to the dates of the week it is applied to |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Shift template" or "preset" for it (the planned shift templates of 9 October 2026 are replaced by it); "Default week" |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D9); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); docs/decisions.md, 25 Nov 2026, "One Standard week per tenant …" and "Save as standard week replaces …" |
| Used by | No catalog key. Time → Roster; the routes above |
| As built today | `248`: `cma.save_standard_week` replaces the rows of the people on the chosen roster's grid only; `cma.apply_standard_week` reports the reasons past, not_empty, other_roster, absence_not_carried and blocks_dropped. Matches the definition |

### Carries over

| Field | Value |
|---|---|
| Term | Carries over (nl: Gaat mee bij kopiëren), a flag of an absence type |
| Key | SQL `cma.absence_type.carries_over` (`cma_read.absence_type.carries_over`, last), `cma.set_absence_carries_over`; API `carriesOver`, `PUT /api/v1/configuration/absence-types/{key}/carries-over`; copy `configAssignments.carriesOver` |
| Definition | Whether Copy week and Save as standard week take an absence of this type; Apply standard week then applies it. Copy week and Apply take the Assignments with the shifts. Default false. Pulse4all: Day off and Paternity leave true; Holiday (paid), Leave, Sick, Public holiday and Other false |
| Source | The CMA: `cma.absence_type`, set in Configuration → Roster; Pulse4all's values are seed data in db/02 |
| Counts / does not count | An absence whose type does not carry over stays behind and is reported as skipped (`absence_not_carried`). Every default type is false, so a tenant that has not set the flag copies no absences with Copy week, Day off included |
| Unit and display | A checkbox per absence type in Configuration → Roster |
| Time rule | The flag as it stands when the copy or save runs |
| Scope | Per absence type and tenant |
| Equivalent in the source system | None |
| Not to use | "Recurring" or "repeat" for it |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D10); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); docs/decisions.md, 25 Nov 2026, "Absence types get the flag carries_over …" |
| Used by | No catalog key. Configuration → Roster, Time → Roster (Copy week, Save as standard week); `PUT /api/v1/configuration/absence-types/{key}/carries-over`, `POST /api/v1/roster/weeks/{monday}/copy` |
| As built today | `248`; `cma.roster_copy_week_report` skips absences that do not carry over, and `cma.roster_copy_week` keeps its signature and answers the report's count. Matches the definition |

### Slot

| Field | Value |
|---|---|
| Term | Slot (nl: Vak), one cell of the planner's time grid |
| Key | Setting `roster.slot_minutes` (5, 10, 15, 20, 30 or 60; default 15; Pulse4all 15); `cma.roster_slot_coverage`; API `GET /api/v1/roster/days/{date}/coverage`; copy `configAssignments.slotMinutes` |
| Definition | The grid a tenant plans on: an Assignment's start and end lie on it, inside the shift, enforced in the table. It is a tenant setting, not code |
| Source | The CMA: `cma.tenant_setting` (`roster.slot_minutes`) |
| Counts / does not count | Counts the grid cells of the Planner zone's day; a slot without a block has no row in the coverage answer |
| Unit and display | Minutes; a column of the Day view |
| Time rule | Planner zone |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Slot" for an Assignment or for a HubSpot or Aircall slot of a form or call line (those keep their own words) |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D6); docs/decisions.md, 25 Nov 2026, "The grid is the tenant setting roster.slot_minutes …"; docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx) |
| Used by | No catalog key. Time → Roster; `GET /api/v1/roster/days/{date}/coverage` |
| As built today | `248` (the setting with its check, the trigger on the block's times). Matches the definition |

### Planner zone

| Field | Value |
|---|---|
| Term | Planner zone (nl: Tijdzone van de planner), the time zone the Day view and the slot figures are drawn in |
| Key | Setting `roster.planner_timezone` (text; default empty: the tenant's zone; Pulse4all Europe/Madrid); `cma.roster_planner_zone()`; copy `configAssignments.plannerZone` |
| Definition | The zone in which the planner's Day view shows times and `cma.roster_slot_coverage` cuts its slots. Each person's shift and blocks are stored in the person's zone; the Day view converts between the two. A trigger on `cma.tenant_setting` (`check_roster_setting`) refuses a name that is no IANA zone (CMA04) |
| Source | The CMA: `cma.tenant_setting`, else the tenant's zone |
| Counts / does not count | Changes how times are shown and where slots are cut, never a stored time |
| Unit and display | An IANA zone name in Configuration → Roster |
| Time rule | The zone as it stands when the Day view or the coverage is read |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Planner time" or "office time" for it (Office hours are a market's ranges of time) |
| Status | Decided |
| Decided | 25 November 2026 (Martin); docs/decisions.md, 25 Nov 2026, "Three more planner settings: …"; docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx) |
| Used by | No catalog key. Time → Roster (Day view); `GET /api/v1/roster/days/{date}/coverage` |
| As built today | `248` (setting, trigger, `cma.roster_planner_zone()`) and `web/src/lib/assignments.ts` (`toPlannerMinutes`, `fromPlannerMinutes`). Matches the definition |

### Plan check

| Field | Value |
|---|---|
| Term | Plan check (nl: Plancontrole), the warnings the planner shows before Publish |
| Key | Settings `roster.lunch_after_minutes` (default 360) and `roster.lunch_type_code` (default empty: any pause block; Pulse4all LB); `planCheck` in `web/src/lib/assignments.ts`; copy group `assignments` (`checkTitle`, `checkLunch`, `checkGap`) |
| Definition | Two warnings that never block a publication: a shift longer than `roster.lunch_after_minutes` without a lunch block (a block of the type `roster.lunch_type_code` names; without one, any block of kind pause), and a gap inside a shift that holds blocks. A shift without any block is not checked |
| Source | Computed in the web from the planner's current blocks and the settings; nothing is stored |
| Counts / does not count | Counts gaps and missing lunch blocks of the dates shown; does not count a shift planned on the day level only |
| Unit and display | A list under the grid with the person, the date and the reason, with "and {n} more" |
| Time rule | Planner zone, current rows |
| Scope | Per tenant settings; per week shown |
| Equivalent in the source system | None |
| Not to use | "Validation" or "error" for it: it warns, it never refuses |
| Status | Decided |
| Decided | 25 November 2026 (Martin); docs/decisions.md, 25 Nov 2026, "Three more planner settings: …"; docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx) |
| Used by | No catalog key. Time → Roster |
| As built today | `web/src/lib/assignments.ts` (`planCheck`), verified by `verify:roster`. Matches the definition |

### Working (per slot)

| Field | Value |
|---|---|
| Term | Working (nl: Aan het werk), the people working in a slot |
| Key | `cma.roster_slot_coverage` (people working and people per type and hours market per slot); copy `assignmentsDay.working` |
| Definition | Per slot of the Planner zone's day, the number of people whose Assignment in that slot is of kind work (an extra type included, a pause not), counted from published or current blocks and never stored. Inside someone's shift a slot with nobody working shows 0, and outside every shift it stays empty |
| Source | The CMA: `cma.roster_assignment` with `cma.assignment_type` |
| Counts / does not count | Counts a person once per slot; does not count a pause block, an empty slot or an absence |
| Unit and display | A count per slot above the grid of the Day view (0 inside someone's shift, empty outside every shift); the same slot's people per Assignment type and Hours market |
| Time rule | Planner zone; the planner reads current rows |
| Scope | Per date and team, or the tenant |
| Equivalent in the source system | None |
| Not to use | "Online", "available" or "logged in" for it (those are the clock and the status, Clocked in) |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D12); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "Working shows 0, not blank …" (this PR, addition 0009zz) |
| Used by | No catalog key; `GET /api/v1/roster/days/{date}/coverage`; Time → Roster (Day view) |
| As built today | `248` (`cma.roster_slot_coverage`) and `web/src/lib/assignments.ts` (`slotFigures`). Matches the definition |

### Planned hours per assignment

| Field | Value |
|---|---|
| Term | Planned hours per assignment (nl: Geplande uren per inzet) |
| Key | `cma.roster_planned_hours`; API `GET /api/v1/roster/weeks/{monday}/planned-hours` (planned minutes per person, date, type and `hoursMarket`); copy `assignments.meter*` (the Planned hours meter's split, which replaced the Day view's former panel, `assignmentsDay.totals*`) |
| Definition | Per person and day, and per week, the duration of the published or current blocks per Assignment type and Hours market, never stored. A block in its Own market counts under the person's Default market. A pause is read under no market (`hoursMarket` null) and apart, and is never part of Planned (roster) |
| Source | The CMA: `cma.roster_assignment` |
| Counts / does not count | Counts the minutes of the work blocks (an extra type included) per type and market; a pause is listed on its own line per type under no market and adds to no total. Does not count the shift's minutes outside any block: a shift without any block counts whole in Planned (roster), as "Shifts without assignments" |
| Unit and display | Hours and minutes per type and market, per day and for the week, in the Planned hours meter's "Per assignment" split above the grid in Week and Day view, with the pauses apart and "Shifts without assignments" as its own line |
| Time rule | Business date in the person's zone; current rows for the planner |
| Scope | Per week and team, or the tenant |
| Equivalent in the source system | None |
| Not to use | "Billable hours" or "worked hours" for it: it is a plan, and no time is booked from it |
| Status | Decided |
| Decided | 25 November 2026 (Martin, D12); docs/decisions.md, 25 Nov 2026, "Definitions: Assignment (nl Inzet), Assignment type (nl Inzettype), Extra hours (X), Own market, Standard week (nl Standaardweek), Carries over, Slot, Planner zone, Plan check, Working and Planned hours per assignment are new terms …" (this PR, addition 0009zx); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "D12 updated: Planned per person …" and "A Planned hours meter sits above the grid …" (this PR, addition 0009zz) |
| Used by | Catalog key `roster.planner.planned_hours_meter`. Time → Roster (the meter); `GET /api/v1/roster/weeks/{monday}/planned-hours` |
| As built today | `248` (`cma.roster_planned_hours`, `cma.roster_block_minutes`) and `web/src/lib/assignments.ts` (`plannedByKey`), `web/src/components/PlannedMeter.tsx` (the meter, computed in the browser from the week the planner already reads, with the same rule; `252` re-creates the function with it). Matches the definition. Brief C's Plan at day start against actual (CMA-137) reads these figures; it is not built |

### Planned (roster)

| Field | Value |
|---|---|
| Term | Planned (nl: Gepland), the hours a person is planned to work on the roster |
| Key | Catalog keys `roster.planner.planned_minutes_per_person`, `roster.print.planned_minutes_per_person`, `my_schedule.planned_total`, `roster.planner.planned_hours_meter`; copy `assignments.meterDayLevel`, `assignments.plannedHint` |
| Definition | Per person and business date, the duration of the work blocks of the shift (an extra type included) and never a pause; a shift without any block counts whole, because it is planned on the day level only, and an absence, an absence block or an empty cell counts 0. The label of the whole-shift part in a split is "Shifts without assignments" (nl "Diensten zonder inzet"). |
| Source | The CMA: `cma.roster_entry` with `cma.roster_assignment` and `cma.assignment_type` (the planner reads current rows, My schedule the published ones) |
| Counts / does not count | Counts work blocks and a shift without blocks; does not count a pause, an absence, an absence block (E9; it is neither planned nor worked), or the shift's minutes outside the blocks of a shift that has some. A pause stays in the Planned hours per assignment panel on its own line |
| Unit and display | Hours and minutes: the planner's Planned column (Day and Week view), the print view, My schedule's planned total, and the Planned hours meter's total ("72h 00m of 75h 30m on shift") |
| Time rule | Business date in the person's zone; the planner reads current rows, My schedule published ones. Durations are wall-clock minutes, as the shift's |
| Scope | Per person and date, summed per week and for the roster on screen |
| Equivalent in the source system | None |
| Not to use | "Worked hours", "paid hours" or "billable hours" for it: it is a plan; "Planned hours" alone for it where the Planned hours per assignment split is meant |
| Status | Decided (the whole-shift rule and the bar's measure confirmed by Martin, 26 Nov 2026) |
| Decided | 26 November 2026 (Martin); docs/decisions.md, 26 Nov 2026, "D12 updated: Planned per person …", "A Planned hours meter sits above the grid …" and "Definitions: Person-day (nl Persoonsdag) is a new term …" (this PR, addition 0009zz); 26 November 2026 (Martin), docs/decisions.md, 26 Nov 2026, "E9. Absence blocks ..." (this PR, addition 0010a) |
| Used by | `roster.planner.planned_minutes_per_person`, `roster.print.planned_minutes_per_person`, `my_schedule.planned_total`, `roster.planner.planned_hours_meter`; Time → Roster (Day and Week view, the print view), My schedule |
| As built today | `252` (`cma.roster_planned_hours`), `web/src/lib/assignments.ts` (`plannedMinutes`), `web/src/components/PlannedMeter.tsx`, the print page and `/schedule`. Matches the definition |

### Person-day

| Field | Value |
|---|---|
| Term | Person-day (nl: Persoonsdag), one person on one business date of a roster |
| Key | SQL a person-date (`user_id`, `business_date`) of `cma.roster_entry`; copy `assignments.reportCopied`, `assignments.reportApplied`, `assignments.reportSaved` |
| Definition | The unit Copy week, Apply standard week and Save as standard week report in: "4 person-days copied" is four people's days, one row per person and date in the report. |
| Source | The CMA: the report of `cma.roster_copy_week_report`, `cma.apply_standard_week` and `cma.save_standard_week` |
| Counts / does not count | Counts a person once per business date; two people on one date are two person-days, and a person-date the action skipped is listed in the report with its reason, not counted as done |
| Unit and display | "{n} person-days copied", "{n} person-days filled from the standard week", "{n} person-days saved as the standard week" (nl "persoonsdagen") |
| Time rule | The business date in the person's zone |
| Scope | Per action and roster week |
| Equivalent in the source system | None |
| Not to use | "Days" alone for it where the count is of people's days; "shift" for it (a shift is the planned day of one person, Rostering) |
| Status | Decided |
| Decided | 26 November 2026 (Martin); docs/decisions.md, 26 Nov 2026, "The reports of Copy week, Apply standard week and Save as standard week count person-days …" and "Definitions: Person-day (nl Persoonsdag) is a new term …" (this PR, addition 0009zz) |
| Used by | No catalog key. Time → Roster (the report after Copy week, Apply standard week and Save as standard week); `POST /api/v1/roster/weeks/{monday}/copy`, `/standard-week` and `/apply-standard-week` |
| As built today | `web/src/lib/copy.ts` (`reportCopied`, `reportApplied`, `reportSaved`). Matches the definition |

## Intake terms

Decided by Martin on 24 November 2026 (addition 0009zp), applying Kira's rule in Open decisions, Indirect sales: the intake counts lead pipelines only as call center work. Lead pipeline, Order pipeline, Lead deal in, Lead deal closed, Other deal in and the two groups of Reports → Intake, Call center work and Overall, are defined below. Lead, deal, closed won, closed lost, lost reason, test deal and lead source stay under Domains still to define.

### Lead pipeline

| Field | Value |
|---|---|
| Term | Lead pipeline (nl: Leadpijplijn) |
| Key | SQL `cma.connection_pipeline.is_lead`, read as `coalesce(p.is_lead, true)` |
| Definition | A counted deal pipeline of the tenant's CRM whose deals are leads of the call center's work. A pipeline the CMA has not seen yet counts as a lead pipeline. |
| Source | The CMA: the pipeline flags `is_lead` and `is_counted` on `cma.connection_pipeline`, tenant configuration set on Configuration → Sources (a CRM connection's pipelines: Counted and Lead); the pipeline itself is the CRM's (HubSpot) |
| Counts / does not count | Counts a pipeline with `is_lead` set, and a pipeline not yet seen. A pipeline flagged both lead and order counts as a lead pipeline: its deals are call center work. Does not count a pipeline that is not counted |
| Unit and display | A pipeline's label; the flag is the Lead switch on Configuration → Sources |
| Time rule | None (configuration, read when a figure is computed) |
| Scope | Per tenant and CRM connection; Pulse4all's value is its configuration (Sales Pipeline – Subscriptions), never code |
| Equivalent in the source system | None: HubSpot holds the pipeline, not the flag |
| Not to use | "Sales pipeline" for it; "lead" alone for a pipeline |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Lead pipeline and Order pipeline …" (this PR, addition 0009zp) |
| Used by | `intake.lead_deals_created`, `intake.lead_deals_closed`, `dashboard.intake.lead_deals_created`, `speed_to_lead.*`; Reports → Intake, Dashboard, Sales → Speed to lead |
| As built today | `cma.lead_deals_of` (`92`, through `cma.counted_deals_of`) and `cma.intake_per_day_of` (`232`) read `coalesce(p.is_lead, true)`. Matches the definition |

### Order pipeline

| Field | Value |
|---|---|
| Term | Order pipeline (nl: Bestelpijplijn) |
| Key | SQL `cma.connection_pipeline.is_order` |
| Definition | A counted deal pipeline whose deals are web orders created and closed as won in one go (Pulse4all: Sales Pipeline – Self Serve). It is not call center work: the orders themselves count under Shop, the source of truth for orders. |
| Source | The CMA: the pipeline flag `is_order` on `cma.connection_pipeline`, tenant configuration set on Configuration → Sources (a CRM connection's pipelines: Order pipeline); the pipeline itself is the CRM's (HubSpot) |
| Counts / does not count | A pipeline marked order and not lead is not a lead pipeline: its deals count once in Other deals in. A pipeline marked both is a Lead pipeline. A counted order pipeline stays counted: Flash's Open deals, First orders, Direct order and Indirect order and Customers → Active read it |
| Unit and display | A pipeline's label; the flag is the Order pipeline switch on Configuration → Sources |
| Time rule | None (configuration) |
| Scope | Per tenant and CRM connection |
| Equivalent in the source system | None |
| Not to use | "Shop" or "order" for the pipeline's deals as a count of orders: an order is a Shop figure |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Lead pipeline and Order pipeline …" (this PR, addition 0009zp) |
| Used by | `intake.other_deals_created`; Reports → Intake (Overall); Reports → Flash (Open deals), First orders, Customers → Active |
| As built today | `cma.intake_per_day_of` (`232`) counts the deals of a counted pipeline that is not a lead pipeline as other deals. No pipeline flag changed. Matches the definition |

### Lead deal in

| Field | Value |
|---|---|
| Term | Lead deal in (nl: Leaddeal in; labels "Lead deals in" / "Leaddeals in"; the Dashboard tile "Lead deals" / "Leaddeals") |
| Key | `intake.lead_deals_created`, `dashboard.intake.lead_deals_created`; API `leadDealsCreated`; SQL `lead_deals_created`; copy `intake.leadDealsCreated`, `hints.leadDealsCreated` |
| Definition | A new deal in a Lead pipeline, created by hand or automatically, counted on the business date of its creation. |
| Source | `cma.crm_record` (record type deal), its pipeline's flags through `cma.intake_per_day_of`; the creation time from the CRM |
| Counts / does not count | Counts every new deal of a counted lead pipeline, not deleted, from `intake.start_date`. Test deals count until they can be left out: deals carry no test flag (Gaps, D25). Does not count the deals of other counted pipelines (Other deal in). The column `deals_created`, every counted deal pipeline, keeps its meaning in the data and the API and no screen shows it |
| Unit and display | A count per business date and market; the Dashboard's Lead deals tile shows the period's count with "Lead pipelines · {closed} closed" |
| Time rule | The business date in the tenant's zone; the Dashboard's period is clamped at `intake.start_date` |
| Scope | Per market (the deal's own, else its contact's country, else unknown) |
| Equivalent in the source system | HubSpot's deals created in the pipeline |
| Not to use | "Deals in" or "Deals created" for it (they counted every pipeline); "created deal" |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Lead deal in, Lead deal closed and Other deal in …" (this PR, addition 0009zp) |
| Used by | `intake.lead_deals_created`, `dashboard.intake.lead_deals_created`; Reports → Intake (Call center work), Dashboard (Intake row), `GET /api/v1/reports/intake` |
| As built today | `cma.intake_per_day_of` (`232`), read by `cma.intake_per_day` and `cma_read.intake_per_day_v`; `233` proves it equals the count of `cma.lead_deals_of` per business date and market. Matches the definition but for test deals (D25) |

### Lead deal closed

| Field | Value |
|---|---|
| Term | Lead deal closed (nl: Leaddeal gesloten; labels "Lead deals closed" / "Leaddeals gesloten") |
| Key | `intake.lead_deals_closed`; API `leadDealsClosed`; SQL `lead_deals_closed`; copy `intake.leadDealsClosed`, `hints.leadDealsClosed` |
| Definition | A deal of a Lead pipeline closed on the day, won or lost, counted on the business date of its closing time. |
| Source | `cma.crm_record` (record type deal): the closing time and the stage's closed flag from the CRM |
| Counts / does not count | Counts a deal of a counted lead pipeline closed won or closed lost, whenever it was created. Does not count the closing of a deal of another pipeline |
| Unit and display | A count per business date and market; its count also sits in the Lead deal in tile's hint on the Dashboard |
| Time rule | The business date of the closing time in the tenant's zone, from `intake.start_date` |
| Scope | Per market, as Lead deal in |
| Equivalent in the source system | HubSpot's deals closed won or closed lost in the pipeline |
| Not to use | "Deals closed" for it (it counted every pipeline); "won" for a closed deal |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Lead deal in, Lead deal closed and Other deal in …" (this PR, addition 0009zp) |
| Used by | `intake.lead_deals_closed`; Reports → Intake (Call center work), Dashboard (Lead deals tile's hint), `GET /api/v1/reports/intake` |
| As built today | `cma.intake_per_day_of` (`232`); `233` proves `lead_deals_closed` is at most `deals_closed` on every row. Matches the definition |

### Other deal in

| Field | Value |
|---|---|
| Term | Other deal in (nl: Overige deal in; labels "Other deals in" / "Overige deals in") |
| Key | `intake.other_deals_created`; API `otherDealsCreated`; SQL `other_deals_created`; copy `intake.otherDealsCreated`, `hints.otherDealsCreated` |
| Definition | A new deal in a counted pipeline that is not a Lead pipeline, such as an Order pipeline, counted on the business date of its creation. It is not call center work and shows once, under Overall. |
| Source | `cma.crm_record` (record type deal), its pipeline's flags through `cma.intake_per_day_of` |
| Counts / does not count | Counts every new deal of a counted pipeline that is not a lead pipeline, not deleted, from `intake.start_date`. Lead deals in and Other deals in together equal the old `deals_created`. Does not count the orders themselves: they count under Shop |
| Unit and display | A count per business date and market, in the Overall group of Reports → Intake; no closed count |
| Time rule | The business date of the creation in the tenant's zone |
| Scope | Per market, as Lead deal in |
| Equivalent in the source system | HubSpot's deals created in the pipeline |
| Not to use | "Orders" for it; "Deals in" alone |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Lead deal in, Lead deal closed and Other deal in …" (this PR, addition 0009zp) |
| Used by | `intake.other_deals_created`; Reports → Intake (Overall), `GET /api/v1/reports/intake` |
| As built today | `cma.intake_per_day_of` (`232`); `233` proves lead plus other equals `deals_created` on every row. Matches the definition |

### Call center work (Intake group)

| Field | Value |
|---|---|
| Term | Call center work (nl: Callcenterwerk), the first group of Reports → Intake's table |
| Key | Copy `intake.groupWork`, `hints.groupWork`, `intake.volumeHint`, `hints.volume` |
| Definition | The group of Intake's columns that count the call center's work: Customer records Leads, Lead deals in, Lead deals closed, Tickets in and Tickets closed, and Telephony Calls in, Calls out and Tagged. The Volume bar counts only this group's leads, lead deals in and tickets in, against the busiest row. |
| Source | The columns' own sources: forms and CRM records (HubSpot), telephony (Aircall) |
| Counts / does not count | Does not count Other deals in or the Shop columns; they are Overall |
| Unit and display | A group label over its columns, underlined by a thin Deep Blue divider (Style 7.1); the Dashboard's Intake row shows the same work in its tiles |
| Time rule | As each column's |
| Scope | Per market |
| Equivalent in the source system | None |
| Not to use | "Call center" alone for the organisation (Contact-center organisation): the label names the work, not the organisation or a department; "core" or "main" for the group |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Call center work and Overall are the two groups of Reports → Intake" (this PR, addition 0009zp) |
| Used by | `intake.form_submissions`, `intake.lead_deals_created`, `intake.lead_deals_closed`, `intake.tickets_created`, `intake.tickets_closed`, `intake.calls_in`, `intake.calls_out`, `intake.tagged_calls`, `intake.volume_bar`; Reports → Intake |
| As built today | `web/src/app/(shell)/reports/intake/page.tsx`, copy `intake.groupWork` and `hints.groupWork`. Matches the definition |

### Overall (Intake group)

| Field | Value |
|---|---|
| Term | Overall (nl: Totaalbeeld), the second group of Reports → Intake's table and the label above the Dashboard's Shop tile |
| Key | Copy `intake.groupOverall`, `hints.groupOverall`, `hints.sourceCrmOverall`, `intakeRow.overall`, `intakeRow.overallHint` |
| Definition | The group of what is counted for the overall picture and is not call center work: Customer records Other deals in, and Shop New customers, First orders, Repeat and Renewals. |
| Source | The columns' own sources: CRM records (HubSpot), commerce (Shopify) |
| Counts / does not count | Counts each order and each other deal once. The orders themselves stay under Shop, the source of truth for orders; Other deals in is the CRM's own count of the deals of pipelines that are not lead pipelines |
| Unit and display | A quieter group: Muted labels and figures, its label underlined in Border grey, a 16 px gap column before it (Style 7.1). On the Dashboard, a Muted semibold label with a hint above the Shop tile, a 1 px Border divider and 16 px padding on its left. It is a group, not a warning |
| Time rule | As each column's |
| Scope | Per market |
| Equivalent in the source system | None |
| Not to use | "Other" or "Rest" for the group; "Total" (Intake's total row is the sum of every column) |
| Status | Decided |
| Decided | 24 November 2026 (Martin); docs/decisions.md, 24 Nov 2026, "Definitions: Call center work and Overall are the two groups of Reports → Intake" (this PR, addition 0009zp) |
| Used by | `intake.other_deals_created`, `intake.new_customers`, `intake.first_orders`, `intake.repeat_orders`, `intake.renewals`, `dashboard.intake.first_orders`; Reports → Intake, Dashboard (Intake row) |
| As built today | `web/src/app/(shell)/reports/intake/page.tsx`, `web/src/components/IntakeRow.tsx`; copy keys as above. Matches the definition |

### Switch

| Field | Value |
|---|---|
| Term | Switch (nl: Wisselen), the agent's own change of assignment on My day |
| Key | `myDay.switch`, `myDay.switchTo`, `myDay.groupWork`, `myDay.groupPause`, `myDay.groupOther`, `myDay.youSwitched`, `myDay.switched`, `myDay.switchFailed`; API `POST /api/v1/me/status` with `assignment` and `hoursMarket`; SQL `cma.set_status(…, p_assignment_code)` |
| Definition | The Switch button on My day (160 px, beside End workday, which is hidden while the panel is open) opens a panel of Work, Pause and Other rows. A work row has an Hours market select with the Default market preselected; one blue confirm button reads "Switch to GO · SE" or "Switch to SB Short break". It books a status event with the assignment and the market chosen. |
| Source | The CMA: `cma.time_event` (source `user`), written through `cma.set_status` |
| Counts / does not count | Counts as a deviation from the plan when it differs from the block in force (Off plan); changes no worked time by itself, only the status, the assignment and the market the time counts under |
| Unit and display | A button and a panel on My day; the confirm button's label names the choice |
| Time rule | The moment of the click |
| Scope | Per person, own day, tenants that use Assignment types |
| Equivalent in the source system | None |
| Not to use | "Change status" or "Market" for it: My day has no separate market control any more (E6) |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E6); docs/decisions.md, 26 Nov 2026, "E6. My day has a Switch and an End workday button ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day; `POST /api/v1/me/status` |
| As built today | `254` (`cma.set_status`), `web/src/components/MyDayPanel.tsx`, `web/src/lib/copy.ts` (`myDay`). Matches the definition |

### Scheduled

| Field | Value |
|---|---|
| Term | Scheduled (nl: Gepland), the lane of My day and My hours that shows the published plan |
| Key | `myDay.scheduled`; SQL `cma.roster_plan_of`; API `plan` in `GET /api/v1/me/day/plan` |
| Definition | The person's published blocks of a date, in the person's zone, with their assignment, Hours market and the kind (work, pause or absence). It is the plan as published, never the draft. |
| Source | The CMA: `cma.roster_plan_of(user, date)`, which reads the published roster (`cma.roster_published_assignment`) |
| Counts / does not count | Counts the published blocks; an absence block is drawn but is neither planned nor worked; a draft change is not shown |
| Unit and display | A lane of coloured bars above the Actual lane |
| Time rule | The person's zone and business date |
| Scope | Per person and date |
| Equivalent in the source system | None |
| Not to use | "Planned" for the lane: Planned (roster) is the hours figure (the Dutch label is the same word, Gepland, as a lane and as a figure) |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E3, E4); docs/decisions.md, 26 Nov 2026, "E3. A notice line ..." and "E4. One button ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day, My hours |
| As built today | `254` (`cma.roster_plan_of`, `cma.my_day`, `cma.my_hours`). Brief C reuses `roster_plan_of` for Live and Team hours. Matches the definition |

### Actual

| Field | Value |
|---|---|
| Term | Actual (nl: Werkelijk), the lane that shows the time kept |
| Key | `myDay.actual`, `myHours.*`; SQL `cma.workday_actual_of`; API `actual` in `GET /api/v1/me/day/plan` and `GET /api/v1/me/hours/week` |
| Definition | The stretches of the person's workday with their status, assignment, Hours market, source and whether they deviate from the published block in force at their start. It is the time as kept, corrections included. |
| Source | The CMA: `cma.time_event` read through `cma.workday_actual_of(workday)` |
| Counts / does not count | Counts stretches of working statuses as worked; pauses are shown and not worked; the time between sessions is shown as a gap |
| Unit and display | A lane of coloured bars under the Scheduled lane; per day on My hours |
| Time rule | The person's zone and business date |
| Scope | Per person and workday |
| Equivalent in the source system | None |
| Not to use | "Planned" or "Real" for it; "Worked" for the lane (Worked is the figure) |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E3, E7); docs/decisions.md, 26 Nov 2026, "E3. A notice line ..." and "E7. Off plan, My day shows ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day, My hours |
| As built today | `254` (`cma.workday_actual_of`). Brief C reuses it for Live and Team hours. Matches the definition |

### Off plan

| Field | Value |
|---|---|
| Term | Off plan (nl: Af van het plan), the state of an agent whose own Switch differs from the block in force |
| Key | `myDay.plannedNow`, `myDay.plannedNowNext`; API `offPlan` in `GET /api/v1/me/day/plan` |
| Definition | After the agent's own Switch to something other than the published block, My day says "Planned now: GO · SE General Ops since 11:15. At 12:15 your roster switches you to GO · DE." and offers Back to plan. The next roster boundary always takes over again (E7). |
| Source | The CMA: `cma.my_day`, comparing the open stretch with `cma.roster_plan_of` |
| Counts / does not count | Counts only an own switch that differs from the block in force; the roster's own switches are on plan |
| Unit and display | The line and the Back to plan button on My day |
| Time rule | Evaluated at read time |
| Scope | Per person, own day |
| Equivalent in the source system | None |
| Not to use | "Deviation" or "Override" in the UI |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E7); docs/decisions.md, 26 Nov 2026, "E7. Off plan, My day shows ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day; brief C's Live and Team hours reuse the rule |
| As built today | `254` (`cma.my_day`). Matches the definition |

### Back to plan

| Field | Value |
|---|---|
| Term | Back to plan (nl: Terug naar plan), the button that books the block in force |
| Key | `myDay.backToPlan`; SQL `cma.set_status` with the block's assignment and market |
| Definition | A button shown Off plan: it switches the agent to the assignment and Hours market of the block in force now. The next roster boundary takes over again either way. |
| Source | The CMA: a status event with source `user` |
| Counts / does not count | Counts as the agent's own switch; it ends the deviation |
| Unit and display | A button on the Off plan line |
| Time rule | The moment of the click |
| Scope | Per person, own day |
| Equivalent in the source system | None |
| Not to use | "Reset" or "Undo" |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E7); docs/decisions.md, 26 Nov 2026, "E7. Off plan, My day shows ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day |
| As built today | `web/src/components/MyDayPanel.tsx`. Matches the definition |

### Roster switch

| Field | Value |
|---|---|
| Term | Roster switch (nl: Roster-wissel), the change of an agent's assignment that the roster job writes at a block boundary |
| Key | `myDay.rosterSwitched`; `source` `roster` on `cma.time_event`; setting `roster.switch_notice_minutes`; SQL `cma.roster_switch_due`, `cma.roster_switch_all`; the job `cma-roster-switch` |
| Definition | Once a minute the job switches every agent with an open session to the next block at each boundary of today's published roster, and writes nothing when the next block equals the current state (E2). An absence block that starts while the session is open ends the workday (E9); after the shift there is no switch (E8). The notice "Your roster switched you to SB Short break at 11:00." shows for `roster.switch_notice_minutes` (default 5, Pulse4all 5) and goes at the agent's own Switch or the next roster switch. |
| Source | The CMA: `cma.time_event` rows with source `roster`, written by `cma.roster_switch_due` as the tenant's Scheduler user (permission `workday.roster_switch`) |
| Counts / does not count | Counts as booked time like any status event; the job writes no `sync_run` row |
| Unit and display | The notice text and its minutes; no figure |
| Time rule | Minute grain, the block's boundary in the person's zone |
| Scope | Per tenant; every person with an open session |
| Equivalent in the source system | None |
| Not to use | "Automatic" or "Auto switch" for it |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E2, E3, E8, E9); docs/decisions.md, 26 Nov 2026, "E2. A roster job switches agents ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day, the job `cma-roster-switch` |
| As built today | `254`, `web/jobs/roster-switch.mjs`, `docs/scheduler/deploy-roster-switch.sh`. There is no push service yet: My day polls every 30 s, refreshes when the tab becomes visible and re-reads at the next boundary plus 65 s. Matches the definition apart from the push delivery |

### Absence block

| Field | Value |
|---|---|
| Term | Absence block (nl: Afwezigheidsblok), a block of the plan that is an absence, not an assignment |
| Key | SQL `cma.roster_assignment.absence_type_id` (`cma_read.roster_assignment`, `cma_read.roster_published_assignment`, last); API a block `{"absence": "<key>"}`, `absence_key` and `absence_name` in `cma.roster_assignments`; copy `assignmentsDay.absenceGroup`, `assignmentsDay.absenceNoMarket` |
| Definition | A block inside a shift of an Absence type of the tenant, planned through the Absence group of the planner's Assignment dropdown. A block is either an Assignment or an absence, never both (check `roster_assignment_one_kind`), and an absence has no Hours market (`roster_assignment_absence_no_market`). An absence block that starts while the session is open ends the workday with source `roster`. |
| Source | The CMA: `cma.roster_assignment`, written by the planner (`cma.roster_put_assignments`) |
| Counts / does not count | Counts neither as planned nor as worked; the overlap rule covers it like any block |
| Unit and display | A Background Blue bar with the absence's name in Deep Blue; "No market: an absence" (nl "Geen markt: een afwezigheid") |
| Time rule | As an Assignment's |
| Scope | Per tenant, person and date |
| Equivalent in the source system | None |
| Not to use | "Leave" for it (an absence type's name is the tenant's); "Assignment" for an absence |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E9); docs/decisions.md, 26 Nov 2026, "E9. Absence blocks ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. Time → Roster, My day, My hours |
| As built today | `254`. Matches the definition |

### Absence type

| Field | Value |
|---|---|
| Term | Absence type (nl: Afwezigheidstype), the tenant's kind of absence |
| Key | SQL `cma.absence_type`, `cma.absence_types()`, `carries_over`; `cma_read.absence_type`; API `absenceKey` on a roster cell and `{"absence": "<key>"}` on a block; copy `configAbsences.*` |
| Definition | Tenant configuration: a key, a name, paid or not, and whether it carries over (Carries over). A type is used for a whole-day absence in a shift's cell and, since E9, for an Absence block of part of a day. Names say nothing medical beyond the word. |
| Source | The CMA: `cma.absence_type`, set in Configuration → Absences; Pulse4all's types are seed data in `db/02` |
| Counts / does not count | A retired type is not offered and keeps its history |
| Unit and display | A name in the planner's cell and in the Absence group of the Assignment dropdown |
| Time rule | None |
| Scope | Per tenant |
| Equivalent in the source system | None |
| Not to use | "Leave type" as a general word |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E9, E12); docs/decisions.md, 26 Nov 2026, "E12. Two more absence types ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. Configuration → Absences, Time → Roster |
| As built today | `23` gives every tenant Day off, Leave, Sick, Public holiday and Other; Pulse4all's `02` adds Paternity leave and Holiday and, since 0010a, Appointment and Personal. Matches the definition |

### Appointment

| Field | Value |
|---|---|
| Term | Appointment (nl: Afspraak), an absence type for part of a day |
| Key | `absence_type` key `appointment` |
| Definition | An Absence type of Pulse4all for a part of a day (a visit to a doctor or any other appointment; the name says nothing beyond the word). carries_over false, is_paid false. |
| Source | The CMA: `cma.absence_type`, seed data in `db/02` (confirmed by Arno, 26 Nov 2026) |
| Counts / does not count | As an Absence block: neither planned nor worked |
| Unit and display | The name in the planner's Absence group |
| Time rule | None |
| Scope | Per tenant (Pulse4all Subscriptions) |
| Equivalent in the source system | None |
| Not to use | "Medical" or "Doctor" |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E12); docs/decisions.md, 26 Nov 2026, "E12. Two more absence types ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. Time → Roster |
| As built today | `02`. Matches the definition |

### Personal

| Field | Value |
|---|---|
| Term | Personal (nl: Persoonlijk), an absence type for part of a day |
| Key | `absence_type` key `personal` |
| Definition | An Absence type of Pulse4all for a part of a day for a personal reason; the name says nothing beyond the word. carries_over false, is_paid false. |
| Source | The CMA: `cma.absence_type`, seed data in `db/02` (confirmed by Arno, 26 Nov 2026) |
| Counts / does not count | As an Absence block: neither planned nor worked |
| Unit and display | The name in the planner's Absence group |
| Time rule | None |
| Scope | Per tenant (Pulse4all Subscriptions) |
| Equivalent in the source system | None |
| Not to use | Any word that names a reason |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E12); docs/decisions.md, 26 Nov 2026, "E12. Two more absence types ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. Time → Roster |
| As built today | `02`. Matches the definition |

### Each person's default

| Field | Value |
|---|---|
| Term | Each person's default (nl: Ieders standaardmarkt), the default of the planner's Hours market select |
| Key | `assignmentsDay.eachDefault`, `assignmentsDay.personDefault` ("Default market ({market})") |
| Definition | The choice that leaves a work block's market to the person's Default market. The block stores that market when written (E10); the bar dialog shows the person's market. |
| Source | The CMA: `cma.app_user.default_hours_market_code`, read when the block is written |
| Counts / does not count | Applies to a work block; a pause or an absence has no market and the select is disabled |
| Unit and display | The first option of the Hours market dropdown in the Day view |
| Time rule | The Default market as it stands when the block is written |
| Scope | Per block written |
| Equivalent in the source system | None |
| Not to use | Own market (retired) |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E10); docs/decisions.md, 26 Nov 2026, "E10. Every work block names its market ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. Time → Roster |
| As built today | `web/src/components/RosterPlanner.tsx`, `254` (`cma.roster_put_assignments`). Matches the definition |

### Other (a Switch group)

| Field | Value |
|---|---|
| Term | Other (nl: Overig), the Switch panel's group of statuses with no assignment |
| Key | `myDay.groupOther`; `assignment_type_id` null on `cma.time_event` |
| Definition | Training, Meeting and Coaching: working statuses that no Assignment type books. A Switch to one books the status only: no assignment and no Hours market (E1). The panel's other groups are Work and Pause. |
| Source | The CMA: `cma.work_status` not booked by an Assignment type of the tenant |
| Counts / does not count | Counts as the status counts (worked or not as its flags say) |
| Unit and display | A group of rows in the Switch panel |
| Time rule | The moment of the click |
| Scope | Per tenant (the statuses follow the tenant's types) |
| Equivalent in the source system | None |
| Not to use | "Other" for a market or a work area |
| Status | Decided |
| Decided | 26 November 2026 (Martin, E1, E6); docs/decisions.md, 26 Nov 2026, "E1. Time events carry the assignment type ..." and "Definitions: Switch, Scheduled, Actual, Off plan, Back to plan, Roster switch, Absence block, Absence type, Appointment, Personal, \"Each person's default\" and Other (a Switch group) are new terms ..." (this PR, addition 0010a) |
| Used by | No catalog key. My day |
| As built today | `254` (`cma.time_event_assignment_ok`). Matches the definition |

## Retired words

Status: Retired. A retired word is never introduced again; where it still appears, Gaps against the definitions lists the place.

| Retired | Use instead | Note | Where it appears today |
|---|---|---|---|
| Own market (nl Eigen markt; 0009zx) | Each person's default (the planner's select), Default market | E10: a work block always names its Hours market | Nowhere in the web copy since addition 0010a |
| connected (≥ 10 s talk, 0008j) | Connected (Aircall) | The 10 s threshold goes | Nowhere since addition 0008zc; `telephony.connected_min_seconds` stays as an optional talk condition, 0 by default and for Pulse4all |
| reached (0008z) | Conversation | Dutch "bereikt" goes with it. The tag meaning "not reached" (the agents' Aircall tag "Not Reached") is a defined meaning of Tag and stays. The courtesy state is Unreachable (nl "Onbereikbaar"; Martin, 6 Nov 2026, addition 0009c), so "Not reached" names only the tag meaning; "reached" alone stays retired | Nowhere as a call term since addition 0008zc; Sales → Funnel's "Reached won" is another word with its own row (W20, D16, C17) |
| spoken to lead | Conversation | | Not found in the repository (searched on 24 October 2026); the nearest wording is the catalog's "spoke with (or called)" in `follow_up.leads.last_call_days` and `callbacks.week.kept` |
| answered (for outbound calls) | Connected | "Answered" stays for inbound calls only | The data-quality skip value `outbound_unanswered_untagged` of a telephony connection's `dq_unlinked_skip` setting (`72`, `100`; `web/src/lib/follow-up.ts`), a stored value (Gaps, D30); nowhere else since addition 0008zc (one deal's attempts say Connected, API `connected`) |
| CRM call / HubSpot call as a call fact | Attempt / Call (telephony) | R1 | `attempts.source` `crm` (`94`); `cma.lead_calls_of` (`40`) and `cma.speed_to_lead_of` (`234`: its measure ends at the first Attempt, so a CRM call without a telephony call no longer ends it under `telephony`; `last_call_at` is the latest call of any direction, the open leads' last call); callbacks kept (`88`); copy `attempts.noteCrm`; catalog `follow_up.leads*`, `callbacks.*`. Since addition 0008zc Conversation, Connected and first orders' evidence come from the linked telephony call only |
| call outcome (HubSpot) | Tag (Aircall) | R1 | Ingest `hs_call_disposition` (`CALL_PROPERTIES`, `outcomeRef`) and the outcome catalog (`/calling/v1/dispositions`); `cma.connection_call_outcome.is_connected` and `cma.set_call_outcome` (`32`, stored and read by no figure since addition 0008zc); Configuration → Sources, Call outcomes (the list; its connected switch went in 0008zc); copy `attempts.colCallOutcome`, `attempts.withoutOutcome`; catalog `attempts.without_outcome_share`, `attempts.deal.outcome_label` |

## Domains still to define

Status: Pending for every term below; none is defined yet. Each is added term by term, with a docs/decisions.md row starting "Definitions:".

### Leads and deals
Lead, deal, closed won, closed lost, lost reason, test deal, lead source. Open deal is defined under Flash terms (addition 0008zn). Lead pipeline, Order pipeline, Lead deal in (the former created deal), Lead deal closed and Other deal in are defined under Intake terms (addition 0009zp).

### Customers and orders
Customers (nl: Klanten) is a rail group label, defined under Rail terms, not this term. Order kind (First, Renewal, Repeat, Unknown) and Renewal (order) are defined under Flash terms (addition 0008zw, #236); the store's First is not the attributed first order below. Contact, customer, new customer, first order, cancellation, minimum term (Juo holds none: its `min_cycles` and `max_cycles` are empty in every store, so the CMA builds nothing for it; where it lives is still for Kira and Arno, docs/open-decisions.md). Direct order and Indirect order are defined under Active customer terms (addition 0009l). B2B and B2C are defined under Customer segment (addition 0008zt): Pulse4all's codes of `crm.customer_segments`. Subscription, Subscription status, Payment state and Failed renewal are defined under Subscription terms (addition 0008zl); cancellation stays here, apart from Payment state's Canceled and from Churn (subscription). Active customer and Churn (subscription) are defined under Flash terms (addition 0008zn); customer alone stays here. Customers → Active's terms (Customer start, Customer age, Monthly recurring amount, Inflow, Outflow and Net change, Customer cohort, Acquisition channel, Customer lifetime, Retention (customer), Customer lifetime value (realised) and the placeholders) are defined under Active customer terms (addition 0009l); there "customer" in a label means an Active customer, and new customer stays here.

### Tickets and tasks
Ticket, complaint, vulnerable case, owner, without owner, overdue, response time. Open ticket, Open task (with its overdue) and Ticket queue are defined under Flash terms (addition 0008zn).

### Email
Email sent, mailbox, inbox, first reply.

### Time and people
Hours worked, status, working status, business minutes, market. Workday, Session and Clocked in are defined under Time terms (addition 0008zp); On the roster too (addition 0009y), Paid and Paid today (addition 0009z; paid time, not Payment state's Paid), and Office hours (addition 0009zv).

### Periods
Yesterday, Today, This week (ISO, Monday), This month, Custom range, previous period, like for like. All (nl: Alles) is a period of Reviews alone (addition 0008zw, Martin): from the tenant's first counted review to today, grouped by month, with no previous period (the history-start case) and exempt from the 92-day cap every other report keeps; its end is the tenant's today at the latest, or the day after it for a reader whose zone is ahead.

### Other
Forms, data quality. Maintenance is defined under Asset terms (addition 0008zi).

## Gaps against the definitions

Where the code or the catalog says something else than this file: every retired word and every Decided term whose As built today differs from its definition, in `web/`, `db/`, `ingest/` and `docs/metrics/catalog.json` on `main` of 24 October 2026. Step 1 of the definitions brief (addition 0008zc: tag meanings, Connected and Conversation, with Untagged and the talk-time average) closed the rows it fixed, and they are gone from the tables below; the rest come with the later steps. The plain English verb "reached" in code comments (a database or a cursor reached) is no term and is left out. Script numbers name the file in `db/` that holds the function's current definition.

### web/

| # | File | Key or label | Says | Should say |
|---|---|---|---|---|
| W7 | `web/src/lib/copy.ts` | `inbound.intro` | Each call's day and hour in the time zone of its line's market | In the tenant's time zone (Day) |
| W8 | `web/src/lib/copy.ts` | `inbound.unansweredPct`, `live.inboundUnanswered`, `live.hoursTitle` and the chart's Unanswered series, `hints.unansweredPct` ("Unanswered", "Niet aangenomen") | Unanswered, while the Live board's list says Missed | Missed (proposed: one word for Missed inbound call) |
| W9 | `web/src/lib/copy.ts` | `inbound.offered`, `hints.offered` ("Offered", "Aangeboden") | Offered for the inbound calls | Inbound calls (proposed; Aircall's label to confirm against Aircall Analytics) |
| W12 | `web/src/lib/copy.ts` | `attempts.colCallOutcome` "Call outcome", `attempts.noOutcome`, `attempts.withoutOutcome`, `attempts.qualityIntro`, `hints.atWithoutOutcome` | The HubSpot call outcome, set by agents on every call | No HubSpot call outcome (R1); a description of the call is its Tag |
| W13 | `web/src/lib/copy.ts` | `attempts.noteCrm` | Attempts are outbound calls logged in the customer records | Attempts come from the telephony system only (R1) |
| W17 | `web/src/lib/copy.ts` | `speedToLead.intro` "first outbound call"; Dutch `speedToLead.intro`, `speedToLead.minutesNote` "belpoging"; Dutch `attempts.speed`, `attempts.colMedianSpeed`, `attempts.speedTitle`, `attempts.speedCol`, `hints.atOutcomes` "speed to lead" | The first outbound (CRM) call; two Dutch labels for one term | The first attempt; one Dutch label, "Snelheid tot lead", and one Dutch word for attempt, "poging" |
| W18 | `web/src/lib/copy.ts` | `email.conversation`, `email.opened` "Conversations opened" ("Gesprekken geopend"), `email.waitingIntro`, `emailPerAgent.intro`, hints `emailOpened`, `emailOpenedCol`, `emailClosedCol`, `emailWait*`, `emailAgentReplies`, `emailAgentClosed` | Conversation for an inbox thread | Another word for the email thread: Conversation is a call term (to settle when Email is defined) |
| W19 | `web/src/lib/copy.ts`; `web/src/app/api/v1/reports/first-orders/route.ts`, `callbacks-kept/route.ts`; `web/src/app/(shell)/reports/orders-per-person/page.tsx` | `reports.noTelephony` "No telephony connected", `noShop`, `noEmail`, `noOrders`, `noTelephonyHint`, `noShopHint`, `noFormsHint`; the API field `connected` of First orders, Callbacks kept and Orders per person | Connected for a source that is set up | Another word, to choose in the definitions brief (for example "set up"): Connected is a call term. Customers → Reviews already says "set up" (`isSetUp`, `is_set_up`; Review terms) |
| W20 | `web/src/lib/copy.ts`; `web/src/lib/csv.ts` | `funnel.colReachedWon`, `funnelFile.reachedWon`, `hints.fnColReachedWon` ("Reached won", "Gewonnen bereikt"); API `reachedWon` | Reached for a deal won now | A word that is not retired (for example "Won now") |
| W21 | `web/src/lib/data/types.ts` | API fields `unanswered`, `unansweredByReason` (Inbound) | 0008i's words (the Calls, Calls per agent and Attempts per deal fields took the terms' keys in addition 0008zc) | The term's camelCase key (`missedInbound`) |
| W25 | `web/src/components/configuration/SourceConfig.tsx` (Configuration → Sources, Lines); the Data quality page | The number of counted lines | Not shown: Lines lists each line with its Counted switch, and a line Aircall adds arrives counted | Data quality or Configuration → Sources shows the number of counted lines, so the list can be compared with the 46-number filter in Aircall Analytics (Call, Scope) after a line is added in Aircall |

### db/

| # | File | Key or label | Says | Should say |
|---|---|---|---|---|
| D4 | `db/152_calls_of_restore.sql` (`cma.calls_of` since addition 0009b, with `100`'s rule); `db/100_definitions_calls.sql` (`cma.calls_per_person_of`); `db/76_audit_hardening.sql` (`cma.inbound_calls_of`); `db/64_calls_history_start.sql` | `business_date`, week, hour and time of day | In the line's market zone, else the tenant's | In the tenant's zone (Day). Acceptance after step 2: Friday 23 October 2026 gives 199 calls, 20 inbound, 179 outbound and untagged 12.1 %, as Aircall's 46-number filter; the missed inbound call on UK Sales at 00:05 Amsterdam time on 24 October (23:05 London time), dated 23 October today, moves to 24 October (`docs/definitions-2026-10/records/step1-dev-prod-2026-10-25.md`) |
| D5 | `db/62_calls_overview.sql` (`cma.calls_per_person_of`); `db/94_attempts_for_sales.sql` (`cma.attempts_of_deal`) | The person behind `user_ref` | Aircall's `call.user` | The last participant |
| D9 | `db/100_definitions_calls.sql` (`cma.deal_calls_of`, which `cma.lead_calls_of` reads) | `effective_at`, `direction` | The CRM call's time and direction when unlinked (`is_connected` comes from the linked telephony call since addition 0008zc) | The call's time and direction from Aircall (R1) |
| D12 | `db/94_attempts_for_sales.sql` | `attempts.source` value `crm` | Every outbound CRM call is an attempt | Attempts from the telephony system only (R1) |
| D13 | `db/32_intake_core.sql` | `cma.connection_call_outcome.is_connected`, `cma.set_call_outcome` | Which HubSpot call outcomes count as connected (a conversation) | Retired (R1) |
| D14 | `db/88_callbacks_kept.sql` (`cma.callbacks_kept_of`) | The call that keeps a callback | Its start: the linked Aircall call's, else the CRM call's time | The Aircall call, tied through the call link (R1) |
| D15 | `db/88_callbacks_kept.sql` (`cma.callbacks_kept_connected`) | `connected` | Whether the tenant counts a callback type | Another word: Connected is a call term |
| D16 | `db/98_funnel.sql` | `reached_won` | Of the deals that entered, those won now | A word that is not retired |
| D17 | `db/60_inbound_service.sql` (`cma.inbound_service_of`, `cma.inbound_today_of`) | `unanswered`, `unanswered_by_reason` | Unanswered | Missed (proposed, as W8) |
| D22 | `db/74_forms_reporting.sql` (`cma.data_quality_of`) | A check: tag inconsistent with talk time | No such check | Proposed: a call with a tag meaning "not reached" and 90 seconds or more of talk, or with another tag and under 10 seconds; on 1 to 23 October 2026 about 20 and about 50 calls |
| D24 | `db/30_ingest_crm_records.sql` (`cma.crm_record`); `db/32_intake_core.sql` (settings) | A deal's creation source and `speed_to_lead.creation_sources` | Deals carry no creation source, and the setting does not exist | A neutral creation source per deal (form, automation, user, import, unknown), mapped per CRM connection; `speed_to_lead.creation_sources` (Pulse4all: form, automation) |
| D25 | `db/76_audit_hardening.sql` (`cma.lead_deals_of`) | Test deals | Deals carry no test flag; every deal of a lead pipeline counts | Test deals excluded from speed to lead |
| D30 | `db/72_follow_up.sql`, `db/100_definitions_calls.sql` (`cma.data_quality_of`); `web/src/lib/follow-up.ts` (`DQ_UNLINKED_SKIP_DEFAULT`) | The skip value `outbound_unanswered_untagged` of the connection setting `dq_unlinked_skip` | "unanswered" for an outbound call (the rule itself is the term's since addition 0008zc: no answer and no tag) | A value named by Not connected (for example `outbound_not_connected_untagged`), the stored settings moved with it |
| D31 | `db/100_definitions_calls.sql` (`cma.calls_of` with `cma.call_not_reached_of`, read by `cma.calls_overview` and `cma.calls_per_person`) | The speed of Reports → Calls and Calls per agent | About 565 ms for 1 to 25 October 2026 in prod as `cma_app` (`calls_overview` 565.6 ms, `calls_per_person` 564.7 ms), twice 0008zb's: Conversation reads each call's tags; a quarter's range would pass 1000 ms (`docs/definitions-2026-10/records/step1-dev-prod-2026-10-25.md`) | Under 1000 ms for a quarter's range; fixed with the step 2 work: an index on the current tags by call, or the tag rule computed once per call |
| D32 | `db/74_forms_reporting.sql` (`cma.data_quality_of`) | The calls tagged incorrect data | Not counted apart: a call with a current tag meaning "incorrect data" is only kept out of Conversation (`102`) | Definitions step 2 (data quality checks): the calls with a current tag meaning "incorrect data" reported apart, a data-quality figure (to define with step 2) |
| D33 | `db/118_subscriptions.sql` (the `sync_run.job` check, first made in `db/32_intake_core.sql`) | The job value `subscriptions_check` (stream `webhooks`) | "Subscriptions" for the webhook subscriptions of a shop (Shopify's nightly webhook check) | Another word, for example `webhooks_check`, the stored runs moved with it: Subscription is a subscription of a store's subscription app (Subscription terms). System health's label already says "Shop webhooks check" since addition 0008zl |
| D34 | `db/166_live_outbound_direct.sql` (`cma.outbound_today_of`, read by `cma.outbound_now()` for the Live board's Outbound today) | `business_date` and today's window | In the line's market zone, else the tenant's, as `cma.calls_of` dates a call, to equal Reports → Calls; its own read of `cma.telephony_call`, not through `cma.calls_of` | In the tenant's zone (Day); changed together with D4 (two reads hold the rule; `167` fails when only one moves, for all seven figures, and `165` for the five the report defines) |
| D35 | `db/202_subscription_lines.sql` (`cma.ingest_upsert_subscriptions`, the message of `CMA04` for a payment instrument type) | The message names seven codes | The eight codes of Payment instrument (since `204`, which widens `cma.payment_instrument_type_ok` and does not re-create the function); closes when the function is next re-created |

### ingest/

| # | File | Key or label | Says | Should say |
|---|---|---|---|---|
| I1 | `ingest/src/adapters/hubspot/map.mjs` | `CALL_PROPERTIES` (`hs_call_disposition`, `hs_call_status`, `hs_call_duration`); `callFromObject`'s `outcomeRef`, `status`, `durationSeconds` | The logged call's outcome, status and duration are read and stored | R1: from the logged call only its associations (and, while `hash_time` pairs calls, its hash, time and direction for the pairing) |
| I2 | `ingest/src/adapters/hubspot/read.mjs`; `ingest/src/core/store.mjs` | The outcome catalog (`GET /calling/v1/dispositions` into `cma.ingest_upsert_call_outcomes`) | HubSpot's call outcomes are read hourly with the catalogs | Retired (R1) |
| I3 | `ingest/src/adapters/aircall/map.mjs` | `userRef: call.user.id` | The call's user | The last participant (the field to confirm) |
| I4 | `ingest/src/adapters/aircall/map.mjs` | `numberRef: call.number.id` | The call's number | The last number of a routed call (to verify) |
| I5 | `ingest/src/adapters/aircall/map.mjs` | `callFromObject` | Every inbound or outbound call is stored, internal ones included | Internal calls left out (how Aircall marks one, to verify) |
| I6 | `ingest/src/adapters/hubspot/map.mjs` | A deal's record-source fields | Not read: a deal brings its pipeline, stage, owner and times (and configured fields) only | The creation source mapped per CRM connection from the record-source fields (HubSpot: `hs_object_source` and `hs_created_by_user_id`, to verify) |
| I7 | `ingest/src/adapters/shopify/reconcile.mjs` and `index.mjs` (`checkSubscriptions`); `ingest/src/adapters/shopify/map.mjs` (`SUBSCRIPTION_TOPICS`); `ingest/src/jobs/reconcile.mjs` | `checkSubscriptions`, `SUBSCRIPTION_TOPICS`, the job value `subscriptions_check` it writes and the run errors `subscriptions_recreated`, `subscriptions_missing`, `subscriptions_recreate_failed` | "Subscriptions" for Shopify's `webhookSubscriptions`, the shop's webhook subscriptions | Another word (for example webhooks): Subscription is a subscription of a store's subscription app; moves with D33 |

### docs/metrics/catalog.json

| # | Entries | Says | Should say |
|---|---|---|---|
| C6 | `calls.avg_talk` (notes, definition) | Shorter than Aircall's own duration on purpose | Aircall's talk time (R2); Connected is Aircall's since addition 0008zc |
| C7 | The `time` field of `calls.*`, `calls_per_agent.*`, `inbound.*`, `live.outbound.*` | Each call's date in its line's market zone, else the tenant's | The tenant's zone (Day) |
| C10 | `attempts.without_outcome_share`, `attempts.deal.outcome_label` | The HubSpot call outcome | Retired (R1) |
| C11 | Every `attempts.*` and `attempts_per_agent.*` formula | `attempts.source` `crm` takes every outbound CRM call | Attempts from the telephony system only |
| C12 | `follow_up.leads_open_not_called`, `follow_up.leads.last_call_days`, and through the follow-up snapshot `live.follow_up_now.leads_open_not_called` | The first (or last) outbound CRM call, linked or not | The first attempt; calls from Aircall (R1) |
| C15 | `callbacks.week.kept`, `callbacks.week.not_kept`, `callbacks.week.pending`, `callbacks.week.kept_share`, `callbacks.per_person.kept`, `callbacks.per_person.not_kept`, `callbacks.per_person.pending`, `callbacks.per_person.kept_share`, `dashboard.intake.callbacks_kept`, `follow_up.leads.last_call_days` | "spoke with (or called)"; the CRM call's time when unlinked | A Call (telephony) through the call link; "spoke with" only for a Conversation |
| C16 | `inbound.unanswered_share`, `live.inbound.unanswered_share`, `live.inbound.unanswered_count` | Unanswered | Missed (proposed) |
| C17 | `funnel.stage.reached_won`, `export.funnel_stages_csv.reached_won` | Reached won | A word that is not retired |
| C20 | `speed_to_lead.deals`, `speed_to_lead.within_target_pct`, `speed_to_lead.before_next_noon_pct`, `speed_to_lead.open_not_called`, `dashboard.intake.speed_to_lead` | Every lead deal, those created by hand and test deals included (D24, D25) | The deals by creation source, test deals out; created by hand apart |

**Catalog entries that change meaning** once the later steps follow the definitions:

- Speed to lead: `speed_to_lead.*`, `api.speed_to_lead.*`, `dashboard.intake.speed_to_lead` and the speed-to-lead entries of `attempts.*`, `attempts_per_agent.*` and `follow_up.*` (the deals by creation source and created by hand apart, D24 and D25; the rest is built since addition 0009zq).
- Attempts from the telephony system only: every `attempts.*` and `attempts_per_agent.*` entry while `attempts.source` `crm` exists (C11).
- The call outcome read no more (step 4): `attempts.without_outcome_share`, `attempts.deal.outcome_label` (C10).

**Count per area:** `web/` 11, `db/` 19, `ingest/` 7, `docs/metrics/catalog.json` 9; 46 in all.
