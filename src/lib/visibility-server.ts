import "server-only";
// Reads and saves the switched-off list (AppSetting "visibility"). One read per request.
import { cache } from "react";
import { db } from "./db";
import { VISIBILITY_KEY, allKeys } from "./visibility";

export const getOff = cache(async (): Promise<Set<string>> => {
  const row = await db.appSetting.findUnique({ where: { key: VISIBILITY_KEY } }).catch(() => null);
  if (!row) return new Set();
  try {
    const v = JSON.parse(row.value) as { off?: unknown };
    return new Set(Array.isArray(v.off) ? v.off.filter((x): x is string => typeof x === "string") : []);
  } catch { return new Set(); }
});

export async function saveOff(off: Iterable<string>, by: string) {
  const valid = allKeys();
  const value = JSON.stringify({ off: [...new Set(off)].filter((k) => valid.has(k)).sort() });
  await db.appSetting.upsert({ where: { key: VISIBILITY_KEY }, update: { value, updatedBy: by }, create: { key: VISIBILITY_KEY, value, updatedBy: by } });
}

export async function offMeta() {
  const row = await db.appSetting.findUnique({ where: { key: VISIBILITY_KEY }, select: { updatedAt: true, updatedBy: true } });
  return row;
}
