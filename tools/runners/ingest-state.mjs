#!/usr/bin/env node
/**
 * tools/runners/ingest-state.mjs: what docs/ingest/deploy.sh would change on cma-ingest, its jobs and their schedules,
 * read against the live state (2 December 2026; tools/runners/ingest-deploy.sh calls it). Reads files only: the runner
 * fetches gcloud's JSON, this compares it with what deploy.sh sets, as parsed from deploy.sh itself (its env line per
 * environment, the service's env_list, the jobs' env_list, the `gcloud run deploy` flags, every deploy_job and schedule
 * line), so a change to deploy.sh is followed without editing this file.
 *
 * An environment variable is named, never its value: the values are compared, and a difference prints the name only. A
 * secret is named, never read. Exit 0 when nothing but the image and INGEST_VERSION would change; 1 when something else
 * would (each line says what), or the state is one the runner must not deploy over (a secret reference deploy.sh does not
 * set, traffic pinned to a revision); 2 on a usage or parse error.
 *
 *   node tools/runners/ingest-state.mjs service <dev|prod> <service.json> <new sha> [<front host>]
 *   node tools/runners/ingest-state.mjs jobs <dev|prod> <dir holding <job>.json per job> <new sha>
 *   node tools/runners/ingest-state.mjs schedules <dev|prod> <scheduler list.json>
 *   node tools/runners/ingest-state.mjs schedules-same <before.json> <after.json>
 *   node tools/runners/ingest-state.mjs ready <service.json> <image>
 *   node tools/runners/ingest-state.mjs --self-test
 *
 * <service.json> is `gcloud run services describe cma-ingest --format=json`, <job>.json `gcloud run jobs describe <job>
 * --format=json` (a missing file: the job does not exist yet), <scheduler list.json> `gcloud scheduler jobs list
 * --format=json`.
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEPLOY_SH = path.join(here, "../../docs/ingest/deploy.sh");
const REGION = "europe-west4";

// ---- deploy.sh, parsed -----------------------------------------------------------------------------------------------

class ParseError extends Error {}
const need = (v, what) => { if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) throw new ParseError(`deploy.sh: ${what} not found`); return v; };

/** The block of deploy.sh from the line starting with `start` to the first line (inclusive) matching `end` */
function block(text, start, end) {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => l.startsWith(start));
  need(i >= 0 ? i : undefined, `the block "${start}"`);
  const out = [];
  for (let j = i; j < lines.length; j++) { out.push(lines[j]); if (end.test(lines[j])) return out.join("\n"); }
  throw new ParseError(`deploy.sh: the end of the block "${start}"`);
}

/** Every "NAME=VALUE" of an env_list call, the variables substituted */
function envOf(src, vars) {
  const out = new Map();
  for (const m of src.matchAll(/"([A-Z][A-Z0-9_]*)=([^"]*)"/g)) {
    out.set(m[1], m[2].replace(/\$\{([A-Z_]+)\}/g, (_, v) => {
      if (!(v in vars)) throw new ParseError(`deploy.sh: \${${v}} in ${m[1]} is not a known variable`);
      return vars[v];
    }));
  }
  if (/\$\{REPLAY_VARS\[@\]\+/.test(src)) for (const kv of vars.REPLAY_VARS) { const i = kv.indexOf("="); out.set(kv.slice(0, i), kv.slice(i + 1)); }
  return out;
}

const SECONDS = { s: 1, m: 60, h: 3600 };
const seconds = (d) => { const m = /^(\d+)([smh])$/.exec(String(d)); return m ? Number(m[1]) * SECONDS[m[2]] : Number(d); };

export function parseDeploySh(text, env) {
  const line = need(new RegExp(`^\\s+${env}\\)\\s+(PROJECT=.*);;\\s*$`, "m").exec(text), `the line of ${env}`)[1];
  const vars = {};
  for (const m of line.matchAll(/([A-Z_]+)=(\([^)]*\)|[^;\s]+)/g)) vars[m[1]] = m[2];
  vars.REPLAY_VARS = (vars.REPLAY_VARS ?? "()").slice(1, -1).match(/"[^"]*"/g)?.map((s) => s.slice(1, -1)) ?? [];
  for (const k of ["PROJECT", "INSTANCE_NAME", "MIN", "MAX", "LOG_HEADERS"]) need(vars[k], `${k} of ${env}`);
  vars.REGION = need(/^REGION=(\S+)$/m.exec(text), "REGION")[1];
  vars.INSTANCE = `${vars.PROJECT}:${vars.REGION}:${vars.INSTANCE_NAME}`;
  const saName = need(/^SA_NAME=(\S+)$/m.exec(text), "SA_NAME")[1];
  vars.DB_USER = `${saName}@${vars.PROJECT}.iam`;
  const sa = `${saName}@${vars.PROJECT}.iam.gserviceaccount.com`;

  const serviceEnv = (sha, urls) => envOf(block(text, 'ENV_VARS="$(env_list ', /\)"\s*$/), { ...vars, SHA: sha, URLS: urls });
  const jobEnv = (sha) => envOf(block(text, '  JOB_ENV="$(env_list ', /\)"\s*$/), { ...vars, SHA: sha });

  const run = block(text, 'gcloud run deploy "$SERVICE"', /--quiet\s*$/);
  const flag = (name) => { const m = new RegExp(`--${name}(?:=(\\S+))?`).exec(run); return m ? (m[1] ?? true) : undefined; };
  const service = {
    serviceAccount: sa,
    port: Number(need(flag("port"), "--port")),
    concurrency: Number(need(flag("concurrency"), "--concurrency")),
    cpu: String(need(flag("cpu"), "--cpu")),
    memory: String(need(flag("memory"), "--memory")),
    timeout: seconds(need(flag("timeout"), "--timeout")),
    cpuBoost: flag("cpu-boost") === true,
    invokerIamDisabled: flag("no-invoker-iam-check") === true,
    min: Number(vars.MIN),
    max: Number(vars.MAX),
  };

  const djob = block(text, "  deploy_job () {", /^\s+}\s*$/);
  const jf = (name) => need(new RegExp(`--${name}=(\\S+)`).exec(djob), `deploy_job --${name}`)[1];
  const jobDefaults = { serviceAccount: sa, cpu: jf("cpu"), memory: jf("memory"), tasks: Number(jf("tasks")), maxRetries: Number(jf("max-retries")) };
  const jobs = [...text.matchAll(/^ {2}deploy_job ([a-z-]+) ([a-z-]+\.mjs) (\S+) "([^"]*)"\s*$/gm)].map((m) => ({
    name: m[1], command: ["node", `jobs/${m[2]}`], timeout: seconds(m[3]),
    args: m[4] === "$RECONCILE_ARGS" ? [] : (m[4] === "" ? [] : m[4].split(",")),
  }));
  need(jobs, "the deploy_job lines");

  const reconcileDefault = need(/^RECONCILE_DEFAULT="([^"]+)"$/m.exec(text), "RECONCILE_DEFAULT")[1];
  const timeZone = need(/--time-zone="([^"]+)"/.exec(text), "the schedules' --time-zone")[1];
  const schedules = [...text.matchAll(/^ {2}schedule ([a-z-]+) "([^"]+)"( paused)?\s*$/gm)].map((m) => ({
    name: m[1], schedule: m[2] === "$RECONCILE_EVERY" ? reconcileDefault : m[2], createdPaused: Boolean(m[3]), timeZone,
  }));
  need(schedules, "the schedule lines");
  return { vars, sa, service, serviceEnv, jobEnv, jobDefaults, jobs, schedules };
}

// ---- The live state, read from gcloud's JSON --------------------------------------------------------------------------

const ann = (o) => o?.metadata?.annotations ?? {};
const cpuOf = (c) => { const s = String(c ?? ""); return /^\d+m$/.test(s) ? String(Number(s.slice(0, -1)) / 1000) : s; };

/** env → { plain: Map name→value, secretRefs: [{ name, secret }] } */
function liveEnv(container) {
  const plain = new Map();
  const secretRefs = [];
  for (const e of container?.env ?? []) {
    if (e.valueFrom) secretRefs.push({ name: e.name, secret: e.valueFrom.secretKeyRef?.name ?? "(not a secret key)" });
    else plain.set(e.name, e.value ?? "");
  }
  return { plain, secretRefs };
}

/** The service's public URLs as deploy.sh's urls_of reads them (status.url first unless listed) */
export function ownUrls(svc) {
  let urls = [];
  try { urls = JSON.parse(ann(svc)["run.googleapis.com/urls"] || "[]"); } catch { urls = []; }
  const main = svc?.status?.url;
  if (main && !urls.includes(main)) urls.unshift(main);
  return urls;
}

/** Lines of one comparison: [kind, text]; kind "same", "ships" (expected), "CHANGE" or "STOP" */
function compareEnv(out, label, live, want, shipName) {
  const names = new Set([...live.plain.keys(), ...want.keys()]);
  for (const n of [...names].sort()) {
    if (!want.has(n)) out.push(["CHANGE", `${label}env ${n}: set now, deploy.sh does not set it, so the deploy would remove it`]);
    else if (!live.plain.has(n)) out.push(["CHANGE", `${label}env ${n}: not set now, the deploy would add it`]);
    else if (n === shipName) out.push([live.plain.get(n) === want.get(n) ? "same" : "ships", `${label}env ${n}: the new image's sha`]);
    else if (live.plain.get(n) !== want.get(n)) out.push(["CHANGE", `${label}env ${n}: the value differs from what deploy.sh sets (not shown)`]);
    else out.push(["same", `${label}env ${n}`]);
  }
  for (const r of live.secretRefs) {
    out.push(["STOP", `${label}env ${r.name} is a reference to secret ${r.secret}: deploy.sh sets no secret reference; settle it before a deploy`]);
  }
}

const setting = (out, label, now, want) => out.push([String(now) === String(want) ? "same" : "CHANGE", `${label}: ${now ?? "unset"}${String(now) === String(want) ? "" : ` → ${want}`}`]);

export function checkService(d, env, svc, sha, front) {
  const out = [];
  const t = svc?.spec?.template ?? {};
  const c = t.spec?.containers?.[0] ?? {};
  const image = c.image ?? "?";
  out.push(["ships", `image: ${image} → …:${sha}`]);
  const urls = ownUrls(svc);
  const want = d.serviceEnv(sha, (front ? [`https://${front}`, ...urls] : urls).join(","));
  compareEnv(out, "", liveEnv(c), want, "INGEST_VERSION");
  if (front) {
    const first = liveEnv(c).plain.get("INGEST_PUBLIC_URLS")?.split(",")[0];
    out.push([first === `https://${front}` ? "same" : "CHANGE", `INGEST_PUBLIC_URLS starts with https://${front}${first === `https://${front}` ? "" : ": not now (records/ingest-front-incident-2026-10-16)"}`]);
  }
  for (const v of t.spec?.volumes ?? []) if (v.secret) out.push(["STOP", `volume ${v.name} mounts secret ${v.secret.secretName}: deploy.sh mounts none`]);
  setting(out, "ingress", ann(svc)["run.googleapis.com/ingress"], front ? "internal-and-cloud-load-balancing" : "all");
  setting(out, "invoker IAM check disabled", ann(svc)["run.googleapis.com/invoker-iam-disabled"] === "true", d.service.invokerIamDisabled);
  setting(out, "service account", t.spec?.serviceAccountName, d.service.serviceAccount);
  // the revision's scaling (--min-instances, --max-instances), else the service's own (a later gcloud may set it there)
  setting(out, "min instances", Number(ann(t)["autoscaling.knative.dev/minScale"] ?? ann(svc)["run.googleapis.com/minScale"] ?? 0), d.service.min);
  setting(out, "max instances", Number(ann(t)["autoscaling.knative.dev/maxScale"] ?? ann(svc)["run.googleapis.com/maxScale"] ?? 100), d.service.max);
  setting(out, "concurrency", t.spec?.containerConcurrency, d.service.concurrency);
  setting(out, "request timeout (s)", t.spec?.timeoutSeconds, d.service.timeout);
  setting(out, "cpu", cpuOf(c.resources?.limits?.cpu), d.service.cpu);
  setting(out, "memory", c.resources?.limits?.memory, d.service.memory);
  setting(out, "startup cpu boost", ann(t)["run.googleapis.com/startup-cpu-boost"] === "true", d.service.cpuBoost);
  setting(out, "port", c.ports?.[0]?.containerPort, d.service.port);
  const traffic = svc?.status?.traffic ?? [];
  const latest = traffic.filter((x) => x.latestRevision).reduce((a, x) => a + (x.percent ?? 0), 0);
  if (latest === 100) out.push(["same", "traffic: 100 % to the latest revision"]);
  else out.push(["STOP", `traffic: ${traffic.map((x) => `${x.percent ?? 0} % ${x.latestRevision ? "latest" : x.revisionName}`).join(", ") || "none"}: pinned, so a new revision would get 0 % (RUNBOOK 10); restore with update-traffic --to-latest first, or decide`]);
  return out;
}

export function checkJobs(d, dir, sha) {
  const out = [];
  const want = d.jobEnv(sha);
  for (const j of d.jobs) {
    const f = path.join(dir, `${j.name}.json`);
    if (!existsSync(f)) { out.push(["ships", `${j.name}: does not exist yet, the deploy creates it`]); continue; }
    const job = JSON.parse(readFileSync(f, "utf8"));
    const tt = job?.spec?.template?.spec?.template?.spec ?? {};
    const c = tt.containers?.[0] ?? {};
    const L = `${j.name} `;
    out.push(["ships", `${L}image: ${c.image ?? "?"} → …:${sha}`]);
    compareEnv(out, L, liveEnv(c), want, "INGEST_VERSION");
    for (const v of tt.volumes ?? []) if (v.secret) out.push(["STOP", `${L}volume ${v.name} mounts secret ${v.secret.secretName}: deploy.sh mounts none`]);
    setting(out, `${L}command`, (c.command ?? []).join(" "), j.command.join(" "));
    setting(out, `${L}args`, (c.args ?? []).join(",") || "none", j.args.join(",") || "none");
    setting(out, `${L}service account`, tt.serviceAccountName, d.jobDefaults.serviceAccount);
    setting(out, `${L}task timeout (s)`, seconds(tt.timeoutSeconds ?? "?"), j.timeout);
    setting(out, `${L}max retries`, tt.maxRetries ?? 3, d.jobDefaults.maxRetries);
    setting(out, `${L}tasks`, job?.spec?.template?.spec?.taskCount ?? 1, d.jobDefaults.tasks);
    setting(out, `${L}cpu`, cpuOf(c.resources?.limits?.cpu), d.jobDefaults.cpu);
    setting(out, `${L}memory`, c.resources?.limits?.memory, d.jobDefaults.memory);
  }
  return out;
}

const shortName = (n) => String(n ?? "").split("/").pop();
const ingestSchedules = (list) => (Array.isArray(list) ? list : []).filter((s) => shortName(s.name).startsWith("ingest-"));

export function checkSchedules(d, list) {
  const out = [];
  const live = new Map(ingestSchedules(list).map((s) => [shortName(s.name), s]));
  for (const w of d.schedules) {
    const s = live.get(w.name);
    if (!s) { out.push(["ships", `${w.name}: no schedule yet, the deploy creates it (${w.schedule}${w.createdPaused ? ", paused" : ""})`]); continue; }
    const same = s.schedule === w.schedule && s.timeZone === w.timeZone;
    out.push([same ? "same" : "CHANGE", `${w.name}: ${s.schedule} ${s.timeZone} ${s.state}${same ? "" : ` → ${w.schedule} ${w.timeZone} (deploy.sh; a different schedule is not kept)`}`]);
  }
  for (const [name, s] of live) {
    if (d.schedules.some((w) => w.name === name)) continue;
    if (name === "ingest-outbox") out.push([s.state === "ENABLED" ? "CHANGE" : "same", `ingest-outbox: ${s.state}${s.state === "ENABLED" ? " → PAUSED (deploy.sh pauses it: nothing to deliver since 0008h)" : ""}`]);
    else out.push(["same", `${name}: ${s.schedule} ${s.state} (deploy.sh does not touch it)`]);
  }
  return out;
}

/** The schedules after the deploy as before it: schedule, zone and state per ingest entry */
export function sameSchedules(before, after) {
  const key = (l) => new Map(ingestSchedules(l).map((s) => [shortName(s.name), `${s.schedule} ${s.timeZone} ${s.state}`]));
  const a = key(before), b = key(after), out = [];
  for (const n of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    if (a.get(n) === b.get(n)) out.push(["same", `${n}: ${a.get(n)}`]);
    else if (!a.has(n)) out.push(["ships", `${n}: created, ${b.get(n)}`]);
    else out.push(["CHANGE", `${n}: ${a.get(n)} → ${b.get(n) ?? "gone"}`]);
  }
  return out;
}

/** The service on the image with its latest created revision ready and all traffic on it */
export function checkReady(svc, image) {
  const out = [];
  const img = svc?.spec?.template?.spec?.containers?.[0]?.image;
  const created = svc?.status?.latestCreatedRevisionName, ready = svc?.status?.latestReadyRevisionName;
  out.push([img === image ? "same" : "CHANGE", `image ${img ?? "?"}${img === image ? "" : `, not ${image}`}`]);
  out.push([created && created === ready ? "same" : "CHANGE", `revision created ${created ?? "?"}, ready ${ready ?? "?"}`]);
  const traffic = svc?.status?.traffic ?? [];
  const latest = traffic.filter((x) => x.latestRevision).reduce((a, x) => a + (x.percent ?? 0), 0);
  out.push([latest === 100 ? "same" : "CHANGE", `traffic ${latest} % to the latest revision`]);
  return out;
}

function print(lines, { quiet = false } = {}) {
  // quiet (the jobs: eleven of them): the "same" lines counted, not listed
  for (const [k, t] of lines) if (!quiet || k !== "same") console.log(`${k.padEnd(6)} ${t}`);
  if (quiet) console.log(`same   ${lines.filter(([k]) => k === "same").length} settings (each variable by name, command, args, account, timeout, retries, tasks, cpu, memory)`);
  const bad = lines.filter(([k]) => k === "CHANGE" || k === "STOP");
  console.log(bad.length ? `${bad.length} line(s) CHANGE or STOP` : "nothing but the image and INGEST_VERSION changes");
  return bad.length ? 1 : 0;
}

// ---- The self-test: fixtures invented, no network ---------------------------------------------------------------------

function selfTest() {
  const text = readFileSync(DEPLOY_SH, "utf8");
  let fails = 0, n = 0;
  const ok = (cond, what) => { n++; if (cond) console.log(`ok    ${what}`); else { fails++; console.log(`FAIL  ${what}`); } };
  const SECRET_VALUE = "s3cr3t-value-never-printed";
  const capture = (fn) => { const lines = fn(); return { lines, text: lines.map((l) => l.join(" ")).join("\n") }; };
  const kinds = (lines) => lines.filter(([k]) => k === "CHANGE" || k === "STOP");

  const p = parseDeploySh(text, "prod"), dv = parseDeploySh(text, "dev");
  const listed = [...text.matchAll(/^ {2}deploy_job ([a-z-]+)/gm)].map((m) => m[1]);
  ok(p.jobs.length === listed.length && listed.length >= 8, `deploy.sh parsed: ${p.jobs.length} jobs, as lib.sh's ingest_jobs lists them`);
  ok(p.schedules.find((s) => s.name === "ingest-reconcile")?.schedule === "30 3 * * *", "the reconcile's schedule is RECONCILE_DEFAULT");
  ok(p.service.min === 1 && dv.service.min === 0 && p.service.cpuBoost && p.service.invokerIamDisabled, "prod min 1, dev min 0, cpu boost, no invoker check");
  ok(dv.serviceEnv("x", "u").get("INGEST_ALLOW_REPLAY") === "1" && !p.serviceEnv("x", "u").has("INGEST_ALLOW_REPLAY"), "replay in dev only");
  ok(p.serviceEnv("abc1234", "u").get("CMA_DB_USER") === "cma-ingest@p4a-cma-prod.iam", "the database user substituted");

  const SHA = "abc1234", OLD = "9acbacc", FRONT = "ingest.pulse4all.app";
  const runapp = ["https://cma-ingest-100000000001.europe-west4.run.app", "https://cma-ingest-fixture01-ez.a.run.app"];
  const svcOf = (env, d, front, mut = (s) => s) => {
    const envList = [...d.serviceEnv(OLD, (front ? [`https://${front}`, ...runapp] : runapp).join(",")).entries()].map(([name, value]) => ({ name, value }));
    return mut({
      metadata: { annotations: { "run.googleapis.com/ingress": front ? "internal-and-cloud-load-balancing" : "all", "run.googleapis.com/invoker-iam-disabled": "true", "run.googleapis.com/urls": JSON.stringify(runapp) } },
      spec: { template: { metadata: { annotations: { "autoscaling.knative.dev/minScale": String(d.service.min), "autoscaling.knative.dev/maxScale": String(d.service.max), "run.googleapis.com/startup-cpu-boost": "true" } },
        spec: { containerConcurrency: 20, timeoutSeconds: 30, serviceAccountName: d.sa,
          containers: [{ image: `europe-west4-docker.pkg.dev/p4a-cma-prod/cma/ingest:${OLD}`, env: envList, ports: [{ containerPort: 8080 }], resources: { limits: { cpu: "1000m", memory: "512Mi" } } }] } } },
      status: { url: runapp[0], latestCreatedRevisionName: "cma-ingest-00042-abc", latestReadyRevisionName: "cma-ingest-00042-abc", traffic: [{ percent: 100, latestRevision: true, revisionName: "cma-ingest-00042-abc" }] },
    });
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  ok(kinds(checkService(p, "prod", svcOf("prod", p, FRONT), SHA, FRONT)).length === 0, "prod as deploy.sh left it: nothing but the image and INGEST_VERSION");
  ok(kinds(checkService(dv, "dev", svcOf("dev", dv, ""), SHA, "")).length === 0, "dev as deploy.sh left it: nothing but the image and INGEST_VERSION");
  const extra = capture(() => checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.spec.template.spec.containers[0].env.push({ name: "CMA_DB_STATEMENT_TIMEOUT_MS", value: SECRET_VALUE }); return s; }), SHA, FRONT));
  ok(kinds(extra.lines).some(([, t]) => t.includes("CMA_DB_STATEMENT_TIMEOUT_MS") && t.includes("remove")), "a variable set in the Console: CHANGE, it would be removed");
  ok(!extra.text.includes(SECRET_VALUE), "its value is not printed");
  const changed = capture(() => checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.spec.template.spec.containers[0].env.find((e) => e.name === "CMA_DB_POOL_MAX").value = SECRET_VALUE; return s; }), SHA, FRONT));
  ok(kinds(changed.lines).some(([, t]) => t.includes("CMA_DB_POOL_MAX")) && !changed.text.includes(SECRET_VALUE), "a value changed in the Console: CHANGE by name, the value not printed");
  const secretRef = capture(() => checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.spec.template.spec.containers[0].env.push({ name: "X_TOKEN", valueFrom: { secretKeyRef: { name: "some-secret", key: "latest" } } }); return s; }), SHA, FRONT));
  ok(secretRef.lines.some(([k, t]) => k === "STOP" && t.includes("X_TOKEN") && t.includes("some-secret")), "a secret reference: STOP, named");
  const open = checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.metadata.annotations["run.googleapis.com/ingress"] = "all"; return s; }), SHA, FRONT);
  ok(kinds(open).some(([, t]) => t.startsWith("ingress: all")), "prod's ingress all: CHANGE");
  const noFront = checkService(p, "prod", svcOf("prod", p, "", (s) => { s.metadata.annotations["run.googleapis.com/ingress"] = "internal-and-cloud-load-balancing"; return s; }), SHA, FRONT);
  ok(kinds(noFront).some(([, t]) => t.startsWith("INGEST_PUBLIC_URLS starts")), "INGEST_PUBLIC_URLS without the front (the incident of 16 October): CHANGE");
  const pinned = checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.status.traffic = [{ percent: 100, revisionName: "cma-ingest-00041-xyz" }]; return s; }), SHA, FRONT);
  ok(pinned.some(([k, t]) => k === "STOP" && t.startsWith("traffic")), "traffic pinned to a revision: STOP");
  ok(kinds(checkService(p, "prod", svcOf("prod", p, FRONT, (s) => { s.spec.template.metadata.annotations["autoscaling.knative.dev/minScale"] = "2"; return s; }), SHA, FRONT)).length === 1, "min instances 2 in the Console: CHANGE");

  // jobs
  const dir = mkdtempSync(path.join(tmpdir(), "ingest-state-"));
  try {
    const jobOf = (j, d, mut = (x) => x) => mut({ spec: { template: { spec: { taskCount: 1, template: { spec: { serviceAccountName: d.sa, maxRetries: 0, timeoutSeconds: String(j.timeout),
      containers: [{ image: `x/ingest:${OLD}`, command: j.command, ...(j.args.length ? { args: j.args } : {}), env: [...d.jobEnv(OLD).entries()].map(([name, value]) => ({ name, value })), resources: { limits: { cpu: "1000m", memory: "512Mi" } } }] } } } } } });
    for (const j of p.jobs) writeFileSync(path.join(dir, `${j.name}.json`), JSON.stringify(jobOf(j, p)));
    ok(kinds(checkJobs(p, dir, SHA)).length === 0, "prod's jobs as deploy.sh left them: nothing but the image and INGEST_VERSION");
    const rec = p.jobs.find((j) => j.name === "ingest-reconcile");
    writeFileSync(path.join(dir, "ingest-reconcile.json"), JSON.stringify(jobOf(rec, p, (x) => { x.spec.template.spec.template.spec.containers[0].args = ["--lookback-minutes", "10"]; return x; })));
    ok(kinds(checkJobs(p, dir, SHA)).some(([, t]) => t.startsWith("ingest-reconcile args")), "the reconcile on the polling fallback's look-back: CHANGE");
    writeFileSync(path.join(dir, "ingest-reconcile.json"), JSON.stringify(jobOf(rec, p)));
    rmSync(path.join(dir, "ingest-source-figures.json"));
    const created = checkJobs(p, dir, SHA);
    ok(kinds(created).length === 0 && created.some(([k, t]) => k === "ships" && t.startsWith("ingest-source-figures: does not exist")), "a job not there yet: the deploy creates it, not a CHANGE");
  } finally { rmSync(dir, { recursive: true, force: true }); }

  // schedules
  const sched = (over = {}) => p.schedules.map((s) => ({ name: `projects/p4a-cma-prod/locations/${REGION}/jobs/${s.name}`, schedule: s.schedule, timeZone: s.timeZone, state: s.createdPaused ? "PAUSED" : "ENABLED", ...(over[s.name] ?? {}) }))
    .concat([{ name: `projects/p4a-cma-prod/locations/${REGION}/jobs/cma-refresh-follow-up-minutely`, schedule: "* * * * *", timeZone: "Etc/UTC", state: "ENABLED" }]);
  ok(kinds(checkSchedules(p, sched())).length === 0, "the schedules as deploy.sh left them (web's own not read)");
  ok(kinds(checkSchedules(p, sched({ "ingest-reconcile": { schedule: "*/2 * * * *" } }))).length === 1, "the reconcile every 2 minutes: CHANGE (deploy.sh would set 30 3 * * *)");
  ok(kinds(checkSchedules(p, sched().concat([{ name: "x/ingest-outbox", schedule: "* * * * *", timeZone: "Europe/Amsterdam", state: "ENABLED" }]))).length === 1, "an enabled outbox schedule: CHANGE (deploy.sh pauses it)");
  ok(kinds(sameSchedules(sched(), sched())).length === 0, "after as before: same");
  ok(kinds(sameSchedules(sched(), sched({ "ingest-poll-assets": { state: "ENABLED" } }))).length === 1, "a paused schedule resumed by the deploy: CHANGE");

  // ready
  const img = `europe-west4-docker.pkg.dev/p4a-cma-prod/cma/ingest:${SHA}`;
  const live = svcOf("prod", p, FRONT, (s) => { s.spec.template.spec.containers[0].image = img; return s; });
  ok(kinds(checkReady(live, img)).length === 0, "ready: the image, the revision ready, 100 % latest");
  const notReady = clone(live); notReady.status.latestCreatedRevisionName = "cma-ingest-00043-new";
  ok(kinds(checkReady(notReady, img)).length === 1, "a created revision not ready: CHANGE");

  console.log(`\n${fails ? `${fails} of ${n} FAIL` : `ALL ${n} PASS`}`);
  return fails ? 1 : 0;
}

// ---- The command line ---------------------------------------------------------------------------------------------------

function main(argv) {
  const [cmd, ...a] = argv;
  const json = (f) => JSON.parse(readFileSync(f, "utf8"));
  const envOk = (e) => { if (e !== "dev" && e !== "prod") throw new ParseError("the environment is dev or prod"); return e; };
  const sha = (s) => { if (!/^[0-9a-f]{7,12}$/.test(s ?? "")) throw new ParseError(`not a short sha: ${s}`); return s; };
  const d = (e) => parseDeploySh(readFileSync(DEPLOY_SH, "utf8"), envOk(e));
  switch (cmd) {
    case "--self-test": return selfTest();
    case "service": return print(checkService(d(a[0]), a[0], json(a[1]), sha(a[2]), a[3] ?? ""));
    case "jobs": return print(checkJobs(d(a[0]), a[1], sha(a[2])), { quiet: true });
    case "schedules": return print(checkSchedules(d(a[0]), json(a[1])));
    case "schedules-same": return print(sameSchedules(json(a[0]), json(a[1])));
    case "ready": return print(checkReady(json(a[0]), a[1]));
    default:
      console.error("usage: node tools/runners/ingest-state.mjs service|jobs|schedules|schedules-same|ready … | --self-test (see the header)");
      return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  // a parse error says what deploy.sh lacked; any other error says only its kind: a JSON error's message can quote a
  // piece of the input, which may hold a variable's value
  catch (e) { console.error(e instanceof ParseError ? e.message : `cannot compare: ${e?.name ?? "error"} (a read is not valid JSON, or a file is missing)`); process.exitCode = 2; }
}
