import "server-only";
// The member's membership level and the level each section needs. One read per request.
import { cache } from "react";
import { db } from "./db";
import { DEFAULT_LEVELS, LEVELS_KEY, isLevel, levelRank, type Level } from "./levels";
import { FEATURE_GROUPS } from "./visibility";
import { today } from "./membership";

export const getLevels = cache(async (): Promise<Record<string, Level>> => {
  const row = await db.appSetting.findUnique({ where: { key: LEVELS_KEY } }).catch(() => null);
  const out: Record<string, Level> = { ...DEFAULT_LEVELS };
  if (row) try {
    const v = JSON.parse(row.value) as Record<string, unknown>;
    for (const [k, l] of Object.entries(v)) if (isLevel(l)) out[k] = l;
  } catch { /* keep defaults */ }
  return out;
});

export async function saveLevels(map: Record<string, string>, by: string) {
  const keys = new Set(FEATURE_GROUPS.flatMap((g) => g.items.map((i) => i.key)));
  const clean: Record<string, Level> = {};
  for (const [k, l] of Object.entries(map)) if (keys.has(k) && isLevel(l)) clean[k] = l;
  const value = JSON.stringify(clean);
  await db.appSetting.upsert({ where: { key: LEVELS_KEY }, update: { value, updatedBy: by }, create: { key: LEVELS_KEY, value, updatedBy: by } });
}

/** Biz Connect is active while its term runs (the daily job marks it expired the day after). */
export const bizActive = (b: { status: string; validUntil: Date | null } | null | undefined, now = today()) =>
  !!b && b.status === "active" && !!b.validUntil && b.validUntil >= now;

type M = { id: string; role: string; status: string; categoryId: number | null; validUntil: Date | null };
/** The member's level now. Biz Connect includes Associate-level privileges while it is active. */
export const memberLevel = cache(async (m: M): Promise<Level> => {
  if (m.role !== "member") return "bizconnect";
  const biz = await db.bizConnect.findUnique({ where: { memberId: m.id }, select: { status: true, validUntil: true } });
  if (bizActive(biz)) return "bizconnect";
  if (m.status !== "ACTIVE") return "free";
  const cat = m.categoryId ? await db.category.findUnique({ where: { id: m.categoryId }, select: { term: true } }) : null;
  return cat?.term === "lifetime" && !m.validUntil ? "associate" : "affiliate";
});

/** The level a section needs, or null when it is open to every member. */
export async function levelFor(path: string): Promise<Level | null> {
  const levels = await getLevels();
  const hit = Object.keys(levels).filter((k) => path === k || path.startsWith(`${k}/`)).sort((a, b) => b.length - a.length)[0];
  const l = hit ? levels[hit] : null;
  return l && l !== "free" ? l : null;
}

export async function canUse(m: M, path: string) {
  const need = await levelFor(path);
  return !need || levelRank(await memberLevel(m)) >= levelRank(need);
}

/** Server-side check for a gated section's actions: the same rule FeatureGate applies to the page
 *  (switched off in System configuration, or above the member's membership level). */
export async function sectionOpen(m: M, path: string) {
  const { getOff } = await import("./visibility-server");
  if ((await getOff()).has(path)) return false;
  return canUse(m, path);
}
