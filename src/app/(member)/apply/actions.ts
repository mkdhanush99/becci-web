"use server";
// Membership application: a registered member (Phase 1, Passport created) explicitly applies to BECCI.
import { redirect } from "next/navigation";
import { autoApprove } from "@/lib/auto-approve";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextNumber } from "@/lib/counter";

export async function applyForMembership(_: string | null, fd: FormData): Promise<string | null> {
  const m = await requireMember();
  if (m.status !== "TEMPORARY" || m.role !== "member") redirect("/apply");
  if (fd.get("declare") !== "on") return "Confirm the declaration to apply.";
  const appRef = `BECCI-APP-${new Date().getFullYear()}-${String(await nextNumber("app")).padStart(6, "0")}`;
  const now = new Date();
  // Only a TEMPORARY record moves, so a double submit cannot create two applications.
  const moved = await db.member.updateMany({ where: { id: m.id, status: "TEMPORARY" }, data: { appRef, submittedAt: now } });
  if (moved.count === 0) redirect("/apply");
  await audit(m.id, "membership.apply", appRef);
  // No review: the application is approved at once and the member goes on to choose a plan and pay.
  await autoApprove(m.id, ["TEMPORARY"]);
  redirect("/upgrade");
}
