import "server-only";
// Scheme engagement tracking. Events are recorded on the server only, validated, rate limited and de-duplicated.
// A click on Apply is an "apply_click"; the server redirect to the official site is a "redirect". Neither means an
// application was made: "submitted" and the outcome are only set by an explicit member or admin confirmation, and
// the source of that confirmation is stored. No IP address or user agent is stored, only a device category.
import { randomUUID } from "node:crypto";
import { db } from "./db";

export const CLIENT_EVENTS = ["view", "detail", "eligibility", "share", "apply_click"] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];
export type SchemeEventType = ClientEvent | "bookmark" | "unbookmark" | "redirect" | "revisit" | "submitted" | "outcome";
export const SOURCES = ["list", "detail", "saved", "activity", "share", "direct", "dashboard"] as const;
export type Source = (typeof SOURCES)[number];

export { STAGES, STAGE_LABEL, isStage, type Stage } from "./scheme-stages";
import { STAGES, type Stage } from "./scheme-stages";
const rank = (s: string) => STAGES.indexOf(s as Stage);
/** Stages that behaviour alone may reach. Anything after "redirected" needs a confirmation. */
const AUTO_MAX = rank("redirected");

const VIEW_WINDOW_MS = 30 * 60e3; // one view / detail per member per scheme per 30 minutes
const CLICK_WINDOW_MS = 3e3; // the same click within 3 seconds is a double click
const RATE_PER_MIN = 120;
export const RETENTION_DAYS = Math.max(30, Number(process.env.SCHEME_EVENT_RETENTION_DAYS) || 400);

export const isClientEvent = (t: unknown): t is ClientEvent => typeof t === "string" && (CLIENT_EVENTS as readonly string[]).includes(t);
export const isSource = (s: unknown): s is Source => typeof s === "string" && (SOURCES as readonly string[]).includes(s);
export const validEventId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(s);
/** "scheme:12" or "12" → 12. Only scheme opportunities are tracked. */
export function schemeIdOf(oppId: unknown): number | null {
  const m = /^(?:scheme:)?(\d{1,9})$/.exec(String(oppId ?? ""));
  return m ? Number(m[1]) : null;
}

/** Device category from the user agent. The user agent itself is never stored. */
export function deviceOf(ua: string | null | undefined): "mobile" | "tablet" | "desktop" | "other" {
  const u = (ua ?? "").toLowerCase();
  if (!u) return "other";
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/.test(u)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/.test(u)) return "mobile";
  if (/bot|crawl|spider|headless/.test(u)) return "other";
  return "desktop";
}

async function published(schemeId: number) {
  const s = await db.scheme.findUnique({ where: { id: schemeId }, select: { id: true, status: true, link: true, name: true } });
  return s && s.status === "published" ? s : null;
}

/** Move a member's application forward to `to` (never backwards, never past "redirected"). */
async function advance(memberId: string, schemeId: number, to: Stage, retry = true): Promise<void> {
  if (rank(to) > AUTO_MAX) return;
  const cur = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId, schemeId } } });
  if (!cur) {
    try {
      await db.schemeApplication.create({ data: { memberId, schemeId, stage: to, logs: { create: { from: "", to, by: "system" } } } });
    } catch {
      if (retry) return advance(memberId, schemeId, to, false); // created by a concurrent request: advance that row
    }
    return;
  }
  if (rank(cur.stage) >= rank(to)) return;
  // Conditional update: a concurrent request that already moved further ahead is never overwritten.
  const lower = STAGES.slice(0, rank(to)) as unknown as string[];
  const r = await db.schemeApplication.updateMany({ where: { id: cur.id, stage: { in: lower } }, data: { stage: to } });
  if (r.count) await db.schemeApplicationLog.create({ data: { applicationId: cur.id, from: cur.stage, to, by: "system" } });
}

const STAGE_FOR: Partial<Record<SchemeEventType, Stage>> = { bookmark: "interested", eligibility: "eligibility_checked", apply_click: "apply_clicked", redirect: "redirected" };

export type RecordResult = { ok: true; stored: boolean } | { ok: false; error: string; status: number };

/**
 * Record one event. `eventId` identifies the action on the client (a double render or double click sends the same id);
 * views and detail opens are also limited to one per 30 minutes per member and scheme.
 */
export async function recordSchemeEvent(e: { memberId: string; schemeId: number; type: SchemeEventType; eventId?: string; source?: string; ua?: string | null; meta?: string; now?: Date }): Promise<RecordResult> {
  const now = e.now ?? new Date();
  const scheme = await published(e.schemeId);
  if (!scheme) return { ok: false, error: "Unknown scheme.", status: 404 };
  const recent = await db.schemeEvent.count({ where: { memberId: e.memberId, at: { gt: new Date(now.getTime() - 60e3) } } });
  if (recent >= RATE_PER_MIN) return { ok: false, error: "Too many events. Try again in a minute.", status: 429 };

  const eventId = e.eventId && validEventId(e.eventId) ? e.eventId : randomUUID();
  let dedupeKey: string;
  if (e.type === "view" || e.type === "detail") {
    dedupeKey = `${e.type}:${e.memberId}:${e.schemeId}:${Math.floor(now.getTime() / VIEW_WINDOW_MS)}`;
  } else {
    dedupeKey = `${e.type}:${e.memberId}:${eventId}`;
    if (["apply_click", "share", "eligibility", "redirect", "bookmark", "unbookmark"].includes(e.type)) {
      const dbl = await db.schemeEvent.findFirst({ where: { memberId: e.memberId, schemeId: e.schemeId, type: e.type, at: { gt: new Date(now.getTime() - CLICK_WINDOW_MS) } }, select: { id: true } });
      if (dbl) return { ok: true, stored: false };
    }
  }
  const source = isSource(e.source) || e.source === "member" || e.source === "admin" ? e.source : "direct";
  try {
    await db.schemeEvent.create({ data: { schemeId: e.schemeId, memberId: e.memberId, type: e.type, eventId, dedupeKey, source, device: deviceOf(e.ua), meta: (e.meta ?? "").slice(0, 40), at: now } });
  } catch {
    return { ok: true, stored: false }; // dedupeKey already stored
  }

  // A detail opened on an earlier day than a previous one is a revisit (once per day).
  if (e.type === "detail") {
    const ist = (d: Date) => new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 10);
    const first = await db.schemeEvent.findFirst({ where: { memberId: e.memberId, schemeId: e.schemeId, type: "detail" }, orderBy: { at: "asc" }, select: { at: true } });
    if (first && ist(first.at) !== ist(now)) {
      try {
        await db.schemeEvent.create({ data: { schemeId: e.schemeId, memberId: e.memberId, type: "revisit", eventId, dedupeKey: `revisit:${e.memberId}:${e.schemeId}:${ist(now)}`, source, device: deviceOf(e.ua), at: now } });
      } catch { /* already a revisit today */ }
    }
  }
  const stage = STAGE_FOR[e.type];
  if (stage) await advance(e.memberId, e.schemeId, stage);
  return { ok: true, stored: true };
}

/** The official link for a redirect, only http(s). */
export async function redirectTarget(schemeId: number) {
  const s = await published(schemeId);
  if (!s) return null;
  try {
    const u = new URL(s.link);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Member confirms they submitted an application on the official portal. */
export async function memberConfirmSubmitted(memberId: string, schemeId: number, reference: string) {
  if (!(await published(schemeId))) return { error: "Unknown scheme." };
  const ref = reference.replace(/[^\w\-/ .]/g, "").trim().slice(0, 60);
  const cur = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId, schemeId } } });
  const now = new Date();
  if (cur && rank(cur.stage) >= rank("submitted")) {
    if (ref && ref !== cur.reference) await db.schemeApplication.update({ where: { id: cur.id }, data: { reference: ref } });
    return { ok: true as const };
  }
  if (cur) {
    await db.schemeApplication.update({ where: { id: cur.id }, data: { stage: "submitted", submittedAt: now, submittedSource: "member", reference: ref, logs: { create: { from: cur.stage, to: "submitted", by: "member", actorId: memberId } } } });
  } else {
    await db.schemeApplication.create({ data: { memberId, schemeId, stage: "submitted", submittedAt: now, submittedSource: "member", reference: ref, logs: { create: { from: "", to: "submitted", by: "member", actorId: memberId } } } });
  }
  await recordSchemeEvent({ memberId, schemeId, type: "submitted", source: "member", now });
  return { ok: true as const };
}

/** Member reports the outcome. Only after they have confirmed a submission. */
export async function memberReportOutcome(memberId: string, schemeId: number, outcome: "approved" | "rejected") {
  const cur = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId, schemeId } } });
  if (!cur || rank(cur.stage) < rank("submitted")) return { error: "Confirm that you submitted an application first." };
  if (cur.stage === outcome) return { ok: true as const };
  const now = new Date();
  await db.schemeApplication.update({ where: { id: cur.id }, data: { stage: outcome, decidedAt: now, outcomeSource: "member", logs: { create: { from: cur.stage, to: outcome, by: "member", actorId: memberId } } } });
  await recordSchemeEvent({ memberId, schemeId, type: "outcome", source: "member", meta: outcome, now });
  return { ok: true as const };
}

/** Admin moves an application to any stage, with a reason. Audited. Caller checks the admin's permission. */
export async function adminSetStage(adminId: string, applicationId: number, to: Stage, reason: string) {
  const why = reason.trim().slice(0, 300);
  if (why.length < 3) return { error: "Give a reason for the change." };
  const cur = await db.schemeApplication.findUnique({ where: { id: applicationId } });
  if (!cur) return { error: "Application not found." };
  if (cur.stage === to) return { ok: true as const };
  const now = new Date();
  const confirmed = rank(to) >= rank("submitted");
  await db.schemeApplication.update({
    where: { id: cur.id },
    data: {
      stage: to,
      ...(confirmed && !cur.submittedAt ? { submittedAt: now, submittedSource: "admin" } : {}),
      ...(!confirmed ? { submittedAt: null, submittedSource: "", decidedAt: null, outcomeSource: "" } : {}),
      ...(to === "approved" || to === "rejected" ? { decidedAt: now, outcomeSource: "admin" } : confirmed ? { decidedAt: null, outcomeSource: "" } : {}),
      logs: { create: { from: cur.stage, to, by: "admin", actorId: adminId, reason: why } },
    },
  });
  await db.auditLog.create({ data: { actorId: adminId, action: "scheme_application.stage", target: `${cur.memberId}:scheme:${cur.schemeId}`, reason: `${cur.stage} → ${to}: ${why}` } });
  return { ok: true as const };
}

/** Delete events older than the retention period. Called from the daily cron job. */
export async function purgeSchemeEvents(now = new Date()) {
  const r = await db.schemeEvent.deleteMany({ where: { at: { lt: new Date(now.getTime() - RETENTION_DAYS * 864e5) } } });
  return { purged: r.count, retentionDays: RETENTION_DAYS };
}
