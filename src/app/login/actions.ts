"use server";
import { redirect } from "next/navigation";
import { autoApprove } from "@/lib/auto-approve";
import { db } from "@/lib/db";
import { statusEmail } from "@/lib/email";
import { nextNumber } from "@/lib/counter";
import { notify } from "@/lib/people";
import { fmtTemp } from "@/lib/org";
import { checkOtp, endSession, getPendingMobile, issueOtp, setPendingMobile, signInOtp, startSession } from "@/lib/auth";

export async function requestLogin(_: string | null, fd: FormData) {
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(mobile)) return "Enter a valid 10-digit mobile number.";
  const m = await db.member.findUnique({ where: { mobile } });
  const err = await signInOtp(mobile, !!m && m.status !== "OTP_PENDING", "both");
  if (err && !err.startsWith("Please wait")) return err;
  // Same response whether or not the number is registered (no account enumeration).
  await setPendingMobile(mobile);
  redirect("/verify");
}

export async function verifyOtp(_: string | null, fd: FormData) {
  const mobile = await getPendingMobile();
  if (!mobile) return "Session expired. Please start again.";
  const m = await db.member.findUnique({ where: { mobile } });
  const err = await checkOtp(mobile, String(fd.get("code") || ""));
  if (err) return err;
  if (!m) return "No membership application found for this number. Please apply first.";
  if (m.status === "OTP_PENDING") {
    // Phase 1 complete: issue the temporary registration ID and link Phase 1 uploads.
    // Mobile verified: issue the temporary registration ID, link uploads, send to the admin review queue.
    const tempNo = await nextNumber("temp");
    const reg = JSON.parse(m.data).reg ?? {};
    const docIds = [reg.photo, reg.certFile, ...Object.values((reg.docs ?? {}) as Record<string, string>)].filter(Boolean) as string[];
    await db.document.updateMany({ where: { id: { in: docIds }, memberId: null }, data: { memberId: m.id } });
    if (reg._unified) {
      const appRef = `BECCI-APP-${new Date().getFullYear()}-${String(await nextNumber("app")).padStart(6, "0")}`;
      await db.member.update({ where: { id: m.id }, data: { status: "SUBMITTED", tempNo, appRef, submittedAt: new Date() } });
      await autoApprove(m.id, ["SUBMITTED"]);
    } else {
      await db.member.update({ where: { id: m.id }, data: { status: "TEMPORARY", tempNo } });
      await statusEmail(m, "TEMPORARY");
      await notify(m.id, `Temporary registration ID: ${fmtTemp(tempNo)}`, "Phase 1 completed. Continue to Phase 2 when you're ready.", "/app/register");
      await autoApprove(m.id, ["TEMPORARY"]);
    }
    await startSession(m.id);
    redirect("/join/welcome");
  }
  await startSession(m.id);
  redirect(m.role === "admin" ? "/admin" : "/app");
}

export async function resendOtp() {
  const mobile = await getPendingMobile();
  if (!mobile) return "Session expired. Please start again.";
  const m = await db.member.findUnique({ where: { mobile }, select: { status: true } });
  const err = m?.status === "OTP_PENDING" ? await issueOtp(mobile, "sms") : await signInOtp(mobile, !!m, "both");
  return err ?? "A new OTP has been sent.";
}

export async function logout() {
  await endSession();
  redirect("/");
}
