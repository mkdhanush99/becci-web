"use server";
// Figma 05 flow: A2 (3 steps) → A2-R review/consent → A3 OTP → A4 completed → B1 roles → B2 aspirations.
// Business rules from the PRD/client brief: individual applicants must submit an Aadhaar document and a community
// certificate; OTP only confirms the mobile (it is not identity verification). Registration ≠ membership ≠ verified.
import { claimInvitation } from "@/lib/invitations";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { adminAlert, sendEmail, statusEmail } from "@/lib/email";
import { nextNumber } from "@/lib/counter";
import { notify } from "@/lib/people";
import { ensurePassport } from "@/lib/passport";
import { DISTRICTS, INDIAN_STATES } from "@/lib/regform";
import { ASPIRATION_GROUPS, isRole, registrationId } from "@/lib/bdp";
import { audit, getMember, getPendingMobile, issueOtp, otpMeta, requireMember, setPendingMobile, startSession, verifyOtpCode } from "@/lib/auth";

export type RegValues = Record<string, string>;

// Return-to after sign-in: only a Passport path (/p/{slug}) is accepted, never an arbitrary URL.
const NEXT_COOKIE = "bdp_next";
const safeNext = (v: unknown) => (typeof v === "string" && /^\/p\/[a-z0-9-]{3,60}$/.test(v) ? v : null);
export type FieldErrors = Record<string, string>;

const CONSENT_VERSION = "bdp-terms-v1.0/privacy-v1.0";
const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PIN = /^[1-9]\d{5}$/;
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Validation for each A2 step; shared by the client (per-step) and the server (all steps). */
export async function validateRegistration(v: RegValues, step: 1 | 2 | 3 | "all"): Promise<FieldErrors> {
  const e: FieldErrors = {};
  const s = (n: number) => step === "all" || step === n;
  if (s(1)) {
    if (!["INDIVIDUAL", "BUSINESS"].includes(v.regType)) e.regType = "Choose how you are registering.";
    if (!clean(v.firstName)) e.firstName = "Enter your first name as it appears on official documents.";
    if (!clean(v.lastName)) e.lastName = "Enter your last name as it appears on official documents.";
    if (!clean(v.parentName)) e.parentName = `Enter your ${v.parentType === "Mother" ? "mother’s" : "father’s"} name.`;
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.dob || "");
    const age = d ? (Date.now() - new Date(`${v.dob}T00:00:00`).getTime()) / (365.25 * 864e5) : NaN;
    if (!d || isNaN(age)) e.dob = "Enter your date of birth.";
    else if (age < 16 || age > 110) e.dob = "You must be at least 16 years old to register.";
    if (!["Female", "Male", "Other", "Prefer not to say"].includes(v.gender)) e.gender = "Choose an option.";
    if (v.regType === "BUSINESS") {
      if (!clean(v.businessName)) e.businessName = "Enter the business name.";
      if (!clean(v.designation)) e.designation = "Enter your role in the business.";
    }
  }
  if (s(2)) {
    if (!MOBILE.test(v.mobile || "")) e.mobile = "Mobile number must be 10 digits.";
    if (!EMAIL.test(v.email || "")) e.email = "Enter an email address like name@example.com.";
  }
  if (s(3)) {
    if (!INDIAN_STATES.includes(v.state)) e.state = "Choose your state.";
    if (DISTRICTS[v.state] ? !DISTRICTS[v.state].includes(v.district) : !clean(v.district)) e.district = "Choose your district.";
    if (!clean(v.address1)) e.address1 = "Enter your house number and street.";
    if (!clean(v.city)) e.city = "Enter your city, town or village.";
    if (!PIN.test(v.pincode || "")) e.pincode = "PIN code must be 6 digits.";
    if (!v.communityId) e.communityId = "Choose your community. If yours is not listed, choose Others.";
    if (v.communityId === "other" && !clean(v.communityOther)) e.communityOther = "Type your community as declared.";
    if (v.regType !== "BUSINESS" && !v.aadhaarDoc) e.aadhaarDoc = "Upload your Aadhaar document.";
    if (v.regType === "BUSINESS" && !v.authorisationDoc) e.authorisationDoc = "Upload a business proof or authorisation letter.";
    if (!v.communityDoc) e.communityDoc = "Upload your community certificate.";
  }
  return e;
}

/** A2-R "Send code": validates everything, saves the registration and sends the OTP. */
export async function submitRegistration(v: RegValues): Promise<{ errors?: FieldErrors; error?: string } | void> {
  if (JSON.stringify(v).length > 20_000) return { error: "Form data too large." };
  const errors = await validateRegistration(v, "all");
  if (v.consentTerms !== "on") errors.consentTerms = "Agree to the Terms of use to continue.";
  if (v.consentPrivacy !== "on") errors.consentPrivacy = "Consent to the Privacy notice to continue.";
  if (Object.keys(errors).length) return { errors };

  // Community must exist in the master list for the chosen state (TG/AP lists are loaded; others declare via "Others").
  let communityId: number | null = null;
  if (v.communityId !== "other") {
    const c = await db.community.findFirst({ where: { id: Number(v.communityId), active: true } });
    if (!c) return { errors: { communityId: "Selected community is not valid. Please search again." } };
    communityId = c.id;
  }
  // Uploaded documents must be fresh, unlinked uploads from this application.
  const docIds = [v.aadhaarDoc, v.authorisationDoc, v.communityDoc].filter(Boolean);
  const found = await db.document.count({ where: { id: { in: docIds }, memberId: null } });
  if (found !== docIds.length) return { error: "One of your documents could not be found. Please upload it again." };

  const mobile = v.mobile;
  const existing = await db.member.findUnique({ where: { mobile } });
  if (existing && !["OTP_PENDING", "DRAFT"].includes(existing.status)) {
    await setPendingMobile(mobile);
    redirect("/register/already-registered");
  }
  const name = [v.firstName, v.middleName, v.lastName].map((x) => clean(x, 50)).filter(Boolean).join(" ");
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const reg = {
    ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x, 300)])),
    docs: { ...(v.aadhaarDoc ? { aadhaar: v.aadhaarDoc } : {}), ...(v.authorisationDoc ? { business_authorisation: v.authorisationDoc } : {}), community_certificate: v.communityDoc },
    consentRecord: { version: CONSENT_VERSION, at: new Date().toISOString(), terms: true, privacy: true, comms: v.consentComms === "on", ip },
    _bdp: true, _unified: true,
  };
  const fields = {
    memberType: v.regType, type: v.regType, status: "OTP_PENDING", name, dob: v.dob, email: v.email.toLowerCase(),
    communityId, data: JSON.stringify({ reg, bdp: { roles: [], primaryRole: "", aspirations: [] } }),
  };
  await db.member.upsert({ where: { mobile }, update: fields, create: { mobile, ...fields } });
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
    await db.document.updateMany({ where: { id: { in: docIds }, memberId: null }, data: { memberId: m.id } });
    // Passport first: registration (Phase 1) creates the member's Digital Passport. The membership
    // application is a separate, explicit step (/apply) — only then does it reach BECCI for review.
    await db.member.update({ where: { id: m.id }, data: { status: "TEMPORARY", tempNo } });
    const rid = registrationId(tempNo, reg.state ?? "", new Date());
    await ensurePassport({ ...m, status: "TEMPORARY", tempNo });
    await statusEmail({ ...m, tempNo }, "TEMPORARY");
    await claimInvitation(m);
    await notify(m.id, `Your Digital Passport is ready · ${rid}`, "Complete your details, share your Passport and apply for BECCI membership.", "/passport");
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
export async function saveRoles(roles: string[], primary: string) {
  const m = await requireMember();
  const rs = [...new Set(roles.filter(isRole))];
  if (!rs.length) return { error: "Choose at least one role." };
  const p = rs.includes(primary as never) ? primary : rs[0];
  const data = JSON.parse(m.data || "{}");
  data.bdp = { ...(data.bdp ?? {}), roles: rs, primaryRole: p };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), profession: p } });
  redirect("/onboarding/aspirations");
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
