/**
 * Verifier: the day editor's logic (src/lib/corrections.ts), without a browser or a database.
 *
 *   node --experimental-strip-types verify/corrections.mjs             every check must PASS
 *   node --experimental-strip-types verify/corrections.mjs --provoke   every check must FAIL
 *
 * Covers the clock changes of Europe/Madrid in 2026 (29 March: 02:00 to 02:59 does not exist;
 * 25 October: 02:00 to 02:59 occurs twice), the order rules, and the diff: unchanged rows send
 * nothing, a changed row replaces its event, a removed row is voided, Add day starts with the start;
 * a day imported from an earlier system (addition 0008d), in a status retired by the import; and a day
 * of sessions (addition 0008zp): a row after a clock-out clocks in again, a row whose kind changes
 * replaces its event, two clock-outs need a clock-in between them, a new row at a clock-out's minute
 * is refused while an untouched one stays; and Remove day (addition 0009g): when the editor offers it and how
 * the route's refusals read.
 */
import { check, instantsForLocal, localParts, normalizeTime, removeDayState, removeProblemOf, rowsFromEvents } from "../src/lib/corrections.ts";

const PROVOKE = process.argv.includes("--provoke");
const results = [];
function expect(name, actual, expected, provoked) {
  const want = PROVOKE ? provoked : expected;
  const pass = JSON.stringify(actual) === JSON.stringify(want);
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name.padEnd(48)} got ${JSON.stringify(actual).slice(0, 70)}${pass ? "" : `, wanted ${JSON.stringify(want).slice(0, 70)}`}`);
}

const TZ = "Europe/Madrid";
const LATER = Date.parse("2030-01-01T00:00:00Z");

// ---- zone math --------------------------------------------------------------------------------
expect("an ordinary time has one instant",
  instantsForLocal("2026-10-05", "09:00", TZ).map((x) => x.at), ["2026-10-05T09:00:00+02:00"], []);
expect("the repeated autumn hour has two instants",
  instantsForLocal("2026-10-25", "02:30", TZ).map((x) => x.at),
  ["2026-10-25T02:30:00+02:00", "2026-10-25T02:30:00+01:00"], ["2026-10-25T02:30:00+02:00"]);
expect("the skipped spring hour has none", instantsForLocal("2026-03-29", "02:30", TZ).length, 0, 1);
expect("a time after the autumn change is winter time",
  instantsForLocal("2026-10-25", "03:00", TZ).map((x) => x.offset), ["+01:00"], ["+02:00"]);
expect("a zone west of UTC", instantsForLocal("2026-10-05", "09:00", "America/New_York")[0]?.at,
  "2026-10-05T09:00:00-04:00", "2026-10-05T09:00:00+04:00");
expect("local parts read the day's zone, not the server's",
  localParts("2026-10-05T07:00:00Z", TZ), { date: "2026-10-05", time: "09:00", offset: "+02:00" },
  { date: "2026-10-05", time: "07:00", offset: "+00:00" });

expect("typed times become 24-hour hh:mm", ["905", "0905", "9:05", "17.30", "25:00"].map(normalizeTime),
  ["09:05", "09:05", "09:05", "17:30", "25:00"], ["905", "0905", "9:05", "17.30", "25:00"]);

// ---- rows and diff ----------------------------------------------------------------------------
const ev = (id, kind, at, statusKey = null) =>
  ({ id, kind, statusKey, statusName: null, at, recordedAt: at, source: "user", importBatchKey: null, supersedes: null, reason: null, approvedByName: null, isEffective: true });
const ID = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const day = [
  ev(ID(1), "start", "2026-10-05T07:00:00Z", "available"),
  ev(ID(2), "status", "2026-10-05T09:00:00Z", "break"),
  ev(ID(3), "status", "2026-10-05T09:15:00Z", "available"),
  ev(ID(4), "end", "2026-10-05T15:30:00Z"),
  { ...ev(ID(5), "end", "2026-10-05T15:00:00Z"), isEffective: false },   // an earlier, replaced end
];
const original = rowsFromEvents(day, TZ);
expect("rows show effective events in local time",
  original.map((r) => `${r.time} ${r.end ? "end" : r.statusKey}`),
  ["09:00 available", "11:00 break", "11:15 available", "17:30 end"], ["09:00 available"]);

const run = (rows, date = "2026-10-05", base = original) => check(base, rows, date, TZ, LATER);
expect("unchanged rows send nothing", run(original).dayProblems, ["noChange"], []);

const moved = original.map((r) => (r.eventId === ID(4) ? { ...r, time: "18:00" } : r));
expect("a changed time replaces that event", run(moved).changes,
  [{ kind: "end", at: "2026-10-05T18:00:00+02:00", supersedes: ID(4) }], [{ kind: "end", at: "2026-10-05T18:00:00+02:00" }]);

const removed = original.filter((r) => r.eventId !== ID(2) && r.eventId !== ID(3));
expect("a removed row voids its event", run(removed).changes,
  [{ kind: "void", supersedes: ID(2) }, { kind: "void", supersedes: ID(3) }], []);

const earlier = [...original, { id: "n1", eventId: null, end: false, statusKey: "training", time: "08:30", offset: null }];
expect("a new earlier row becomes the start", run(earlier).changes,
  [{ kind: "start", at: "2026-10-05T08:30:00+02:00", statusKey: "training" },
   { kind: "status", at: "2026-10-05T07:00:00Z", statusKey: "available", supersedes: ID(1) }],
  [{ kind: "start", at: "2026-10-05T08:30:00+02:00", statusKey: "training" }]);

const addDay = [
  { id: "a", eventId: null, end: true, statusKey: null, time: "17:00", offset: null },
  { id: "b", eventId: null, end: false, statusKey: "available", time: "09:00", offset: null },
];
expect("add day sends the start first", run(addDay, "2026-10-02", []).changes.map((c) => c.kind), ["start", "end"], ["end", "start"]);

// ---- refusals ---------------------------------------------------------------------------------
const one = (time, extra = {}) => [{ id: "x", eventId: null, end: false, statusKey: "available", time, offset: null, ...extra }];
expect("a skipped time is refused", run(one("02:30"), "2026-03-29", []).rowProblems, { x: "gap" }, {});
expect("a repeated time needs an offset", run(one("02:30"), "2026-10-25", []).rowProblems, { x: "ambiguous" }, {});
expect("a chosen offset resolves it", run(one("02:30", { offset: "+01:00" }), "2026-10-25", []).changes[0]?.at,
  "2026-10-25T02:30:00+01:00", "2026-10-25T02:30:00+02:00");
expect("a future time is refused", check([], one("09:00"), "2026-10-05", TZ, Date.parse("2026-10-05T06:00:00Z")).rowProblems,
  { x: "future" }, {});
expect("the first row cannot be clocked out",
  run([{ id: "e", eventId: null, end: true, statusKey: null, time: "08:00", offset: null }, ...one("09:00")], "2026-10-05", []).dayProblems,
  ["firstIsEnd"], []);
expect("two clock-outs need a clock-in between them",
  run([...one("09:00"), { id: "e1", eventId: null, end: true, statusKey: null, time: "16:00", offset: null },
       { id: "e2", eventId: null, end: true, statusKey: null, time: "17:00", offset: null }], "2026-10-05", []).dayProblems,
  ["endAfterEnd"], []);
expect("a row after the clock-out clocks in again",
  run([...one("09:00"), { id: "e", eventId: null, end: true, statusKey: null, time: "16:00", offset: null },
       { id: "y", eventId: null, end: false, statusKey: "available", time: "17:00", offset: null }], "2026-10-05", []).rows.map((r) => r.kind),
  ["start", "end", "start"], ["start", "end", "status"]);
expect("an invalid time is refused", run(one("9.00"), "2026-10-05", []).rowProblems, { x: "time" }, {});

// ---- a status no longer in use ------------------------------------------------------------------
// The day above was clocked in "available"; the tenant has since retired it (as Pulse4all did on
// 7 October 2026). Kept rows stay, a changed row needs a current status, the rule is off without a list.
const ACTIVE = new Set(["break", "training"]);
const withList = (rows, base = original) => check(base, rows, "2026-10-05", TZ, LATER, ACTIVE);
expect("kept rows in a retired status send nothing", withList(moved).changes,
  [{ kind: "end", at: "2026-10-05T18:00:00+02:00", supersedes: ID(4) }], []);
const movedRetired = original.map((r) => (r.eventId === ID(3) ? { ...r, time: "11:20" } : r));
expect("a changed row in a retired status is refused", withList(movedRetired).rowProblems, { [ID(3)]: "inactive" }, {});
expect("a row that becomes the start needs a current status",
  withList(original.filter((r) => r.eventId !== ID(1) && r.eventId !== ID(2))).rowProblems, { [ID(3)]: "inactive" }, {});
expect("choosing a current status clears it",
  withList(original.map((r) => (r.eventId === ID(3) ? { ...r, time: "11:20", statusKey: "training" } : r))).changes,
  [{ kind: "status", at: "2026-10-05T11:20:00+02:00", statusKey: "training", supersedes: ID(3) }], []);
expect("without a list the rule is off", run(movedRetired).rowProblems, {}, { [ID(3)]: "inactive" });

// ---- an imported day (addition 0008d) ------------------------------------------------------------
// Two sessions with a gap, loaded in a status the import retired, the gap in break. The editor
// treats the import's rows like any other: kept rows send nothing, a moved end replaces the
// imported end, a removed gap voids both of its rows, and a session row may not be moved while
// it keeps the retired status.
const imp = (id, kind, at, statusKey = null) => ({ ...ev(id, kind, at, statusKey), source: "import", importBatchKey: "legacy-2026" });
const IMP = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const importedDay = [
  imp(IMP(1), "start", "2026-03-06T07:00:00Z", "legacy_session"),
  imp(IMP(2), "status", "2026-03-06T09:00:00Z", "break"),
  imp(IMP(3), "status", "2026-03-06T09:15:00Z", "legacy_session"),
  imp(IMP(4), "end", "2026-03-06T15:30:15Z"),
];
const importedRows = rowsFromEvents(importedDay, TZ);
const onImported = (rows) => check(importedRows, rows, "2026-03-06", TZ, LATER, ACTIVE);
expect("an imported day shows its rows", importedRows.map((r) => `${r.time} ${r.end ? "end" : r.statusKey}`),
  ["08:00 legacy_session", "10:00 break", "10:15 legacy_session", "16:30 end"], []);
expect("kept imported rows send nothing", onImported(importedRows).dayProblems, ["noChange"], []);
expect("a moved end replaces the imported end",
  onImported(importedRows.map((r) => (r.eventId === IMP(4) ? { ...r, time: "16:00" } : r))).changes,
  [{ kind: "end", at: "2026-03-06T16:00:00+01:00", supersedes: IMP(4) }], []);
expect("a removed gap voids both of its rows",
  onImported(importedRows.filter((r) => r.eventId !== IMP(2) && r.eventId !== IMP(3))).changes,
  [{ kind: "void", supersedes: IMP(2) }, { kind: "void", supersedes: IMP(3) }], []);
expect("a moved session row needs a current status",
  onImported(importedRows.map((r) => (r.eventId === IMP(3) ? { ...r, time: "10:20" } : r))).rowProblems,
  { [IMP(3)]: "inactive" }, {});

// ---- sessions (addition 0008zp) -------------------------------------------------------------------
// A split shift: 09:00 to 13:00, out, 17:00 to 21:00 (Madrid, +02:00 on 5 October 2026)
const SES = (n) => `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`;
const splitDay = [
  ev(SES(1), "start", "2026-10-05T07:00:00Z", "available"),
  ev(SES(2), "status", "2026-10-05T09:00:00Z", "break"),
  ev(SES(3), "status", "2026-10-05T09:15:00Z", "available"),
  ev(SES(4), "end", "2026-10-05T11:00:00Z"),
  ev(SES(5), "start", "2026-10-05T15:00:00Z", "available"),
  ev(SES(6), "end", "2026-10-05T19:00:00Z"),
];
const splitRows = rowsFromEvents(splitDay, TZ);
const onSplit = (rows) => check(splitRows, rows, "2026-10-05", TZ, LATER);
expect("a session's clock-in is a start again", onSplit(splitRows).rows.map((r) => r.kind),
  ["start", "status", "status", "end", "start", "end"], ["start", "status", "status", "end", "status", "end"]);
expect("an unchanged day of two sessions sends nothing", onSplit(splitRows).dayProblems, ["noChange"], []);
expect("the second clock-in moved replaces it",
  onSplit(splitRows.map((r) => (r.eventId === SES(5) ? { ...r, time: "17:30" } : r))).changes,
  [{ kind: "start", at: "2026-10-05T17:30:00+02:00", statusKey: "available", supersedes: SES(5) }],
  [{ kind: "status", at: "2026-10-05T17:30:00+02:00", statusKey: "available", supersedes: SES(5) }]);
expect("removing the first clock-out merges the sessions: the clock-in becomes a status",
  onSplit(splitRows.filter((r) => r.eventId !== SES(4))).changes,
  [{ kind: "void", supersedes: SES(4) }, { kind: "status", at: "2026-10-05T15:00:00Z", statusKey: "available", supersedes: SES(5) }],
  [{ kind: "void", supersedes: SES(4) }]);
expect("a status that becomes a clock-out and one that becomes a clock-in replace their events",
  run(original.map((r) => (r.eventId === ID(2) ? { ...r, end: true, statusKey: null } : r))).changes,
  [{ kind: "end", at: "2026-10-05T09:00:00Z", supersedes: ID(2) },
   { kind: "start", at: "2026-10-05T09:15:00Z", statusKey: "available", supersedes: ID(3) }],
  [{ kind: "end", at: "2026-10-05T09:00:00Z", supersedes: ID(2) }]);
expect("a new row at a clock-out's minute is refused",
  onSplit([...splitRows, { id: "n13", eventId: null, end: false, statusKey: "available", time: "13:00", offset: null }]).rowProblems,
  { n13: "atEnd" }, {});
const closedAtLast = [
  ev(SES(11), "start", "2026-10-05T07:00:00Z", "available"),
  ev(SES(12), "status", "2026-10-05T17:12:00Z", "break"),
  { ...ev(SES(13), "end", "2026-10-05T17:12:00Z"), source: "system", recordedAt: "2026-10-05T19:00:00Z" },
];
const closedRows = rowsFromEvents(closedAtLast, TZ);
expect("an untouched status at the clock-out's minute stays a status", check(closedRows, closedRows, "2026-10-05", TZ, LATER).dayProblems,
  ["noChange"], ["atEnd"]);
// Seconds the minute field cannot show (the review of 3 November 2026): out at 12:00:10, in again at 12:00:40
const inMinute = [
  ev(SES(21), "start", "2026-10-05T07:00:00Z", "available"),
  ev(SES(22), "end", "2026-10-05T10:00:10Z"),
  ev(SES(23), "start", "2026-10-05T10:00:40Z", "available"),
  ev(SES(24), "end", "2026-10-05T15:00:00Z"),
];
const inMinuteRows = rowsFromEvents(inMinute, TZ);
const onInMinute = check(inMinuteRows, inMinuteRows, "2026-10-05", TZ, LATER);
expect("a clock-in again in the clock-out's minute opens without a problem",
  [onInMinute.rows.map((r) => r.kind), onInMinute.rowProblems, onInMinute.dayProblems],
  [["start", "end", "start", "end"], {}, ["noChange"]], [["start", "end", "status", "end"], { [SES(23)]: "atEnd" }, ["endAfterEnd"]]);
expect("a moved row keeps the seconds of the rows it does not touch",
  check(inMinuteRows, inMinuteRows.map((r) => (r.eventId === SES(24) ? { ...r, time: "18:00" } : r)), "2026-10-05", TZ, LATER).changes,
  [{ kind: "end", at: "2026-10-05T18:00:00+02:00", supersedes: SES(24) }], []);
// A clock-out retimed into the minute of an untouched row with seconds: the stored order decides
const split2 = rowsFromEvents([
  ev(SES(31), "start", "2026-10-05T05:00:00Z", "available"),
  ev(SES(32), "end", "2026-10-05T10:00:00Z"),
  ev(SES(33), "start", "2026-10-05T11:00:30Z", "available"),
  ev(SES(34), "end", "2026-10-05T15:00:00Z"),
], TZ);
const endTo1300 = check(split2, split2.map((r) => (r.eventId === SES(32) ? { ...r, time: "13:00" } : r)), "2026-10-05", TZ, LATER);
expect("a clock-out moved to the minute before a clock-in at 13:00:30 stays valid",
  [endTo1300.rows.map((r) => r.kind), endTo1300.rowProblems, endTo1300.changes],
  [["start", "end", "start", "end"], {}, [{ kind: "end", at: "2026-10-05T13:00:00+02:00", supersedes: SES(32) }]],
  [["start", "status", "end", "end"], {}, []]);
const withSeconds = rowsFromEvents([
  ev(SES(41), "start", "2026-10-05T05:00:00Z", "available"),
  ev(SES(42), "status", "2026-10-05T08:00:30Z", "break"),
  ev(SES(43), "end", "2026-10-05T15:00:00Z"),
], TZ);
expect("a clock-out moved before a status at 10:00:30: that status clocks in again, at its stored instant",
  check(withSeconds, withSeconds.map((r) => (r.eventId === SES(43) ? { ...r, time: "10:00" } : r)), "2026-10-05", TZ, LATER).changes,
  [{ kind: "end", at: "2026-10-05T10:00:00+02:00", supersedes: SES(43) },
   { kind: "start", at: "2026-10-05T08:00:30Z", statusKey: "break", supersedes: SES(42) }],
  [{ kind: "end", at: "2026-10-05T10:00:00+02:00", supersedes: SES(43) }]);
expect("removing the day's first clock-in: the status after it clocks in, sent first",
  run(original.filter((r) => r.eventId !== ID(1))).changes,
  [{ kind: "start", at: "2026-10-05T09:00:00Z", statusKey: "break", supersedes: ID(2) }, { kind: "void", supersedes: ID(1) }],
  [{ kind: "void", supersedes: ID(1) }, { kind: "start", at: "2026-10-05T09:00:00Z", statusKey: "break", supersedes: ID(2) }]);
expect("Add day with two sessions starts with the first clock-in",
  run([{ id: "a1", eventId: null, end: true, statusKey: null, time: "21:00", offset: null },
       { id: "a2", eventId: null, end: false, statusKey: "available", time: "17:00", offset: null },
       { id: "a3", eventId: null, end: true, statusKey: null, time: "13:00", offset: null },
       { id: "a4", eventId: null, end: false, statusKey: "available", time: "09:00", offset: null }], "2026-10-02", []).changes
    .map((c) => `${c.kind} ${c.at.slice(11, 16)}`),
  ["start 09:00", "end 13:00", "start 17:00", "end 21:00"], ["start 09:00", "start 17:00", "end 13:00", "end 21:00"]);

// ---- Hours market (addition 0009zo, D5) ----------------------------------------------------------
// Each start or status row carries its market; a changed market replaces its event like any change, and every start or
// status change of the editor says its market (none included); a clock-out carries none
const marketDay = [
  { ...ev(ID(1), "start", "2026-10-05T07:00:00Z", "available"), hoursMarket: "NL" },
  { ...ev(ID(2), "status", "2026-10-05T09:00:00Z", "break"), hoursMarket: "NL" },
  { ...ev(ID(3), "end", "2026-10-05T15:30:00Z"), hoursMarket: null },
];
const marketRows = rowsFromEvents(marketDay, TZ);
expect("hours market: rows carry the market each event was booked under", marketRows.map((r) => r.hoursMarket), ["NL", "NL", null], ["NL", "NL", "NL"]);
expect("hours market: unchanged rows send nothing", run(marketRows, "2026-10-05", marketRows).dayProblems, ["noChange"], []);
const reMarketed = marketRows.map((r) => (r.eventId === ID(2) ? { ...r, hoursMarket: "DE" } : r));
expect("hours market: a changed market alone replaces its event, under the new market", run(reMarketed, "2026-10-05", marketRows).changes,
  [{ kind: "status", at: "2026-10-05T09:00:00Z", statusKey: "break", hoursMarket: "DE", supersedes: ID(2) }],
  [{ kind: "status", at: "2026-10-05T09:00:00Z", statusKey: "break", hoursMarket: "NL", supersedes: ID(2) }]);
const cleared = marketRows.map((r) => (r.eventId === ID(1) ? { ...r, hoursMarket: null } : r));
expect("hours market: No market is sent as null, never left out", run(cleared, "2026-10-05", marketRows).changes,
  [{ kind: "start", at: "2026-10-05T07:00:00Z", statusKey: "available", hoursMarket: null, supersedes: ID(1) }],
  [{ kind: "start", at: "2026-10-05T07:00:00Z", statusKey: "available", supersedes: ID(1) }]);
const marketAdded = [...marketRows, { id: "m1", eventId: null, end: false, statusKey: "available", time: "12:00", offset: null, hoursMarket: "DE" }];
expect("hours market: a new row books under its market; a clock-out carries none", [
  run(marketAdded, "2026-10-05", marketRows).changes,
  run(marketRows.map((r) => (r.end ? { ...r, time: "17:45", hoursMarket: "DE" } : r)), "2026-10-05", marketRows).changes,
], [
  [{ kind: "status", at: "2026-10-05T12:00:00+02:00", statusKey: "available", hoursMarket: "DE" }],
  [{ kind: "end", at: "2026-10-05T17:45:00+02:00", supersedes: ID(3) }],
], [
  [{ kind: "status", at: "2026-10-05T12:00:00+02:00", statusKey: "available" }],
  [{ kind: "end", at: "2026-10-05T17:45:00+02:00", hoursMarket: "DE", supersedes: ID(3) }],
]);

// ---- Remove day (addition 0009g) -----------------------------------------------------------------
// Offered in the Correct dialog of someone else's day with an effective event, disabled while the day is open; a
// refusal of the route reads as the problem the dialog names
const offer = (p) => removeDayState({ mode: "correct", personId: "p1", meId: "me", rows: 3, open: false, ...p });
expect("Remove day: offered on someone else's ended day", offer({}), "enabled", "hidden");
expect("Remove day: never on the viewer's own day", offer({ personId: "me" }), "hidden", "enabled");
expect("Remove day: on the own day for a holder of workday.correct_own (addition 0010e)",
  [offer({ personId: "me", mayCorrectOwn: true }), offer({ personId: "me", mayCorrectOwn: true, open: true }), offer({ mayCorrectOwn: true })],
  ["enabled", "disabled", "enabled"], ["hidden", "hidden", "enabled"]);
expect("Remove day: not in Add day, not on a day without rows",
  [offer({ mode: "add" }), offer({ rows: 0 })], ["hidden", "hidden"], ["enabled", "enabled"]);
expect("Remove day: disabled while the day is open", offer({ open: true }), "disabled", "enabled");
expect("Remove day: the route's refusals as the dialog's problems",
  [removeProblemOf(403, "not_permitted"), removeProblemOf(404, "not_found"), removeProblemOf(409, "day_removed"),
   removeProblemOf(409, "day_open"), removeProblemOf(400, "invalid_reason"), removeProblemOf(500, "database_error"),
   removeProblemOf(409, undefined)],
  ["notPermitted", "notFound", "removed", "open", "reason", "failed", "failed"],
  ["notPermitted", "notFound", "open", "removed", "reason", "failed", "failed"]);

const passed = results.filter(Boolean).length;
const n = results.length;
if (PROVOKE) {
  console.log(passed === 0 ? `\nALL ${n} PROVOKED CHECKS FAILED, as they must` : `\n${passed} of ${n} checks did not fail when provoked`);
  process.exit(passed === 0 ? 0 : 1);
}
console.log(passed === n ? `\nALL ${n} PASS` : `\n${n - passed} of ${n} FAILED`);
process.exit(passed === n ? 0 : 1);
