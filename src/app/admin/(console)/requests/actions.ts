"use server";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/people";

export async function resolveRecoveryRequest(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status") || "");
  const note = String(fd.get("note") || "").trim().slice(0, 500);
  if (!Number.isInteger(id) || id <= 0) return;
  if (status !== "RESOLVED" && status !== "REJECTED") return;

  const existing = await db.recoveryRequest.findUnique({ where: { id } });
  if (!existing || existing.status !== "OPEN") return;

  await db.recoveryRequest.update({
    where: { id },
    data: { status, note, resolvedBy: admin.id, resolvedAt: new Date() },
  });
  await audit(admin.id, `recovery:${status.toLowerCase()}`, `#${id} ${existing.name} (${existing.oldMobile} -> ${existing.newMobile})${note ? ` — ${note}` : ""}`);
  revalidatePath("/admin/requests");
}

export async function resolveDataRequest(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status") || "");
  if (!Number.isInteger(id) || id <= 0) return;
  if (status !== "DONE" && status !== "REJECTED") return;

  const existing = await db.dataRequest.findUnique({ where: { id } });
  if (!existing || existing.status !== "OPEN") return;

  await db.dataRequest.update({
    where: { id },
    data: { status, resolvedBy: admin.id, resolvedAt: new Date() },
  });

  if (status === "DONE" && existing.kind === "DEACTIVATE") {
    await db.member.update({ where: { id: existing.memberId }, data: { status: "HOLD", statusNote: "Deactivated per member request" } });
    await db.session.updateMany({ where: { memberId: existing.memberId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  await notify(
    existing.memberId,
    `Account ${existing.kind.toLowerCase()} request ${status.toLowerCase()}`,
    status === "DONE"
      ? "Your account request has been processed by the BECCI secretariat."
      : "Your account request could not be completed. Please contact BECCI support.",
    "/settings",
  );
  await audit(admin.id, `data_request:${status.toLowerCase()}`, `#${id} ${existing.kind} (${existing.memberId})`);
  revalidatePath("/admin/requests");
}
