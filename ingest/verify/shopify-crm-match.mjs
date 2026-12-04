/**
 * The Shopify customers' HubSpot lookups and their error codes (Shopify Pulse4all GB's 40 events parked with
 * crm_http_400, 3 December 2026). A fake HubSpot that answers as the live portal does: a search naming a contact
 * property the portal does not hold is refused with 400 and the category VALIDATION_ERROR, and its message repeats
 * what the request carried. Pure: no database; the CMA's store is a stub.
 *
 *   A  the ref lookup searches only the ref properties the portal holds: a customer without an email whose id sits in
 *      contact_shopify_id_1, with contact_shopify_id_2 mapped but missing, finds its contact (the code before this
 *      change sent both properties and failed with http_400, which is what parked the events)
 *   B  the property check: once per connection and property within the hour (no second definition read), the missing
 *      one logged once with its name only; no ref property held → none found, no search sent
 *   C  a refused lookup names its call and HubSpot's category: crm_search_email_400_validation_error,
 *      crm_search_ref_…, crm_batch_read_<status>, crm_property_read_<status>_<category>; never the message or a value; a
 *      rate-limited definition read stays rate_limited and stops the lookups that follow
 *   D  unchanged: rate_limited stops the searches that follow with the same code; a category that is not one upper-case
 *      word is left out
 *
 * Normal: every check PASS. --provoke: every check FAIL (lib.mjs).
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import http from "node:http";
import { expect, verdict, PROVOKE } from "./lib.mjs";

console.log(`verify/shopify-crm-match.mjs${PROVOKE ? "  (--provoke: every check must FAIL)" : ""}\n`);

const secretsDir = mkdtempSync(path.join(tmpdir(), "shopify-crm-match-"));
writeFileSync(path.join(secretsDir, "fixture-hubspot-token"), "fixture-token-not-a-secret");
process.env.INGEST_SECRETS_DIR = secretsDir;
process.env.INGEST_PACE_FACTOR = "0";

// ---- The fake HubSpot ------------------------------------------------------------------------------------------------
const CONTACTS = [
  { id: "301", email: "fx.gb.one@example.invalid", contact_shopify_id_1: "7000000000301" },
  { id: "302", email: "fx.gb.two@example.invalid" },
];
const fake = {
  held: new Set(["email", "hs_object_id", "contact_shopify_id_1"]), // contact_shopify_id_2 is mapped but not in the portal
  propertyReads: 0, searches: 0, requests: 0,
  refuseEmail: false, refuseBatch: false, refuseProperty: null, rateLimitSearch: false, badCategory: false,
};
// refuseProperty 429: the definition read rate limited (a plain 429, as requestJson classifies it)
const refused = (res, status, category, message) =>
  res.writeHead(status).end(JSON.stringify({ status: "error", message, correlationId: "00000000-0000-0000-0000-000000000000", category }));
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    fake.requests += 1;
    res.setHeader("content-type", "application/json");
    if (req.headers.authorization !== "Bearer fixture-token-not-a-secret") return res.writeHead(401).end("{}");
    const url = new URL(req.url, "http://fake");
    const prop = /^\/crm\/v3\/properties\/contacts\/([a-z0-9_]+)$/.exec(url.pathname);
    if (req.method === "GET" && prop) {
      fake.propertyReads += 1;
      if (fake.refuseProperty === 429) return res.writeHead(429).end("{}");
      if (fake.refuseProperty) return refused(res, fake.refuseProperty, "MISSING_SCOPES", "This app hasn't been granted all required scopes");
      if (!fake.held.has(prop[1])) return refused(res, 404, "OBJECT_NOT_FOUND", `Unable to find property ${prop[1]}`);
      return res.writeHead(200).end(JSON.stringify({ name: prop[1], type: "string" }));
    }
    if (req.method === "POST" && url.pathname === "/crm/v3/objects/contacts/search") {
      fake.searches += 1;
      if (fake.rateLimitSearch) return res.writeHead(429).end("{}");
      const q = JSON.parse(body);
      const filters = q.filterGroups.flatMap((g) => g.filters);
      // HubSpot refuses the whole search when one filter names a property the portal does not have
      const unknown = filters.find((f) => !fake.held.has(f.propertyName));
      if (unknown) return refused(res, 400, "VALIDATION_ERROR", `Property ${unknown.propertyName} does not exist; value ${unknown.value}`);
      if (fake.refuseEmail && filters.some((f) => f.propertyName === "email")) {
        return refused(res, 400, fake.badCategory ? "Validation error: " + filters[0].value : "VALIDATION_ERROR", `Invalid value ${filters[0].value}`);
      }
      const hits = CONTACTS.filter((c) => q.filterGroups.some((g) => g.filters.every((f) => String(c[f.propertyName] ?? "").toLowerCase() === String(f.value).toLowerCase())));
      return res.writeHead(200).end(JSON.stringify({ total: hits.length, results: hits.slice(0, q.limit).map((c) => ({ id: c.id, properties: {} })) }));
    }
    if (req.method === "POST" && url.pathname === "/crm/v3/objects/contacts/batch/read") {
      if (fake.refuseBatch) return res.writeHead(500).end("");
      const q = JSON.parse(body);
      const results = q.inputs.map((i) => CONTACTS.find((c) => c.id === i.id)).filter(Boolean).map((c) => ({ id: c.id, properties: { hs_object_id: c.id } }));
      return res.writeHead(200).end(JSON.stringify({ results }));
    }
    return res.writeHead(404).end("{}");
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
process.env.INGEST_HUBSPOT_API_BASE = `http://127.0.0.1:${server.address().port}`;

const logs = [];
const { setLogSink } = await import("../src/core/log.mjs");
setLogSink((line) => logs.push(typeof line === "string" ? line : JSON.stringify(line)));
const httpCore = await import("../src/core/http.mjs");
const { SourceError } = httpCore;
const errorCategoryOf = (t) => (typeof httpCore.errorCategoryOf === "function" ? httpCore.errorCategoryOf(t) : "absent");
const { NoBudget } = await import("../src/core/budget.mjs");
const hubspot = await import("../src/adapters/hubspot/match.mjs");
const shopifyMatch = await import("../src/adapters/shopify/match.mjs");
const shopifyRead = await import("../src/adapters/shopify/read.mjs");
const { matchCustomers } = shopifyMatch;
// absent before this change: the checks then FAIL one by one instead of stopping the run (the run on main's code)
const crmCallCode = (...a) => (typeof shopifyMatch.crmCallCode === "function" ? shopifyMatch.crmCallCode(...a) : "absent");
const crmErrorOf = (...a) => (typeof shopifyRead.crmErrorOf === "function" ? shopifyRead.crmErrorOf(...a) : "absent");
const { ADAPTERS } = await import("../src/adapters/index.mjs");

const CRM = { tenantId: "00000000-0000-7000-8000-00000000e001", connectionId: "00000000-0000-7000-8000-00000000e002", adapter: "hubspot",
  tokenSecretName: "fixture-hubspot-token" };
const STORE_CONNECTION = { connectionId: "00000000-0000-7000-8000-00000000e003", adapter: "shopify" };
const REFS = ["contact_shopify_id_1", "contact_shopify_id_2"]; // the live portal's mapping: slot 2 mapped, not in the portal
const budget = () => new NoBudget();
const side = { crm: CRM, adapter: ADAPTERS.hubspot, refProperties: REFS };
/** The CMA's side of the match: the links it holds, no held refs */
const storeOf = (links = new Map()) => ({ async customerLinks() { return links; }, async heldRefContacts() { return []; } });
const node = (id, email = null) => ({ id: `gid://shopify/Customer/${id}`, ...(email ? { defaultEmailAddress: { emailAddress: email } } : {}) });
const match = async (nodes, links) => (await matchCustomers({ connection: STORE_CONNECTION, store: storeOf(links), side, nodes: new Map(nodes), budget: budget() })).matches;
const reset = () => {
  hubspot.resetSearchPaces();
  Object.assign(fake, { propertyReads: 0, searches: 0, requests: 0, refuseEmail: false, refuseBatch: false, refuseProperty: null, rateLimitSearch: false, badCategory: false });
  fake.held = new Set(["email", "hs_object_id", "contact_shopify_id_1"]);
  logs.length = 0;
};
const codeOfCall = async (fn) => {
  try {
    await fn();
    return "ok";
  } catch (err) {
    return err instanceof SourceError ? err.code : "other";
  }
};
/** The answer, or the code it failed with (the code before this change threw http_400 here) */
const answerOf = async (fn) => {
  try {
    return await fn();
  } catch (err) {
    return err instanceof SourceError ? err.code : "other";
  }
};

// ---- A. The ref lookup searches only the ref properties the portal holds ----------------------------------------------
reset();
expect("A1 ref lookup, slot 2 missing in the portal → the contact of slot 1",
  await answerOf(() => hubspot.findContactsByProperties({ connection: CRM, properties: REFS, value: "7000000000301", budget: budget() })), ["301"], []);
expect("A2 … one search, naming slot 1 only (no 400)", [fake.searches, fake.propertyReads], [1, 2], [1, 1]);
reset();
let m = await match([["7000000000301", node("7000000000301")]]);
expect("A3 a GB customer without an email → matched (was crm_http_400)", m.get("7000000000301"),
  { outcome: "one", link: { crmConnectionId: CRM.connectionId, contactId: "301" } }, { outcome: "error", link: null, code: "http_400" });
m = await match([["7000000000999", node("7000000000999")]]);
expect("A4 … an id no contact holds → none, the link cleared", m.get("7000000000999"),
  { outcome: "none", link: { crmConnectionId: null, contactId: null } }, { outcome: "error", link: null, code: "http_400" });
m = await match([["7000000000302", node("7000000000302", "FX.GB.Two@example.invalid")]]);
expect("A5 a customer with an email → the email lookup, as before", m.get("7000000000302")?.outcome, "one", "error");

// ---- B. The property check ---------------------------------------------------------------------------------------------
reset();
await answerOf(() => hubspot.findContactsByProperties({ connection: CRM, properties: REFS, value: "7000000000301", budget: budget() }));
await answerOf(() => hubspot.findContactsByProperties({ connection: CRM, properties: REFS, value: "7000000000999", budget: budget() }));
expect("B1 two lookups within the hour → the definitions read once", [fake.propertyReads, fake.searches], [2, 2], [4, 2]);
const missingLines = logs.filter((l) => l.includes("hubspot contact property missing"));
expect("B2 the missing property logged once, by name", [missingLines.length, missingLines.every((l) => l.includes("contact_shopify_id_2"))], [1, true], [0, true]);
expect("B3 no log line holds a searched value or an email", logs.some((l) => l.includes("7000000000") || l.includes("@")), false, true);
reset();
fake.held = new Set(["email", "hs_object_id"]);
expect("B4 no ref property held → none, no search sent",
  [await answerOf(() => hubspot.findContactsByProperties({ connection: CRM, properties: REFS, value: "7000000000301", budget: budget() })), fake.searches], [[], 0], [[], 1]);

// ---- C. A refused lookup names its call and HubSpot's category ---------------------------------------------------------
reset();
fake.refuseEmail = true;
m = await match([["7000000000302", node("7000000000302", "fx.gb.two@example.invalid")]]);
const emailCode = m.get("7000000000302")?.code;
expect("C1 the email search refused → search_email_400_validation_error", emailCode, "search_email_400_validation_error", "http_400");
expect("C2 the event's error: crm_search_email_400_validation_error", crmErrorOf(emailCode), "crm_search_email_400_validation_error", "crm_http_400");
expect("C3 the code holds neither the message nor the email", /@|invalid value/i.test(String(emailCode)), false, true);
reset();
fake.badCategory = true;
fake.refuseEmail = true;
m = await match([["7000000000302", node("7000000000302", "fx.gb.two@example.invalid")]]);
expect("C4 a category that is not one upper-case word is left out", m.get("7000000000302")?.code, "search_email_400", "search_email_400_validation_error");
reset();
fake.held = new Set(["email", "hs_object_id", "contact_shopify_id_1", "contact_shopify_id_2"]);
const refCode = crmCallCode("search_ref", new SourceError("http_400", 400, null, "validation_error"));
expect("C5 a refused ref search → search_ref_400_validation_error", refCode, "search_ref_400_validation_error", "http_400");
reset();
fake.refuseBatch = true;
m = await match([["7000000000301", node("7000000000301")]], new Map([["7000000000301", { crmConnectionId: CRM.connectionId, contactId: "301" }]]));
expect("C6 the known links' batch read refused (500, no body) → batch_read_500", m.get("7000000000301")?.code, "batch_read_500", "http_500");
reset();
fake.refuseProperty = 403;
m = await match([["7000000000301", node("7000000000301")]]);
expect("C7 the ref properties' definition read refused → property_read_403_missing_scopes", crmErrorOf(m.get("7000000000301")?.code),
  "crm_property_read_403_missing_scopes", "crm_search_ref_403_missing_scopes");
reset();
fake.refuseProperty = 429;
m = await match([["7000000000301", node("7000000000301")], ["7000000000999", node("7000000000999")]]);
expect("C9 the definition read rate limited → rate_limited, the next lookup stopped", [m.get("7000000000301")?.code, m.get("7000000000999")?.code, fake.searches],
  ["rate_limited", "rate_limited", 0], ["property_read_429", "rate_limited", 0]);
reset();
fake.refuseProperty = 403;
m = await match([["7000000000301", node("7000000000301")], ["7000000000302", node("7000000000302")], ["7000000000303", node("7000000000303")]]);
expect("C10 a refused definition read stops the batch's next lookups (one read, not three)",
  [[...m.values()].map((x) => x.code).join(","), fake.propertyReads],
  ["property_read_403_missing_scopes,property_read_403_missing_scopes,property_read_403_missing_scopes", 1],
  ["property_read_403_missing_scopes,property_read_403_missing_scopes,property_read_403_missing_scopes", 3]);
expect("C8 an event error stays within 100 characters", crmErrorOf(`search_email_400_${"x".repeat(200)}`).length, 100, 60);

// ---- D. Unchanged ------------------------------------------------------------------------------------------------------
reset();
fake.rateLimitSearch = true;
m = await match([["7000000000302", node("7000000000302", "fx.gb.two@example.invalid")], ["7000000000301", node("7000000000301", "fx.gb.one@example.invalid")]]);
expect("D1 rate_limited keeps its code and stops the next search", [m.get("7000000000302")?.code, m.get("7000000000301")?.code, fake.searches],
  ["rate_limited", "rate_limited", 1], ["search_email_429", "rate_limited", 1]);
expect("D2 a non-SourceError → error", crmCallCode("search_email", new Error("boom")), "error", "search_email");
expect("D3 errorCategoryOf: only one upper-case word, in lower case",
  [errorCategoryOf('{"category":"VALIDATION_ERROR","message":"x@example.invalid"}'), errorCategoryOf('{"category":"Validation error"}'),
    errorCategoryOf('{"category":"' + "A".repeat(41) + '"}'), errorCategoryOf("not json"), errorCategoryOf("")],
  ["validation_error", null, null, null, null], ["VALIDATION_ERROR", null, null, null, null]);
reset();
expect("D4 a 404 elsewhere still answers http_404 (missingContactProperties)",
  await hubspot.missingContactProperties({ connection: CRM, names: ["contact_shopify_id_2", "email"], budget: budget() }), ["contact_shopify_id_2"], []);
expect("D5 a lookup outside a fake call is unaffected (no token → token_unavailable)",
  await codeOfCall(() => hubspot.findContactsByProperties({ connection: { ...CRM, tokenSecretName: "fixture-missing" }, properties: REFS, value: "1", budget: budget() })),
  "token_unavailable", "ok");

server.close();
verdict();
