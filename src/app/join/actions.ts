"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { issueOtp, setPendingMobile } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";

const MOBILE = /^[6-9]\d{9}$/;
// Fields kept as structured columns; everything else goes to `data` JSON.
const SKIP = new Set(["ref", "type", "name", "dob", "mobile", "email", "communityId", "certificate", "photo", "authDoc", "logo"]);

export async function submitApplication(_: string | null, fd: FormData): Promise<string | null> {
  const s = (k: string) => String(fd.get(k) || "").trim();
  const type = s("type") === "BUSINESS" ? "BUSINESS" : "INDIVIDUAL";
  const [name, dob, mobile, email] = [s("name"), s("dob"), s("mobile").replace(/\D/g, "").slice(-10), s("email")];
  const communityId = Number(s("communityId")) || null;
  const otherCommunity = s("otherCommunity");

  if (!name || name.length > 120) return "Please enter your full name.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || new Date(dob) > new Date()) return "Please enter a valid date of birth.";
  if (!MOBILE.test(mobile)) return "Please enter a valid 10-digit Indian mobile number.";
  if (!/^\S+@\S+\.\S+$/.test(email)) return "Please enter a valid email address.";
  if (!s("state") || (!communityId && !otherCommunity)) return "Please select your state and community.";
  if (communityId && !(await db.community.findFirst({ where: { id: communityId, state: s("state"), active: true } }))) return "Selected community is not valid for that state.";
  if (s("inBusiness") === "yes" && !s("enterpriseName")) return "Please enter your enterprise name.";
  if (type === "BUSINESS" && !s("repName")) return "Please enter the business representative's details.";
  for (const c of ["c_accuracy", "c_verify", "c_terms", "c_comms"]) if (!fd.get(c)) return "Please accept all declarations.";

  const existing = await db.member.findUnique({ where: { mobile } });
  if (existing && !["OTP_PENDING", "DRAFT"].includes(existing.status)) return "This mobile number is already registered. Please log in instead.";

  let certificate = "", photo = "", authDoc = "", logo = "";
  try {
    certificate = await saveUpload(fd.get("certificate"), true);
    photo = await saveUpload(fd.get("photo"));
    authDoc = await saveUpload(fd.get("authDoc"));
    logo = await saveUpload(fd.get("logo"));
  } catch (e) { return (e as Error).message; }

  const data: Record<string, unknown> = { authDoc, logo, consentAt: new Date().toISOString(), termsVersion: "draft-1" };
  for (const [k, v] of fd.entries()) {
    if (SKIP.has(k) || k.startsWith("$") || v instanceof File) continue; // "$ACTION_*" = Next internals
    const val = String(v).slice(0, 2000);
    data[k] = k in data ? [data[k], val].flat() : val; // multi-select checkboxes → arrays
  }
  if (s("inBusiness") !== "yes") for (const k of ["udyam", "gstin", "cin"]) delete data[k]; // never keep registrations for aspiring

  // Invitation: accept only a real token, never self-invites.
  const inv = s("ref") ? await db.invitation.findUnique({ where: { token: s("ref") } }) : null;
  const inviter = inv ? await db.member.findUnique({ where: { id: inv.inviterId }, select: { mobile: true } }) : null;
  const invitedBy = inv && inviter && inviter.mobile !== mobile ? inv.token : "";
  const fields = { type, name, dob, email, communityId, certificate, photo, data: JSON.stringify(data), status: "OTP_PENDING", invitedBy };
  await db.member.upsert({ where: { mobile }, update: fields, create: { mobile, ...fields } });

  const err = await issueOtp(mobile);
  if (err && !err.startsWith("Please wait")) return err;
  await setPendingMobile(mobile);
  redirect("/verify");
}
