import "server-only";
import { testOtpEnabled } from "./bdp";
import { cleanVar, sendFast2Sms } from "./sms-fast2sms";
// OTP SMS with failover. SMS_PROVIDER is one provider or an ordered list, e.g. "blacksms,fast2sms" or "fast2sms,blacksms":
// each is tried in turn until one accepts the message. Providers: fast2sms (DLT) | blacksms | msg91.
// Per-provider credentials (FAST2SMS_API_KEY, FAST2SMS_SENDER_ID, BLACKSMS_API_KEY, BLACKSMS_SENDER_ID, MSG91_API_KEY)
// fall back to the shared SMS_API_KEY / SMS_SENDER_ID, so a single-provider setup keeps working unchanged.
// Failover covers API errors only: a message the provider accepts but the operator later rejects is not retried.
// Never log the code or the provider response body (it can echo the message).

type Send = (mobile: string, code: string) => Promise<void>;
const env = (k: string) => {
  const v = (process.env[k] || "").trim().replace(/^["']+|["']+$/g, "").trim();
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
// Provider-specific value, else the shared SMS_* one.
const cred = (provider: string, k: "API_KEY" | "SENDER_ID") => {
  // Trim whitespace and wrapping quotes: a value pasted into hPanel with a stray space or quotes is otherwise rejected (Fast2SMS 412).
  const v = (process.env[`${provider.toUpperCase()}_${k}`] || process.env[`SMS_${k}`] || "").trim().replace(/^["']+|["']+$/g, "").trim();
  if (!v) throw new Error(`${provider.toUpperCase()}_${k} (or SMS_${k}) is not set`);
  return v;
};
const hasKey = (provider: string) => !!(process.env[`${provider.toUpperCase()}_API_KEY`] || process.env.SMS_API_KEY);
export const providerList = () => (process.env.SMS_PROVIDER || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);

const msg91: Send = async (mobile, code) => {
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: cred("msg91", "API_KEY"), "content-type": "application/json" }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ template_id: env("SMS_DLT_TEMPLATE_ID_OTP"), short_url: "0", recipients: [{ mobiles: `91${mobile}`, [process.env.SMS_OTP_VAR || "otp"]: code }] }),
  });
  if (!res.ok) throw new Error(`MSG91 failed: HTTP ${res.status}`);
};

// Fast2SMS DLT route: SMS_DLT_TEMPLATE_ID_OTP is the Message ID from Fast2SMS DLT Manager; the template has one {#var#}.
const fast2sms: Send = (mobile, code) =>
  sendFast2Sms({ apiKey: cred("fast2sms", "API_KEY"), senderId: cred("fast2sms", "SENDER_ID"), messageId: env("SMS_DLT_TEMPLATE_ID_OTP") }, mobile, [code]);

// BlackSMS — https://blacksms.in/.well-known/openapi.json (POST /sms, raw key in Authorization).
const blacksms: Send = async (mobile, code) => {
  const res = await fetch("https://blacksms.in/sms", {
    method: "POST",
    headers: { authorization: cred("blacksms", "API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ sender_id: cred("blacksms", "SENDER_ID"), variables_values: code, numbers: mobile }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.status !== 1) {
    const why = { 400: "validation error", 401: "bad API key", 402: "insufficient wallet balance", 429: "rate limited" }[res.status] ?? "failed";
    throw new Error(`BlackSMS ${why}: HTTP ${res.status}`);
  }
};

const PROVIDERS: Record<string, Send> = { blacksms, msg91, fast2sms };

export async function sendOtpSms(mobile: string, code: string) {
  const chain = providerList().filter((n) => PROVIDERS[n] && (hasKey(n) || process.env.NODE_ENV === "production"));
  if (chain.length) {
    let last: Error | undefined;
    for (const n of chain) {
      try { await PROVIDERS[n](mobile, code); if (last) console.warn(`[sms] OTP sent via fallback ${n}`); return; }
      catch (e) {
        last = e as Error;
        // On an auth rejection, log only the key's length (never any of its characters) so a wrong or truncated paste can be spotted.
        const auth = /HTTP 401|code 412/.test(last.message) ? ` (key length ${(() => { try { return cred(n, "API_KEY").length; } catch { return 0; } })()})` : "";
        console.error(`[sms] ${n} failed:`, last.message + auth);
      }
    }
    throw last!;
  }
  // Staging preview without an SMS provider: the test code is explicitly enabled (never when APP_ENV=production),
  // so skip sending. The real code is not logged.
  if (testOtpEnabled()) return;
  // No provider: dev prints to the server terminal; production refuses rather than silently dropping the OTP.
  if (process.env.NODE_ENV === "production") throw new Error("SMS_PROVIDER not configured");
  console.log(`\n[DEV SMS → ${mobile}] ${code} is your BECCI verification code. Valid for 5 minutes.\n`);
}

// Visitor invitation SMS. Needs a DLT-approved invitation template (SMS_DLT_TEMPLATE_ID_INVITE) with two variables:
// the inviter's name and the invitation link. Without it nothing is sent and the caller is told "not_configured";
// never reported as sent. BlackSMS is OTP-only. Local tests can capture instead (never in production).
export type InviteSms = "sent" | "not_configured";
export async function sendInviteSms(mobile: string, inviter: string, link: string): Promise<InviteSms> {
  if (process.env.SMS_TRANSPORT === "capture" && process.env.APP_ENV !== "production") {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    const dir = process.env.SMS_CAPTURE_DIR || "/tmp/becci-sms";
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${Date.now()}-invite-${mobile}.json`, JSON.stringify({ to: mobile, template: "invite", inviter, link }));
    return "sent";
  }
  const provider = providerList().find((n) => ["fast2sms", "msg91"].includes(n) && hasKey(n)) || "";
  const tpl = process.env.SMS_DLT_TEMPLATE_ID_INVITE;
  if (!tpl || !provider) return "not_configured";
  const name = inviter.slice(0, 30);
  if (provider === "msg91") {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST", headers: { authkey: cred("msg91", "API_KEY"), "content-type": "application/json" }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ template_id: tpl, short_url: "0", recipients: [{ mobiles: `91${mobile}`, inviter: name, link }] }),
    });
    if (!res.ok) throw new Error(`MSG91 failed: HTTP ${res.status}`);
    return "sent";
  }
  await sendFast2Sms({ apiKey: cred("fast2sms", "API_KEY"), senderId: cred("fast2sms", "SENDER_ID"), messageId: tpl }, mobile, [cleanVar(name), link]);
  return "sent";
}
export const inviteSmsReady = () => (process.env.SMS_TRANSPORT === "capture" && process.env.APP_ENV !== "production") || (!!process.env.SMS_DLT_TEMPLATE_ID_INVITE && providerList().some((n) => ["msg91", "fast2sms"].includes(n) && hasKey(n)));

// "Application received" SMS (DLT template with one {#alp#}: the application reference). Sent only when
// SMS_DLT_TEMPLATE_ID_APP_RECEIVED is set and the provider is fast2sms; otherwise skipped. Never throws to the caller.
// {#alp#} accepts letters and digits only, so the reference is sent without separators (BECCI-APP-2026-000123 → BECCIAPP2026000123).
export async function sendApplicationReceivedSms(mobile: string | null | undefined, ref: string): Promise<"sent" | "skipped" | "failed"> {
  if (!mobile) return "skipped";
  const value = ref.replace(/[^A-Za-z0-9]/g, "").slice(0, 30);
  if (!value) return "skipped";
  try {
    if (process.env.SMS_TRANSPORT === "capture" && process.env.APP_ENV !== "production") {
      const { mkdirSync, writeFileSync } = await import("node:fs");
      const dir = process.env.SMS_CAPTURE_DIR || "/tmp/becci-sms";
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/${Date.now()}-application-${mobile}.json`, JSON.stringify({ to: mobile, template: "application_received", ref: value }));
      return "sent";
    }
    const tpl = process.env.SMS_DLT_TEMPLATE_ID_APP_RECEIVED;
    if (!tpl || !providerList().includes("fast2sms") || !hasKey("fast2sms")) return "skipped";
    await sendFast2Sms({ apiKey: cred("fast2sms", "API_KEY"), senderId: cred("fast2sms", "SENDER_ID"), messageId: tpl }, mobile, [value]);
    return "sent";
  } catch (e) {
    console.error("[sms] application received:", (e as Error).message);
    return "failed";
  }
}
