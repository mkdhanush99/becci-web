import "server-only";
import { cache } from "react";
import { clientIp, SITE_CAPS } from "./client-ip";
import { emailConfirmed } from "./email-confirm";
import { scopeOf } from "./jurisdiction";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "./db";
import { sendOtpSms } from "./sms";
import { TEST_OTP, isTestMobile, testMobileCodeOk, testOtpEnabled } from "./bdp";
import { canAct, canSee, isAdminRole, type AdminRole, type Capability } from "./admin-roles";
import { otpSecret } from "./secrets";

const COOKIE = "becci_session";
// Codes work for 5 minutes (matches the approved DLT OTP SMS text); limited tries; resend after a cool-down.
export const OTP_TTL = 5 * 60_000, OTP_MAX_ATTEMPTS = 5, OTP_RESEND_GAP = 60_000, OTP_PER_HOUR = 5;
// OTP_PER_HOUR counts one requester (number + address), so a stranger asking for codes does not use up the owner's.
// OTP_PER_NUMBER_HOUR is the ceiling for a number from everywhere together (message cost, nuisance).
const OTP_PER_NUMBER_HOUR = 20;
const adminMfaHours = () => { const h = Number(process.env.ADMIN_MFA_HOURS); return Number.isFinite(h) && h > 0 && h <= 24 ? h : 12; };
const SESSION_DAYS = 60; // then sign in again; each device can be signed out earlier in Settings

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const otpHash = (mobile: string, code: string) =>
  createHmac("sha256", otpSecret()).update(`${mobile}:${code}`).digest("hex");

export const OTP_PER_IP_HOUR = 20;
/**
 * Issue a sign-in/verification code by SMS (default) or email. Asking for another code does not cancel one that is
 * still on its way: each works for OTP_TTL and allows OTP_MAX_ATTEMPTS tries. Codes are hashed (HMAC) at rest and
 * rate-limited per requester, per number and per IP. Never logged.
 */
/** A listed test number with its fixed code. Never for admin accounts. */
async function testNumberPass(mobile: string, code: string) {
  if (!testMobileCodeOk(mobile, code)) return false;
  const m = await db.member.findUnique({ where: { mobile }, select: { role: true } });
  if (m?.role === "admin") return false;
  await db.otp.deleteMany({ where: { mobile } });
  return true;
}

/** channel "both" (member sign-in): the same code goes by SMS and to the confirmed email on the account, if any.
 *  It counts as sent when either channel accepts it, so a failed SMS or email alone does not block sign-in. */
export async function issueOtp(mobile: string, channel: "sms" | "email" | "both" = "sms", o: { noAccount?: boolean; later?: boolean } = {}): Promise<string | null> {
  const ip = clientIp(await headers());
  const since = new Date(Date.now() - 3600_000);
  const recent = await db.otp.findMany({ where: { mobile, createdAt: { gt: since } }, orderBy: { createdAt: "desc" } });
  if (recent[0] && Date.now() - recent[0].createdAt.getTime() < OTP_RESEND_GAP) return "Please wait a minute before requesting another OTP.";
  if (recent.filter((x) => x.ip === ip || !x.ip).length >= OTP_PER_HOUR || recent.length >= OTP_PER_NUMBER_HOUR) return "Too many OTP requests. Try again in an hour.";
  if (ip !== "local" && (await db.otp.count({ where: { ip, createdAt: { gt: since } } })) >= OTP_PER_IP_HOUR) return "Too many OTP requests from this connection. Try again in an hour.";
  // No account to sign in to: the request is counted and answered exactly like a real one, but nothing is sent and the
  // stored value can never match a code.
  if (o.noAccount) {
    await db.otp.create({ data: { mobile, codeHash: randomBytes(32).toString("hex"), expiresAt: new Date(Date.now() + OTP_TTL), channel: "none", ip } });
    return null;
  }
  const found = await db.member.findUnique({ where: { mobile }, select: { id: true, name: true, email: true, data: true, status: true } });
  // Registration codes go to numbers nobody has confirmed yet: a whole-site limit keeps SMS cost bounded.
  if (found?.status === "OTP_PENDING" && (await db.otp.count({ where: { channel: "sms", createdAt: { gt: since } } })) >= SITE_CAPS.newNumberSmsHour()) return "Too many OTP requests right now. Try again in an hour.";
  // Codes go by email only to an address its owner has confirmed (Settings › Email), never to a mistyped one.
  const member = channel !== "sms" && found && emailConfirmed(found) ? found : null;
  if (channel === "email" && !member) return null; // same answer as when it is sent: nothing is revealed about the account
  const code = String(randomInt(100000, 1000000));
  const row = await db.otp.create({ data: { mobile, codeHash: otpHash(mobile, code), expiresAt: new Date(Date.now() + OTP_TTL), channel, ip } });
  const byEmail = async (m: { id: string; name: string; email: string }) => {
    const { sendNow } = await import("./email/send");
    return (await sendNow("otp", { email: m.email, name: m.name, memberId: m.id }, { name: m.name, code, minutes: OTP_TTL / 60_000, purpose: "sign in to the BECCI member portal" }, { idem: `otp:${row.id}`, urgent: true })).status;
  };
  const send = async (): Promise<string | null> => { try {
    if (channel === "email" && member) {
      const st = await byEmail(member);
      if (!["sent", "skipped"].includes(st)) throw new Error(`email ${st}`);
    } else if (isTestMobile(mobile)) {
      // test numbers use their fixed code; no SMS or email is sent
    } else if (channel === "both") {
      const [sms, mail] = await Promise.allSettled([sendOtpSms(mobile, code), member?.email ? byEmail(member) : Promise.resolve("none")]);
      const mailSent = mail.status === "fulfilled" && mail.value === "sent";
      if (mail.status === "rejected" || (mail.value !== "sent" && mail.value !== "none")) console.error("OTP email copy not sent:", mail.status === "rejected" ? (mail.reason as Error).message : mail.value);
      if (sms.status === "rejected") {
        if (!mailSent) throw sms.reason as Error;
        console.error("OTP SMS failed; the email copy was sent:", (sms.reason as Error).message);
      }
    } else await sendOtpSms(mobile, code);
  } catch (e) { console.error(`OTP send failed (${channel}):`, (e as Error).message); return "Could not send OTP right now. Please try again shortly."; }
  return null; };
  if (!o.later) return send();
  after(async () => { await send(); });
  return null;
}

/** Sign-in code. The answer and its timing are the same whether or not the number has an account: `ok` only decides
 *  whether a code really goes out, and it goes out after the reply. */
export const signInOtp = (mobile: string, ok: boolean, channel: "sms" | "email" | "both") => issueOtp(mobile, channel, { later: true, noAccount: !ok });

export type OtpFail = { kind: "wrong" | "expired" | "limit"; message: string; triesLeft?: number };

const LIMIT: OtpFail = { kind: "limit", message: "For your security, try again in 30 minutes, or contact BECCI support." };
const EXPIRED: OtpFail = { kind: "expired", message: "Codes work for 5 minutes. Request a new one." };

// Structured result for the Figma A3 states (wrong code / expired / too many attempts).
export async function verifyOtpCode(mobile: string, code: string): Promise<OtpFail | null> {
  const c = code.trim();
  // Development/testing only: 1234 is accepted (never in production — see bdp.testOtpEnabled). Not logged.
  if (testOtpEnabled() && c === TEST_OTP) { await db.otp.deleteMany({ where: { mobile } }); return null; }
  if (await testNumberPass(mobile, c)) return null;
  const live = await db.otp.findMany({ where: { mobile, expiresAt: { gte: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!live.length) return EXPIRED;
  // Every code still valid is checked, and each uses up one of its own tries BEFORE it is looked at, in a single
  // statement: guesses sent together cannot share a try, and no code is ever compared more than OTP_MAX_ATTEMPTS times.
  let left = -1;
  for (const otp of live) {
    const claim = await db.otp.updateMany({ where: { id: otp.id, attempts: { lt: OTP_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
    if (!claim.count) continue;
    if (otp.codeHash === otpHash(mobile, c)) {
      // A code works once: only the request that removes it signs in.
      const used = await db.otp.deleteMany({ where: { id: otp.id } });
      if (!used.count) return EXPIRED;
      await db.otp.deleteMany({ where: { mobile } });
      return null;
    }
    left = Math.max(left, OTP_MAX_ATTEMPTS - ((await db.otp.findUnique({ where: { id: otp.id }, select: { attempts: true } }))?.attempts ?? OTP_MAX_ATTEMPTS));
  }
  return left <= 0 ? LIMIT : { kind: "wrong", message: `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.`, triesLeft: left };
}

export async function otpMeta(mobile: string) {
  const recent = await db.otp.findMany({ where: { mobile, createdAt: { gt: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: "desc" } });
  const ip = clientIp(await headers());
  const last = recent[0];
  return { resendIn: last ? Math.max(0, Math.ceil((OTP_RESEND_GAP - (Date.now() - last.createdAt.getTime())) / 1000)) : 0, resendsLeft: Math.max(0, Math.min(OTP_PER_HOUR - recent.filter((x) => x.ip === ip || !x.ip).length, OTP_PER_NUMBER_HOUR - recent.length)) };
}

/** Same check for the older /login pages, as plain text. */
export async function checkOtp(mobile: string, code: string): Promise<string | null> {
  const fail = await verifyOtpCode(mobile, code);
  return !fail ? null : fail.kind === "expired" ? "OTP expired. Request a new one." : fail.kind === "limit" ? "Too many wrong attempts. Request a new OTP." : "Incorrect OTP.";
}

export async function startSession(memberId: string, opts: { mfa?: boolean } = {}) {
  const token = randomBytes(32).toString("base64url");
  const device = ((await headers()).get("user-agent") || "").slice(0, 200);
  await db.session.create({ data: { id: sha(token), memberId, device, mfaAt: opts.mfa ? new Date() : null } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400,
  });
}

export async function currentSessionId() {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? sha(t) : null;
}

// Memoised per server render (React cache): the layout and the page each ask for the member, and before this every
// ask re-ran the session + member + category + community query. Outside a render (server actions, route handlers)
// React's cache() calls straight through, so writes there always read fresh data.
const currentSession = cache(async () => {
  const sid = await currentSessionId();
  if (!sid) return null;
  const s = await db.session.findUnique({ where: { id: sid }, include: { member: { include: { category: true, community: true } } } });
  if (!s || s.revokedAt || s.member.status === "CANCELLED") return null;
  // Server-side absolute lifetime: the cookie's maxAge is only a browser hint, so a copied token expires here too.
  if (Date.now() - s.createdAt.getTime() > SESSION_DAYS * 86400_000) return null;
  if (Date.now() - s.lastSeen.getTime() > 3600_000) await db.session.update({ where: { id: sid }, data: { lastSeen: new Date() } });
  return s;
});

export async function getMember() {
  return (await currentSession())?.member ?? null;
}

export async function requireMember() {
  const m = await getMember();
  if (!m) redirect("/sign-in");
  return m;
}

// Admin console (Figma U0/U7): an admin session needs the mobile OTP *and* the authenticator code (session.mfaAt).
// A legacy admin with no adminRole is treated as Super admin (the bootstrap ADMIN_MOBILE account).
export const roleOf = (m: { adminRole: string }): AdminRole => (isAdminRole(m.adminRole) ? m.adminRole : "super_admin");

export async function getAdmin() {
  const s = await currentSession();
  if (!s || s.member.role !== "admin" || !s.member.adminActive || !s.mfaAt) return null;
  // Admin second factor is good for ADMIN_MFA_HOURS (default 12): after that the console asks for OTP + code again.
  if (Date.now() - s.mfaAt.getTime() > adminMfaHours() * 3600_000) return null;
  const adminRole = roleOf(s.member);
  return { ...s.member, adminRole, scope: scopeOf({ ...s.member, adminRole }) };
}

/** Server-side guard for every admin page, action and route. `act` (default) needs full access; `see` allows view-level access.
 * State and district administrators are refused everywhere unless the caller passes `{ scoped: true }`, which promises
 * that the caller filters or checks every member record by `a.scope` (fail closed: unreviewed areas stay national-only). */
export async function requireAdmin(cap: Capability = "operations", mode: "act" | "see" = "act", opts: { scoped?: boolean } = {}) {
  const a = await getAdmin();
  if (!a) redirect("/admin/sign-in");
  if (!(mode === "act" ? canAct(a.adminRole, cap) : canSee(a.adminRole, cap))) redirect("/admin?denied=1");
  if (!a.scope.national && !opts.scoped) redirect("/admin?denied=1");
  return a;
}

/** Any signed-in admin with MFA complete (used by the console layout). */
export async function requireAnyAdmin() {
  const a = await getAdmin();
  if (!a) redirect("/admin/sign-in");
  return a;
}

/** Signed-in admin who still has to complete the second factor (U0 step 2). */
export async function pendingAdmin() {
  const s = await currentSession();
  if (!s || s.member.role !== "admin" || !s.member.adminActive) return null;
  return { session: s, member: s.member };
}

export async function endSession() {
  const sid = await currentSessionId();
  if (sid) await db.session.updateMany({ where: { id: sid }, data: { revokedAt: new Date() } });
  (await cookies()).delete(COOKIE);
}

// Category feature access — enforce on every protected page/API, not just in the menu.
export function can(m: { status: string; role: string; category: { features: string } | null }, feature: string) {
  if (m.role === "admin") return true;
  if (m.status !== "ACTIVE" || !m.category) return false;
  return m.category.features.split(",").includes(feature);
}

export const audit = (actorId: string, action: string, target: string, reason = "") => db.auditLog.create({ data: { actorId, action, target, reason: reason.slice(0, 500) } });

// Mobile awaiting OTP — kept in a short-lived httpOnly cookie, not the URL.
export async function setPendingMobile(mobile: string) {
  (await cookies()).set("becci_otp_mobile", mobile, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 900 });
}
export async function getPendingMobile() {
  return (await cookies()).get("becci_otp_mobile")?.value || "";
}
