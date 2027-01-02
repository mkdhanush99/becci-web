"use server";
// Figma U0 — admin sign-in. Step 1: registered mobile + SMS OTP (the platform has no passwords).
// Step 2: 6-digit authenticator (TOTP) code. MFA is required for every admin; sessions only reach the console after both.
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, endSession, getPendingMobile, issueOtp, pendingAdmin, setPendingMobile, startSession, verifyOtpCode } from "@/lib/auth";
import { testOtpEnabled } from "@/lib/bdp";
import { decryptField, encryptField } from "@/lib/business-server";
import { newTotpSecret, verifyTotp } from "@/lib/totp";
import { LOGIN_ID, checkPassword, hashPassword, passwordProblem } from "@/lib/staff-login";

export type St = { error?: string; loginId?: string; field?: string; done?: string } | null;
const MAX_FAILS = 5, LOCK_MS = 30 * 60_000;
// Development/testing only (same policy as the 1234 SMS test code): never accepted when APP_ENV=production.
const TEST_TOTP = "000000";

export async function sendAdminOtp(_: St, fd: FormData): Promise<St> {
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: "Enter a valid 10-digit mobile number." };
  const m = await db.member.findUnique({ where: { mobile } });
  if (m && m.role === "admin" && m.adminActive) {
    const err = await issueOtp(mobile);
    if (err && !err.startsWith("Please wait")) return { error: err };
  }
  // Same response whether or not the number belongs to an admin (no account enumeration).
  await setPendingMobile(mobile);
  redirect("/admin/sign-in?step=otp");
}

/** Resend the SMS code to the number in progress. Same answer whether or not it is an admin number. */
export async function resendAdminOtp(_: St, _fd: FormData): Promise<St> {
  const mobile = await getPendingMobile();
  if (!mobile) redirect("/admin/sign-in");
  const m = await db.member.findUnique({ where: { mobile } });
  if (m && m.role === "admin" && m.adminActive) {
    const err = await issueOtp(mobile);
    if (err) return { error: err.startsWith("Please wait") ? "Please wait a minute before asking for another code." : err };
  }
  return { done: "If that number has admin access, a new code is on its way." };
}

export async function checkAdminOtp(_: St, fd: FormData): Promise<St> {
  const mobile = await getPendingMobile();
  if (!mobile) redirect("/admin/sign-in");
  const m = await db.member.findUnique({ where: { mobile } });
  const fail = await verifyOtpCode(mobile, String(fd.get("code") || ""));
  if (fail) return { error: fail.message };
  if (!m || m.role !== "admin" || !m.adminActive) return { error: "This number does not have admin access. Members sign in at the member portal." };
  await startSession(m.id);
  await audit(m.id, "admin:signin_step1", m.id);
  redirect("/admin/sign-in");
}

/** Staff ID + password (admins without a mobile number; never Super admins). Same answer for a wrong ID or password. */
export async function staffSignIn(_: St, fd: FormData): Promise<St> {
  const loginId = String(fd.get("loginId") || "").trim().toLowerCase();
  const pw = String(fd.get("password") || "");
  const wrong = { error: "Wrong staff ID or password.", loginId };
  if (!LOGIN_ID.test(loginId) || !pw) return wrong;
  const m = await db.member.findUnique({ where: { loginId } });
  if (!m || m.role !== "admin" || !m.adminActive || ["super_admin", ""].includes(m.adminRole) || !m.passwordHash) { checkPassword(pw, "scrypt$AAAA$AAAA"); return wrong; }
  if (m.pwLockedUntil && m.pwLockedUntil > new Date()) return { error: "This account is locked after 5 failed attempts. Try again in 30 minutes, or ask the Super admin to reset your access.", loginId };
  // Use up one try before checking, in one statement, so guesses sent together cannot share a try.
  const claim = await db.member.updateMany({ where: { id: m.id, pwFails: { lt: MAX_FAILS }, OR: [{ pwLockedUntil: null }, { pwLockedUntil: { lte: new Date() } }] }, data: { pwFails: { increment: 1 } } });
  const good = claim.count > 0 && checkPassword(pw, m.passwordHash);
  if (!good) {
    const fails = claim.count ? (await db.member.findUniqueOrThrow({ where: { id: m.id }, select: { pwFails: true } })).pwFails || MAX_FAILS : MAX_FAILS;
    if (fails >= MAX_FAILS) await db.member.update({ where: { id: m.id }, data: { pwFails: 0, pwLockedUntil: new Date(Date.now() + LOCK_MS) } });
    await audit(m.id, "admin:password_failed", m.id, fails >= MAX_FAILS ? "Locked for 30 minutes" : `${fails} of ${MAX_FAILS}`);
    return fails >= MAX_FAILS ? { error: "Too many failed attempts. This account is locked for 30 minutes.", loginId } : wrong;
  }
  await db.member.update({ where: { id: m.id }, data: { pwFails: 0, pwLockedUntil: null } });
  await startSession(m.id);
  await audit(m.id, "admin:signin_step1", m.id, "staff ID");
  redirect("/admin/sign-in");
}

/** First sign-in with a temporary password: the admin chooses their own before the authenticator step. */
export async function setOwnPassword(_: St, fd: FormData): Promise<St> {
  const p = await pendingAdmin();
  if (!p) redirect("/admin/sign-in");
  const m = await db.member.findUniqueOrThrow({ where: { id: p.member.id } });
  if (!m.passwordTemp) redirect("/admin/sign-in");
  const pw = String(fd.get("password") || ""), again = String(fd.get("again") || "");
  const bad = passwordProblem(pw, m.loginId ?? "");
  if (bad) return { error: bad, field: "np" };
  if (pw !== again) return { error: "The two passwords do not match.", field: "np2" };
  if (checkPassword(pw, m.passwordHash)) return { error: "Choose a password different from the temporary one.", field: "np" };
  await db.member.update({ where: { id: m.id }, data: { passwordHash: hashPassword(pw), passwordTemp: false } });
  await audit(m.id, "admin:password_changed", m.id);
  redirect("/admin/sign-in");
}

/** The member's TOTP secret, creating one for first-time enrolment. A secret that no longer decrypts (key rotated) restarts enrolment. */
export async function ensureSecret(memberId: string): Promise<{ secret: string; enrolled: boolean }> {
  const m = await db.member.findUniqueOrThrow({ where: { id: memberId } });
  if (m.mfaSecret) {
    try { return { secret: decryptField(m.mfaSecret), enrolled: !!m.mfaAt }; }
    catch { await audit(m.id, "admin:mfa_reset", m.id, "Stored secret could not be decrypted (encryption key changed); re-enrolment required"); }
  }
  const secret = newTotpSecret();
  await db.member.update({ where: { id: m.id }, data: { mfaSecret: encryptField(secret), mfaAt: null, mfaLastStep: 0 } });
  return { secret, enrolled: false };
}

export async function checkTotp(_: St, fd: FormData): Promise<St> {
  const p = await pendingAdmin();
  if (!p) redirect("/admin/sign-in");
  const m = await db.member.findUniqueOrThrow({ where: { id: p.member.id } });
  if (m.mfaLockedUntil && m.mfaLockedUntil > new Date()) return { error: "This account is locked after 5 failed attempts. Try again in 30 minutes, or ask the Super admin to reset your access." };
  const code = String(fd.get("code") || "").replace(/\s/g, "");
  const { secret, enrolled } = await ensureSecret(m.id);
  // One try is used up before the code is checked (see staffSignIn).
  const claim = await db.member.updateMany({ where: { id: m.id, mfaFails: { lt: MAX_FAILS }, OR: [{ mfaLockedUntil: null }, { mfaLockedUntil: { lte: new Date() } }] }, data: { mfaFails: { increment: 1 } } });
  let step = claim.count ? verifyTotp(secret, code) : null;
  if (claim.count && step === null && testOtpEnabled() && code === TEST_TOTP) step = m.mfaLastStep + 1;
  if (step === null || step <= m.mfaLastStep) {
    const fails = claim.count ? (await db.member.findUniqueOrThrow({ where: { id: m.id }, select: { mfaFails: true } })).mfaFails || MAX_FAILS : MAX_FAILS;
    if (fails >= MAX_FAILS) await db.member.update({ where: { id: m.id }, data: { mfaFails: 0, mfaLockedUntil: new Date(Date.now() + LOCK_MS) } });
    await audit(m.id, "admin:mfa_failed", m.id, fails >= MAX_FAILS ? "Locked for 30 minutes" : `${fails} of ${MAX_FAILS}`);
    if (fails >= MAX_FAILS) return { error: "Too many failed attempts. This account is locked for 30 minutes." };
    const left = MAX_FAILS - fails;
    return { error: step !== null ? "That code was already used. Wait for the next code." : `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.` };
  }
  const now = new Date();
  // Each code works once, even when sent twice at the same moment.
  const used = await db.member.updateMany({ where: { id: m.id, mfaLastStep: { lt: step } }, data: { mfaLastStep: step, mfaFails: 0, mfaLockedUntil: null, ...(enrolled ? {} : { mfaAt: now }) } });
  if (!used.count) return { error: "That code was already used. Wait for the next code." };
  await db.session.update({ where: { id: p.session.id }, data: { mfaAt: now } });
  await audit(m.id, enrolled ? "admin:signin" : "admin:mfa_enrolled", m.id);
  redirect("/admin");
}

export async function adminSignOut() {
  await endSession();
  redirect("/admin/sign-in");
}
