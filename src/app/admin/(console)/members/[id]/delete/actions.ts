"use server";
// Admin: permanently delete a member account (super admin only). Confirmation = the member's 10-digit mobile + a reason.
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { deleteMemberCompletely } from "@/lib/member-delete";

export type DeleteState = { errors?: { confirm?: string; reason?: string }; error?: string; confirm?: string; reason?: string } | null;

export async function deleteMember(_: DeleteState, fd: FormData): Promise<DeleteState> {
  const a = await requireAdmin("members.delete");
  const id = String(fd.get("id") ?? "");
  const confirm = String(fd.get("confirm") ?? "").replace(/\D/g, "");
  const reason = String(fd.get("reason") ?? "").trim();
  const m = await db.member.findUnique({ where: { id }, select: { id: true, role: true, mobile: true, name: true } });
  if (!m || m.role !== "member") return { error: "This member no longer exists." };
  if (m.id === a.id) return { error: "You cannot delete your own account." };
  const errors: NonNullable<DeleteState>["errors"] = {};
  if (confirm !== m.mobile.replace(/\D/g, "").slice(-10)) errors.confirm = "Type the member's 10-digit mobile number exactly to confirm.";
  if (reason.length < 5) errors.reason = "Say why this account is being deleted. The reason is kept in the audit log.";
  if (errors.confirm || errors.reason) return { errors, confirm, reason };

  const r = await deleteMemberCompletely(id);
  if (!r.ok) return { error: r.error, confirm, reason };
  // The audit entry names the record ID only, never the name or mobile of a deleted member.
  await audit(a.id, "member:delete", id, `${reason} · ${r.rows} row(s) removed · backup kept`);
  redirect("/admin/members?done=deleted");
}
