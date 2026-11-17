"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { issueOtp, setPendingMobile } from "@/lib/auth";
import { digilockerStart } from "@/lib/idspay";
import { CONSENT_VERSION, docsFor, validateAll, flatten, type V } from "@/lib/regform";

const TYPES = ["INDIVIDUAL", "BUSINESS", "INSTITUTION"];

// One application: validate everything, save, then mobile OTP. The temporary ID and admin-queue
// submission happen only after the OTP is verified (see login/actions verifyOtp).
export async function submitApplication(values: V): Promise<string | null> {
  if (JSON.stringify(values).length > 300_000) return "Form data too large.";
  const memberType = TYPES.includes(String(values.memberType)) ? String(values.memberType) : "INDIVIDUAL";
  const reg: V = { ...values, memberType };
  const errs = validateAll(reg, "all");
  // Required documents must exist (uploaded during this application, not yet linked to anyone).
  const docs = (reg.docs as Record<string, string>) ?? {};
  const found = new Set((await db.document.findMany({ where: { id: { in: Object.values(docs) }, memberId: null }, select: { id: true } })).map((d) => d.id));
  for (const d of docsFor(reg)) if (d.required && !found.has(docs[d.kind])) errs.push(`Documents: ${d.label} is required`);
  if (errs.length) return errs.slice(0, 15).join("\n");
  if (reg.communityId !== "other") {
    const c = await db.community.findFirst({ where: { id: Number(reg.communityId), state: String(reg.commState), active: true } });
    if (!c) return "Selected community is not valid for that state. Please reselect.";
  }
  const mobile = String(reg.mobile);
  const existing = await db.member.findUnique({ where: { mobile } });
  if (existing && !["OTP_PENDING", "DRAFT"].includes(existing.status)) return "This mobile number is already registered. Please log in to view or update your application.";

  reg.consentRecord = { version: CONSENT_VERSION, at: new Date().toISOString(), terms: reg.consentTerms, privacy: reg.consentPrivacy, comms: reg.consentComms, optional: reg.optionalConsents ?? [], declarations: reg.decl };
  reg._unified = true;
  const fields = {
    memberType, profession: String(reg.profession), status: "OTP_PENDING",
    name: [reg.firstName, reg.middleName, reg.lastName].filter(Boolean).join(" ").slice(0, 150),
    dob: String(reg.dob), email: String(reg.email), type: memberType === "INDIVIDUAL" ? "INDIVIDUAL" : "BUSINESS",
    communityId: reg.communityId === "other" ? null : Number(reg.communityId),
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
  const type = "INDIVIDUAL";
  if (!fd.get("consent")) redirect("/join?err=consent");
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
  redirect(url || "/join?err=aadhaar");
}
