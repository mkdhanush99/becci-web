"use server";
// Membership application: a registered member (Phase 1, Passport created) explicitly applies to BECCI.
import { redirect } from "next/navigation";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { adminAlert, statusEmail } from "@/lib/email";
import { nextNumber } from "@/lib/counter";
import { notify } from "@/lib/people";
import { registrationId } from "@/lib/bdp";

export async function applyForMembership(_: string | null, fd: FormData): Promise<string | null> {
  const m = await requireMember();
  if (m.status !== "TEMPORARY" || m.role !== "member") redirect("/apply");
  if (fd.get("declare") !== "on") return "Confirm the declaration to apply.";
  const appRef = `BECCI-APP-${new Date().getFullYear()}-${String(await nextNumber("app")).padStart(6, "0")}`;
  const now = new Date();
  // Only a TEMPORARY record moves, so a double submit cannot create two applications.
  const moved = await db.member.updateMany({ where: { id: m.id, status: "TEMPORARY" }, data: { status: "SUBMITTED", appRef, submittedAt: now } });
  if (moved.count === 0) redirect("/apply");
  const reg = JSON.parse(m.data || "{}").reg ?? {};
  const rid = registrationId(m.tempNo, reg.state ?? "", now);
  await audit(m.id, "membership.apply", appRef);
  await statusEmail({ ...m, appRef }, "SUBMITTED");
  adminAlert("membership", "New membership application", `${rid} · submitted ${now.toLocaleDateString("en-IN")}`, `/admin/members/${m.id}`, `application:${m.id}`);
  await notify(m.id, "Membership application submitted", `Application ${appRef} is with BECCI for review.`, "/profile");
  redirect("/passport?applied=1");
}
