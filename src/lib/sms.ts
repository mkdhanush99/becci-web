import "server-only";
import { testOtpEnabled } from "./bdp";
// OTP SMS. Pick with SMS_PROVIDER = blacksms (temporary, pre-DLT) | msg91 | fast2sms (DLT).
// Never log the code or the provider response body (it can echo the message).

type Send = (mobile: string, code: string) => Promise<void>;
const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

const msg91: Send = async (mobile, code) => {
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: env("SMS_API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ template_id: env("SMS_DLT_TEMPLATE_ID_OTP"), short_url: "0", recipients: [{ mobiles: `91${mobile}`, [process.env.SMS_OTP_VAR || "otp"]: code }] }),
  });
  if (!res.ok) throw new Error(`MSG91 failed: HTTP ${res.status}`);
};

const fast2sms: Send = async (mobile, code) => {
  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: { authorization: env("SMS_API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ route: "dlt", sender_id: env("SMS_SENDER_ID"), message: env("SMS_DLT_TEMPLATE_ID_OTP"), variables_values: code, numbers: mobile, flash: 0 }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.return === false) throw new Error(`Fast2SMS failed: HTTP ${res.status}`);
};

// BlackSMS — https://blacksms.in/.well-known/openapi.json (POST /sms, raw key in Authorization).
const blacksms: Send = async (mobile, code) => {
  const res = await fetch("https://blacksms.in/sms", {
    method: "POST",
    headers: { authorization: env("SMS_API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ sender_id: env("SMS_SENDER_ID"), variables_values: code, numbers: mobile }),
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
  const p = PROVIDERS[process.env.SMS_PROVIDER || ""];
  if (p && (process.env.SMS_API_KEY || process.env.NODE_ENV === "production")) return p(mobile, code);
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
  const provider = process.env.SMS_PROVIDER || "";
  const tpl = process.env.SMS_DLT_TEMPLATE_ID_INVITE;
  if (!tpl || !process.env.SMS_API_KEY || !["msg91", "fast2sms"].includes(provider)) return "not_configured";
  const name = inviter.slice(0, 30);
  if (provider === "msg91") {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST", headers: { authkey: env("SMS_API_KEY"), "content-type": "application/json" }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ template_id: tpl, short_url: "0", recipients: [{ mobiles: `91${mobile}`, inviter: name, link }] }),
    });
    if (!res.ok) throw new Error(`MSG91 failed: HTTP ${res.status}`);
    return "sent";
  }
  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST", headers: { authorization: env("SMS_API_KEY"), "content-type": "application/json" }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ route: "dlt", sender_id: env("SMS_SENDER_ID"), message: tpl, variables_values: `${name.replace(/\|/g, " ")}|${link}`, numbers: mobile, flash: 0 }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.return === false) throw new Error(`Fast2SMS failed: HTTP ${res.status}`);
  return "sent";
}
export const inviteSmsReady = () => (process.env.SMS_TRANSPORT === "capture" && process.env.APP_ENV !== "production") || (!!process.env.SMS_DLT_TEMPLATE_ID_INVITE && !!process.env.SMS_API_KEY && ["msg91", "fast2sms"].includes(process.env.SMS_PROVIDER || ""));
