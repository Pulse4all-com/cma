import Link from "next/link";
import { PeriodBar } from "@/components/PeriodBar";
import { Shell } from "@/components/Shell";
import { TeamHoursView, type HoursRow } from "@/components/TeamHoursView";
import { Badge, Card, Notice, PageTitle } from "@/components/primitives";
import { data, dataIsMock, type TeamDay } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { dateKeyInZone, fmtDate, fmtMinutes, fmtTime, fmtZoneShort, sameOffset } from "@/lib/time";
import { resolve } from "@/app/access";
import { pickCopy } from "@/lib/copy";

/** team_hours answers at most 92 days per request */
const MAX_DAYS = 92;

/**
 * Team hours (Report): clock-in and clock-out per person per day, with Correct a day and Add day.
 * Shown to people holding workday.team; the database checks that permission again on every read
 * and every correction (CMA06). A holder of workday.correct_own (addition 0010e) may correct their own row too, and a
 * day so corrected carries the Self-corrected chip. Staff data only, never customer data. With needs=correction in the
 * address (Welcome's Needs attention line, the IT audit of 17 October 2026) only the days to correct
 * are shown (not clocked out, or needing a correction), with a chip saying so and the way back to all.
 */
export default async function TeamHoursPage({ searchParams }: PageProps<"/team/hours">) {
  const r = await resolve();
  if (!r.ok) return r.page;
  const { me, copy } = r;
  const t = copy.teamHours;

  if (!me.permissions.includes("workday.team")) {
    return (
      <Shell copy={copy} me={me} active="team-hours">
        <PageTitle>{t.title}</PageTitle>
        <Card>
          <h2 className="text-panel font-semibold text-p4a-heading">{t.noPermissionTitle}</h2>
          <p className="mt-2 text-body">{t.noPermissionBody}</p>
        </Card>
      </Shell>
    );
  }

  const sp = await searchParams;
  const today = dateKeyInZone(new Date(), me.timeZone);
  const { range, period, invalid } = resolvePeriod(sp, today, MAX_DAYS);

  const people = await data().listTeamPeople(me);
  const person = typeof sp.person === "string" && people.some((p) => p.userId === sp.person) ? sp.person : "";
  const toCorrect = sp.needs === "correction";
  const [hours, statuses] = await Promise.all([
    data().getTeamHours(me, period, person || null),
    data().listStatuses(me),
  ]);
  // The rows to correct: a day capped by the database (not clocked out) or one flagged for a correction
  const days = toCorrect ? hours.days.filter((d) => d.isCapped || d.needsCorrection) : hours.days;

  const chips = (d: TeamDay): HoursRow["chips"] => {
    const out: HoursRow["chips"] = [];
    if (d.status === "open" && !d.isCapped) out.push({ tone: "info", label: t.stillClockedIn });
    if (d.isCapped) out.push({ tone: "warning", label: t.notClockedOut });
    else if (d.needsCorrection) out.push({ tone: "warning", label: t.needsCorrection });
    if (d.hasCorrection) out.push({ tone: "neutral", label: t.corrected });
    // A self-correction (addition 0010e): the person corrected or removed their own day, with workday.correct_own
    if (d.selfCorrected) out.push({ tone: "neutral", label: t.selfCorrected, hint: t.selfCorrectedHint });
    // A day clocked in again (0008zp): first clock-in, last clock-out, the gap counted nowhere
    if (d.sessions > 1) out.push({ tone: "neutral", label: t.sessions.replace("{n}", String(d.sessions)) });
    return out;
  };

  const rows: HoursRow[] = days.map((d) => ({
    key: `${d.userId}:${d.date}`,
    userId: d.userId,
    displayName: d.displayName,
    organisationName: d.organisationName,
    date: d.date,
    dateLabel: fmtDate(d.date, me.locale, "compact"),
    timeZone: d.timeZone,
    inLabel: fmtTime(d.startedAt, d.timeZone, me.locale),
    outLabel: d.endedAt ? fmtTime(d.endedAt, d.timeZone, me.locale) : null,
    // Only when the person's clock differs from the viewer's at that moment (London, not Amsterdam);
    // the Live board's rule, one definition
    zoneLabel: sameOffset(d.startedAt, d.timeZone, me.timeZone) ? null : fmtZoneShort(d.startedAt, d.timeZone, me.locale),
    workedLabel: fmtMinutes(d.minutes),
    paidLabel: fmtMinutes(d.paidMinutes),
    chips: chips(d),
    own: d.userId === me.userId,
  }));
  const sum = (f: (d: TeamDay) => number) => fmtMinutes(days.reduce((n, d) => n + f(d), 0));

  // The files cover exactly what the table shows: this period, this person or everyone
  const exportQuery = new URLSearchParams({ from: period.from, to: period.to, ...(person ? { userId: person } : {}) });
  const downloads = me.permissions.includes("workday.export") && !invalid
    ? {
        hours: `/api/v1/team/exports/hours?${exportQuery.toString()}`,
        statusChanges: `/api/v1/team/exports/status-changes?${exportQuery.toString()}`,
      }
    : null;

  const periodQuery: Record<string, string> =
    range === "custom" && !invalid ? { range, from: period.from, to: period.to } : { range };
  // What every link on the page carries along: the period and, when set, the filter to the days to correct
  const query: Record<string, string> = toCorrect ? { ...periodQuery, needs: "correction" } : periodQuery;

  return (
    <Shell copy={copy} me={me} active="team-hours" wide>
      <PageTitle>{t.title}</PageTitle>
      <p className="-mt-2 mb-6 max-w-3xl text-small text-p4a-muted">{t.intro}</p>

      <PeriodBar
        pathname="/team/hours"
        range={range}
        period={period}
        today={today}
        copy={copy}
        keep={{ ...(person ? { person } : {}), ...(toCorrect ? { needs: "correction" } : {}) }}
      />

      {toCorrect ? (
        <p className="mb-4 flex items-center gap-3 text-small" data-testid="needs-correction-chip">
          <Badge tone="warning">{t.showingToCorrect}</Badge>
          <Link href={{ pathname: "/team/hours", query: { ...periodQuery, ...(person ? { person } : {}) } }} className="font-semibold text-p4a-deepblue hover:underline">
            {t.showAll}
          </Link>
        </p>
      ) : null}

      {invalid ? (
        <div className="mb-6">
          <Notice tone="warning">{invalid === "length" ? t.tooLong : copy.myHours.invalidRange}</Notice>
        </div>
      ) : null}

      <Card>
        <p className="mb-4 text-caption text-p4a-grey">
          {fmtDate(period.from, me.locale)}
          {period.from !== period.to ? ` – ${fmtDate(period.to, me.locale)}` : ""}
        </p>
        <TeamHoursView
          rows={rows}
          totals={{ worked: sum((d) => d.minutes), paid: sum((d) => d.paidMinutes) }}
          people={people}
          person={person}
          query={query}
          meId={me.userId}
          mayCorrectOwn={me.permissions.includes("workday.correct_own")}
          today={today}
          statuses={statuses}
          copy={pickCopy(copy, "exports", "teamHours", "dayEditor")}
          locale={me.locale}
          downloads={downloads}
          emptyLabel={toCorrect ? t.emptyToCorrect : t.empty}
        />
      </Card>

      {dataIsMock ? (
        <div className="mt-6">
          <Notice tone="info">{copy.shell.testData}</Notice>
        </div>
      ) : null}
    </Shell>
  );
}
