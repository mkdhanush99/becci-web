"use server";
import { dobProblem } from "@/lib/dob";
import { getOff } from "@/lib/visibility-server";
import { onboardingAfter } from "@/lib/visibility";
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
import { ASPIRATION_GROUPS, HOMEMAKER_ONLY, isRole, isTestMobile, profileHref, registrationId } from "@/lib/bdp";
import { DISABILITY_CERT_STATUS, DISABILITY_TYPES, DISTRICTS, INDIAN_STATES, GENDERS } from "@/lib/regform";
import { encryptField } from "@/lib/business-server";
import { audit, getMember, getPendingMobile, issueOtp, otpMeta, requireMember, setPendingMobile, startSession, verifyOtpCode } from "@/lib/auth";

export type RegValues = Record<string, string>;

// Return-to after sign-in: only a Passport path (/p/{slug}) is accepted, never an arbitrary URL.
const NEXT_COOKIE = "bdp_next";
const safeNext = (v: unknown) => (typeof v === "string" && /^(\/p\/[a-z0-9-]{3,60}|\/pay\/membership\/[A-Za-z0-9_-]{20,40})$/.test(v) ? v : null);
export type FieldErrors = Record<string, string>;

const CONSENT_VERSION = "bdp-terms-v1.0/privacy-v1.0";
const DISABILITY_PURPOSE = "welfare-scheme eligibility; visible only to authorised BECCI officers";
const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const PIN = /^[1-9]\d{5}$/;
/** Udyam Registration Number format, e.g. UDYAM-TS-02-0012345. Format check only: it is not verified with the government here. */
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const ENTERPRISE = ["Micro", "Small", "Medium"];
/** Roles for which an enterprise (and so MSME status) is likely; other roles are not asked about MSME. */
const MSME_ROLES = ["business", "professional", "artisan", "homemaker"];
// "comm" carries the permanent address under the original field names (the member's state and district follow it);
// "corr" is the correspondence address, or "same as permanent".
export type AddrKind = "comm" | "corr";
const AK: Record<AddrKind, { state: string; district: string; l1: string; l2: string; l3: string; pin: string }> = {
  comm: { state: "state", district: "district", l1: "addressLine1", l2: "addressLine2", l3: "addressLine3", pin: "pin" },
  corr: { state: "corrState", district: "corrDistrict", l1: "corrLine1", l2: "corrLine2", l3: "corrLine3", pin: "corrPin" },
};
const rolesOf = (v: RegValues) => [...new Set(String(v.professions || v.profession || "").split(",").map((x) => x.trim()).filter(isRole))];

/** Addresses may be skipped. What is entered must still be valid: a listed state and district, a 6-digit PIN. */
function checkAddress(v: RegValues, k: AddrKind, e: FieldErrors) {
  const f = AK[k];
  if (v[f.state] && !INDIAN_STATES.includes(v[f.state])) { e[f.state] = "Choose the state."; return; }
  const list = DISTRICTS[v[f.state]];
  const d = clean(v[f.district]);
  if (d && list && !list.includes(d)) e[f.district] = "Choose the district.";
  if (v[f.pin] && !PIN.test(v[f.pin])) e[f.pin] = "PIN code must be 6 digits.";
}
/** State for the caste list: the permanent address state, or (address skipped) the state chosen in the caste section. */
const casteStateOf = (v: RegValues) => (INDIAN_STATES.includes(v.state) ? v.state : INDIAN_STATES.includes(v.casteState) ? v.casteState : "");
const addressOf = (v: RegValues, k: AddrKind) => {
  const f = AK[k];
  return { door: clean(v[f.l1], 150), street: clean(v[f.l2], 150), city: clean(v[f.l3], 150), district: clean(v[f.district]), state: INDIAN_STATES.includes(v[f.state]) ? v[f.state] : "", pin: PIN.test(v[f.pin] || "") ? v[f.pin] : "", country: "India" };
};

/** Basic registration in sections: 1 personal (incl. optional disability status) → 2 addresses → 3 caste → 4 roles and
 * MSME → 5 mobile and email. Email, addresses and disability status are optional; everything else is required. Age is derived. */
export async function validateRegistration(v: RegValues, step: 1 | 2 | 3 | 4 | 5 | "all"): Promise<FieldErrors> {
  const e: FieldErrors = {};
  const s = (n: number) => step === "all" || step === n;
  if (s(1)) {
    const n = clean(v.fullName, 150);
    if (n.length < 2) e.fullName = "Enter your full name.";
    else if (!/[a-z]/i.test(n)) e.fullName = "Use letters for your name.";
    const dobErr = dobProblem(v.dob);
    if (dobErr) e.dob = dobErr;
    if (!GENDERS.includes(v.gender)) e.gender = "Choose your gender.";
    if (v.disability && !["Yes", "No"].includes(v.disability)) e.disability = "Choose Yes or No, or leave it unanswered.";
    if (v.disability === "Yes" && !DISABILITY_TYPES.includes(v.disabilityType)) e.disabilityType = "Choose the type of disability.";
    if (v.disability === "Yes" && !DISABILITY_CERT_STATUS.includes(v.disabilityCert)) e.disabilityCert = "Choose your certificate status.";
    if (v.disability === "Yes" && v.disabilityConsent !== "on") e.disabilityConsent = "Give your consent to record this, or leave the question unanswered.";
  }
  if (s(2)) {
    checkAddress(v, "comm", e);
    if (v.corrSame !== "on") checkAddress(v, "corr", e);
  }
  if (s(3)) {
    if (!casteStateOf(v)) e.casteState = "Choose your state for the caste list.";
    else if (!v.communityId) e.communityId = "Choose your caste. If yours is not listed, choose Others.";
    else if (v.communityId === "other" && !clean(v.communityOther)) e.communityId = "Type your caste as declared.";
  }
  if (s(4)) {
    const roles = rolesOf(v);
    if (!roles.length) e.professions = "Choose at least one.";
    else if (roles.includes("homemaker") && roles.length > 1) e.professions = HOMEMAKER_ONLY;
    if (roles.some((r) => MSME_ROLES.includes(r))) {
      if (!["Yes", "No"].includes(v.msme)) e.msme = "Choose Yes or No.";
      else if (v.msme === "Yes") {
        if (!UDYAM.test((v.udyam || "").toUpperCase().replace(/\s/g, ""))) e.udyam = "Enter the Udyam number like UDYAM-TS-02-0012345.";
        if (!ENTERPRISE.includes(v.enterpriseCategory)) e.enterpriseCategory = "Choose Micro, Small or Medium.";
      }
    }
  }
  if (s(5)) {
    if (!MOBILE.test(v.mobile || "")) e.mobile = "Mobile number must be 10 digits.";
    if (v.email && !EMAIL.test(v.email)) e.email = "Enter an email address like name@example.com, or leave it empty.";
  }
  return e;
}

// Typed-mobile check on the registration form. Limited per connection so the register cannot be read out in bulk.
const CHECKS = new Map<string, { n: number; at: number }>();
/** Is this mobile number already registered? Shown on the form as soon as the number is typed. */
export async function checkMobile(mobile: string): Promise<{ registered: boolean }> {
  const m = String(mobile || "");
  if (!MOBILE.test(m)) return { registered: false };
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now(), hit = CHECKS.get(ip);
  const cur = hit && now - hit.at < 600_000 ? hit : { n: 0, at: now };
  cur.n += 1; CHECKS.set(ip, cur);
  if (CHECKS.size > 5000) for (const [k, x] of CHECKS) if (now - x.at >= 600_000) CHECKS.delete(k);
  if (cur.n > 30) return { registered: false }; // over the limit: say nothing; "Register" still stops a duplicate
  const existing = await db.member.findUnique({ where: { mobile: m }, select: { status: true, role: true } });
  if (!existing || ["OTP_PENDING", "DRAFT"].includes(existing.status)) return { registered: false };
  if (existing.role === "member" && isTestMobile(m)) return { registered: false }; // a listed test number may register again
  return { registered: true };
}

/** "Register": validates, saves the registration and sends the OTP; the code is asked for on the next screen. */
export async function submitRegistration(v: RegValues): Promise<{ errors?: FieldErrors; error?: string } | void> {
  if (JSON.stringify(v).length > 10_000) return { error: "Form data too large." };
  const errors = await validateRegistration(v, "all");
  if (v.consentTerms !== "on") errors.consentTerms = "Agree to the Terms and Privacy notice to continue.";
  if (Object.keys(errors).length) return { errors };

  // A listed community must exist in the master list for the chosen state; anything else is declared as typed.
  let communityId: number | null = null;
  const casteState = casteStateOf(v);
  if (v.communityId !== "other") {
    const code = ({ Telangana: "TG", "Andhra Pradesh": "AP" } as Record<string, string>)[casteState];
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
  const roles = rolesOf(v);
  const primary = roles[0];
  const comm = addressOf(v, "comm");
  const askMsme = roles.some((r) => MSME_ROLES.includes(r));
  const reg = {
    fullName: name, firstName: parts[0], lastName: parts.length > 1 ? parts.slice(1).join(" ") : "", mobile, email: clean(v.email).toLowerCase(), regType: "INDIVIDUAL",
    // The member's state (used for state and district administrators) is the permanent address state, or the state
    // chosen for the caste list when the address was skipped.
    dob: v.dob, gender: v.gender, state: comm.state || casteState, district: comm.state ? comm.district : "", pin: comm.pin, country: "India",
    addressLine1: comm.door, addressLine2: comm.street, addressLine3: comm.city,
    addresses: {
      primary: "permanent",
      permanent: comm,
      correspondence: v.corrSame === "on" ? { sameAs: "permanent" } : addressOf(v, "corr"),
    },
    profession: primary, professions: roles,
    // MSME is self-declared. "verified" stays false until an authorised check confirms it.
    msme: askMsme ? (v.msme === "Yes" ? { status: "Yes", udyam: v.udyam.toUpperCase().replace(/\s/g, ""), enterpriseCategory: v.enterpriseCategory, verified: false } : { status: "No" }) : null,
    communityId: v.communityId, communityName: v.communityId === "other" ? "Others" : clean(v.communityName), communityOther: v.communityId === "other" ? clean(v.communityOther) : "",
    communityDeclaration: { declaredAt: new Date().toISOString(), basis: "self-declared" },
    consentRecord: { version: CONSENT_VERSION, at: new Date().toISOString(), terms: true, privacy: true, comms: v.consentComms === "on", ip },
    _bdp: true, _unified: true, _minimal: true,
  };
  // Disability status is sensitive: stored encrypted, outside the general registration record, with its consent.
  const sensitive = v.disability ? { disability: encryptField(JSON.stringify({ status: v.disability, ...(v.disability === "Yes" ? { type: v.disabilityType, certificate: v.disabilityCert } : {}), consent: v.disability === "Yes" ? { at: new Date().toISOString(), purpose: DISABILITY_PURPOSE } : null })) } : {};
  const fields = {
    memberType: "INDIVIDUAL", type: "INDIVIDUAL", status: "OTP_PENDING", name, email: reg.email, dob: v.dob, communityId, profession: primary,
    data: JSON.stringify({ reg, sensitive, bdp: { roles, primaryRole: primary, aspirations: [] } }),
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
      if (m.referredBy) await notify(m.referredBy, `${m.name} joined BECCI through your invite link`, "They registered on the free tier.", "/refer");
      await notify(m.id, `Welcome to BECCI · ${rid}`, reg._quick ? "You are signed in. Browse the member directory and the Marketplace, and complete your profile when you are ready." : "Thank you for registering. Complete your profile next.", reg._quick ? "/dashboard" : profileHref(reg.profession));
    }
    await startSession(m.id);
    // Free registration from an invite link goes straight into the app.
    redirect(reg._quick ? "/dashboard" : "/register/complete");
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
  if (rs.includes("homemaker") && rs.length > 1) return { error: HOMEMAKER_ONLY };
  const p = rs.includes(primary as never) ? primary : rs[0];
  const data = JSON.parse(m.data || "{}");
  data.bdp = { ...(data.bdp ?? {}), roles: rs, primaryRole: p };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), profession: p } });
  // "Save and finish later" keeps the choice and returns to the dashboard.
  // The next onboarding step BECCI has switched on (System configuration).
  redirect(finishLater ? "/dashboard" : onboardingAfter("roles", await getOff(), p));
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
  redirect(first ? onboardingAfter("aspirations", await getOff(), first) : "/dashboard");
}

export async function currentRegistration() {
  const m = await getMember();
  if (!m) return null;
  const data = JSON.parse(m.data || "{}");
  return { member: m, reg: data.reg ?? {}, bdp: data.bdp ?? { roles: [], primaryRole: "", aspirations: [] } };
}
