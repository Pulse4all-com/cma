/**
 * The metric catalog's pure logic (Configuration → Metrics): the registry of metric keys per page,
 * the page's gate, the anchor links the tile hints use, and the filter rule of the catalog page.
 * The catalog itself lives in docs/metrics/catalog.json; web/scripts/metrics-doc.mjs copies it into
 * src/lib/metrics-catalog.json for the build (the Docker build's context is web/) and generates
 * docs/metrics/METRICS.md from it; web/verify/metrics.mjs keeps the three in step.
 * No runtime imports, so the verifier runs this module with Node's type stripping.
 */

/** One entry of the catalog, as docs/metrics/schema.json defines it */
export interface MetricEntry {
  key: string;
  surface: "welcome" | "live" | "dashboard" | "report" | "configuration" | "agent" | "export" | "api";
  page: string;
  tile: string | null;
  title: { en: string; nl: string | null };
  definition: string;
  formula: string;
  unit: string;
  grain: readonly string[];
  sources: readonly {
    table: string;
    columns: readonly string[];
    owner: string;
    fed_by: string;
    cadence: string;
  }[];
  filters: readonly string[];
  time: string;
  comparison: string | null;
  /** pulse4all (the seed value) lives in docs/metrics/catalog.json only: the web copy strips it, so one tenant's configuration never ships to another's browser */
  settings: readonly { key: string; default: string; pulse4all?: string }[];
  permissions: { anyOf: readonly string[]; perPerson: "email" | "orders" | "attempts" | "deals" | null };
  refresh: string;
  computed_in: {
    sql: readonly { object: string; migration: string }[];
    ts: readonly { file: string; export: string }[];
  };
  verify_sql: string | null;
  fixture_check: string;
  prerequisites: readonly { item: string; check: string | null }[];
  docs: readonly string[];
  status: readonly ("verified" | "discrepancy" | "ambiguous" | "prerequisite_missing" | "cadence_unconfirmed")[];
  notes: string;
}

export interface MetricCatalog {
  _about: string;
  entries: readonly MetricEntry[];
}

/** The permission that shows the page, the rail item and the tile hints' link */
export const METRICS_PERMISSION = "tenant.configure";

/**
 * The catalog page's answer for a set of permissions, as the configuration gate decides it
 * (ConfigurationPage, web/src/app/configuration/gate.tsx): 200 means the catalog renders; 403 means
 * the person gets the gate's no-permission card with nothing read, and the rail hides the item
 * (nav.ts), exactly as on every other configuration page. The number names the decision, not the
 * response's own status line.
 */
export function metricsPageStatus(permissions: readonly string[]): 200 | 403 {
  return permissions.includes(METRICS_PERMISSION) ? 200 : 403;
}

/** The anchor of an entry on the catalog page: /configuration/metrics#calls.outbound_connected_rate */
export function metricsHref(key: string): string {
  return `/configuration/metrics#${key}`;
}

/**
 * "How this is computed" on a tile's hint: the link for a person who may open the catalog page,
 * nothing for anyone else (the page would answer their 403)
 */
export function metricsMore(permissions: readonly string[], key: string, label: string): { href: string; label: string } | undefined {
  return permissions.includes(METRICS_PERMISSION) ? { href: metricsHref(key), label } : undefined;
}

/**
 * The metric keys each page shows, the registry web/verify/metrics.mjs checks against the catalog:
 * every key here must have a catalog entry, and every catalog entry on a page surface (welcome, live,
 * dashboard, report, agent) must be registered under its page. A new figure on a page is added here
 * and in docs/metrics/catalog.json in the same change, or verify:metrics fails the build.
 */
export const PAGE_METRIC_KEYS: Readonly<Record<string, readonly string[]>> = {
  "/": [
    "welcome.clock.state",
    "welcome.clock.status",
    "welcome.clock.clocked_in_at",
    "welcome.clock.worked_so_far",
    "welcome.clock.clocked_out_at",
    "welcome.needs_attention.days_not_clocked_out",
    "welcome.needs_attention.leads_past_target",
    "welcome.needs_attention.tickets_at_risk_or_breached",
    "welcome.needs_attention.tasks_overdue",
    "welcome.needs_attention.missed_callbacks",
    "welcome.needs_attention.courtesy_unreachable",
    "welcome.waiting_for_you.total",
    "welcome.waiting_for_you.counts",
  ],
  "/live/board": [
    "live.people.group",
    "live.tiles.group_count",
    "live.tiles.clocked_out",
    "live.tiles.not_clocked_in",
    "live.paid_today_minutes",
    "live.people.shown_of_total",
    "live.people.since",
    "live.people.clocked_in_at",
    "live.people.clocked_out_at",
    "live.people.worked_so_far",
    "live.people.shift_today",
    "live.people.adherence_flag",
    "live.inbound.offered",
    "live.inbound.answered",
    "live.inbound.unanswered_share",
    "live.inbound.service_level",
    "live.inbound.talk",
    "live.inbound.avg_answer",
    "live.inbound.hours",
    "live.outbound.attempts",
    "live.outbound.connected",
    "live.outbound.connected_rate",
    "live.outbound.conversations",
    "live.outbound.talk",
    "live.outbound.talk_avg",
    "live.missed.listed",
    "live.missed.missed_at",
    "live.missed.waiting",
    "live.missed.times_missed",
    "live.missed.anonymous_count",
    "live.follow_up_now.leads_open_not_called",
    "live.follow_up_now.leads_past_target",
    "live.follow_up_now.tickets_at_risk",
    "live.follow_up_now.tickets_breached",
    "live.follow_up_now.tasks_overdue",
    "live.follow_up_now.tasks_due_today",
  ],
  "/reports/dashboard": [
    "dashboard.time.worked_minutes",
    "dashboard.time.paid_minutes",
    "dashboard.time.productive_share",
    "dashboard.time.people",
    "dashboard.time.groups",
    "dashboard.time.per_status",
    "dashboard.time.per_day",
    "dashboard.time.per_person",
    "dashboard.time.capped_days_note",
    "dashboard.intake.leads",
    "dashboard.intake.lead_deals_created",
    "dashboard.intake.tickets_created",
    "dashboard.intake.speed_to_lead",
    "dashboard.intake.calls",
    "dashboard.intake.first_orders",
    "dashboard.intake.callbacks_kept",
  ],
  "/roster/planner": [
    "roster.planner.planned_minutes_per_person",
    "roster.planner.planned_hours_meter",
    "roster.planner.headcount_per_day",
    "roster.planner.coverage",
    "roster.planner.week_state",
    "roster.planner.saved_week_shift_count",
  ],
  "/team/hours": [
    "team_hours.date",
    "team_hours.person",
    "team_hours.employer",
    "team_hours.clocked_in",
    "team_hours.clocked_out",
    "team_hours.worked_minutes",
    "team_hours.paid_minutes",
    "team_hours.note_still_clocked_in",
    "team_hours.note_not_clocked_out",
    "team_hours.note_needs_correction",
    "team_hours.note_corrected",
    "team_hours.total_worked",
    "team_hours.total_paid",
  ],
  "/reports/speed-to-lead": [
    "speed_to_lead.deals",
    "speed_to_lead.called",
    "speed_to_lead.median_business_minutes",
    "speed_to_lead.within_target_pct",
    "speed_to_lead.before_next_noon_pct",
    "speed_to_lead.open_not_called",
    "speed_to_lead.closed_before_first_call",
    "speed_to_lead.total_row",
    // the cockpit (addition 0009zu): the figures beyond the summary's, the market card, the trend and the deals list
    "speed_to_lead.oldest_waiting",
    "speed_to_lead.attempts_per_deal",
    "speed_to_lead.conversation_share",
    "speed_to_lead.goal_status",
    "speed_to_lead.market_bars",
    "speed_to_lead.trend",
    "speed_to_lead.deals_list.speed_or_waiting",
    "speed_to_lead.deals_list.attempts",
    "speed_to_lead.deals_list.stale",
  ],
  "/reports/calls": [
    "calls.total",
    "calls.inbound",
    "calls.answered_inbound",
    "calls.outbound",
    "calls.avg_talk",
    "calls.talk_total",
    "calls.chart",
    "calls.outbound_connected",
    "calls.outbound_connected_rate",
    "calls.outbound_talk",
    "calls.outbound_talk_avg",
    "calls.conversations",
    "calls.untagged_share",
    "calls.tag_bars",
    "calls.tags_by_group",
    "calls.calls_per_tag",
  ],
  "/reports/calls-per-agent": [
    "calls_per_agent.answered_inbound",
    "calls_per_agent.inbound_talk_avg",
    "calls_per_agent.outbound_calls",
    "calls_per_agent.connected",
    "calls_per_agent.outbound_talk_avg",
    "calls_per_agent.untagged",
    "calls_per_agent.conversations",
    "calls_per_agent.first_last_call",
    "calls_per_agent.not_linked_users",
    "calls_per_agent.total_row",
    "calls_per_agent.tag_split",
  ],
  "/reports/email": [
    "email.received",
    "email.logged_replies",
    "email.sent_agent",
    "email.sent_automated",
    "email.bounced_failed",
    "email.conversations_opened",
    "email.conversations_closed",
    "email.first_reply_median_business",
    "email.first_reply_median_elapsed",
    "email.first_reply_within_target_share",
    "email.first_reply_replied",
    "email.first_reply_no_hours",
    "email.time_to_close_median_business",
    "email.time_to_close_median_elapsed",
    "email.history_start",
    "email.waiting.waiting_since",
    "email.waiting.waited_business",
    "email.waiting.waited_elapsed",
    "email.waiting.total",
    "email.not_responding.last_email",
    "email.not_responding.days_since",
    "email.not_responding.owner",
    "email.not_responding.total",
  ],
  "/reports/email-per-agent": [
    "email_per_agent.sent",
    "email_per_agent.first_replies",
    "email_per_agent.median_first_reply",
    "email_per_agent.within_target_share",
    "email_per_agent.closed",
    "email_per_agent.sent_by_hour",
    "email_per_agent.not_linked",
    "email_per_agent.total",
  ],
  "/reports/follow-up": [
    "follow_up.leads_open_not_called",
    "follow_up.leads_past_target",
    "follow_up.tickets_at_risk",
    "follow_up.tickets_breached",
    "follow_up.tickets_without_owner",
    "follow_up.tasks_overdue",
    "follow_up.tasks_due_today",
    "follow_up.tasks_unmapped_owner",
    "follow_up.updated_ago",
    "follow_up.showing_of_total",
    "follow_up.leads.waiting_business_minutes",
    "follow_up.leads.age_bucket_business_days",
    "follow_up.leads.target_state",
    "follow_up.leads.last_call_days",
    "follow_up.tickets.open_business_minutes",
    "follow_up.tickets.response_time_minutes",
    "follow_up.tickets.sla_state",
    "follow_up.tickets.minutes_to_breach",
    "follow_up.tasks.due_state",
    "follow_up.tasks.callback_badge",
    "follow_up.per_person.open_leads",
    "follow_up.per_person.leads_past_target",
    "follow_up.per_person.open_tickets",
    "follow_up.per_person.tickets_at_risk_or_breached",
    "follow_up.per_person.tasks_overdue",
    "follow_up.per_person.tasks_due_today",
    "callbacks.week.callbacks",
    "callbacks.week.kept",
    "callbacks.week.not_kept",
    "callbacks.week.pending",
    "callbacks.week.kept_share",
    "callbacks.week.no_contact",
    "callbacks.week.no_due",
    "callbacks.per_person.callbacks",
    "callbacks.per_person.kept",
    "callbacks.per_person.not_kept",
    "callbacks.per_person.pending",
    "callbacks.per_person.kept_share",
    "callbacks.per_person.no_contact",
    "callbacks.per_person.unlinked_owners",
  ],
  "/reports/attempts": [
    "attempts.deals",
    "attempts.attempted_share",
    "attempts.per_deal",
    "attempts.conversation_share",
    "attempts.median_speed_to_lead",
    "attempts.open_never_attempted",
    "attempts.without_outcome_share",
    "attempts.logged_without_aircall",
    "attempts.outcomes.deals",
    "attempts.outcomes.avg_attempts",
    "attempts.outcomes.median_attempts",
    "attempts.outcomes.median_speed",
    "attempts.outcomes.noon_share",
    "attempts.outcomes.conversation_share",
    "attempts.outcomes.avg_talk_conversation",
    "attempts.outcomes.not_decided",
    "attempts.win_rate_by_attempts",
    "attempts.win_rate_by_speed",
    "attempts.deals_by_attempts",
    "attempts.first_conversation_per_attempt",
    "attempts.open_by_days_since_last",
    "attempts.groups",
    "attempts.list.total",
    "attempts.list.outcome",
    "attempts.list.attempts",
    "attempts.list.conversations",
    "attempts.list.first_conversation",
    "attempts.list.talk_conversation",
    "attempts.list.speed_to_lead",
    "attempts.list.last_attempt",
    "attempts.list.days_since",
    "attempts.deal.n",
    "attempts.deal.started_at",
    "attempts.deal.connected",
    "attempts.deal.talk_seconds",
    "attempts.deal.conversation",
    "attempts.deal.outcome_label",
    "attempts.deal.agent_name",
  ],
  "/reports/attempts-per-agent": [
    "attempts_per_agent.deals",
    "attempts_per_agent.attempts",
    "attempts_per_agent.avg_attempts",
    "attempts_per_agent.conversation_share",
    "attempts_per_agent.median_speed",
    "attempts_per_agent.talk_conversation",
    "attempts_per_agent.open_never_attempted",
    "attempts_per_agent.unlinked_owners",
    "attempts_per_agent.total",
  ],
  "/reports/funnel": [
    "funnel.created",
    "funnel.won",
    "funnel.lost",
    "funnel.win_rate",
    "funnel.median_days_to_won",
    "funnel.median_days_to_lost",
    "funnel.stage.entered",
    "funnel.stage.still_there",
    "funnel.stage.moved_on",
    "funnel.stage.median_days",
    "funnel.stage.reached_won",
    "funnel.stage.entered_previous",
    "funnel.by_pipeline",
    "lost_reasons.lost",
    "lost_reasons.with_reason_share",
    "lost_reasons.no_reason",
    "lost_reasons.data_quality",
    "lost_reasons.by_reason",
    "lost_reasons.no_reason_row",
    "lost_reasons.data_quality_reasons",
    "lost_reasons.by_market",
    "lost_reasons.by_source",
    "lost_reasons.by_period",
    "lost_reasons.list",
    "deals_per_person.won",
    "deals_per_person.lost",
    "deals_per_person.amounts",
    "deals_per_person.won_without_amount",
    "deals_per_person.unlinked_owners",
    "deals_per_person.total",
  ],
  "/reports/cancellations": [
    "cancellations.requests",
    "cancellations.open",
    "cancellations.closed",
    "cancellations.median_days_to_close",
    "cancellations.by_market",
    "cancellations.by_reason",
    "cancellations.by_period",
    "cancellations.list",
  ],
  "/reports/reviews": [
    "reviews.count",
    "reviews.average_rating",
    "reviews.negative",
    "reviews.linked",
    "reviews.distribution",
    "reviews.by_market",
    "reviews.by_period",
    "reviews.link_levels",
    "reviews.invite_events",
    "reviews.by_channel",
    "reviews.market_states",
  ],
  // Customers → Courtesy (addition 0009a): the tiles, the outcome bar, the tables (Per market's completed in the period since
  // 0009c, orders since 0009d; Of which due since 0009d), the cohorts, per person and the list's columns
  "/reports/courtesy": [
    "courtesy.completed_in_period",
    "courtesy.due_open",
    "courtesy.unreachable",
    "courtesy.no_contact",
    "courtesy.outcomes",
    "courtesy.by_market",
    "courtesy.by_market.completed_in_period",
    "courtesy.by_period",
    "courtesy.orders",
    "courtesy.due",
    "courtesy.completed",
    "courtesy.completion_share",
    "courtesy.cohorts",
    "courtesy.per_person",
    "courtesy.list",
    "courtesy.list.days_past_due",
    "courtesy.list.attempts",
    "courtesy.list.state",
  ],
  // Customers → Subscriptions (addition 0009zh)
  "/reports/subscriptions": [
    "subscriptions.total_subscriptions",
    "subscriptions.paused",
    "subscriptions.source_counts",
    "subscriptions.monthly_recurring_amount",
    "subscriptions.churn_rate",
    "subscriptions.failed_rate",
    "subscriptions.device_units",
    "subscriptions.movements",
    "subscriptions.renewal_survival",
    "subscriptions.mix",
    "subscriptions.list",
  ],
  // Customers → Active (addition 0009l): the tiles, the charts, the markets, the comparison, the cohorts, the mix, the list,
  // and the six placeholders (Pending: a slot and a definition, no formula in code)
  "/reports/active": [
    "active.active_customers",
    "active.total_subscriptions",
    "active.monthly_recurring_amount",
    "active.average_monthly_amount",
    "active.customer_age_median",
    "active.customer_age_bands",
    "active.customer_lifetime_median",
    "active.retention",
    "active.clv_realised_average",
    "active.clv_realised_median",
    "active.clv_realised_per_month",
    "active.acquisition_channel_share",
    "active.segment_difference",
    "active.subscriptions_per_customer",
    "active.devices_per_customer",
    "active.device_band_customers",
    "active.device_from_share",
    "active.base_over_time",
    "active.inflow",
    "active.outflow",
    "active.net_change",
    "active.churned_30d",
    "active.by_market",
    "active.cohort_retention",
    "active.subscription_mix",
    "active.list",
    "active.churn_rate",
    "active.cac",
    "active.cost_per_subscription",
    "active.clv_projected",
    "active.clv_to_cac",
    "active.payback_months",
  ],
  // Reports → Flash (addition 0008zn): every overview's measures, headline and breakdown alike
  "/reports/flash": [
    "flash.customers.customers_held",
    "flash.customers.active_customers",
    "flash.customers.paused_customers",
    "flash.customers.linked_to_contact",
    "flash.customers.with_required_refs",
    "flash.subscriptions.subscriptions",
    "flash.subscriptions.active_subscriptions",
    "flash.subscriptions.paused_subscriptions",
    "flash.subscriptions.amount_per_cycle",
    "flash.subscriptions.holding_subscriptions",
    "flash.subscriptions.devices_on_holding",
    "flash.subscriptions.devices_per_holding_subscription",
    "flash.installed_base.devices",
    "flash.installed_base.in_field",
    "flash.installed_base.in_stock",
    "flash.installed_base.components_past_due",
    "flash.installed_base.items_due_3m",
    "flash.installed_base.in_field_on_holding",
    "flash.installed_base.under_debt_status",
    "flash.churn.churned",
    "flash.orders.orders",
    "flash.orders.units",
    "flash.orders.amount",
    "flash.payments.orders",
    "flash.payments.amount",
    "flash.payments.renewals",
    "flash.payments.failed_renewals",
    "flash.open_deals.open_deals",
    "flash.open_deals.median_age_days",
    "flash.open_deals.oldest_age_days",
    "flash.open_tickets.open_tickets",
    "flash.open_tickets.median_age_days",
    "flash.open_tickets.oldest_age_days",
    "flash.open_tasks.open_tasks",
    "flash.open_tasks.overdue",
    "flash.reviews.reviews",
    "flash.reviews.rating_sum",
    "flash.reviews.negative",
    "flash.data_quality.findings",
  ],
  "/reports/maintenance": [
    "maintenance.past_due",
    "maintenance.by_month",
    "maintenance.exchanges",
    "maintenance.components",
    "maintenance.total",
    "maintenance.unknown_items",
    "maintenance.devices",
    "maintenance.paused_devices",
    "maintenance.list.shown",
    "maintenance.list.serial",
    "maintenance.list.model",
    "maintenance.list.market",
    "maintenance.list.device_status",
    "maintenance.list.components",
    "maintenance.list.due_date",
    "maintenance.list.basis",
    "maintenance.list.action_date",
    "maintenance.list.customer",
    "maintenance.list.subscription",
    "maintenance.list.contact",
    "maintenance.list.register",
  ],
  "/reports/lead-cohorts": [
    "cohorts.lead.created",
    "cohorts.lead.attempted",
    "cohorts.lead.conversation",
    "cohorts.lead.ordered",
    "cohorts.lead.lost",
    "cohorts.lead.median_days_to_order",
    "cohorts.lead.not_called_yet",
    "cohorts.lead.ordered_by_age",
  ],
  "/reports/forms": [
    "forms.submissions",
    "forms.forms_with_submissions",
    "forms.contact_found_share",
    "forms.without_market",
    "forms.submissions_per_group",
    "forms.per_form_market.submissions",
    "forms.per_form_market.previous",
    "forms.per_form_market.change",
    "forms.per_form_market.resolved_share",
    "forms.by_category",
    "forms.by_market",
    "forms.resolution_split",
    "forms.answers",
    "forms.history_start",
  ],
  "/reports/intake": [
    "intake.form_submissions",
    "intake.lead_deals_created",
    "intake.lead_deals_closed",
    "intake.tickets_created",
    "intake.tickets_closed",
    "intake.calls_in",
    "intake.calls_out",
    "intake.tagged_calls",
    "intake.other_deals_created",
    "intake.new_customers",
    "intake.first_orders",
    "intake.repeat_orders",
    "intake.renewals",
    "intake.total_row",
    "intake.volume_bar",
    "intake.start_date_note",
    "intake.no_telephony_state",
    "intake.no_shop_state",
  ],
  "/reports/inbound": [
    "inbound.offered",
    "inbound.answered",
    "inbound.unanswered_share",
    "inbound.service_level",
    "inbound.avg_answer",
    "inbound.waiting",
    "inbound.reason_count",
    "inbound.bar",
    "inbound.total",
  ],
  "/reports/first-orders": [
    "first_orders.total",
    "first_orders.call_center",
    "first_orders.self_service",
    "first_orders.days_median",
    "first_orders.repeats",
    "first_orders.renewals",
    "first_orders.not_first",
    "first_orders.no_contact",
    "first_orders.chart",
    "first_orders.by_level",
    "first_orders.amounts.orders",
    "first_orders.amounts.amount",
    "first_orders.amounts.call_center_amount",
    "first_orders.amounts.self_service_amount",
    "first_orders.list.deal",
    "first_orders.list.market",
    "first_orders.list.ordered_at",
    "first_orders.list.level",
    "first_orders.list.evidence",
    "first_orders.list.days",
    "first_orders.list.amount",
    "first_orders.list.shown",
    "first_orders.history_start",
    "first_orders.phone_start",
  ],
  "/reports/orders-per-person": [
    "orders_per_person.orders",
    "orders_per_person.per_level",
    "orders_per_person.days_median",
    "orders_per_person.not_linked",
  ],
  "/reports/data-quality": [
    "data_quality.deal_without_contact",
    "data_quality.deal_contact_incomplete",
    "data_quality.market_not_in_catalog",
    "data_quality.owner_without_person",
    "data_quality.telephony_user_without_person",
    "data_quality.crm_call_without_contact",
    "data_quality.telephony_call_unlinked",
    "data_quality.commerce_unmatched",
    "data_quality.commerce_ambiguous",
    "data_quality.writeback_parked",
    "data_quality.contact_slots_full",
    "data_quality.contact_country_differs",
    "data_quality.customer_in_two_stores",
    "data_quality.pipeline_unreviewed",
    "data_quality.form_without_market",
    "data_quality.contact_country_fallback",
    "data_quality.ticket_no_owner",
    "data_quality.ticket_no_market",
    "data_quality.crm_task_owner_unlinked",
    "data_quality.form_answer_not_in_options",
    "data_quality.outbox_pending",
    "data_quality.review_channel_unmapped",
    "data_quality.market_without_review_channel",
    "data_quality.device_serial_missing",
    "data_quality.device_serial_duplicate",
    "data_quality.device_model_unmapped",
    "data_quality.device_status_unmapped",
    "data_quality.device_market_unmapped",
    "data_quality.device_customer_ref_invalid",
    "data_quality.component_due_unknown",
    "data_quality.field_device_without_subscription_ref",
    "data_quality.device_debt_status_unmapped",
  ],
  "/messages/send": [
    "messages.sent.recipients",
    "messages.sent.read",
    "messages.sent.acknowledged",
    "messages.sent.median_time_to_read",
    "messages.sent.withdrawn_state",
    "messages.compose.sent_to",
  ],
  "/roster/planner/print": [
    "roster.print.planned_minutes_per_person",
    "roster.print.headcount_per_day",
  ],
  "/configuration/health": [
    "health.app.probe_round_trip_ms",
    "health.heartbeat.age",
    "health.sources.state",
    "health.sources.last_event",
    "health.sources.events_24h",
    "health.sources.events_waiting",
    "health.sources.events_parked",
    "health.sources.last_read_back",
    "health.sources.last_failure",
    "health.jobs.last_run",
    "health.jobs.duration",
    "health.jobs.outcome",
    "health.jobs.counts",
    "health.jobs.runs_24h",
    "health.outbox.actions",
    "health.outbox.oldest",
    "health.outbox.next_attempt",
  ],
  "/messages": [
    "messages.unread_count",
    "messages.inbox.unread_shown",
  ],
  "/day": [
    "my_day.worked_today",
    "my_day.started_at",
    "my_day.current_status",
    "my_day.status_since",
    "my_day.ended_at",
    "my_day.scheduled",
    "my_day.actual",
    "my_day.off_plan",
    "my_day.roster_notice",
  ],
  "/hours": [
    "my_hours.week_worked",
    "my_hours.week_planned",
    "my_hours.worked_per_assignment",
    "my_hours.pauses_per_type",
    "my_hours.day_worked",
    "my_hours.day_split",
  ],
  "/schedule": [
    "my_schedule.planned_total",
    "my_schedule.day_state",
  ],
  "/me/follow-up": [
    "my_follow_up.leads",
    "my_follow_up.tickets",
    "my_follow_up.tasks",
  ],
};

/** Every registered key, flat, for the uniqueness and coverage checks */
export function registeredKeys(): string[] {
  return Object.values(PAGE_METRIC_KEYS).flat();
}

/** The filters of the catalog page; empty strings mean "all" */
export interface MetricsFilter {
  q: string;
  page: string;
  surface: string;
  owner: string;
  status: string;
}

/** The facts of one card the filter looks at (the card carries them as data attributes) */
export interface MetricCardFacts {
  key: string;
  page: string;
  surface: string;
  owners: readonly string[];
  statuses: readonly string[];
  text: string;
}

export function cardFacts(e: Pick<MetricEntry, "key" | "page" | "surface" | "sources" | "status" | "tile" | "definition">): MetricCardFacts {
  return {
    key: e.key,
    page: e.page,
    surface: e.surface,
    owners: [...new Set(e.sources.map((s) => s.owner))],
    statuses: e.status,
    text: `${e.key} ${e.tile ?? ""} ${e.definition}`.toLowerCase(),
  };
}

/** True when the card stays visible under these filters; the words of q must all occur */
export function matchesFilter(card: MetricCardFacts, f: MetricsFilter): boolean {
  if (f.page && card.page !== f.page) return false;
  if (f.surface && card.surface !== f.surface) return false;
  if (f.owner && !card.owners.includes(f.owner)) return false;
  if (f.status && !card.statuses.includes(f.status)) return false;
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => card.text.includes(w));
}

/** The filter choices the catalog offers, each list in first-seen order */
export function filterChoices(entries: readonly Pick<MetricEntry, "page" | "surface" | "sources" | "status">[]): {
  pages: string[]; surfaces: string[]; owners: string[]; statuses: string[];
} {
  const seen = { pages: new Set<string>(), surfaces: new Set<string>(), owners: new Set<string>(), statuses: new Set<string>() };
  for (const e of entries) {
    seen.pages.add(e.page);
    seen.surfaces.add(e.surface);
    for (const s of e.sources) seen.owners.add(s.owner);
    for (const s of e.status) seen.statuses.add(s);
  }
  return {
    pages: [...seen.pages], surfaces: [...seen.surfaces], owners: [...seen.owners], statuses: [...seen.statuses],
  };
}

/** The entries grouped by page in the catalog's order, for the page's sections */
export function entriesByPage<T extends Pick<MetricEntry, "page">>(entries: readonly T[]): { page: string; entries: T[] }[] {
  const out: { page: string; entries: T[] }[] = [];
  for (const e of entries) {
    const last = out.find((g) => g.page === e.page);
    if (last) last.entries.push(e);
    else out.push({ page: e.page, entries: [e] });
  }
  return out;
}
