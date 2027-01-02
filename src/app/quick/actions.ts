"use server";
// Temporary password access (no OTP). Enabled only when QUICK_LOGIN is configured in the environment.
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { audit, startSession } from "@/lib/auth";
import { quickLoginCheck, quickLoginEnabled, quickMobile, quickRoleLabel } from "@/lib/quick-login";

export type QuickState = { error?: string } | null;

export async function quickSignIn(_: QuickState, fd: FormData): Promise<QuickState> {
  if (!quickLoginEnabled()) notFound();
  const username = String(fd.get("username") || "");
  const password = String(fd.get("password") || "");
  const acc = quickLoginCheck(username, password);
  if (!acc) return { error: "Wrong username or password." };

  const isAdmin = acc.role !== "member";
  const mobile = quickMobile(acc.username);
  const fields = {
    name: quickRoleLabel(acc.role),
    role: isAdmin ? "admin" : "member",
    adminRole: isAdmin ? acc.role : "",
    adminActive: isAdmin,
    status: "ACTIVE",
    statusNote: "QUICK_LOGIN",
    type: "INDIVIDUAL",
    email: `${acc.username.toLowerCase()}@quick.local`,
  };
  const m = await db.member.upsert({
    where: { mobile },
    update: fields,
    create: { mobile, dob: "", ...fields },
    select: { id: true, role: true },
  });
  // Admins need the session second factor marked complete; quick login grants it directly.
  await startSession(m.id, { mfa: isAdmin });
  await audit(m.id, "quick.signin", `${acc.username}:${acc.role}`);
  redirect(isAdmin ? "/admin" : "/dashboard");
}
