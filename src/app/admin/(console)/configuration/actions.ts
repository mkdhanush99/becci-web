"use server";
// System configuration: switch member features, onboarding steps and profile questions on or off.
// Super admin only (capability "config"); every change is written to the audit log.
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { FEATURE_GROUPS, allKeys } from "@/lib/visibility";
import { LEVEL_SHORT, isLevel, type Level } from "@/lib/levels";
import { getLevels, saveLevels } from "@/lib/levels-server";
import { getOff, saveOff } from "@/lib/visibility-server";

export async function setVisible(keys: string[], on: boolean): Promise<{ ok: true; off: string[] } | { error: string }> {
  const a = await requireAdmin("config");
  const valid = allKeys();
  const ks = [...new Set(keys)].filter((k) => valid.has(k));
  if (!ks.length) return { error: "Nothing to change." };
  const off = new Set(await getOff());
  for (const k of ks) { if (on) off.delete(k); else off.add(k); }
  await saveOff(off, a.id);
  await audit(a.id, "config:visibility", ks.length === 1 ? ks[0] : `${ks.length} items`, `${on ? "Switched on" : "Switched off"}: ${ks.join(", ")}`);
  revalidatePath("/", "layout"); // menus and pages everywhere pick up the change
  return { ok: true, off: [...off] };
}

export async function showEverything(): Promise<{ ok: true; off: string[] } | { error: string }> {
  const a = await requireAdmin("config");
  const before = await getOff();
  if (!before.size) return { ok: true, off: [] };
  await saveOff([], a.id);
  await audit(a.id, "config:visibility", "all", `Switched everything back on (${before.size} items were off: ${[...before].join(", ")})`);
  revalidatePath("/", "layout");
  return { ok: true, off: [] };
}

export async function setLevel(key: string, level: string): Promise<{ ok: true; levels: Record<string, Level> } | { error: string }> {
  const a = await requireAdmin("config");
  if (!isLevel(level)) return { error: "Choose a level." };
  const current = await getLevels();
  if (!FEATURE_GROUPS.some((g) => g.items.some((i) => i.key === key))) return { error: "Unknown section." };
  const next = { ...current, [key]: level };
  await saveLevels(next, a.id);
  await audit(a.id, "config:levels", key, `${key} → ${LEVEL_SHORT[level]}`);
  revalidatePath("/", "layout");
  return { ok: true, levels: next };
}
