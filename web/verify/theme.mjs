/**
 * Verifier: the running app uses only Pulse4all tokens (Pulse4all-Style.md
 * sections 2, 3 and 7): Montserrat is the only typeface, headings are Deep Blue
 * Heading, body text is Inkt Body, and every colour painted on screen comes
 * from the palette, SVG fills and strokes of the charts included. Also checks the
 * stylesheet removes Tailwind's default palette, so an off-brand class fails at
 * build time. The Dashboard is checked as the test supervisor, so its charts render;
 * My day is checked without a day (the Clock in card) and, as Agent Two after the
 * start route, with the clock and the status buttons; the Live board as the supervisor; People
 * (the Team screen, 0004) as the admin. The intake reports (B11): Speed to lead, Intake and Data quality
 * as the manager, Intake and the Dashboard's Intake row for a tenant without telephony or a shop;
 * since addition 0008i Inbound (by day as the manager, by hour as the analyst) and the Live board of a
 * tenant without telephony; on Inbound, the Live board and the telephony connection's Sources page every
 * table per docs/style/Pulse4all-Style.md 7.6 and 3.3 (header row, 14px cells at line-height 1.4, rows
 * of at least 40px, zebra rows). Since addition 0008j Calls (by day as the manager, by market as the
 * analyst, and for a tenant without telephony) and Calls per agent with a person's row and the not-linked
 * row opened, their tables per 7.6 and 3.3 as well. Since addition 0008p Forms (by day as the manager, by week as
 * the analyst), the Sources list with its form categories and the CRM connection's page, their tables too. Since
 * addition 0008t Email (by day as the manager, by week as the analyst, and for a tenant without email) and Email
 * per agent with a person's hours and the not-linked row opened; the CRM connection's page now holds its email
 * section (inboxes, mailboxes, channels). Since addition 0008u First orders (by day, week, market and level, and for a
 * tenant without an order pipeline) and Orders per person; the CRM connection's page now holds the order pipeline
 * switch and the stage outcomes. Since addition 0008v Campaign monitoring and a journey's page with its placeholders. Since
 * addition 0008y Attempts per deal (by day as the manager, by pipeline as the analyst, and for the invest tenant) and
 * Attempts per agent, their tables too. Since addition 0008zb Funnel (by week as the manager, by day as the reader) and
 * Cancellations, their bars and tables; the Sources list now holds the record kinds, and the CRM connection's page the
 * stages' read times, the reasons with their data-quality flags and the record kind rules.
 * On those report pages one header hint is opened by keyboard focus first, so the hint panel is
 * checked with the rest (palette, Montserrat), and its text must be Inkt Body on white like the
 * body text (12 October 2026). Since 16 October 2026 the rail folded to icons (cookie cma-rail) on
 * Welcome and Inbound, the hidden keycaps (cma-hints), the breadcrumbs, and the admin previewing as agent
 * (cma-preview-role: the banner and the select) on Welcome and My account. Since the IT audit of 17 October
 * 2026 no visible element is set in capitals by CSS (text-transform: uppercase) except a two-letter code such
 * as a market (style guide rule 4: the copy verifier cannot see a transform). Since 15 November 2026 (backlog CMA-076)
 * Next.js's dev overlay (the nextjs-portal element and its contents) is skipped, so it passes against `next dev` too.
 *
 *   BASE=http://localhost:8080 node verify/theme.mjs             expect PASS
 *   BASE=http://localhost:8080 node verify/theme.mjs --provoke   injects an
 *       off-palette element in capitals and a stray font, greys out one hint panel and sets one Inbound table
 *       back to line-height 1.6, expect FAIL, exit 1
 *
 * Needs the app running with mock sign-in and Playwright's Chromium installed
 * (npx playwright install chromium). Written for mock data, where every page holds its rows; against api data (dev,
 * tools/runners/n07e-dev.sh) a check that needs data the page does not hold (a person's row to open, a table, a header
 * hint) is left out with a "note" line when the page says why (the no-access or not-found page, a not-connected or
 * empty state by its test id, or a visible paragraph in main whose whole text is one of src/lib/copy.ts's empty states,
 * such as "No deals in this period"), and the PASS line counts them: never a pass in silence; any other absence, and in
 * mock data every absence, stays a problem (1 December 2026: dev's Newco has no telephony connection, so Calls per agent
 * shows "No telephony connected" and has no row to open; 2 December 2026: eight reports on dev lacked their table, rows
 * or hint, read from their code as their period's empty state, such as "No deals in this period"). On api data the three mock connections' pages are opened at the tenant's own connection of the same kind
 * (crm, telephony, commerce), read from /api/v1/configuration/sources as the admin; a kind the tenant lacks is a note,
 * an unreadable list a problem. What a page paints is checked on either.
 *
 *   node verify/theme.mjs --self-test             no server: proves those branches on fixed markup in Chromium (mock
 *       strict, api with a reason a note, api without one a problem, the connections by kind), expect PASS
 *   node verify/theme.mjs --self-test --provoke   runs the api empty-state case as mock data, expect FAIL, exit 1
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

/** Since night N06 every page route streams its skeleton first (loading.tsx): wait until the page has replaced it */
async function settle(page) {
  await page.waitForSelector("[data-route-skeleton]", { state: "detached", timeout: 30000 }).catch(() => {});
}

const BASE = process.env.BASE ?? "http://localhost:8080";
const provoke = process.argv.includes("--provoke");
const selfTest = process.argv.includes("--self-test");
const problems = [];
/** The checks left out on api data, each printed as a note and counted in the PASS line */
const leftOut = [];
// The server's data mode from its health answer: mock unless it says api (a server that does not answer fails below);
// the self-test sets it per case
let dataMode = selfTest ? "mock" : (await fetch(BASE + "/api/health").then((r) => r.json()).catch(() => null))?.data === "api" ? "api" : "mock";

/**
 * The copy key of a page's empty state, whose text a report shows in place of its table, rows or figures when the period
 * holds nothing: `empty` only, never a part's own (`formsEmpty`, `noDecided`, ...), which can stand beside a page that
 * holds data, so it never excuses an absence elsewhere on the page. 2 December 2026: on dev's api data Intake, Forms,
 * Email, Email per agent, First orders, Orders per person, Attempts and Attempts per agent lacked their table, rows or
 * header hint, and their code renders their `empty` text then (inferred from the code and the problems' shape; the
 * next dev run prints the text in each note). A text with a placeholder is left out: it is never shown as written
 */
const EMPTY_KEY = /^empty$/;
/** Every empty-state text of src/lib/copy.ts, English and Dutch; read on api data only (mock data never needs it) */
async function readEmptyTexts() {
  // Node 22.18 and later load a .ts module by stripping its types (layout.mjs passes --experimental-strip-types;
  // n07e-dev.sh checks the version before it starts)
  const { copy } = await import("../src/lib/copy.ts");
  const out = new Set();
  const walk = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string") { if (EMPTY_KEY.test(k) && !v.includes("{")) out.add(v.trim()); }
      else if (v && typeof v === "object") walk(v);
    }
  };
  for (const language of Object.values(copy)) walk(language);
  return [...out];
}
let emptyTexts = [];
/**
 * Why a page holds no data, when it says so itself: the no-access page (an identity the server lacks), the not-found
 * page (a record it lacks), a part's not-connected state (a source the tenant lacks), a list's empty state by its test
 * id, or a visible paragraph in main whose whole text is one of the copy's empty states ("No deals in this period");
 * else null
 */
async function dataState(page) {
  if (new URL(page.url()).pathname === "/no-access") return "the no-access page";
  return page.evaluate((texts) => {
    if (document.querySelector('[data-testid="not-found-page"]')) return "the not-found page";
    const shown = document.querySelector('main [data-testid$="not-connected"], main [data-testid$="-empty"]');
    if (shown) return shown.getAttribute("data-testid");
    const said = new Set(texts);
    for (const el of document.querySelectorAll("main p")) {
      const text = (el.textContent ?? "").trim();
      if (el.getClientRects().length > 0 && said.has(text)) return `its empty state "${text}"`;
    }
    return null;
  }, emptyTexts);
}
/**
 * A check whose data the page does not hold: a note on api data when the page says why (dataState), a problem otherwise
 * and always on mock data, so a page that lost its table or rows for another reason still fails the gate
 */
async function absent(page, text) {
  const why = dataMode === "api" ? await dataState(page) : null;
  if (why) leftOut.push(`${text} (the page shows ${why})`);
  else problems.push(text);
}

/**
 * The mock's connections, one per kind (src/lib/data/mock.ts, mockSource): on api data their pages are opened at the
 * tenant's own connection of that kind, read from its Sources list, since the mock ids exist only in mock data
 * (2 December 2026: dev showed "This connection does not exist" for c001 and c002 and failed on their tables)
 */
const MOCK_CONNECTIONS = {
  "00000000-0000-7000-8000-00000000c001": "crm",
  "00000000-0000-7000-8000-00000000c002": "telephony",
  "00000000-0000-7000-8000-00000000c003": "commerce",
};
/** The tenant's first connection of each kind, an active one first (its kind, else the kind its rows imply); null when the list is not a list */
function connectionsByKind(list) {
  if (!Array.isArray(list)) return null;
  const out = {};
  for (const c of [...list].sort((a, b) => Number(!!b?.isActive) - Number(!!a?.isActive))) {
    const kind = c?.kind ?? c?.heldKinds?.[0] ?? null;
    if (kind && typeof c.id === "string" && !out[kind]) out[kind] = c.id;
  }
  return out;
}
/**
 * Where a page entry opens: its own path, or on api data a mock connection's page at the tenant's own connection of that
 * kind, printed as `/configuration/sources/<the tenant's <kind> connection>` (the id is never printed). `skip` is set
 * when the page is not opened: "note" for a kind the tenant lacks, "problem" for an unreadable Sources list (that
 * problem is pushed once, before the loop)
 */
function connectionTarget(path, subject, connections, mode) {
  const kind = MOCK_CONNECTIONS[path.replace("/configuration/sources/", "")];
  if (!kind || mode !== "api") return { path, url: path };
  const shown = `/configuration/sources/<the tenant's ${kind} connection>`;
  if (connections === null) return { path: shown, skip: "problem" };
  if (!connections[kind]) return { path: shown, skip: "note", text: `${shown} as ${subject}: not checked (the tenant's Sources list holds no ${kind} connection)` };
  return { path: shown, url: `/configuration/sources/${connections[kind]}` };
}

// --self-test: proves the api-data branches on fixed markup in Chromium, without a server. --provoke runs the
// "empty state on api data" case as mock data while still expecting a note: expect FAIL, exit 1
if (selfTest) {
  const cases = [];
  const expect = (name, ok) => cases.push([name, ok]);
  let copy;
  try {
    emptyTexts = await readEmptyTexts();
    ({ copy } = await import("../src/lib/copy.ts"));
  } catch (e) {
    console.log(`FAIL src/lib/copy.ts could not be loaded (Node 22.18 or later strips its types; this is ${process.version}): ${e.message}`);
    console.log("theme self-test: FAIL (the copy)");
    process.exit(1);
  }
  const en = copy.en;
  // the eight reports' page-level empty states that dev's 19 report problems point to (read from their code), and one in Dutch
  const inferred = [en.intake.empty, en.forms.empty, en.email.empty, en.emailPerAgent.empty, en.firstOrders.empty, en.ordersPerPerson.empty,
    en.attempts.empty, en.attemptsPerAgent.empty, copy.nl.forms.empty];
  const missing = inferred.filter((x) => !emptyTexts.includes(x));
  expect(`the copy's empty states hold the eight reports' ${inferred.length - 1} texts and Forms' in Dutch${missing.length ? `; missing ${missing.join(", ")}` : ""}`, missing.length === 0);
  expect("a part's own empty state is no page's reason (formsEmpty, noDecided not read)", !emptyTexts.includes(en.attempts.noDecided) && !emptyTexts.includes(en.configSources.formsEmpty));
  expect("no empty-state text carries a placeholder", emptyTexts.every((x) => !x.includes("{")));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const run = async (mode, html) => {
    dataMode = mode;
    problems.length = 0;
    leftOut.length = 0;
    await page.setContent(`<!doctype html><html><body>${html}</body></html>`);
    await absent(page, "a check");
    return { problem: problems.length === 1 && leftOut.length === 0, note: leftOut[0] ?? null };
  };
  const forms = `<main><h1>Forms</h1><div><p>${en.forms.empty}</p></div></main>`;
  let r = await run("mock", forms);
  expect("mock data: an empty state is still a problem (strict)", r.problem);
  r = await run(provoke ? "mock" : "api", forms);
  expect(`api data: the empty state "${en.forms.empty}" is a note naming it`, r.note === `a check (the page shows its empty state "${en.forms.empty}")`);
  r = await run("api", `<main><p>${en.attempts.empty}</p><p>${en.attempts.noDecided}</p></main>`);
  expect("api data: Attempts' empty state is a note", r.note?.includes(`"${en.attempts.empty}"`) === true);
  r = await run("api", `<main><h1>Attempts per deal</h1><p>${en.attempts.noDecided}</p></main>`);
  expect("api data: a part's own empty state alone (no deal won or lost) is no reason, a problem", r.problem);
  r = await run("api", `<main><h1>Forms</h1><p>Submissions per day</p></main>`);
  expect("api data: no reason on the page is a problem", r.problem);
  r = await run("api", `<main><p style="display:none">${en.forms.empty}</p></main>`);
  expect("api data: a hidden empty state is no reason, a problem", r.problem);
  r = await run("api", `<nav><p>${en.forms.empty}</p></nav><main><h1>Forms</h1></main>`);
  expect("api data: an empty state outside main is no reason, a problem", r.problem);
  r = await run("api", `<main><p>${en.forms.empty} and more</p></main>`);
  expect("api data: an empty-state text inside a longer paragraph is no reason, a problem", r.problem);
  r = await run("api", `<main><p data-testid="calls-not-connected">No telephony connected</p></main>`);
  expect("api data: a not-connected state is a note (as before)", r.note === "a check (the page shows calls-not-connected)");
  r = await run("api", `<div data-testid="not-found-page">Not found</div>`);
  expect("api data: the not-found page is a note (as before)", r.note === "a check (the page shows the not-found page)");
  await browser.close();
  const list = [
    { id: "t-old", kind: "crm", isActive: false }, { id: "t-crm", kind: "crm", isActive: true },
    { id: "t-shop", kind: null, heldKinds: ["commerce"], isActive: true }, { id: "t-none", kind: null, heldKinds: [], isActive: true },
  ];
  const byKind = connectionsByKind(list);
  expect("connections: the active crm connection, the commerce one by its rows, no telephony", byKind.crm === "t-crm" && byKind.commerce === "t-shop" && byKind.telephony === undefined);
  expect("connections: an answer that is not a list reads as unreadable (a problem in the run)", connectionsByKind({ error: {} }) === null && connectionsByKind(undefined) === null);
  expect("connections: every mock id maps to a kind", Object.values(MOCK_CONNECTIONS).join() === "crm,telephony,commerce");
  const c001 = "/configuration/sources/00000000-0000-7000-8000-00000000c001", c002 = "/configuration/sources/00000000-0000-7000-8000-00000000c002";
  let t = connectionTarget(c001, "admin", byKind, "mock");
  expect("connections: mock data opens the mock id as written", t.url === c001 && t.path === c001 && !t.skip);
  t = connectionTarget(c001, "admin", byKind, "api");
  expect("connections: api data opens the tenant's crm connection and prints no id", t.url === "/configuration/sources/t-crm" && !t.path.includes("t-crm") && !t.skip);
  t = connectionTarget(c002, "admin", byKind, "api");
  expect("connections: api data, a kind the tenant lacks is a note", t.skip === "note" && t.text?.includes("holds no telephony connection") === true && !t.url);
  t = connectionTarget(c001, "admin", null, "api");
  expect("connections: api data, an unreadable Sources list is a problem", t.skip === "problem" && !t.url);
  t = connectionTarget("/reports/forms?range=month", "manager", byKind, "api");
  expect("connections: any other page opens as written", t.url === "/reports/forms?range=month" && !t.skip);
  for (const [name, ok] of cases) console.log(`${ok ? "OK  " : "FAIL"} ${name}`);
  const failed = cases.filter(([, ok]) => !ok).length;
  console.log(failed === 0 ? `theme self-test: PASS (${cases.length} cases)` : `theme self-test: FAIL (${failed} of ${cases.length} cases)`);
  process.exit(failed === 0 ? 0 : 1);
}
if (dataMode === "api") {
  try {
    emptyTexts = await readEmptyTexts();
  } catch (e) {
    // without the texts every empty state stays a problem (strict), and this says why
    problems.push(`the empty states could not be read from src/lib/copy.ts (Node 22.18 or later loads it): ${e.message}`);
  }
}

const palette = new Set([
  "#ffffff", "#fffdf6", "#fdfbf1", "#eaf4fc", "#e3eefd", "#9ecff5", "#3b6fb3", "#265ba4", "#2e61a6",
  "#27ae6f", "#f4d9d0", "#0b133d", "#1c2127", "#666666", "#c98a1b", "#fbf1dc", "#b8433c", "#f8e4e1",
  "#e6f6ee", "#f3f4f6", "#d9e2ec", "#5b6472",
  // Assets → Fleet management's Not monitored (addition 0009t, decision D8 of 16 November 2026)
  "#c3cad3",
  // Success text: success in words on white (Speed to lead's goal status line, addition 0009zu; Martin, 24 November 2026)
  "#1d7a4f",
]);

function rgbToHex(rgb) {
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  if (m[4] !== undefined && Number(m[4]) === 0) return "transparent";
  return "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
}

// Static: the stylesheet must drop Tailwind's default colours
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
// the steps of the cohort heatmap's one-hue scale (src/lib/active.ts heatColour): a whole percent between its two ends
const heatScale = new Set(Array.from({ length: 101 }, (_, p) => "#" + [[0xea, 0x26], [0xf4, 0x5b], [0xfc, 0xa4]].map(([from, to]) => Math.round(from + ((to - from) * p) / 100).toString(16).padStart(2, "0")).join("")));
if (!css.includes("--color-*: initial")) problems.push("globals.css does not remove Tailwind's default palette");
for (const hex of css.matchAll(/#[0-9a-f]{6}\b/gi)) {
  if (!palette.has(hex[0].toLowerCase())) problems.push(`globals.css: colour ${hex[0]} is not in the palette`);
}

/**
 * The mock's urgent fixture message pops up for every identity but the first one to poll the inbox, and
 * its dialog holds the focus, so a header hint could never open on a fresh server for the others (seen on
 * main, 13 October 2026). Acknowledge it first for the identities read here, as a person would.
 */
async function acknowledgeUrgent(subject) {
  const r = await fetch(`${BASE}/api/v1/me/messages`, { headers: { "x-cma-mock-subject": subject } }).catch(() => null);
  const list = (await r?.json().catch(() => null))?.data?.messages ?? [];
  for (const m of list) {
    if (m.urgency === "urgent" && !m.acknowledgedAt) {
      await fetch(`${BASE}/api/v1/me/messages/${m.id}/ack`, { method: "POST", headers: { "x-cma-mock-subject": subject, "x-cma-request": "1" } });
    }
  }
}
for (const subject of ["manager", "supervisor", "admin", "analyst", "invest-analyst"]) await acknowledgeUrgent(subject);
// The security headers (next.config.ts): the first CSP step of the IT audit of 17 October 2026 on a page, a
// route and the proxy's own answer alike; since brief N07 (WP8, 25 November 2026) an answer proxy.ts passes on carries
// step 2 in front of it, script-src with a per-request nonce (src/lib/csp.ts; verify:csp checks it in full), and the
// proxy's own answer (here its 400) step 1 alone; provoked, the expected policy is a different one
{
  const step1 = provoke ? "frame-ancestors 'self'" : "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
  const step2 = (p) => new RegExp(`^script-src 'self' 'nonce-[A-Za-z0-9+/=]{24}' 'strict-dynamic' 'sha256-[A-Za-z0-9+/=]{44}'; ${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  for (const [path, headers, passed] of [["/", { "x-cma-mock-subject": "agent-two" }, true], ["/api/v1/me", { "x-cma-mock-subject": "agent-two" }, true], ["/day", { "x-cma-mock-subject": "no-such-person-" + "x".repeat(70) }, false]]) {
    const r = await fetch(BASE + path, { headers, redirect: "manual" });
    const csp = r.headers.get("content-security-policy");
    if (passed ? !step2(step1).test(csp ?? "") : csp !== step1) problems.push(`${path}: content-security-policy is ${JSON.stringify(csp)}, not ${passed ? "step 2 with a nonce, then " : ""}${JSON.stringify(step1)}`);
    if (r.headers.get("x-content-type-options") !== "nosniff") problems.push(`${path}: x-content-type-options is not nosniff`);
    if (r.headers.get("x-frame-options") !== "DENY") problems.push(`${path}: x-frame-options is not DENY`);
  }
}
const b = await chromium.launch();
const pages = [
  { path: "/" }, { path: "/day" }, { path: "/day", subject: "agent-two", start: true },
  { path: "/hours" }, { path: "/team/hours" },
  { path: "/reports/dashboard?range=month", subject: "supervisor" },
  { path: "/live/newco", subject: "supervisor", tables: true },
  { path: "/team/people", subject: "admin" },
  { path: "/roster/planner", subject: "manager" },
  { path: "/roster/planner/print", subject: "manager" },
  { path: "/schedule" },
  { path: "/messages" }, { path: "/messages/send", subject: "supervisor" },
  // My account (0005b): with teams and skills, and for someone without a clock
  { path: "/account" }, { path: "/account", subject: "analyst" },
  // The configuration screens (0005a), as the admin
  { path: "/configuration/statuses", subject: "admin" }, { path: "/configuration/teams", subject: "admin" },
  { path: "/configuration/absences", subject: "admin" }, { path: "/configuration/exports", subject: "admin" },
  { path: "/configuration/app-links", subject: "admin" },
  // Sources, a connection of each kind, Markets and Alert rules (addition 0008e), as the admin
  { path: "/configuration/sources", subject: "admin" },
  { path: "/configuration/sources/00000000-0000-7000-8000-00000000c001", subject: "admin" },
  { path: "/configuration/sources/00000000-0000-7000-8000-00000000c002", subject: "admin", tables: true },
  { path: "/configuration/sources/00000000-0000-7000-8000-00000000c003", subject: "admin" },
  { path: "/configuration/markets", subject: "admin" },
  { path: "/configuration/alert-rules", subject: "admin" },
  // The metric catalog (Configuration → Metrics): the page as the admin
  { path: "/configuration/metrics", subject: "admin" },
  // System health (addition 0008r), as the admin
  { path: "/configuration/health", subject: "admin" },
  // The intake reports (B11): as the manager (every figure), and the tenant without telephony or a shop
  { path: "/reports/speed-to-lead?range=month&group=agent", subject: "manager" },
  { path: "/reports/intake?range=month", subject: "manager" },
  { path: "/reports/intake?range=month", subject: "invest-analyst" },
  { path: "/reports/data-quality", subject: "manager" },
  { path: "/reports/dashboard?range=month", subject: "invest-analyst" },
  // Inbound and the Live board's inbound part (addition 0008i): the reasons' series and the bars. The board of a tenant
  // without telephony left with addition 0008zv: that tenant (the invest analyst's) has no contact center, so no board
  { path: "/reports/inbound?range=month", subject: "manager", tables: true },
  { path: "/reports/inbound?range=month&group=hour", subject: "analyst", tables: true },
  // Calls and Calls per agent (addition 0008j): the tiles, the bars and the tag table by day and by market,
  // the per-agent table with a person's row and the not-linked row opened, and a tenant without telephony
  { path: "/reports/calls?range=month", subject: "manager", tables: true },
  { path: "/reports/calls?range=month&group=market", subject: "analyst", tables: true },
  { path: "/reports/calls-per-agent?range=month", subject: "manager", tables: true, expand: true },
  // a tenant without telephony: the page says so in words and has no header to explain
  { path: "/reports/calls?range=month", subject: "invest-analyst", noHint: true },
  // Follow-up and Waiting for you (addition 0008o): the tiles, the three tables and the per-person table; the
  // attention filter; the person's own rows
  { path: "/reports/follow-up", subject: "manager", tables: true },
  { path: "/reports/follow-up?state=attention", subject: "supervisor", tables: true },
  { path: "/me/follow-up", tables: true },
  // Forms (addition 0008p): the tiles, the columns, the grouped tables, the resolution bars in the series order,
  // by day as the manager and by week as the analyst; Sources with the form categories and the CRM connection's
  // forms with their polled and category columns
  { path: "/reports/forms?range=month", subject: "manager", tables: true },
  { path: "/reports/forms?range=month&group=week", subject: "analyst", tables: true },
  // Email and Email per agent (addition 0008t): the tiles, the received columns per inbox and per mailbox in the
  // series order, the sent columns, the tables by inbox, mailbox, category and market, waiting and not responding,
  // by day as the manager and by week as the analyst; the per-person table with a person's hours and the
  // not-linked row opened; a tenant without email
  { path: "/reports/email?range=month", subject: "manager", tables: true },
  { path: "/reports/email?range=month&group=week", subject: "analyst", tables: true },
  { path: "/reports/email-per-agent?range=month", subject: "manager", tables: true, expand: true },
  { path: "/reports/email?range=month", subject: "invest-analyst", noHint: true },
  // First orders and Orders per person (addition 0008u): the tiles, the columns in the series order (call center
  // Deep Blue, self-service Leaf Green), the level bars, the tables by market and level, the amounts and the order
  // list with its evidence badges, by day as the manager and by week as the analyst; the per-person table; a tenant
  // without an order pipeline
  { path: "/reports/first-orders?range=month", subject: "manager", tables: true },
  { path: "/reports/first-orders?range=month&group=week", subject: "analyst", tables: true },
  { path: "/reports/first-orders?range=month&group=market", subject: "manager", tables: true },
  { path: "/reports/first-orders?range=month&group=level", subject: "analyst", tables: true },
  { path: "/reports/orders-per-person?range=month", subject: "manager", tables: true },
  // Active (addition 0009l): the tiles, the placeholder cards, the line and bar charts in the series order (the inflow's
  // stack Deep Blue, Light Blue and Border Grey, the outflow Inkt), the heatmap's five blues with white text on the two dark
  // ones only, the markets, the comparison and the list as the manager; split by segment, in euros, by channel as the analyst
  { path: "/reports/active", subject: "manager" },
  { path: "/reports/active?split=segment&amount=eur&survival=channel&cohort=segment&grouping=quarter", subject: "analyst" },
  { path: "/reports/first-orders?range=month", subject: "invest-analyst", noHint: true },
  // Attempts per deal and Attempts per agent (addition 0008y): the tiles with their deltas (Leaf Green better, the error
  // colour worse), the bars per attempt, reach, won rate and time since the last attempt (Deep Blue, Light Blue), the
  // table per group and the deal list with its links, by day as the manager, by pipeline with every counted deal as the
  // analyst; the per-agent table with its bars; a tenant without the per-person switch
  { path: "/reports/attempts?range=month", subject: "manager", tables: true },
  { path: "/reports/attempts?range=month&group=pipeline&attempted=some&outcome=won", subject: "analyst", tables: true },
  { path: "/reports/attempts-per-agent?range=month", subject: "manager", tables: true },
  { path: "/reports/attempts?range=month", subject: "invest-analyst", tables: true },
  // Funnel and Cancellations (addition 0008zb): the tiles with their deltas, the stage bars (Deep Blue), the real reasons
  // and the no-reason and data-quality bars (Light Blue), the tables per stage, pipeline, market, source and week or day,
  // the list without a reason and deals per person, by week as the manager and by day as the reader; the requests per
  // market, reasons and week, the newest requests with their badges
  { path: "/reports/funnel?range=month", subject: "manager", tables: true },
  { path: "/reports/funnel?range=month&group=day", subject: "reader", tables: true },
  { path: "/reports/cancellations?range=month", subject: "manager", tables: true },
  { path: "/reports/cancellations?range=month&group=day", subject: "analyst", tables: true },
  // Reviews (addition 0008ze): the tiles, the bars per rating, link level and invitation event (Deep Blue, the unlinked and
  // the reviews without an event in the neutral hue), the tables per market, week or day and channel, the markets' states
  { path: "/reports/reviews?range=month", subject: "manager", tables: true },
  { path: "/reports/reviews?range=month&group=day", subject: "reader", tables: true },
  // Maintenance (addition 0008zi): the grid with Past due and the months, a figure's device list in the Components view, and a
  // tenant without an asset register
  { path: "/reports/maintenance", subject: "manager", tables: true },
  { path: "/reports/maintenance?view=components&bucket=past_due", subject: "reader", tables: true },
  { path: "/reports/maintenance", subject: "invest-analyst" },
  // Lead cohorts (addition 0008zm): the table by week with its dashes and the chart's lines; by month split per source with the
  // ordered share; a tenant whose deals are never called
  { path: "/reports/lead-cohorts", subject: "manager", tables: true },
  { path: "/reports/lead-cohorts?period=month&split=source&measure=ordered", subject: "reader", tables: true },
  { path: "/reports/lead-cohorts", subject: "invest-analyst", tables: true },
  { path: "/reports/flash", subject: "manager" },
  { path: "/reports/flash?o=subscriptions", subject: "manager", tables: true },
  { path: "/reports/flash?o=data_quality", subject: "reader", tables: true },
  { path: "/reports/flash", subject: "invest-analyst" },
  // Assets → Installed base (addition 0008zw): Flash's Installed base overview on its own page; Reviews' period All
  { path: "/reports/installed-base", subject: "manager", tables: true },
  { path: "/reports/installed-base", subject: "invest-analyst" },
  // the Model filter (addition 0008zy): every table of one model
  { path: "/reports/installed-base?f_model=aed_plus", subject: "manager", tables: true },
  { path: "/reports/reviews?range=all", subject: "manager", tables: true },
  // Campaign monitoring (addition 0008v): the journeys' cards with their status badges and design link, a journey's
  // Muted banner, dashed placeholders and unticked prerequisites; a tenant without journeys
  { path: "/campaigns", subject: "manager" },
  { path: "/campaigns/fca-uk-consumers", subject: "analyst" },
  { path: "/campaigns", subject: "invest-analyst" },
  // The placeholder pages (13 November 2026): the Muted banner, the Neutral and Pending badges, the dashed section; no
  // figure, so no header hint to open
  { path: "/reports/subscriptions", subject: "manager", noHint: true },
  { path: "/reports/payments", subject: "manager", noHint: true },
  { path: "/reports/compliance", subject: "reader", noHint: true },
  { path: "/team/quality-monitoring", subject: "analyst" },
  { path: "/reports/purchase-orders", subject: "manager", noHint: true },
  { path: "/reports/fulfillment", subject: "manager", noHint: true },
  { path: "/reports/storage", subject: "reader", noHint: true },
  // Fleet management, last in Assets: a placeholder since 15 November 2026, the map with the tenant's preview on since
  // addition 0009t (the mock's Pulse4all Subscriptions), in English and Dutch: the country outlines, the markers, the
  // states' colours (Not monitored #C3CAD3, D8); since addition 0009v the badge outside the marker, the list's Items past
  // due badge (Warning surface, E5) and Devices past due's line under the tile (E3), and Devices past due's own list
  { path: "/reports/fleet-management", subject: "manager", noHint: true },
  { path: "/reports/fleet-management", subject: "manager-nl", noHint: true },
  { path: "/reports/fleet-management?f_state=past_due", subject: "manager", noHint: true },
  { path: "/configuration/sources", subject: "admin", tables: true },
  { path: "/configuration/sources/00000000-0000-7000-8000-00000000c001", subject: "admin", tables: true },
  { path: "/logout" }, { path: "/no-access" },
  // The folded rail and the hidden hints (16 October 2026), the admin previewing as agent (the banner, the select)
  { path: "/", cookies: { "cma-rail": "collapsed" } },
  { path: "/reports/inbound?range=month", subject: "manager", cookies: { "cma-rail": "collapsed", "cma-hints": "hidden" }, tables: true },
  { path: "/", subject: "admin", cookies: { "cma-preview-role": "agent" } },
  { path: "/account", subject: "admin", cookies: { "cma-preview-role": "agent" } },
  // Invitations (addition 0008l): the link for an account that is no person yet, open and for another account
  { path: `/invite/${"mock-open-invitation".padEnd(43, "0")}`, subject: "invitee-one" },
  { path: `/invite/${"mock-open-invitation".padEnd(43, "0")}`, subject: "invitee-other" },
];
let hintsChecked = 0;
let tablesChecked = 0;
const hintsSkipped = [];
// On api data the tenant's own connections, read once as the admin (tenant.configure); null when the answer is unreadable
const connections = dataMode === "api"
  ? connectionsByKind(await fetch(`${BASE}/api/v1/configuration/sources`, { headers: { "x-cma-mock-subject": "admin" } })
    .then((r) => (r.ok ? r.json() : null)).then((j) => j?.data).catch(() => null))
  : null;
if (dataMode === "api" && connections === null) problems.push("/api/v1/configuration/sources as admin: the tenant's connections could not be read, so its connection pages are not checked");
for (const entry of pages) {
  const { subject, start, tables, expand, noHint, cookies } = entry;
  // the page opened: the path, or on api data the tenant's own connection of a mock connection's kind (connectionTarget)
  const target = connectionTarget(entry.path, subject, connections, dataMode);
  const { path, url } = target;
  if (target.skip === "note") leftOut.push(target.text);
  if (target.skip) continue;
  // Clock in is an action: open the day through the route, so the page shows the clock
  if (start) await fetch(BASE + "/api/v1/me/day/start", { method: "POST", headers: { "x-cma-mock-subject": subject, "x-cma-request": "1" } });
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    extraHTTPHeaders: subject ? { "x-cma-mock-subject": subject } : {},
  });
  // The frame's preferences and the preview are cookies (16 October 2026); a signed-in browser carries its session
  // (Welcome on open, addition 0008z), so a page opened without the verifiers' header opens as asked, not on Welcome
  await ctx.addCookies(Object.entries({ "cma-session": "1", ...cookies }).map(([name, value]) => ({ name, value, domain: new URL(BASE).hostname, path: "/" })));
  const p = await ctx.newPage();
  // a failed load prints the path as shown, never a connection's id (the error's own text carries the address)
  try {
    await p.goto(BASE + url);
  } catch (e) {
    problems.push(`${path} as ${subject ?? "agent-one"}: the page did not load (${String(e.message).split("\n")[0].replaceAll(url, path)})`);
    await ctx.close();
    continue;
  }
  await settle(p);
  await p.waitForLoadState("networkidle");
  // Calls per agent: open the first person's row and the not-linked row, so their splits are checked too
  if (expand) {
    // Email per agent (addition 0008t): the same with its own row names and the hours per person
    // a row is there only when the period holds that person's calls or email: never waited for (a click on a missing
    // row waited 30 s and stopped the run in dev, 1 December 2026), counted first
    const x = path.startsWith("/reports/email-per-agent") ? "email-agent" : "agent";
    const person = p.locator(`[data-testid="${x}-row"] [data-testid="${x}-toggle"]`).first();
    const notLinked = p.locator(`[data-testid="${x}-not-linked"] [data-testid="${x}-toggle"]`);
    let opened = 0;
    if (await person.count() === 0) await absent(p, `${path} as ${subject}: no person's row to open`);
    else { await person.click(); opened++; }
    if (await notLinked.count() === 0) await absent(p, `${path} as ${subject}: no not-linked row to open`);
    else { await notLinked.click(); opened++; }
    if (opened > 0 && await p.locator(`[data-testid="${x === "agent" ? "agent-split" : "email-agent-hours"}"]`).count() !== opened) problems.push(`${path}: the rows did not open`);
    await p.mouse.move(0, 0);
  }
  // A report page: open one header hint by keyboard focus, so the panel is painted when the colours
  // are read. An urgent alert's dialog holds the focus where one is waiting (the supervisor's), so
  // that page is read without a hint; the other report pages must each show one
  if (path.startsWith("/reports/") && !noHint) {
    const mark = p.locator("main button[data-header-hint]").first();
    if (await mark.count() === 0) await absent(p, `${path} as ${subject}: no header hint to open`);
    else {
      await mark.focus();
      const hint = await p.evaluate((grey) => {
        const m = document.activeElement;
        if (!m?.hasAttribute("data-header-hint")) return document.querySelector("dialog[open]") ? "dialog" : null;
        const panel = document.getElementById(m.getAttribute("aria-describedby") ?? "");
        if (!panel || panel.hidden) return null;
        if (grey) panel.style.color = "#666666";
        const cs = getComputedStyle(panel);
        return { color: cs.color, background: cs.backgroundColor };
      }, provoke && path.startsWith("/reports/data-quality"));
      if (hint === "dialog") hintsSkipped.push(`${path} as ${subject}`);
      else if (!hint) problems.push(`${path}: the header hint does not open on focus`);
      else {
        hintsChecked++;
        if (rgbToHex(hint.color) !== "#1c2127") problems.push(`${path}: hint text is ${rgbToHex(hint.color)}, not Inkt Body like the other text`);
        if (rgbToHex(hint.background) !== "#ffffff") problems.push(`${path}: hint panel is ${rgbToHex(hint.background)}, not white`);
      }
    }
  }
  if (path === "/" && cookies?.["cma-preview-role"] && await p.locator('[data-testid="preview-banner"]').count() !== 1) problems.push(`${path}: the preview banner is missing for the previewing admin`);
  if (cookies?.["cma-rail"] === "collapsed" && Math.round(await p.locator("nav[data-rail-nav]").evaluate((n) => n.getBoundingClientRect().width)) !== 64) problems.push(`${path}: the folded rail is not 64px`);
  if (provoke && path === "/" && !cookies) {
    await p.evaluate(() => {
      const el = document.createElement("p");
      el.textContent = "provoked";
      el.style.cssText = "color:#ff0000;font-family:Georgia,serif;text-transform:uppercase";
      document.querySelector("main")?.appendChild(el);
    });
  }
  const found = await p.evaluate(() => {
    const out = { fonts: new Set(), colours: [], headings: [], body: null, capitals: [] };
    const vis = (el) => el.getClientRects().length > 0;
    // Next.js's dev overlay (the nextjs-portal element and what it holds) is the framework's, never the app's: skipped, so
    // the verifier passes against `next dev` as against a production build, which has no such element (backlog CMA-076)
    const app = (el) => !el.closest("nextjs-portal");
    for (const el of document.querySelectorAll("body *")) {
      if (!vis(el) || !app(el)) continue;
      const cs = getComputedStyle(el);
      out.fonts.add(cs.fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, ""));
      // Capitals by CSS (style guide rule 4): only two-letter codes, such as a team's markets, may be set that way
      if (cs.textTransform === "uppercase" && !/^([A-Za-z]{2})(\s+[A-Za-z]{2})*$/.test(el.textContent?.trim() ?? "")) {
        out.capitals.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`);
      }
      const props = ["color", "backgroundColor", "borderTopColor", "outlineColor"];
      // Chart marks and icons: what an SVG paints is its fill and stroke
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== "svg" && el.tagName.toLowerCase() !== "g") props.push("fill", "stroke");
      for (const prop of props) {
        const cls = typeof el.className === "string" ? el.className : el.className?.baseVal ?? "";
        // a heatmap cell or a swatch of its legend (Customers → Active): its background is a step of the one-hue scale, checked below
        const heat = prop === "backgroundColor" && (el.hasAttribute("data-heat") || el.hasAttribute("data-heat-swatch"));
        out.colours.push([el.tagName.toLowerCase() + (cls ? "." + cls.split(" ")[0] : "") + (heat ? "[heat]" : ""), prop, cs[prop]]);
      }
    }
    for (const h of document.querySelectorAll("h1, h2")) if (vis(h) && app(h)) out.headings.push([h.textContent?.trim().slice(0, 30), getComputedStyle(h).color]);
    out.body = getComputedStyle(document.body).color;
    return { ...out, fonts: [...out.fonts] };
  });
  for (const f of found.fonts) if (!/montserrat/i.test(f)) problems.push(`${path}: typeface "${f}" is not Montserrat`);
  for (const c of found.capitals) problems.push(`${path}: ${c} is set in capitals by CSS (style guide rule 4)`);
  for (const [sel, prop, value] of found.colours) {
    const hex = rgbToHex(value);
    // the heatmap's scale (Martin, 12 November 2026): any whole percent between Background Blue #EAF4FC and Deep Blue #265BA4, nothing else
    if (sel.endsWith("[heat]")) {
      if (hex && !heatScale.has(hex)) problems.push(`${path}: ${sel} ${prop} ${hex} is not a step of the heatmap's scale from #eaf4fc to #265ba4`);
      continue;
    }
    if (hex && hex !== "transparent" && !palette.has(hex)) problems.push(`${path}: ${sel} ${prop} ${hex} is not in the palette`);
  }
  for (const [text, color] of found.headings) if (rgbToHex(color) !== "#2e61a6") problems.push(`${path}: heading "${text}" is ${rgbToHex(color)}, not Deep Blue Heading`);
  if (rgbToHex(found.body) !== "#1c2127") problems.push(`${path}: body text is ${rgbToHex(found.body)}, not Inkt Body`);
  // Tables and data grids on this pull request's screens (docs/style/Pulse4all-Style.md 7.6 and 3.3, addition
  // 0008i): a Background Blue header row in 13px Semi Bold Deep Blue Heading; body cells at 14px or smaller,
  // Inkt Body or Muted, with line-height 1.4; rows of at least 40px; zebra rows in Warm Off-White. --provoke
  // sets the manager's Inbound table back to the prose line-height
  if (tables) {
    const t = await p.evaluate((spoil) => {
      const hex = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c); return m ? "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("") : c; };
      if (spoil) document.querySelector('[data-testid="inbound-table"]')?.style.setProperty("line-height", "1.6");
      const out = { tables: 0, problems: [] };
      for (const table of document.querySelectorAll("main table")) {
        if (table.getClientRects().length === 0) continue;
        out.tables++;
        const id = table.dataset.testid ?? "a table";
        const bad = new Set();
        for (const th of table.querySelectorAll("thead th")) {
          if (th.getClientRects().length === 0) continue;
          const cs = getComputedStyle(th);
          const bg = [th.closest("tr"), th.closest("thead")].map((e) => getComputedStyle(e).backgroundColor);
          if (cs.fontSize !== "13px" || cs.fontWeight !== "600" || hex(cs.color) !== "#2e61a6") bad.add(`header ${cs.fontSize} ${cs.fontWeight} ${hex(cs.color)}`);
          if (!bg.some((c) => hex(c) === "#eaf4fc")) bad.add("header row not Background Blue");
        }
        const rows = [...table.querySelectorAll("tbody tr")];
        rows.forEach((tr, i) => {
          if (tr.getBoundingClientRect().height < 39.5) bad.add(`a row of ${Math.round(tr.getBoundingClientRect().height)}px`);
          if (i % 2 === 1 && hex(getComputedStyle(tr).backgroundColor) !== "#fdfbf1") bad.add("no zebra rows");
          for (const td of tr.children) {
            const cs = getComputedStyle(td);
            if (parseFloat(cs.fontSize) > 14) bad.add(`a cell of ${cs.fontSize}`);
            if (Math.abs(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) - 1.4) > 0.02) bad.add(`cells at line-height ${(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(2)}`);
            if (!["#1c2127", "#5b6472"].includes(hex(cs.color))) bad.add(`a cell in ${hex(cs.color)}`);
          }
        });
        for (const x of bad) out.problems.push(`${id}: ${x}`);
      }
      return out;
    }, provoke && path === "/reports/inbound?range=month" && subject === "manager");
    if (t.tables === 0) await absent(p, `${path} as ${subject}: no table to check`);
    tablesChecked += t.tables;
    for (const x of t.problems) problems.push(`${path}: ${x} (7.6, 3.3)`);
  }
  await ctx.close();
}
await b.close();
if (hintsChecked < 5) problems.push(`only ${hintsChecked} report pages showed a header hint, expected 5`);

const unique = [...new Set(problems)];
for (const x of leftOut) console.log(`note  left out on api data: ${x}`);
for (const x of unique) console.log("  " + x);
const onData = dataMode === "api" ? `, on api data with ${leftOut.length} checks left out (the notes above)` : "";
console.log(unique.length === 0 ? `theme: PASS (${pages.length} pages${onData}, palette incl. chart fills, Montserrat, heading and body colours, no capitals by CSS, ${tablesChecked} tables per 7.6 and 3.3, a header hint open on ${hintsChecked} report pages${hintsSkipped.length ? `; not on ${hintsSkipped.join(", ")}, where an alert dialog holds the focus` : ""})` : `theme: FAIL (${unique.length} problems)`);
process.exit(unique.length === 0 ? 0 : 1);
