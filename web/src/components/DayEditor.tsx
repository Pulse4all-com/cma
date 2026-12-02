"use client";

/**
 * Correct a day and Add day: one native <dialog>, mounted per opening (the parent gives it a key),
 * so every opening starts from the day as it stands now.
 *
 * Rows show the day's effective events in the day's own zone. A day is one or more sessions
 * (addition 0008zp): the earliest row is the clock-in, a row after a clock-out clocks in again, and
 * both carry the Clock-in badge; "Clocked out" is a choice in the status list. Saving sends the smallest diff through
 * POST /api/v1/team/days/{userId}/{date}/corrections, with one reason for the whole edit; the
 * database validates again and the caller is the approver (V1). Nothing here knows a status key.
 *
 * Own day (addition 0010e): a holder of workday.correct_own may pick themselves in Add day and correct and remove their
 * own day; everyone else picks only other people. The history marks a correction whose approver is the day's person
 * with a neutral Self-corrected chip.
 *
 * Remove day (addition 0009g): in the Correct dialog of someone else's day, a destructive secondary action under
 * the rows opens a confirmation with a required reason (it starts from the editor's Reason field) and POSTs /api/v1/team/days/{userId}/{date}/remove; every
 * effective event of the day is voided in one correction, and the day leaves Team hours. Disabled on an open day.
 *
 * Hours market (addition 0009zo, D5): each start or status row has a Market column with the tenant's hours markets (an
 * inactive one marked, still choosable for a past day) and No market; a changed market replaces the row's event like any
 * change, with the edit's reason. A new row takes the market of the row before it.
 *
 * Keyboard: Tab through the rows, Ctrl+Enter saves, Esc closes (twice with unsaved changes).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { Copy, Locale } from "@/lib/copy";
import type { DateKey, HoursMarket, TeamDayDetail, TeamPerson, TimeEvent, WorkStatus } from "@/lib/data";
import {
  check, localParts, normalizeTime, removeDayState, removeProblemOf, rowsFromEvents,
  type DayProblem, type EditorRow, type RemoveProblem, type RowProblem,
} from "@/lib/corrections";
import { fmtDate } from "@/lib/time";
import { ConfirmDialog } from "./ConfirmDialog";
import { Badge, Button, Notice } from "./primitives";
import { clientFetch } from "@/lib/client-fetch";

export type EditorTarget =
  | { mode: "correct"; userId: string; displayName: string; date: DateKey; timeZone: string }
  | { mode: "add" };

type Who = { userId: string; displayName: string; timeZone: string };
type Step = "pick" | "loading" | "edit" | "error";

/** A coarse client clock for the "not in the future" hint; the database decides */
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 30_000);
  return () => clearInterval(id);
}
const clientNow = () => Math.floor(Date.now() / 30_000) * 30_000;
const serverNow = () => null;

const field =
  "h-10 rounded-input border border-p4a-border bg-white px-3 text-body text-p4a-body focus:border-p4a-deepblue";

function addMinute(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const t = Math.min(23 * 60 + 59, h * 60 + m + 1);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function DayEditor({
  target,
  people,
  meId,
  mayCorrectOwn,
  today,
  statuses,
  copy,
  locale,
  onClose,
  onSaved,
}: {
  target: EditorTarget;
  people: TeamPerson[];
  meId: string;
  /** The viewer holds workday.correct_own (addition 0010e): their own day may be corrected and removed too */
  mayCorrectOwn: boolean;
  /** Latest date Add day offers, in the viewer's zone; the database checks the person's zone */
  today: DateKey;
  statuses: WorkStatus[];
  copy: Pick<Copy, "dayEditor">;
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = copy.dayEditor;
  const ref = useRef<HTMLDialogElement>(null);
  const now = useSyncExternalStore(subscribe, clientNow, serverNow);
  const [pending, startTransition] = useTransition();

  const [step, setStep] = useState<Step>(target.mode === "add" ? "pick" : "loading");
  const [who, setWho] = useState<Who | null>(target.mode === "correct" ? target : null);
  const [date, setDate] = useState<DateKey>(target.mode === "correct" ? target.date : today);
  const [pickUser, setPickUser] = useState("");
  const [events, setEvents] = useState<TimeEvent[]>([]);
  /** The tenant's hours markets, from the day's read (addition 0009zo) */
  const [hoursMarkets, setHoursMarkets] = useState<HoursMarket[]>([]);
  const [existed, setExisted] = useState(false);
  const [original, setOriginal] = useState<EditorRow[]>([]);
  const [rows, setRows] = useState<EditorRow[]>([]);
  /** The rows as they opened, so Esc knows whether anything would be lost */
  const [initial, setInitial] = useState<EditorRow[]>([]);
  const [reason, setReason] = useState("");
  const [armed, setArmed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Remove day: whether the day is open (offered disabled), the confirmation, its reason and its refusal */
  const [dayOpen, setDayOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeReason, setRemoveReason] = useState("");
  const [removeError, setRemoveError] = useState<RemoveProblem | null>(null);

  const defaultStatus = statuses.find((s) => s.isDefault) ?? statuses[0];
  /** The statuses that can be chosen now; a row may still show one that is no longer in use */
  const activeKeys = useMemo(() => new Set(statuses.map((s) => s.key)), [statuses]);
  const choosable = mayCorrectOwn ? people : people.filter((p) => p.userId !== meId);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  /** Reads the day; every state change happens in the answer's callbacks */
  function fetchDay(w: Who, d: DateKey) {
    clientFetch(`/api/v1/team/days/${w.userId}/${d}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const detail = ((await res.json()) as { data: TeamDayDetail }).data;
        const start = rowsFromEvents(detail.events, w.timeZone);
        setEvents(detail.events);
        setHoursMarkets(detail.hoursMarkets ?? []);
        setExisted(detail.day !== null);
        setDayOpen(detail.day?.status === "open");
        const opened = start.length ? start : [newRow(null)];
        setOriginal(start);
        setRows(opened);
        setInitial(opened);
        setStep("edit");
      })
      .catch(() => setStep("error"));
  }

  // Correct a day opens straight into the day (step starts as "loading")
  useEffect(() => {
    if (target.mode === "correct") fetchDay(target, target.date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function newRow(after: string | null, hoursMarket: string | null = null): EditorRow {
    return {
      id: crypto.randomUUID(),
      eventId: null,
      end: false,
      statusKey: defaultStatus?.key ?? null,
      time: after ? addMinute(after) : "",
      offset: null,
      hoursMarket,
    };
  }

  const checked = useMemo(
    () => (who ? check(original, rows, date, who.timeZone, now ?? Number.MAX_SAFE_INTEGER, activeKeys) : null),
    [who, original, rows, date, now, activeKeys],
  );
  const reasonOk = reason.trim().length >= 3 && reason.trim().length <= 500;
  const dirty = reason.trim() !== "" || JSON.stringify(rows) !== JSON.stringify(initial);
  const canSave = step === "edit" && !!checked && checked.changes.length > 0 && reasonOk && !pending && !removing;
  const removeState = who
    ? removeDayState({ mode: target.mode, personId: who.userId, meId, rows: original.length, open: dayOpen, mayCorrectOwn })
    : "hidden";
  const removeReasonOk = removeReason.trim().length >= 3 && removeReason.trim().length <= 500;

  function update(id: string, patch: Partial<EditorRow>) {
    setArmed(false);
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setArmed(false);
    setRows((rs) => {
      const live = rs.filter((r) => !r.end && /^\d{2}:\d{2}$/.test(r.time));
      const last = live.reduce<string | null>((m, r) => (m === null || r.time > m ? r.time : m), null);
      // The market in force at that point: the latest such row's (a status change keeps the market, D3)
      const lastRow = live.filter((r) => r.time === last).at(-1);
      const row = newRow(last, lastRow?.hoursMarket ?? null);
      // Into the last session: before its clock-out when the day ends with one (the latest clock-out lies
      // after the latest other row), else at the end, where an open last session goes on
      const ends = rs.map((r, i) => ({ r, i })).filter(({ r }) => r.end);
      const lastEnd = ends.reduce<{ r: EditorRow; i: number } | null>((m, x) => (m === null || x.r.time >= m.r.time ? x : m), null);
      // At one minute the rows' order decides (they open in the database's order, seconds included)
      const lastLiveAt = rs.reduce((m, r, i) => (!r.end && r.time === last ? i : m), -1);
      const endsTheDay = lastEnd !== null && (last === null || lastEnd.r.time > last || (lastEnd.r.time === last && lastEnd.i > lastLiveAt));
      return endsTheDay ? [...rs.slice(0, lastEnd.i), row, ...rs.slice(lastEnd.i)] : [...rs, row];
    });
  }

  function save() {
    if (!canSave || !who || !checked) return;
    setSaveError(null);
    startTransition(async () => {
      const res = await clientFetch(`/api/v1/team/days/${who.userId}/${date}/corrections`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-cma-request": "1" },
        body: JSON.stringify({ reason: reason.trim(), changes: checked.changes }),
      });
      if (res.ok) {
        onSaved();
        return;
      }
      setSaveError(
        res.status === 403 ? t.notPermitted : res.status === 404 ? t.notFound : res.status === 409 ? t.conflict : t.saveFailed,
      );
    });
  }

  function remove() {
    if (!who || removeState !== "enabled" || !removeReasonOk || pending) return;
    setRemoveError(null);
    startTransition(async () => {
      const res = await clientFetch(`/api/v1/team/days/${who.userId}/${date}/remove`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-cma-request": "1" },
        body: JSON.stringify({ reason: removeReason.trim() }),
      });
      if (res.ok) {
        // The parent closes the editor and reloads Team hours: the row goes, the totals follow
        onSaved();
        return;
      }
      const code = await res.json().then((b: { error?: { code?: string } }) => b.error?.code).catch(() => undefined);
      setRemoveError(removeProblemOf(res.status, code));
    });
  }

  function openPicked() {
    const p = choosable.find((x) => x.userId === pickUser);
    if (!p || !date) return;
    const w = { userId: p.userId, displayName: p.displayName, timeZone: p.timeZone };
    setWho(w);
    setStep("loading");
    fetchDay(w, date);
  }

  const rowProblem: Record<RowProblem, string> = {
    time: t.problemTime, gap: t.problemGap, ambiguous: t.problemAmbiguous, future: t.problemFuture, status: t.problemStatus,
    inactive: t.problemInactive, atEnd: t.problemAtEnd,
  };
  const dayProblem: Record<DayProblem, string> = {
    empty: t.problemEmpty, firstIsEnd: t.problemFirstIsEnd, endAfterEnd: t.problemEndAfterEnd, noChange: t.problemNoChange,
  };
  const removeProblem: Record<RemoveProblem, string> = {
    notPermitted: t.removeNotPermitted, notFound: t.removeNotFound, removed: t.removeRemoved, open: t.removeOpenFailed,
    reason: t.problemReason, failed: t.removeFailed,
  };
  /** Every row that clocks in: the day's first and each one after a clock-out (0008zp) */
  const startIds = new Set(checked?.rows.filter((r) => r.kind === "start").map((r) => r.id) ?? []);
  const hasHistory = events.some((e) => !e.isEffective || e.source !== "user");

  return (
    <dialog
      ref={ref}
      aria-labelledby="day-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        if (pending || removing) return;
        if (dirty && !armed) setArmed(true);
        else onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          save();
        }
      }}
      className="m-auto max-h-[88%] w-[52rem] overflow-y-auto rounded-card border border-p4a-border bg-white p-6 text-p4a-body shadow-[0_1px_2px_rgba(11,19,61,0.06)] backdrop:bg-p4a-inkt/30"
    >
      <h2 id="day-editor-title" className="text-panel font-semibold text-p4a-heading">
        {target.mode === "add" ? t.addTitle : t.correctTitle}
        {who && step !== "pick" ? (
          <span className="ml-3 text-small font-normal text-p4a-muted">
            {who.displayName} · {fmtDate(date, locale)}
          </span>
        ) : null}
      </h2>

      {step === "pick" ? (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            openPicked();
          }}
        >
          <p className="text-body">{t.addIntro}</p>
          <div className="mt-4 flex items-end gap-4">
            <label className="flex flex-col gap-2 text-small font-semibold">
              {t.person}
              <select required autoFocus value={pickUser} onChange={(e) => setPickUser(e.target.value)} className={`${field} min-w-64`}>
                <option value="" disabled>
                  {t.choosePerson}
                </option>
                {choosable.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.displayName} · {p.organisationName}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-small font-semibold">
              {t.date}
              <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </label>
          </div>
          <div className="mt-6 flex gap-3">
            <Button type="submit" variant="primary" disabled={!pickUser || !date} shortcut="Enter">
              {t.open}
            </Button>
            <Button variant="outlined" onClick={onClose} shortcut="Esc">
              {t.cancel}
            </Button>
          </div>
        </form>
      ) : null}

      {step === "loading" ? <p className="mt-4 text-body text-p4a-muted">{t.loading}</p> : null}

      {step === "error" ? (
        <div className="mt-4 flex flex-col gap-4">
          <Notice tone="warning">{t.loadFailed}</Notice>
          <div>
            <Button variant="outlined" onClick={onClose} shortcut="Esc">
              {t.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {step === "edit" && who && checked ? (
        <div className="mt-4">
          <p className="text-caption text-p4a-grey">
            {t.timesIn} {who.timeZone}
          </p>
          {target.mode === "add" ? (
            <div className="mt-3">
              <Notice tone="info">{existed ? t.existingDay : t.newDay}</Notice>
            </div>
          ) : null}

          <table className="mt-4 w-full border-collapse text-body">
            <thead>
              <tr className="bg-p4a-bgblue text-left text-small font-semibold text-p4a-heading">
                <th className="h-10 w-28 px-3 font-semibold" aria-label={t.startLabel} />
                <th className="h-10 px-3 font-semibold">{t.time}</th>
                <th className="h-10 px-3 font-semibold">{t.status}</th>
                <th className="h-10 px-3 font-semibold">{t.hoursMarket}</th>
                <th className="h-10 px-3" aria-label={t.remove} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const problem = checked.rowProblems[r.id];
                const twice = checked.ambiguous[r.id];
                return (
                  <tr key={r.id} className="border-b border-p4a-border align-top">
                    <td className="px-3 py-2">{startIds.has(r.id) ? <Badge tone="info">{t.startLabel}</Badge> : null}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="hh:mm"
                          maxLength={5}
                          aria-label={t.time}
                          value={r.time}
                          autoFocus={i === 0}
                          onChange={(e) => update(r.id, { time: e.target.value })}
                          onBlur={(e) => update(r.id, { time: normalizeTime(e.target.value) })}
                          className={`${field} tabular w-24`}
                          aria-invalid={problem ? true : undefined}
                        />
                        {twice ? (
                          <select
                            aria-label={t.time}
                            value={r.offset ?? ""}
                            onChange={(e) => update(r.id, { offset: e.target.value })}
                            className={field}
                          >
                            <option value="" disabled>
                              …
                            </option>
                            {twice.map((o, k) => (
                              <option key={o.offset} value={o.offset}>
                                {k === 0 ? t.firstTime : t.secondTime} ({o.offset})
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                      {problem ? <p className="mt-1 text-small text-p4a-error">{rowProblem[problem]}</p> : null}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={t.status}
                        value={r.end ? "end" : r.statusKey ? `s:${r.statusKey}` : ""}
                        onChange={(e) =>
                          update(r.id, e.target.value === "end"
                            ? { end: true, statusKey: null, hoursMarket: null }
                            : { end: false, statusKey: e.target.value.slice(2) })
                        }
                        className={`${field} min-w-48`}
                      >
                        {r.statusKey && !activeKeys.has(r.statusKey) ? (
                          // A status no longer in use, by the name its event carries: shown, not choosable
                          <option value={`s:${r.statusKey}`} disabled>
                            {events.find((e) => e.id === r.eventId)?.statusName ?? r.statusKey} · {t.inactiveStatus}
                          </option>
                        ) : null}
                        {statuses.map((s) => (
                          <option key={s.key} value={`s:${s.key}`}>
                            {s.name}
                          </option>
                        ))}
                        <option value="end">{t.clockedOut}</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      {r.end ? null : (
                        <select
                          aria-label={t.hoursMarket}
                          value={r.hoursMarket ?? ""}
                          onChange={(e) => update(r.id, { hoursMarket: e.target.value || null })}
                          className={`${field} min-w-36`}
                          data-testid="day-editor-market"
                        >
                          <option value="">{t.noMarket}</option>
                          {r.hoursMarket && !hoursMarkets.some((m) => m.code === r.hoursMarket) ? (
                            // A market that is no hours market any more: shown as booked, not choosable
                            <option value={r.hoursMarket} disabled>{r.hoursMarket}</option>
                          ) : null}
                          {hoursMarkets.map((m) => (
                            <option key={m.code} value={m.code}>
                              {m.code} · {m.name}{m.isActive ? "" : ` · ${t.inactiveMarket}`}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="text" size="sm" onClick={() => { setArmed(false); setRows((rs) => rs.filter((x) => x.id !== r.id)); }}>
                        {t.remove}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-3 flex items-center justify-between gap-3">
            <Button variant="outlined" size="sm" onClick={addRow}>
              {t.addRow}
            </Button>
            {removeState !== "hidden" ? (
              <Button
                variant="destructive"
                size="sm"
                disabled={removeState === "disabled" || pending}
                title={removeState === "disabled" ? t.removeOpen : undefined}
                onClick={() => {
                  setRemoveReason(reason);
                  setRemoveError(null);
                  setRemoving(true);
                }}
              >
                {t.removeDay}
              </Button>
            ) : null}
          </div>

          {checked.dayProblems.length ? (
            <div className="mt-4">
              <Notice tone={checked.dayProblems.includes("noChange") ? "info" : "warning"}>
                {checked.dayProblems.map((p) => dayProblem[p]).join(". ")}
              </Notice>
            </div>
          ) : null}

          <label className="mt-6 flex flex-col gap-2 text-small font-semibold">
            {t.reason}
            <textarea
              value={reason}
              onChange={(e) => { setArmed(false); setReason(e.target.value); }}
              maxLength={500}
              rows={2}
              required
              className="rounded-input border border-p4a-border bg-white px-3 py-2 font-normal text-body text-p4a-body focus:border-p4a-deepblue"
            />
            <span className="font-normal text-caption text-p4a-grey">
              {t.reasonHint} <span className="tabular">{reason.trim().length}/500</span>
            </span>
          </label>
          {reason.trim() !== "" && !reasonOk ? <p className="mt-1 text-small text-p4a-error">{t.problemReason}</p> : null}

          {hasHistory ? (
            <details className="mt-6" open>
              <summary className="cursor-pointer text-small font-semibold text-p4a-heading">{t.history}</summary>
              <ul className="mt-2 flex flex-col gap-1 text-small">
                {events.map((e) => (
                  <li key={e.id} className={e.isEffective ? "" : "text-p4a-muted"}>
                    <span className={`tabular ${e.isEffective || e.kind === "void" ? "" : "line-through"}`}>
                      {e.kind === "void" ? "" : `${localParts(e.at, who.timeZone).time} · ${e.kind === "end" ? t.clockedOut : `${e.statusName ?? ""} · ${e.hoursMarket ?? t.noMarket}`}`}
                    </span>
                    {e.kind === "void" ? t.cancelledRow : null}
                    {" · "}
                    {e.source === "correction"
                      ? `${t.byCorrection} ${e.approvedByName ?? ""}, ${fmtDate(localParts(e.recordedAt, who.timeZone).date, locale, "short")}: ${e.reason ?? ""}`
                      : e.source === "import" ? `${t.byImport} ${e.importBatchKey ?? ""}`
                      : e.source === "system" ? t.bySystem : t.byPerson}
                    {!e.isEffective && e.kind !== "void" ? ` · ${t.replaced}` : null}
                    {e.isSelfCorrection ? (
                      <>
                        {" "}
                        <Badge tone="neutral" title={t.selfCorrectedHint}>{t.selfCorrected}</Badge>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {armed ? (
            <div className="mt-4">
              <Notice tone="warning">{t.unsaved}</Notice>
            </div>
          ) : null}
          {saveError ? (
            <p role="alert" className="mt-4 text-small text-p4a-error">
              {saveError}
            </p>
          ) : null}

          <div className="mt-6 flex gap-3">
            <Button variant="primary" onClick={save} disabled={!canSave} shortcut="Ctrl Enter">
              {t.save}
            </Button>
            <Button variant="outlined" onClick={onClose} disabled={pending} shortcut="Esc">
              {t.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Inside the editor's dialog, so its Esc and Ctrl+Enter reach the editor's handlers too: canSave and the
          editor's onCancel ignore them while it is open */}
      <ConfirmDialog
        open={removing}
        title={t.removeTitle}
        confirmLabel={t.removeDay}
        cancelLabel={t.cancel}
        onConfirm={remove}
        onCancel={() => setRemoving(false)}
        busy={pending}
        irreversible
        confirmDisabled={!removeReasonOk}
      >
        <p>{t.removeIntro}</p>
        <label className="mt-4 flex flex-col gap-2 text-small font-semibold">
          {t.removeReason}
          <textarea
            value={removeReason}
            onChange={(e) => setRemoveReason(e.target.value)}
            maxLength={500}
            rows={2}
            required
            className="rounded-input border border-p4a-border bg-white px-3 py-2 font-normal text-body text-p4a-body focus:border-p4a-deepblue"
          />
          <span className="font-normal text-caption text-p4a-grey">
            {t.reasonHint} <span className="tabular">{removeReason.trim().length}/500</span>
          </span>
        </label>
        {removeReason.trim() !== "" && !removeReasonOk ? <p className="mt-1 text-small text-p4a-error">{t.problemReason}</p> : null}
        {removeError ? (
          <p role="alert" className="mt-4 text-small text-p4a-error">
            {removeProblem[removeError]}
          </p>
        ) : null}
      </ConfirmDialog>
    </dialog>
  );
}
