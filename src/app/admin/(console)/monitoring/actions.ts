"use server";
// Monitoring actions: super admin only (system: full), audited.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { runJob, runMonitor } from "@/lib/monitoring";

export async function runChecksNow() {
  const a = await requireAdmin("system", "act");
  const r = await runJob("monitor", () => runMonitor());
  await audit(a.id, "monitoring.run", "monitoring", r.ok ? "" : "failed");
  revalidatePath("/admin/monitoring");
  redirect(`/admin/monitoring?ran=${r.ok ? "1" : "0"}`);
}

export async function resolveError(fd: FormData) {
  const a = await requireAdmin("system", "act");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id < 1) redirect("/admin/monitoring");
  const e = await db.errorEvent.findUnique({ where: { id } });
  if (e && !e.resolvedAt) {
    await db.errorEvent.update({ where: { id }, data: { resolvedAt: new Date(), resolvedBy: a.id } });
    await audit(a.id, "monitoring.resolve_error", `error:${id}`);
  }
  revalidatePath("/admin/monitoring");
  redirect("/admin/monitoring?resolved=1#errors");
}
