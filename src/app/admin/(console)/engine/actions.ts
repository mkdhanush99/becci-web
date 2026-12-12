"use server";
// BECCI Engine administration. Master-data edit permission; every change is audited.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { setWeights } from "@/lib/engine/discover";
import { DEFAULT_WEIGHTS, type Weights } from "@/lib/engine/curate";
import { syncAll, syncRunning } from "@/lib/engine/sync";

const clip = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);

export async function startSync() {
  const a = await requireAdmin("masterdata");
  if (await syncRunning()) return { error: "A sync is already running. Refresh in a few minutes." };
  await audit(a.id, "engine:sync_started", "all");
  // Runs in the background on the server; progress appears in the sync log.
  void syncAll(`admin:${a.id}`).catch((e) => console.error("engine sync failed", e instanceof Error ? e.message : e));
  revalidatePath("/admin/engine");
  return { ok: true as const };
}

export async function saveWeights(fd: FormData) {
  const a = await requireAdmin("masterdata");
  const w = {} as Weights;
  for (const k of Object.keys(DEFAULT_WEIGHTS) as (keyof Weights)[]) w[k] = Math.max(0, Math.min(100, Math.round(Number(fd.get(k)) || 0)));
  if (fd.get("useDefaults") === "1") Object.assign(w, DEFAULT_WEIGHTS);
  if (Object.values(w).reduce((x, y) => x + y, 0) === 0) return;
  await setWeights(w, a.id);
  await audit(a.id, "engine:weights", "curation", JSON.stringify(w));
  revalidatePath("/admin/engine");
}

export async function setHidden(fd: FormData) {
  const a = await requireAdmin("masterdata");
  const id = clip(fd.get("id"), 80), hide = fd.get("hide") === "1", note = clip(fd.get("note"), 300);
  if (hide && note.length < 3) return;
  const r = await db.engineRecord.findUnique({ where: { id }, select: { id: true } });
  if (!r) return;
  await db.engineRecord.update({ where: { id }, data: { hidden: hide, hiddenNote: hide ? note : "" } });
  await audit(a.id, hide ? "engine:record_hidden" : "engine:record_restored", id, note);
  revalidatePath("/admin/engine");
}

export async function closeReport(fd: FormData) {
  const a = await requireAdmin("masterdata");
  const id = Number(fd.get("id")) || 0, status = fd.get("status") === "dismissed" ? "dismissed" : "resolved", note = clip(fd.get("note"), 500);
  const r = await db.engineReport.findUnique({ where: { id } });
  if (!r || r.status !== "open") return;
  await db.engineReport.update({ where: { id }, data: { status, note, resolvedBy: a.id } });
  await audit(a.id, `engine:report_${status}`, `${r.recordId}#${id}`, note);
  revalidatePath("/admin/engine");
}
