"use server";
// Fee waiver settings. Super admin only (Manage admin users capability); every save is a new audited version.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { checkPolicy, MODES } from "@/lib/fee-waiver";

export type PState = { error?: string; done?: string; values?: Record<string, string> } | null;

export async function savePolicy(_: PState, fd: FormData): Promise<PState> {
  const a = await requireAdmin("admins");
  const s = (k: string, n = 200) => String(fd.get(k) ?? "").trim().slice(0, n);
  const cats = fd.getAll("categories").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const values = { title: s("title", 120), mode: s("mode", 10), value: s("value", 9), windowFrom: s("windowFrom", 10), windowTo: s("windowTo", 10), cap: s("cap", 9), approvalRef: s("approvalRef", 120), approvedOn: s("approvedOn", 10), note: s("note", 500), enabled: fd.get("enabled") ? "1" : "", categories: cats.join(",") };
  const known = new Set((await db.category.findMany({ select: { id: true } })).map((c) => c.id));
  if (cats.some((c) => !known.has(c))) return { error: "Unknown category.", values };
  const p = {
    enabled: !!values.enabled, title: values.title, mode: values.mode in MODES ? values.mode : "", value: values.mode === "full" ? 0 : Number(values.value.replace(/[,\s₹%]/g, "")) || 0,
    categories: JSON.stringify(cats), windowFrom: values.windowFrom, windowTo: values.windowTo, cap: values.cap ? Number(values.cap) : null,
    approvalRef: values.approvalRef, approvedOn: values.approvedOn,
  };
  const err = checkPolicy(p);
  if (err) return { error: err, values };
  const last = await db.feeWaiverPolicy.findFirst({ orderBy: { version: "desc" } });
  const version = (last?.version ?? 0) + 1;
  try { await db.feeWaiverPolicy.create({ data: { ...p, version, note: values.note, createdBy: a.id } }); }
  catch { return { error: "Someone else saved the policy at the same time. Reload and try again.", values }; }
  await audit(a.id, `fee_waiver_policy:v${version}`, `version ${version}`, `${p.enabled ? "ON" : "off"} · ${p.title} · ${p.mode}${p.mode === "full" ? "" : ` ${p.value}`} · categories ${p.categories} · window ${p.windowFrom || "…"}–${p.windowTo || "…"} · cap ${p.cap ?? "none"} · approval ${p.approvalRef || "—"} ${p.approvedOn}`);
  revalidatePath("/admin/fee-waiver");
  return { done: `Saved as version ${version}. The waiver is ${p.enabled ? "on" : "off"}.` };
}
