"use server";
// Flow (client spec, 7 steps): 1 basic registration (personal, address, caste, profession, contact) → 2 mobile OTP
// (submits the registration) → 3 welcome → 4 professional profile for the chosen profession → 5 social media & digital
// presence → 6 KYC/KYB (optional) → 7 upgrade membership. Registration is not membership admission: that is a separate
// application made from /apply.
import { claimInvitation } from "@/lib/invitations";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { adminAlert, sendEmail, statusEmail } from "@/lib/email";
import { nextNumber } from "@/lib/counter";
import { notify } from "@/lib/people";
import { ensurePassport } from "@/lib/passport";
import { ASPIRATION_GROUPS, isRole, isTestMobile, profileHref, registrationId } from "@/lib/bdp";
import { DISTRICTS, INDIAN_STATES, ageOf } from "@/lib/regform";
import { audit, getMember, getPendingMobile, issueOtp, otpMeta, requireMember, setPendingMobile, startSession, verifyOtpCode } from "@/lib/auth";

export type RegValues = Record<string, string>;

// Return-to after sign-in: only a Passport path (/p/{slug}) is accepted, never an arbitrary URL.
const NEXT_COOKIE = "bdp_next";
const safeNext = (v: unknown) => (typeof v === "string" && /^\/p\/[a-z0-9-]{3,60}$/.test(v) ? v : null);
export type FieldErrors = Record<string, string>;

const CONSENT_VERSION = "bdp-terms-v1.0/privacy-v1.0";
const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const GENDERS = ["Male", "Female", "Transgender", "Prefer not to disclose"];

/** Basic registration, one screen at a time: 1 personal → 2 address → 3 caste → 4 profession → 5 mobile and email.
 * Email is optional; every other field is required. Age is derived from the date of birth, never entered. */
export async function validateRegistration(v: RegValues, step: 1 | 2 | 3 | 4 | 5 | "all"): Promise<FieldErrors> {
  const e: FieldErrors = {};
  const s = (n: number) => step === "all" || step === n;
  if (s(1)) {
    const n = clean(v.fullName, 150);
    if (n.length < 2) e.fullName = "Enter your full name.";
    else if (!/[a-z]/i.test(n)) e.fullName = "Use letters for your name.";
    const age = /^\d{4}-\d{2}-\d{2}$/.test(v.dob || "") ? ageOf(v.dob) : null;
    if (age === null) e.dob = "Enter your date of birth.";
    else if (new Date(v.dob) > new Date() || age > 120) e.dob = "Enter a valid date of birth.";
    if (!GENDERS.includes(v.gender)) e.gender = "Choose your gender.";
  }
  if (s(2)) {
    if (!INDIAN_STATES.includes(v.state)) e.state = "Choose your state.";
    else {
      const list = DISTRICTS[v.state];
      const d = clean(v.district);
      if (!d || (list && !list.includes(d))) e.district = "Choose your district.";
      else for (const k of ["addressLine1", "addressLine2", "addressLine3"]) if (!clean(v[k], 150)) e[k] = "Enter this address line.";
    }
  }
  if (s(3)) {
    if (!INDIAN_STATES.includes(v.state)) e.communityId = "Choose your state in the address step first.";
    else if (!v.communityId) e.communityId = "Choose your caste. If yours is not listed, choose Others.";
    else if (v.communityId === "other" && !clean(v.communityOther)) e.communityId = "Type your caste as declared.";
  }
  if (s(4) && !isRole(v.profession || "")) e.profession = "Choose your profession.";
  if (s(5)) {
    if (!MOBILE.test(v.mobile || "")) e.mobile = "Mobile number must be 10 digits.";
    if (v.email && !EMAIL.test(v.email)) e.email = "Enter an email address like name@example.com, or leave it empty.";
  }
  return e;
}

/** "Send code": validates, saves the registration (membership application) and sends the OTP. */
export async function submitRegistration(v: RegValues): Promise<{ errors?: FieldErrors; error?: string } | void> {
  if (JSON.stringify(v).length > 5_000) return { error: "Form data too large." };
  const errors = await validateRegistration(v, "all");
  if (v.consentTerms !== "on") errors.consentTerms = "Agree to the Terms and Privacy notice to continue.";
  if (Object.keys(errors).length) return { errors };

  // A listed community must exist in the master list for the chosen state; anything else is declared as typed.
  let communityId: number | null = null;
  if (v.communityId !== "other") {
    const code = ({ Telangana: "TG", "Andhra Pradesh": "AP" } as Record<string, string>)[v.state];
    const c = code ? await db.community.findFirst({ where: { id: Number(v.communityId), state: code, active: true } }) : null;
    if (!c) return { errors: { communityId: "Selected community is not valid. Please choose again." } };
    communityId = c.id;
  }

  const mobile = v.mobile;
  const existing = await db.member.findUnique({ where: { mobile } });
  // A listed test number may register again: its member record starts over (admins never).
  const retest = !!existing && existing.role === "member" && isTestMobile(mobile);
  if (existing && !retest && !["OTP_PENDING", "DRAFT"].includes(existing.status)) {
    await setPendingMobile(mobile);
    redirect("/register/already-registered");
  }
  const name = clean(v.fullName, 150);
  const parts = name.split(" ");
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const reg = {
    fullName: name, firstName: parts[0], lastName: parts.length > 1 ? parts.slice(1).join(" ") : "", mobile, email: clean(v.email).toLowerCase(), regType: "INDIVIDUAL",
    dob: v.dob, gender: v.gender, state: v.state, district: clean(v.district),
    addressLine1: clean(v.addressLine1, 150), addressLine2: clean(v.addressLine2, 150), addressLine3: clean(v.addressLine3, 150), profession: v.profession, communityId: v.communityId, communityName: v.communityId === "other" ? "Others" : clean(v.communityName), communityOther: v.communityId === "other" ? clean(v.communityOther) : "",
    consentRecord: { version: CONSENT_VERSION, at: new Date().toISOString(), terms: true, privacy: true, comms: v.consentComms === "on", ip },
    _bdp: true, _unified: true, _minimal: true,
  };
  const fields = {
    memberType: "INDIVIDUAL", type: "INDIVIDUAL", status: "OTP_PENDING", name, email: reg.email, dob: v.dob, communityId, profession: v.profession,
    data: JSON.stringify({ reg, bdp: { roles: [v.profession], primaryRole: v.profession, aspirations: [] } }),
  };
  const reset = retest ? { appRef: null, submittedAt: null, memberNo: null, categoryId: null, memberSince: null, validFrom: null, validUntil: null, statusNote: "" } : {};
  await db.member.upsert({ where: { mobile }, update: { ...fields, ...reset }, create: { mobile, ...fields } });
  if (retest) await audit(existing!.id, "member.test_reregister", mobile.slice(-4));
  const err = await issueOtp(mobile);
  if (err && !err.startsWith("Please wait")) return { error: err };
  await setPendingMobile(mobile);
  redirect("/verify-otp");
}

export type OtpState = { kind?: "wrong" | "expired" | "limit" | "info"; message?: string } | null;

/** A3 "Verify and continue" — registration completion or sign-in. */
export async function verifyCode(_: OtpState, fd: FormData): Promise<OtpState> {
  const mobile = await getPendingMobile();
  if (!mobile) return { kind: "expired", message: "Your session timed out. Start again." };
  const code = String(fd.get("code") || "").replace(/\D/g, "");
  if (code.length < 4) return { kind: "wrong", message: "Enter the 6-digit code we sent." };
  const m = await db.member.findUnique({ where: { mobile } });
  const fail = await verifyOtpCode(mobile, code);
  if (fail) return fail;
  if (!m) return { kind: "info", message: "We could not find a registration for this number. Start registration first." };
  if (m.status === "OTP_PENDING") {
    const tempNo = await nextNumber("temp");
    const data = JSON.parse(m.data || "{}");
    const reg = data.reg ?? {};
    const docIds = Object.values((reg.docs ?? {}) as Record<string, string>).filter(Boolean);
    if (docIds.length) await db.document.updateMany({ where: { id: { in: docIds }, memberId: null }, data: { memberId: m.id } });
    // Confirming the mobile submits the registration and creates the Digital Passport. Membership admission is a
    // separate application (step 7, /apply), so no application reference is issued here.
    const now = new Date();
    const moved = await db.member.updateMany({ where: { id: m.id, status: "OTP_PENDING" }, data: { status: "TEMPORARY", tempNo } });
    if (moved.count) {
      const rid = registrationId(tempNo, reg.state ?? "", now);
      await ensurePassport({ ...m, status: "TEMPORARY", tempNo });
      await audit(m.id, "member.register", rid);
      await statusEmail({ ...m, tempNo }, "TEMPORARY");
      await claimInvitation(m);
      await notify(m.id, `Welcome to BECCI · ${rid}`, "Thank you for registering. Complete your profile next.", profileHref(reg.profession));
    }
    await startSession(m.id);
    redirect("/register/complete");
  }
  await startSession(m.id);
  const jar = await cookies();
  const next = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  redirect(m.role === "admin" ? "/admin" : next ?? "/dashboard");
}

export async function resendCode(): Promise<OtpState> {
  const mobile = await getPendingMobile();
  if (!mobile) return { kind: "expired", message: "Your session timed out. Start again." };
  const m = await db.member.findUnique({ where: { mobile }, select: { id: true } });
  if (m) {
    const err = await issueOtp(mobile);
    if (err) return { kind: err.startsWith("Too many") ? "limit" : "info", message: err };
  }
  return { kind: "info", message: "A new code has been sent." }; // same answer whether or not registered
}

/** A3 — send the code to the email saved on the account instead of SMS (same rate limits; same code rules). */
export async function resendCodeByEmail(): Promise<OtpState> {
  const mobile = await getPendingMobile();
  if (!mobile) return { kind: "expired", message: "Your session timed out. Start again." };
  const m = await db.member.findUnique({ where: { mobile }, select: { id: true, status: true } });
  if (m && m.status !== "OTP_PENDING") {
    const err = await issueOtp(mobile, "email");
    if (err) return { kind: err.startsWith("Too many") ? "limit" : "info", message: err };
  }
  return { kind: "info", message: "If an email address is saved on this account, we sent the code there." };
}

export async function otpStatus() {
  const mobile = await getPendingMobile();
  return mobile ? { mobile, ...(await otpMeta(mobile)) } : null;
}

/** A0 Sign in — same response whether or not the number is registered (no account enumeration). */
export async function signIn(_: string | null, fd: FormData): Promise<string | null> {
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!MOBILE.test(mobile)) return "Mobile number must be 10 digits.";
  const m = await db.member.findUnique({ where: { mobile } });
  if (m && m.status !== "OTP_PENDING") {
    const err = await issueOtp(mobile);
    if (err && !err.startsWith("Please wait")) return err;
  }
  await setPendingMobile(mobile);
  const next = safeNext(fd.get("next"));
  const jar = await cookies();
  if (next) jar.set(NEXT_COOKIE, next, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 900, path: "/" });
  else jar.delete(NEXT_COOKIE);
  redirect("/verify-otp?mode=signin");
}

export async function signInPending() {
  const mobile = await getPendingMobile();
  if (mobile) {
    const err = await issueOtp(mobile);
    if (err && !err.startsWith("Please wait")) redirect("/sign-in");
  }
  redirect("/verify-otp?mode=signin");
}

/** A5 account recovery — creates a request for an officer; never changes the account directly. */
export async function requestRecovery(_: { errors?: FieldErrors; ok?: boolean } | null, fd: FormData) {
  const g = (k: string) => clean(fd.get(k));
  const v = { regId: g("regId"), name: g("name"), oldMobile: g("oldMobile").replace(/\D/g, "").slice(-10), newMobile: g("newMobile").replace(/\D/g, "").slice(-10), email: g("email") };
  const errors: FieldErrors = {};
  if (!v.name) errors.name = "Enter your full name as registered.";
  if (!MOBILE.test(v.oldMobile)) errors.oldMobile = "Mobile number must be 10 digits.";
  if (!MOBILE.test(v.newMobile)) errors.newMobile = "Mobile number must be 10 digits.";
  else if (v.newMobile === v.oldMobile) errors.newMobile = "The new number must be different.";
  if (v.email && !EMAIL.test(v.email)) errors.email = "Enter an email address like name@example.com.";
  if (Object.keys(errors).length) return { errors };
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const recent = await db.recoveryRequest.count({ where: { ip, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
  if (recent >= 3) return { errors: { form: "Too many requests from this connection today. Contact BECCI support." } };
  const r = await db.recoveryRequest.create({ data: { ...v, ip } });
  await audit(`anon:${ip}`, "recovery.request", `recovery ${r.id}`);
  const ref = `REC-${String(r.id).padStart(6, "0")}`;
  if (v.email) sendEmail("recovery", { email: v.email, name: v.name }, { name: v.name, reference: ref }, { entity: `recovery:${r.id}` });
  adminAlert("membership", "Account recovery request", `${ref} · awaiting officer verification`, "/admin/requests", `recovery:${r.id}`);
  return { ok: true };
}

/** B1 roles (multi-select + primary). Changing roles never deletes entered role data. */
export async function saveRoles(roles: string[], primary: string, finishLater = false) {
  const m = await requireMember();
  const rs = [...new Set(roles.filter(isRole))];
  if (!rs.length) return { error: "Choose at least one role." };
  const p = rs.includes(primary as never) ? primary : rs[0];
  const data = JSON.parse(m.data || "{}");
  data.bdp = { ...(data.bdp ?? {}), roles: rs, primaryRole: p };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), profession: p } });
  // "Save and finish later" keeps the choice and returns to the dashboard.
  redirect(finishLater ? "/dashboard" : p === "business" ? "/businesses/new" : `/onboarding/${p}`);
}

/** B2 aspirations (optional; skippable). */
export async function saveAspirations(fd: FormData) {
  const m = await requireMember();
  const allowed = new Set(ASPIRATION_GROUPS.flatMap((g) => g.options));
  const picks = fd.getAll("aspiration").map(String).filter((x) => allowed.has(x));
  const data = JSON.parse(m.data || "{}");
  data.bdp = { ...(data.bdp ?? {}), aspirations: [...new Set(picks)], aspirationsOther: clean(fd.get("other"), 200) };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
  const first = (data.bdp.primaryRole as string) || "";
  redirect(first ? `/onboarding/${first}` : "/dashboard");
}

export async function currentRegistration() {
  const m = await getMember();
  if (!m) return null;
  const data = JSON.parse(m.data || "{}");
  return { member: m, reg: data.reg ?? {}, bdp: data.bdp ?? { roles: [], primaryRole: "", aspirations: [] } };
}
