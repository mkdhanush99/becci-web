import "server-only";
// Monitoring without an always-running worker:
//  • errors are recorded where they happen (server hook + browser reporter), grouped and scrubbed;
//  • every scheduled job records a run (start, finish, ok, duration);
//  • a monitoring pass (cron every 10 minutes, or "Run checks now") checks the database, disk, error rate,
//    email delivery and scheduled jobs, opens/resolves incidents and emails the "system" admin group.
import { statfs } from "node:fs/promises";
import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { adminAlert } from "./email/admin-alerts";

export type Status = "ok" | "warning" | "critical" | "unknown";
export type CheckResult = { key: string; label: string; status: Status; detail: string };

/** Removes personal data and secrets from error text before it is stored. */
export function scrub(s: string, max = 500) {
  return String(s ?? "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[mobile]")
    .replace(/\b\d{12}\b/g, "[number]")
    .replace(/\b(?:bearer|token|key|secret|password|otp|code)[=:\s]+\S+/gi, (m) => `${m.split(/[=:\s]/)[0]}=[hidden]`)
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]")
    .replace(/\b\d{4,6}\b/g, "[n]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

/** Group by source + route + the error's shape (numbers and ids normalised). */
export async function recordError(e: { source: "server" | "client"; message: string; route?: string; stack?: string; digest?: string }) {
  try {
    const message = scrub(e.message || "Unknown error", 300);
    const route = scrub((e.route || "").split("?")[0], 200).replace(/\/c[a-z0-9]{20,}/g, "/[id]").replace(/\/\d+(?=\/|$)/g, "/[n]");
    const sample = scrub((e.stack || "").split("\n").slice(0, 6).join(" | "), 800);
    const fingerprint = sha(`${e.source}|${route}|${message.replace(/\[[a-z]+\]/g, "")}`);
    const now = new Date();
    await db.errorEvent.upsert({
      where: { fingerprint },
      create: { fingerprint, source: e.source, route, message, sample, digest: scrub(e.digest || "", 60), firstAt: now, lastAt: now },
      update: { count: { increment: 1 }, lastAt: now, resolvedAt: null, resolvedBy: "", ...(sample ? { sample } : {}) },
    });
  } catch { /* monitoring must never break the request */ }
}

/** Run a scheduled job and record the run. Errors are recorded and re-thrown as a failed result. */
export async function runJob<T>(job: string, fn: () => Promise<T>): Promise<{ ok: true; result: T } | { ok: false; error: string }> {
  const run = await db.jobRun.create({ data: { job } });
  const t = Date.now();
  try {
    const result = await fn();
    await db.jobRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), ok: true, ms: Date.now() - t, detail: scrub(JSON.stringify(result ?? {}), 300) } });
    return { ok: true, result };
  } catch (e) {
    const msg = scrub((e as Error)?.message || String(e), 300);
    await db.jobRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), ok: false, ms: Date.now() - t, detail: msg } });
    await recordError({ source: "server", message: msg, route: `/api/cron/${job}`, stack: (e as Error)?.stack });
    return { ok: false, error: msg };
  }
}

/** True only with the right Bearer CRON_SECRET (compared in constant time). */
export function cronAuthorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(req.headers.get("authorization") ?? ""), h(`Bearer ${secret}`));
}

/** Shared cron guard + job wrapper for /api/cron/* routes. */
export async function cronRoute<T>(req: Request, job: string, fn: () => Promise<T>) {
  if (!cronAuthorised(req)) return new Response("forbidden", { status: 403 });
  const r = await runJob(job, fn);
  return r.ok ? Response.json(r.result) : Response.json({ error: "Job failed. Details are in Admin › Monitoring." }, { status: 500 });
}

/** Scheduled jobs and how often they should run (with slack). */
export const JOBS: { key: string; label: string; every: string; maxGapH: number; path: string }[] = [
  { key: "monitor", label: "Monitoring checks", every: "every 10 minutes", maxGapH: 0.5, path: "/api/cron/monitor" },
  { key: "events", label: "Event and 1:1 reminders", every: "daily", maxGapH: 26, path: "/api/cron/events" },
  { key: "membership", label: "Membership renewals", every: "daily", maxGapH: 26, path: "/api/cron/membership" },
  { key: "growth", label: "Opportunity Exchange expiry", every: "daily", maxGapH: 26, path: "/api/cron/growth" },
  { key: "digest", label: "Weekly email digest", every: "weekly", maxGapH: 8 * 24, path: "/api/cron/digest" },
  { key: "backup", label: "Database backup + restore test", every: "daily", maxGapH: 26, path: "/api/cron/backup" },
  { key: "engine", label: "BECCI Engine sync (tenders, schemes)", every: "every 6 hours", maxGapH: 13, path: "/api/cron/engine" },
];

// How long after the last start each job runs again when called through /api/cron/all (a little under its interval).
const RUN_EVERY_H: Record<string, number> = { monitor: 0, events: 23.5, membership: 23.5, growth: 23.5, digest: 7 * 24 - 0.5, backup: 23.5, engine: 5.9 };
/** Jobs due now. The backup goes first; a failed run is tried again after an hour. */
export async function dueJobs(now = new Date()) {
  const due: string[] = [];
  for (const j of [...JOBS].sort((a, b) => Number(b.key === "backup") - Number(a.key === "backup"))) {
    const last = await db.jobRun.findFirst({ where: { job: j.key }, orderBy: { startedAt: "desc" } });
    const wait = last && last.ok === false ? Math.min(1, RUN_EVERY_H[j.key] ?? 24) : RUN_EVERY_H[j.key] ?? 24;
    if (!last || now.getTime() - last.startedAt.getTime() >= wait * 36e5) due.push(j.key);
  }
  return due;
}

export async function jobStatus(now = new Date()) {
  return Promise.all(JOBS.map(async (j) => {
    const [last, lastOk] = await Promise.all([
      db.jobRun.findFirst({ where: { job: j.key, finishedAt: { not: null } }, orderBy: { startedAt: "desc" } }),
      db.jobRun.findFirst({ where: { job: j.key, ok: true }, orderBy: { startedAt: "desc" } }),
    ]);
    const late = !!lastOk && now.getTime() - lastOk.startedAt.getTime() > j.maxGapH * 36e5;
    const status: Status | "never" = !last ? "never" : last.ok === false ? "critical" : late ? "warning" : "ok";
    return { ...j, status, lastAt: last?.startedAt.toISOString() ?? null, lastOk: last?.ok ?? null, lastOkAt: lastOk?.startedAt.toISOString() ?? null, ms: last?.ms ?? 0, detail: last?.ok === false ? last.detail : "" };
  }));
}

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`;

/** All checks. Pure reads; safe to run from the admin page. */
export async function runChecks(now = new Date()): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  // Database
  try {
    const t = Date.now();
    await db.member.count({ take: 1 });
    const ms = Date.now() - t;
    out.push({ key: "database", label: "Database", status: ms > 2000 ? "warning" : "ok", detail: `Responded in ${ms} ms` });
  } catch (e) {
    out.push({ key: "database", label: "Database", status: "critical", detail: scrub((e as Error).message, 160) });
  }
  // Disk (upload folder, else app folder)
  try {
    const s = await statfs(process.env.UPLOAD_DIR || process.cwd());
    const free = s.bavail * s.bsize, total = s.blocks * s.bsize, pctFree = total ? (free / total) * 100 : 100;
    const status: Status = pctFree < 5 || free < 0.5 * 1024 ** 3 ? "critical" : pctFree < 10 || free < 1024 ** 3 ? "warning" : "ok";
    out.push({ key: "disk", label: "Disk space", status, detail: `${gb(free)} free of ${gb(total)} (${pctFree.toFixed(0)}%)` });
  } catch {
    out.push({ key: "disk", label: "Disk space", status: "unknown", detail: "Could not read disk usage on this server" });
  }
  // Errors in the last 15 minutes
  const since15 = new Date(now.getTime() - 15 * 60e3);
  const recent = await db.errorEvent.findMany({ where: { lastAt: { gte: since15 }, source: "server" }, select: { count: true } });
  const groups = recent.length;
  out.push({ key: "errors", label: "Server errors", status: groups >= 5 ? "critical" : groups >= 1 ? "warning" : "ok",
    detail: groups ? `${groups} error type${groups === 1 ? "" : "s"} seen in the last 15 minutes` : "No server errors in the last 15 minutes" });
  // Email delivery (last 24 hours)
  const since24 = new Date(now.getTime() - 864e5);
  const mail = await db.emailLog.groupBy({ by: ["status"], where: { createdAt: { gte: since24 } }, _count: { _all: true } });
  const n = (s: string[]) => mail.filter((m) => s.includes(m.status)).reduce((a, m) => a + m._count._all, 0);
  const failed = n(["failed", "bounced"]), attempted = n(["sent", "delivered", "delayed", "failed", "bounced", "complained"]);
  const rate = attempted ? Math.round((failed / attempted) * 100) : 0;
  out.push({ key: "email", label: "Email delivery", status: failed >= 5 && rate >= 20 ? "critical" : failed >= 3 && rate >= 10 ? "warning" : "ok",
    detail: attempted ? `${failed} of ${attempted} failed or bounced in 24 hours (${rate}%)` : "No emails sent in the last 24 hours" });
  // Scheduled jobs (only jobs that have run at least once can be late or failing)
  for (const j of await jobStatus(now)) {
    if (j.key === "monitor") continue;
    out.push({ key: `job:${j.key}`, label: j.label, status: j.status === "never" ? (j.key === "backup" ? "warning" : "unknown") : j.status,
      detail: j.status === "never" ? "Has never run. Set up its cron job." : j.status === "critical" ? `Last run failed: ${j.detail}` : j.status === "warning" ? `Late: last successful run ${new Date(j.lastOkAt!).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (expected ${j.every})` : `Ran ${j.every} as expected` });
  }
  return out;
}

/** Monitoring pass: store results, open/resolve incidents, email the system group, prune old rows. */
export async function runMonitor(now = new Date()) {
  const results = await runChecks(now);
  const ok = results.every((r) => r.status === "ok" || r.status === "unknown");
  await db.monitorCheck.create({ data: { at: now, ok, results: JSON.stringify(results) } });
  let opened = 0, resolved = 0;
  for (const r of results) {
    const open = await db.incident.findFirst({ where: { key: r.key, resolvedAt: null } });
    const bad = r.status === "warning" || r.status === "critical";
    if (bad && !open) {
      const inc = await db.incident.create({ data: { key: r.key, severity: r.status, title: `${r.label}: ${r.status === "critical" ? "needs attention now" : "warning"}`, detail: r.detail, openedAt: now } });
      await adminAlert("system", `${r.label} — ${r.status === "critical" ? "critical" : "warning"}`, r.detail, "/admin/monitoring", `incident:${inc.id}:open`);
      opened++;
    } else if (bad && open && open.severity !== r.status) {
      await db.incident.update({ where: { id: open.id }, data: { severity: r.status, detail: r.detail, title: `${r.label}: ${r.status === "critical" ? "needs attention now" : "warning"}` } });
      if (r.status === "critical") await adminAlert("system", `${r.label} — now critical`, r.detail, "/admin/monitoring", `incident:${open.id}:critical`);
    } else if (!bad && open) {
      await db.incident.update({ where: { id: open.id }, data: { resolvedAt: now } });
      await adminAlert("system", `${r.label} — resolved`, r.detail, "/admin/monitoring", `incident:${open.id}:resolved`);
      resolved++;
    }
  }
  await Promise.all([
    db.monitorCheck.deleteMany({ where: { at: { lt: new Date(now.getTime() - 30 * 864e5) } } }),
    db.jobRun.deleteMany({ where: { startedAt: { lt: new Date(now.getTime() - 90 * 864e5) } } }),
    db.errorEvent.deleteMany({ where: { resolvedAt: { not: null }, lastAt: { lt: new Date(now.getTime() - 30 * 864e5) } } }),
  ]);
  return { ok, checks: results.length, opened, resolved };
}

/** Share of monitoring passes that were healthy. */
export async function uptime(now = new Date()) {
  const win = async (h: number) => {
    const rows = await db.monitorCheck.findMany({ where: { at: { gte: new Date(now.getTime() - h * 36e5) } }, select: { ok: true } });
    return rows.length ? { pct: Math.round((rows.filter((r) => r.ok).length / rows.length) * 1000) / 10, checks: rows.length } : null;
  };
  return { day: await win(24), week: await win(24 * 7) };
}

export async function overview(now = new Date()) {
  const [checks, jobs, up, errors, incidents, lastPass] = await Promise.all([
    runChecks(now),
    jobStatus(now),
    uptime(now),
    db.errorEvent.findMany({ where: { lastAt: { gte: new Date(now.getTime() - 7 * 864e5) } }, orderBy: [{ resolvedAt: "asc" }, { lastAt: "desc" }], take: 50 }),
    db.incident.findMany({ orderBy: { openedAt: "desc" }, take: 20 }),
    db.monitorCheck.findFirst({ orderBy: { at: "desc" } }),
  ]);
  const worst: Status = checks.some((c) => c.status === "critical") ? "critical" : checks.some((c) => c.status === "warning") ? "warning" : "ok";
  return {
    status: worst, checks, jobs, uptime: up,
    lastPassAt: lastPass?.at.toISOString() ?? null,
    monitorLate: !lastPass || now.getTime() - lastPass.at.getTime() > 30 * 60e3,
    errors: errors.map((e) => ({ id: e.id, source: e.source, route: e.route, message: e.message, sample: e.sample, count: e.count, firstAt: e.firstAt.toISOString(), lastAt: e.lastAt.toISOString(), resolved: !!e.resolvedAt })),
    incidents: incidents.map((i) => ({ id: i.id, key: i.key, severity: i.severity, title: i.title, detail: i.detail, openedAt: i.openedAt.toISOString(), resolvedAt: i.resolvedAt?.toISOString() ?? null })),
    config: { cronSecret: !!process.env.CRON_SECRET, alertEmails: !!process.env.ADMIN_ALERT_EMAILS },
  };
}
