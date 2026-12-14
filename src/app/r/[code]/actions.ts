"use server";
// Free registration from a member's invite link: name and mobile (business, city and state optional), then the mobile
// code. No caste details, no documents. The account opens on the free tier; membership is a separate application later.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, issueOtp, setPendingMobile } from "@/lib/auth";
import { isTestMobile } from "@/lib/bdp";
import { INDIAN_STATES } from "@/lib/regform";
import { referrerOf } from "@/lib/member-referral";

export type JoinState = { errors?: Record<string, string>; error?: string } | null;
const clean = (v: unknown, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const CONSENT_VERSION = "bdp-terms-v1.0/privacy-v1.0";

export async function joinFree(_: JoinState, fd: FormData): Promise<JoinState> {
  const code = clean(fd.get("code"), 20);
  const ref = await referrerOf(code);
  const name = clean(fd.get("name"), 150);
  const mobile = String(fd.get("mobile") ?? "").replace(/\D/g, "").slice(-10);
  const business = clean(fd.get("business"), 150);
  const city = clean(fd.get("city"), 80);
  const state = INDIAN_STATES.includes(String(fd.get("state"))) ? String(fd.get("state")) : "";
  const e: Record<string, string> = {};
  if (name.length < 2 || !/[a-z]/i.test(name)) e.name = "Enter your full name.";
  if (!/^[6-9]\d{9}$/.test(mobile)) e.mobile = "Mobile number must be 10 digits.";
  if (fd.get("consent") !== "on") e.consent = "Agree to the Terms and Privacy notice to continue.";
  if (Object.keys(e).length) return { errors: e };

  const existing = await db.member.findUnique({ where: { mobile } });
  const retest = !!existing && existing.role === "member" && isTestMobile(mobile);
  if (existing && !retest && !["OTP_PENDING", "DRAFT"].includes(existing.status)) {
    await setPendingMobile(mobile);
    redirect("/register/already-registered");
  }
  if (ref && existing?.id === ref.id) return { error: "This is your own invite link." };
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const parts = name.split(" ");
  const reg = {
    fullName: name, firstName: parts[0], lastName: parts.slice(1).join(" "), mobile, email: "", regType: "INDIVIDUAL",
    state, district: "", addressLine3: city, enterpriseName: business, country: "India",
    consentRecord: { version: CONSENT_VERSION, at: new Date().toISOString(), terms: true, privacy: true, comms: fd.get("comms") === "on", ip },
    _bdp: true, _quick: true, source: ref ? "invite-link" : "quick",
  };
  const fields = {
    memberType: "INDIVIDUAL", type: "INDIVIDUAL", status: "OTP_PENDING", name, email: "", dob: "", state,
    referredBy: ref?.id ?? "",
    data: JSON.stringify({ reg, bdp: { roles: [], primaryRole: "", aspirations: [] } }),
  };
  const reset = retest ? { appRef: null, submittedAt: null, memberNo: null, categoryId: null, memberSince: null, validFrom: null, validUntil: null, statusNote: "", communityId: null } : {};
  const m = await db.member.upsert({ where: { mobile }, update: { ...fields, ...reset }, create: { mobile, ...fields } });
  if (ref) await audit(m.id, "member.invite_link", ref.id);
  const err = await issueOtp(mobile);
  if (err && !err.startsWith("Please wait")) return { error: err };
  await setPendingMobile(mobile);
  redirect("/verify-otp");
}
