"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { statusEmail } from "@/lib/email";
import { checkOtp, endSession, getPendingMobile, issueOtp, setPendingMobile, startSession } from "@/lib/auth";

export async function requestLogin(_: string | null, fd: FormData) {
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(mobile)) return "Enter a valid 10-digit mobile number.";
  const m = await db.member.findUnique({ where: { mobile } });
  if (m && m.status !== "OTP_PENDING") {
    const err = await issueOtp(mobile);
    if (err && !err.startsWith("Please wait")) return err;
  }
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
    await db.member.update({ where: { id: m.id }, data: { status: "TEMPORARY" } });
    await statusEmail(m, "TEMPORARY");
  }
  await startSession(m.id);
  redirect(m.role === "admin" ? "/admin" : "/app");
}

export async function resendOtp() {
  const mobile = await getPendingMobile();
  return mobile ? (await issueOtp(mobile)) ?? "A new OTP has been sent." : "Session expired. Please start again.";
}

export async function logout() {
  await endSession();
  redirect("/");
}
