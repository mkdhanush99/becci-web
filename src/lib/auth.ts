import "server-only";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { sendOtpSms } from "./sms";
import { TEST_OTP, testOtpEnabled } from "./bdp";
import { canAct, canSee, isAdminRole, type AdminRole, type Capability } from "./admin-roles";

const COOKIE = "becci_session";
// Figma A3: codes work for 10 minutes; limited tries; resend after a cool-down.
export const OTP_TTL = 10 * 60_000, OTP_MAX_ATTEMPTS = 5, OTP_RESEND_GAP = 60_000, OTP_PER_HOUR = 5;
const SESSION_DAYS = 365; // "stay logged in" — revocable per device

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const otpHash = (mobile: string, code: string) =>
  createHmac("sha256", process.env.OTP_SECRET || "dev").update(`${mobile}:${code}`).digest("hex");

export async function issueOtp(mobile: string): Promise<string | null> {
  const recent = await db.otp.findMany({ where: { mobile, createdAt: { gt: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: "desc" } });
  if (recent[0] && Date.now() - recent[0].createdAt.getTime() < OTP_RESEND_GAP) return "Please wait a minute before requesting another OTP.";
  if (recent.length >= OTP_PER_HOUR) return "Too many OTP requests. Try again in an hour.";
  const code = String(randomInt(100000, 1000000));
  await db.otp.create({ data: { mobile, codeHash: otpHash(mobile, code), expiresAt: new Date(Date.now() + OTP_TTL) } });
  try { await sendOtpSms(mobile, code); }
  catch (e) { console.error("OTP send failed:", (e as Error).message); return "Could not send OTP right now. Please try again shortly."; }
  return null;
}

export type OtpFail = { kind: "wrong" | "expired" | "limit"; message: string; triesLeft?: number };

// Structured result for the Figma A3 states (wrong code / expired / too many attempts).
export async function verifyOtpCode(mobile: string, code: string): Promise<OtpFail | null> {
  const c = code.trim();
  // Development/testing only: 1234 is accepted (never in production — see bdp.testOtpEnabled). Not logged.
  if (testOtpEnabled() && c === TEST_OTP) { await db.otp.deleteMany({ where: { mobile } }); return null; }
  const otp = await db.otp.findFirst({ where: { mobile }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date()) return { kind: "expired", message: "Codes work for 10 minutes. Request a new one." };
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return { kind: "limit", message: "For your security, try again in 30 minutes, or contact BECCI support." };
  if (otp.codeHash !== otpHash(mobile, c)) {
    await db.otp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    const left = OTP_MAX_ATTEMPTS - otp.attempts - 1;
    return left <= 0 ? { kind: "limit", message: "For your security, try again in 30 minutes, or contact BECCI support." } : { kind: "wrong", message: `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.`, triesLeft: left };
  }
  await db.otp.deleteMany({ where: { mobile } });
  return null;
}

export async function otpMeta(mobile: string) {
  const recent = await db.otp.findMany({ where: { mobile, createdAt: { gt: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: "desc" } });
  const last = recent[0];
  return { resendIn: last ? Math.max(0, Math.ceil((OTP_RESEND_GAP - (Date.now() - last.createdAt.getTime())) / 1000)) : 0, resendsLeft: Math.max(0, OTP_PER_HOUR - recent.length) };
}

export async function checkOtp(mobile: string, code: string): Promise<string | null> {
  if (testOtpEnabled() && code.trim() === TEST_OTP) { await db.otp.deleteMany({ where: { mobile } }); return null; }
  const otp = await db.otp.findFirst({ where: { mobile }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date()) return "OTP expired. Request a new one.";
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return "Too many wrong attempts. Request a new OTP.";
  if (otp.codeHash !== otpHash(mobile, code.trim())) {
    await db.otp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return "Incorrect OTP.";
  }
  await db.otp.deleteMany({ where: { mobile } });
  return null;
}

export async function startSession(memberId: string) {
  const token = randomBytes(32).toString("base64url");
  const device = ((await headers()).get("user-agent") || "").slice(0, 200);
  await db.session.create({ data: { id: sha(token), memberId, device } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400,
  });
}

export async function currentSessionId() {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? sha(t) : null;
}

async function currentSession() {
  const sid = await currentSessionId();
  if (!sid) return null;
  const s = await db.session.findUnique({ where: { id: sid }, include: { member: { include: { category: true, community: true } } } });
  if (!s || s.revokedAt || s.member.status === "CANCELLED") return null;
  if (Date.now() - s.lastSeen.getTime() > 3600_000) await db.session.update({ where: { id: sid }, data: { lastSeen: new Date() } });
  return s;
}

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
  return { ...s.member, adminRole: roleOf(s.member) };
}

/** Server-side guard for every admin page, action and route. `act` (default) needs full access; `see` allows view-level access. */
export async function requireAdmin(cap: Capability = "operations", mode: "act" | "see" = "act") {
  const a = await getAdmin();
  if (!a) redirect("/admin/sign-in");
  if (!(mode === "act" ? canAct(a.adminRole, cap) : canSee(a.adminRole, cap))) redirect("/admin?denied=1");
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
