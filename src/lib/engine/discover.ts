import "server-only";
// Member-facing queries over the local Engine copy: browse, search, curation, interactions, reminders.
// Reads only the portal database, so it keeps working while the Engine is unavailable.
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { parseBiz } from "../business";
import { notify } from "../people";
import { istDate } from "../growth-policy";
import { curate, DEFAULT_WEIGHTS, isClosed, words, type Curated, type CurationProfile, type CurationRecord, type Weights } from "./curate";
import { val, type Json } from "./map";

export type TabKey = "for-you" | "tenders" | "procurement" | "telangana" | "andhra" | "central" | "business" | "schemes" | "saved";
export const TABS: { key: TabKey; label: string }[] = [
  { key: "for-you", label: "For You" }, { key: "tenders", label: "All Tenders" }, { key: "procurement", label: "Government Procurement" },
  { key: "telangana", label: "Telangana Tenders" }, { key: "andhra", label: "Andhra Pradesh Tenders" }, { key: "central", label: "Central Government Tenders" },
  { key: "business", label: "Business Opportunities" }, { key: "schemes", label: "Government Schemes" }, { key: "saved", label: "Saved" },
];
const GOV_SOURCE = /gem|e-?marketplace|eprocure|cppp|tender|procurement|government|gov|ministry|municipal|psu|corporation/i;

export type Filters = { q: string; state: string; authority: string; industry: string; type: string; source: string; status: string; due: string; scat: string; page: number };
export const parseFilters = (sp: Record<string, string | undefined>): Filters => ({
  q: (sp.q ?? "").trim().slice(0, 80), state: (sp.state ?? "").slice(0, 60), authority: (sp.authority ?? "").slice(0, 120), industry: (sp.industry ?? "").slice(0, 80),
  type: (sp.type ?? "").slice(0, 40), source: (sp.source ?? "").slice(0, 120), status: ["open", "closing", "closed", "all"].includes(sp.status ?? "") ? sp.status! : "open",
  due: ["7", "30", "90"].includes(sp.due ?? "") ? sp.due! : "", scat: (sp.scat ?? "").slice(0, 80), page: Math.max(1, Math.min(500, Number(sp.page) || 1)),
});

export const PER_PAGE = 20;

function tabWhere(tab: TabKey): Prisma.EngineRecordWhereInput {
  switch (tab) {
    case "tenders": return { kind: "tender" };
    case "procurement": return { kind: "tender" };
    case "telangana": return { kind: "tender", state: { contains: "Telangana" } };
    case "andhra": return { kind: "tender", state: { contains: "Andhra Pradesh" } };
    case "central": return { kind: "tender", state: "" };
    case "business": return { kind: "opportunity" };
    case "schemes": return { kind: "scheme" };
    default: return {};
  }
}

export async function browse(tab: TabKey, f: Filters, memberId: string, extra?: Prisma.EngineRecordWhereInput) {
  const today = istDate();
  const and: Prisma.EngineRecordWhereInput[] = [{ hidden: false }, tabWhere(tab), ...(extra ? [extra] : [])];
  if (tab === "saved") and.push({ id: { in: (await db.engineInteraction.findMany({ where: { memberId, saved: true }, select: { recordId: true } })).map((s) => s.recordId) } });
  if (f.q) for (const w of f.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) and.push({ search: { contains: w } });
  if (f.state) and.push(f.state === "National" ? { state: "" } : { state: { contains: f.state } });
  if (f.authority) and.push({ OR: [{ authority: f.authority }, { department: f.authority }] });
  if (f.industry) and.push({ industry: { contains: f.industry } });
  if (f.type) and.push({ procurement: f.type });
  if (f.source) and.push({ source: f.source });
  if (f.scat) and.push({ categories: { contains: f.scat } });
  if (tab !== "saved") {
    const closedStatus = ["closed", "expired", "cancelled"];
    if (f.status === "open") and.push({ status: { notIn: closedStatus } }, { OR: [{ deadline: "" }, { deadline: { gte: today } }] });
    if (f.status === "closing") and.push({ status: { notIn: closedStatus } }, { deadline: { gte: today, lte: addDays(today, 7) } });
    if (f.status === "closed") and.push({ OR: [{ status: { in: closedStatus } }, { AND: [{ deadline: { not: "" } }, { deadline: { lt: today } }] }] });
  }
  if (f.due) and.push({ deadline: { gte: today, lte: addDays(today, Number(f.due)) } });
  const where: Prisma.EngineRecordWhereInput = { AND: and };
  const [total, rows] = await Promise.all([
    db.engineRecord.count({ where }),
    db.engineRecord.findMany({ where, orderBy: [{ deadline: "asc" }, { title: "asc" }], skip: (f.page - 1) * PER_PAGE, take: PER_PAGE, select: LIST_SELECT }),
  ]);
  // Records without a deadline sort after dated ones (empty string sorts first in SQL).
  const sorted = [...rows.filter((r) => r.deadline), ...rows.filter((r) => !r.deadline)];
  return { total, rows: tab === "procurement" ? sorted.filter((r) => GOV_SOURCE.test(r.source) || !r.source) : sorted, today };
}

export const LIST_SELECT = { id: true, kind: true, title: true, summary: true, category: true, procurement: true, state: true, district: true, scope: true, industry: true, authority: true, department: true, source: true, refNo: true, deadline: true, status: true, categories: true, communities: true, publishedOn: true, firstSeenAt: true, lastSyncedAt: true, engineVerifiedAt: true, originalUrl: true, missingSince: true } as const;
export type ListRow = Prisma.EngineRecordGetPayload<{ select: typeof LIST_SELECT }>;

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}

/** Facets for the filter menus (distinct values actually present). */
export async function facets(tab: TabKey) {
  const base: Prisma.EngineRecordWhereInput = { AND: [{ hidden: false }, tabWhere(tab === "saved" || tab === "for-you" ? "tenders" : tab)] };
  const [states, authorities, industries, types, sources, scats] = await Promise.all([
    db.engineRecord.groupBy({ by: ["state"], where: base, _count: true }),
    db.engineRecord.groupBy({ by: ["authority"], where: base, _count: true, orderBy: { _count: { authority: "desc" } }, take: 60 }),
    db.engineRecord.groupBy({ by: ["industry"], where: base, _count: true }),
    db.engineRecord.groupBy({ by: ["procurement"], where: base, _count: true }),
    db.engineRecord.groupBy({ by: ["source"], where: base, _count: true }),
    tab === "schemes" ? db.engineRecord.findMany({ where: base, select: { categories: true } }) : Promise.resolve([]),
  ]);
  const opt = (xs: { v: string; n: number }[]) => xs.filter((x) => x.v).sort((a, b) => a.v.localeCompare(b.v)).map((x) => [x.v, `${x.v} (${x.n})`] as [string, string]);
  const stateSet = new Map<string, number>();
  for (const s of states) for (const part of (s.state || "National").split(/,\s*/)) stateSet.set(part, (stateSet.get(part) ?? 0) + s._count);
  const catSet = new Map<string, number>();
  for (const s of scats) for (const c of s.categories.split(" | ").filter(Boolean)) catSet.set(c, (catSet.get(c) ?? 0) + 1);
  return {
    states: opt([...stateSet].map(([v, n]) => ({ v, n }))),
    authorities: opt(authorities.map((a) => ({ v: a.authority, n: a._count }))),
    industries: opt(industries.map((a) => ({ v: a.industry, n: a._count }))),
    types: opt(types.map((a) => ({ v: a.procurement, n: a._count }))),
    sources: opt(sources.map((a) => ({ v: a.source, n: a._count }))),
    scats: opt([...catSet].map(([v, n]) => ({ v, n }))),
  };
}

// ── Curation ───────────────────────────────────────────────────────────────────────────────────────────────────────
const WEIGHTS_KEY = "engine.curation.weights";
export async function getWeights(): Promise<Weights> {
  const s = await db.appSetting.findUnique({ where: { key: WEIGHTS_KEY } });
  try { return { ...DEFAULT_WEIGHTS, ...(s ? JSON.parse(s.value) : {}) }; } catch { return DEFAULT_WEIGHTS; }
}
export async function setWeights(w: Weights, by: string) {
  await db.appSetting.upsert({ where: { key: WEIGHTS_KEY }, update: { value: JSON.stringify(w), updatedBy: by }, create: { key: WEIGHTS_KEY, value: JSON.stringify(w), updatedBy: by } });
  cache.clear();
}

/** What curation reads from the member's own profile. Returned to the page so the member can see what was used. */
export async function curationProfile(memberId: string): Promise<CurationProfile & { used: string[] }> {
  const m = await db.member.findUnique({ where: { id: memberId }, select: { data: true, state: true, district: true, community: { select: { centralObc: true, stateBc: true } } } });
  let data: Json = {}; try { data = JSON.parse(m?.data || "{}"); } catch {}
  const reg = (data.reg && typeof data.reg === "object" ? data.reg : {}) as Record<string, unknown>;
  const bdp = (data.bdp && typeof data.bdp === "object" ? data.bdp : {}) as Record<string, unknown>;
  const businesses = await db.business.findMany({ where: { memberId, archivedAt: null }, select: { data: true, name: true } });
  const biz = businesses.map((b) => parseBiz(b.data));
  const s = (k: string) => val(reg[k]);
  const list = (v: unknown) => (Array.isArray(v) ? v.map(val).filter(Boolean) : val(v) ? [val(v)] : []);
  const state = m?.state || s("state") || s("addrState");
  const sectors = [...new Set([s("industry"), s("nature"), s("salIndustry"), ...biz.flatMap((b) => b.categories ?? [])].filter(Boolean))];
  const kwText = [s("products"), s("services"), s("majorProducts"), s("activity"), s("hbProducts"), s("selfProfession"), ...biz.map((b) => `${b.shortDesc ?? ""} ${(b.categories ?? []).join(" ")}`)].join(" ");
  const keywords = words(kwText).slice(0, 40);
  const nature = s("nature").toLowerCase(), kinds = biz.map((b) => b.kind);
  const supplies: CurationProfile["supplies"] = kinds.includes("both") || /manufacturing and trading/.test(nature) ? "both"
    : kinds.includes("products") || kinds.includes("trading") || /manufactur|trad/.test(nature) ? "goods" : kinds.includes("services") || /service/.test(nature) ? "services" : "";
  const msme = /^yes$/i.test(s("hasUdyam")) || !!s("udyam") || biz.some((b) => Object.keys(b.regs ?? {}).some((k) => /udyam/i.test(k)));
  const saved = await db.engineInteraction.findMany({ where: { memberId, OR: [{ saved: true }, { interest: "interested" }] }, select: { recordId: true }, take: 50 });
  const savedCats = saved.length ? (await db.engineRecord.findMany({ where: { id: { in: saved.map((x) => x.recordId) } }, select: { industry: true, procurement: true } })).flatMap((r) => [r.industry, r.procurement]) : [];
  const interests = [...new Set([...list(bdp.aspirations), ...list(reg.needs), ...list(reg.funding ? "funding" : ""), ...savedCats].filter(Boolean))].slice(0, 30);
  const schemeConsent = list(reg.optionalConsents).some((c) => /scheme/i.test(c));
  const community = m?.community && (m.community.centralObc || m.community.stateBc) ? "OBC|BC" : "";
  const used = [state && `State: ${state}`, sectors.length && `Business: ${sectors.slice(0, 3).join(", ")}`, keywords.length && `Products and services: ${keywords.slice(0, 5).join(", ")}`,
    supplies && `Supplies: ${supplies}`, msme && "Udyam registered", interests.length && `Interests: ${interests.slice(0, 3).join(", ")}`, schemeConsent && community && "Community (you consented to scheme matching)"].filter(Boolean) as string[];
  return { state, district: m?.district || s("district"), sectors, keywords, supplies, msme, hasBusiness: businesses.length > 0 || !!s("nature"), interests, schemeConsent, community, empty: !state && !sectors.length && !keywords.length && !interests.length, used };
}

function eligibilityCriteria(kind: string, data: string) {
  try {
    const j = JSON.parse(data) as Json;
    if (kind === "scheme") return !!(val(j.eligibility_summary) || val(j.income_eligibility) || j.income_limit_inr || j.age_min || (Array.isArray(j.community_eligibility) && j.community_eligibility.length));
    const td = (j.tender_detail ?? {}) as Json;
    return !!(val(td.turnover_requirement) || val(td.experience_requirement) || (Array.isArray(td.required_registrations) && td.required_registrations.length));
  } catch { return false; }
}

const cache = new Map<string, { at: number; stamp: string; items: (Curated & { row: ListRow })[] }>();

/** Curated, open records for a member, best first. Cached 10 minutes per member (invalidated by a new sync). */
export async function curatedFor(memberId: string, opts: { fresh?: boolean } = {}) {
  const stamp = String((await db.engineSyncRun.findFirst({ where: { status: { in: ["ok", "partial"] } }, orderBy: { id: "desc" }, select: { id: true } }))?.id ?? 0);
  const hit = cache.get(memberId);
  if (!opts.fresh && hit && hit.stamp === stamp && Date.now() - hit.at < 10 * 60_000) return { items: hit.items, cachedAt: new Date(hit.at) };
  const today = istDate();
  const [p, w, rows, notInterested] = await Promise.all([
    curationProfile(memberId), getWeights(),
    db.engineRecord.findMany({ where: { hidden: false, status: { notIn: ["closed", "expired", "cancelled"] }, OR: [{ deadline: "" }, { deadline: { gte: today } }] }, select: { ...LIST_SELECT, data: true, search: true } }),
    db.engineInteraction.findMany({ where: { memberId, interest: "not_interested" }, select: { recordId: true } }),
  ]);
  const skip = new Set(notInterested.map((x) => x.recordId));
  const items = rows.filter((r) => !skip.has(r.id) && !isClosed(r, today)).map((r) => {
    const rec: CurationRecord = { ...r, hasEligibilityCriteria: eligibilityCriteria(r.kind, r.data) };
    const { data: _d, search: _s, ...row } = r; void _d; void _s;
    return { ...curate(p, rec, w, today), row };
  }).filter((c) => c.score >= 30 && c.reasons.length).sort((a, b) => b.score - a.score || (a.row.deadline || "9").localeCompare(b.row.deadline || "9"));
  cache.set(memberId, { at: Date.now(), stamp, items });
  return { items, cachedAt: new Date() };
}

/** The cached curation, without computing it. null when the member has no fresh cache. */
export async function curatedCached(memberId: string) {
  const hit = cache.get(memberId);
  if (!hit || Date.now() - hit.at >= 10 * 60_000) return null;
  const stamp = String((await db.engineSyncRun.findFirst({ where: { status: { in: ["ok", "partial"] } }, orderBy: { id: "desc" }, select: { id: true } }))?.id ?? 0);
  return hit.stamp === stamp ? { items: hit.items, cachedAt: new Date(hit.at) } : null;
}

/** Explanation for one record (detail page). */
export async function explain(memberId: string, recordId: string) {
  const r = await db.engineRecord.findUnique({ where: { id: recordId }, select: { ...LIST_SELECT, data: true, search: true } });
  if (!r) return null;
  const [p, w] = await Promise.all([curationProfile(memberId), getWeights()]);
  return curate(p, { ...r, hasEligibilityCriteria: eligibilityCriteria(r.kind, r.data) }, w, istDate());
}

// ── Interactions ───────────────────────────────────────────────────────────────────────────────────────────────────
export async function interaction(memberId: string, recordId: string) {
  return db.engineInteraction.findUnique({ where: { memberId_recordId: { memberId, recordId } } });
}
export type Touch = { saved?: boolean; interest?: string; note?: string; remindOn?: string; remindedAt?: Date | null; viewedAt?: Date };
export async function touch(memberId: string, recordId: string, data: Touch) {
  await db.engineInteraction.upsert({ where: { memberId_recordId: { memberId, recordId } }, update: data, create: { memberId, recordId, ...data } });
  if ("saved" in data || "interest" in data) cache.delete(memberId);
}
export async function recentlyViewed(memberId: string, take = 6) {
  const v = await db.engineInteraction.findMany({ where: { memberId, viewedAt: { not: null } }, orderBy: { viewedAt: "desc" }, take, select: { recordId: true } });
  const rows = await db.engineRecord.findMany({ where: { id: { in: v.map((x) => x.recordId) }, hidden: false }, select: LIST_SELECT });
  const by = new Map(rows.map((r) => [r.id, r]));
  return v.map((x) => by.get(x.recordId)).filter((r): r is ListRow => !!r);
}

/** Daily: notify members whose deadline reminder is due. Once per reminder. */
export async function sendDueReminders() {
  const today = istDate();
  const due = await db.engineInteraction.findMany({ where: { remindOn: { not: "", lte: today }, remindedAt: null }, take: 500 });
  let sent = 0;
  for (const d of due) {
    const r = await db.engineRecord.findUnique({ where: { id: d.recordId }, select: { title: true, deadline: true, department: true, authority: true, kind: true } });
    if (r) {
      const { displayTitle } = await import("./map");
      await notify(d.memberId, "Deadline reminder", `${displayTitle(r.title, r.department, r.authority)}${r.deadline ? ` closes on ${r.deadline}` : ""}.`, `/discover/${d.recordId}`);
      sent++;
    }
    await db.engineInteraction.update({ where: { id: d.id }, data: { remindedAt: new Date() } });
  }
  return sent;
}

/** After a sync: tell members about new records matching the saved searches they asked to be notified about. */
export async function notifySavedSearches() {
  const list = await db.engineSavedSearch.findMany({ where: { notify: true }, take: 2000 });
  let sent = 0;
  for (const s of list) {
    const sp = Object.fromEntries(new URLSearchParams(s.query));
    const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "tenders";
    if (tab === "saved" || tab === "for-you") continue;
    const since = s.notifiedAt ?? s.createdAt;
    const { total } = await browse(tab, { ...parseFilters(sp), page: 1 }, s.memberId, { firstSeenAt: { gt: since } });
    if (total > 0) {
      await notify(s.memberId, "New matches for your saved search", `${total} new record${total === 1 ? "" : "s"} match “${s.name}”.`, `/discover?${s.query}`);
      sent++;
    }
    await db.engineSavedSearch.update({ where: { id: s.id }, data: { notifiedAt: new Date() } });
  }
  return sent;
}

export async function dataFreshness() {
  const last = await db.engineSyncRun.findFirst({ where: { status: { in: ["ok", "partial"] } }, orderBy: { id: "desc" } });
  return { lastSync: last?.finishedAt ?? null };
}
