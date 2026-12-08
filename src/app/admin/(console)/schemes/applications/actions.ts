"use server";
// Admin stage change on a scheme application. Membership operations (act) only; reason required; audited
// (SchemeApplicationLog + AuditLog) in lib/scheme-tracking.adminSetStage.
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { adminSetStage, isStage } from "@/lib/scheme-tracking";

export type MoveState = { error?: string; ok?: boolean } | null;

export async function moveApplication(_: MoveState, fd: FormData): Promise<MoveState> {
  const a = await requireAdmin("operations", "act");
  const id = Number(fd.get("id"));
  const to = String(fd.get("to") ?? "");
  if (!Number.isInteger(id) || id <= 0 || !isStage(to)) return { error: "Choose a stage." };
  const r = await adminSetStage(a.id, id, to, String(fd.get("reason") ?? ""));
  if ("error" in r) return { error: r.error };
  revalidatePath("/admin/schemes/applications");
  return { ok: true };
}
