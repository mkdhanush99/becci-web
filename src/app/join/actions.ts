"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { issueOtp, setPendingMobile } from "@/lib/auth";
import { digilockerStart } from "@/lib/idspay";
import { validateAll, flatten, type V } from "@/lib/regform";

const TYPES = ["INDIVIDUAL", "BUSINESS", "INSTITUTION"];

// Phase 1 submit → OTP. Account becomes a Temporary registration only after the OTP is verified.
export async function submitPhase1(values: V): Promise<string | null> {
  if (JSON.stringify(values).length > 100_000) return "Form data too large.";
  const memberType = TYPES.includes(String(values.memberType)) ? String(values.memberType) : "INDIVIDUAL";
  const errs = validateAll(values, 1);
  if (errs.length) return errs.join("\n");
  const mobile = String(values.mobile);
  if (values.communityId !== "other") {
    const c = await db.community.findFirst({ where: { id: Number(values.communityId), state: String(values.commState), active: true } });
    if (!c) return "Selected community is not valid for that state. Please reselect.";
  }
  const existing = await db.member.findUnique({ where: { mobile } });
  if (existing && !["OTP_PENDING", "DRAFT"].includes(existing.status)) return "This mobile number is already registered. Please log in to continue your registration.";

  const reg = { ...values, memberType, _step: 0, consentAt: new Date().toISOString() };
  const fields = {
    memberType, profession: String(values.profession), status: "OTP_PENDING",
    name: [values.firstName, values.middleName, values.lastName].filter(Boolean).join(" ").slice(0, 150),
    dob: String(values.dob), email: String(values.email), type: memberType === "INDIVIDUAL" ? "INDIVIDUAL" : "BUSINESS",
    communityId: values.communityId === "other" ? null : Number(values.communityId),
    data: JSON.stringify({ ...flatten(reg), reg }),
  };
  await db.member.upsert({ where: { mobile }, update: fields, create: { mobile, ...fields } });
  const err = await issueOtp(mobile);
  if (err && !err.startsWith("Please wait")) return err;
  await setPendingMobile(mobile);
  redirect("/verify");
}

// Optional Aadhaar-based prefill through DigiLocker (via IDSpay). Manual registration always remains available.
export async function startAadhaar(fd: FormData) {
  const type = TYPES.includes(String(fd.get("type"))) ? String(fd.get("type")) : "INDIVIDUAL";
  if (!fd.get("consent")) redirect(`/join/start?type=${type}&err=consent`);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  let url = "";
  try {
    const r = await digilockerStart(`${site}/join/aadhaar`);
    const d = r.data as { url?: string; shortUrl?: string; kycUrl?: string; transactionId?: string; unifiedTransactionId?: string } | null;
    const txn = d?.unifiedTransactionId || d?.transactionId;
    url = d?.kycUrl || d?.url || d?.shortUrl || "";
    await db.apiUsage.create({ data: { provider: "idspay", endpoint: "digilocker-url", key: "join", status: r.httpStatus, costPaise: 0 } });
    if (!r.ok || !txn || !/^https:\/\/([a-z0-9-]+\.)*(idspay\.in|klr\.bz|digitap\.work)\//.test(url)) url = "";
    else (await cookies()).set("becci_kyc", JSON.stringify({ txn, type }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 1800 });
  } catch { url = ""; }
  redirect(url || `/join/start?type=${type}&err=aadhaar`);
}
