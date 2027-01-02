import "server-only";
// The one place BECCI sends email. Every message passes: recipient validation → preferences/consent → suppression
// → duplicate protection (unique idempotency key) → render → Resend (with provider idempotency key) → delivery log.
// A provider failure is recorded and never thrown, so it cannot break a membership, referral or support transaction.
import { mkdirSync, writeFileSync } from "node:fs";
import { db } from "../db";
import { resend, replyTo, SENDERS } from "./client";
import { allows, inQuietHours, type EmailPrefs } from "./preferences";
import { enqueue } from "../outbox";
import { maskAddress, shortHash, validEmail } from "./logging";
import { TEMPLATES, isOptional, render, type TemplateData, type TemplateKey } from "./templates";
import type { Recipient } from "./types";

export type SendOpts = {
  idem?: string; entity?: string; urgent?: boolean;
  /** Files attached to the message (e.g. an invoice PDF). */
  attachments?: { filename: string; content: Buffer }[];
  /** Display name for the sender (address stays on the verified domain), and where replies go. */
  fromName?: string; replyTo?: string;
  /** A later try of a message that did not go out (lib/outbox.ts): continues on its existing log row. */
  retry?: boolean;
};
export type SendResult = { status: string; id?: number };
const TRANSIENT = new Set(["rate_limit_exceeded", "application_error", "internal_server_error", "daily_quota_exceeded_retry"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function memberPrefs(memberId?: string) {
  if (!memberId) return { prefs: undefined as EmailPrefs | undefined, consent: false };
  const m = await db.member.findUnique({ where: { id: memberId }, select: { data: true } });
  const d = JSON.parse(m?.data || "{}");
  return { prefs: d.bdp?.emailPrefs as EmailPrefs | undefined, consent: d.reg?.consentComms === "on" };
}

/** Send now and wait for the result (OTP, tests). */
export async function sendNow<K extends TemplateKey>(key: K, to: Recipient, data: TemplateData<K>, opts: SendOpts = {}): Promise<SendResult> {
  const t = TEMPLATES[key];
  const email = (to.email || "").trim().toLowerCase();
  const recipientRef = to.memberId || shortHash(email);
  // Duplicate protection: the same logical message (template + recipient + entity) is sent once.
  const idemKey = opts.idem ?? `${key}:${recipientRef}:${opts.entity ?? shortHash(JSON.stringify({ ...data, code: undefined }))}`;
  const base = { idemKey, memberId: to.memberId ?? "", recipient: maskAddress(email), template: key, category: t.category, entity: opts.entity ?? "" };
  const existing = await db.emailLog.findUnique({ where: { idemKey } });
  const unsent = existing && ["queued", "failed"].includes(existing.status);
  if (existing && !(opts.retry && unsent)) return { status: "duplicate", id: existing.id };
  const skip = async (status: string, detail: string) => ({ status, id: (existing
    ? await db.emailLog.update({ where: { id: existing.id }, data: { status, detail } })
    : await db.emailLog.create({ data: { ...base, status, detail } })).id });

  if (!validEmail(email)) return skip("skipped", "no valid email address");
  const { prefs, consent } = await memberPrefs(to.memberId);
  const allowed = allows(prefs, t.category, consent);
  if (!allowed.ok) return skip("skipped", allowed.why ?? "preference");
  if (!opts.urgent && isOptional(t.category) && prefs?.quietHours && inQuietHours()) return skip("skipped", "quiet hours — shown in-app and in the digest");
  if (await db.emailSuppression.findUnique({ where: { email } })) return skip("suppressed", "address previously bounced or complained");

  let log = existing;
  if (!log) try { log = await db.emailLog.create({ data: { ...base, status: "queued" } }); }
  catch { return { status: "duplicate" }; } // concurrent duplicate lost the unique-key race
  const msg = render(key, data);

  // Local/test capture (never in production): lets automated tests read what would have been sent.
  if (process.env.EMAIL_TRANSPORT === "capture" && process.env.APP_ENV !== "production") {
    const dir = process.env.EMAIL_CAPTURE_DIR || "/tmp/becci-mail";
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${log.id}-${key}.json`, JSON.stringify({ to: email, template: key, subject: msg.subject, text: msg.text, html: msg.html, replyTo: opts.replyTo, fromName: opts.fromName,
      attachments: opts.attachments?.map((a) => ({ filename: a.filename, size: a.content.length, head: a.content.subarray(0, 5).toString("latin1") })) }));
    await db.emailLog.update({ where: { id: log.id }, data: { status: "sent", detail: "captured (test transport)", attempts: 1 } });
    return { status: "sent", id: log.id };
  }
  const client = resend();
  if (!client) {
    if (process.env.NODE_ENV !== "production") console.log(`[email:${key}] → ${maskAddress(email)} (no RESEND_API_KEY; not sent)`);
    await db.emailLog.update({ where: { id: log.id }, data: { status: "skipped", detail: "email provider not configured" } });
    return { status: "skipped", id: log.id };
  }
  let from = t.category === "security" || t.category === "otp" ? SENDERS.security() : SENDERS.default();
  if (opts.fromName) {
    const addr = from.match(/<([^>]+)>/)?.[1] ?? from;
    from = `${opts.fromName.replace(/[^\p{L}\p{N} &.,'()-]/gu, "").slice(0, 60).trim() || "BECCI member"} via BECCI <${addr}>`;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { data: res, error } = await client.emails.send(
        { from, to: email, subject: msg.subject, html: msg.html, text: msg.text, replyTo: opts.replyTo || replyTo(), attachments: opts.attachments, headers: { "X-Entity-Ref-ID": idemKey.slice(0, 120) }, tags: [{ name: "template", value: key }, { name: "category", value: t.category }] },
        { idempotencyKey: idemKey.slice(0, 256) },
      );
      if (res?.id) {
        await db.emailLog.update({ where: { id: log.id }, data: { status: "sent", providerId: res.id, attempts: attempt, detail: "" } });
        return { status: "sent", id: log.id };
      }
      const transient = !!error && TRANSIENT.has(error.name);
      if (!transient || attempt === 3) {
        await db.emailLog.update({ where: { id: log.id }, data: { status: "failed", attempts: attempt, detail: `${error?.name ?? "unknown"}`.slice(0, 120) } });
        console.error(`Email ${key} failed: ${error?.name ?? "unknown"}`);
        return { status: "failed", id: log.id };
      }
    } catch (e) {
      if (attempt === 3) {
        await db.emailLog.update({ where: { id: log.id }, data: { status: "failed", attempts: attempt, detail: `network: ${(e as Error).name}`.slice(0, 120) } });
        console.error(`Email ${key} failed: network`);
        return { status: "failed", id: log.id };
      }
    }
    await sleep(attempt * 600);
  }
  return { status: "failed", id: log.id };
}

/** Queue a message: stored first, sent right after the response, tried again if that fails. Await it. */
export function sendEmail<K extends TemplateKey>(key: K, to: Recipient, data: TemplateData<K>, opts: Omit<SendOpts, "attachments" | "retry"> = {}): Promise<void> {
  if (key === "otp") throw new Error("Sign-in codes are sent with sendNow, never stored");
  // The duplicate key is fixed now, so every later try counts as the same message.
  const email = (to.email || "").trim().toLowerCase();
  const idem = opts.idem ?? `${key}:${to.memberId || shortHash(email)}:${opts.entity ?? shortHash(JSON.stringify(data))}`;
  return enqueue({ kind: "email", key, to, data, opts: { ...opts, idem } });
}

/** Retry a failed message (admin review). Re-renders from the template is not possible without data, so retries go through the original trigger. */
export async function failedMessages(limit = 50) {
  return db.emailLog.findMany({ where: { status: { in: ["failed", "bounced", "complained"] } }, orderBy: { createdAt: "desc" }, take: limit });
}
