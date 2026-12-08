import "server-only";
// Scheme engagement analytics for the admin console. Aggregated on the server from SchemeEvent and
// SchemeApplication rows only; raw events never go to the browser. Nothing here is estimated or invented.
import { db } from "./db";
import { isSchemeCategory, schemeCategory, type SchemeCategory } from "./scheme-category";
import { STAGES, isStage, type Stage } from "./scheme-tracking";

const IST = 5.5 * 36e5;
const istDay = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const istMidnight = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`) - IST);
const todayIst = (now: Date) => istMidnight(istDay(now));

export const RANGES = { today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", custom: "Custom" } as const;
export type RangeKey = keyof typeof RANGES;
export type Range = { key: RangeKey; from: Date; to: Date; fromDay: string; toDay: string; days: number };

/** Parse the date filter (Indian calendar days). `to` is exclusive. Custom ranges are capped at 400 days. */
export function parseRange(r: string | undefined, from?: string, to?: string, now = new Date()): Range {
  const t0 = todayIst(now);
  const end = new Date(t0.getTime() + 864e5);
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  if (r === "custom" && from && to && ymd.test(from) && ymd.test(to) && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to))) {
    let f = istMidnight(from), e = new Date(istMidnight(to).getTime() + 864e5);
    if (e < f) [f, e] = [new Date(e.getTime() - 864e5), new Date(f.getTime() + 864e5)];
    if (e.getTime() - f.getTime() > 400 * 864e5) f = new Date(e.getTime() - 400 * 864e5);
    return { key: "custom", from: f, to: e, fromDay: istDay(f), toDay: istDay(new Date(e.getTime() - 1)), days: Math.round((e.getTime() - f.getTime()) / 864e5) };
  }
  const days = r === "today" ? 1 : r === "7d" ? 7 : r === "90d" ? 90 : 30;
  const key: RangeKey = r === "today" || r === "7d" || r === "90d" ? r : "30d";
  const f = new Date(end.getTime() - days * 864e5);
  return { key, from: f, to: end, fromDay: istDay(f), toDay: istDay(new Date(end.getTime() - 1)), days };
}

export type Filters = { schemeId?: number; category?: SchemeCategory; memberId?: string; chapterId?: number; stage?: Stage };
export function parseFilters(sp: Record<string, string | undefined>): Filters {
  const f: Filters = {};
  if (sp.scheme && /^\d{1,9}$/.test(sp.scheme)) f.schemeId = Number(sp.scheme);
  if (isSchemeCategory(sp.category)) f.category = sp.category;
  if (sp.member && /^[\w-]{6,40}$/.test(sp.member)) f.memberId = sp.member;
  if (sp.chapter && /^\d{1,9}$/.test(sp.chapter)) f.chapterId = Number(sp.chapter);
  if (isStage(sp.status)) f.stage = sp.status;
  return f;
}

const ENGAGE = new Set(["detail", "eligibility", "bookmark", "share", "revisit", "apply_click", "redirect"]);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Scope: which schemes and members the filters allow, and (for a status filter) which member–scheme pairs. */
async function scope(f: Filters) {
  const schemes = await db.scheme.findMany({ select: { id: true, name: true, fundingType: true, status: true } });
  const sc = schemes.map((s) => ({ ...s, category: schemeCategory(s.fundingType) }));
  const allowedSchemes = sc.filter((s) => (!f.schemeId || s.id === f.schemeId) && (!f.category || s.category === f.category));
  let members: string[] | null = null;
  if (f.chapterId) members = (await db.chapterMember.findMany({ where: { chapterId: f.chapterId, status: "active" }, select: { memberId: true } })).map((m) => m.memberId);
  if (f.memberId) members = members ? members.filter((m) => m === f.memberId) : [f.memberId];
  let pairs: Set<string> | null = null;
  if (f.stage) {
    const apps = await db.schemeApplication.findMany({ where: { stage: f.stage }, select: { memberId: true, schemeId: true } });
    pairs = new Set(apps.map((a) => `${a.memberId}:${a.schemeId}`));
  }
  return { schemes: sc, allowedSchemes, members, pairs };
}

type Ev = { schemeId: number; memberId: string; type: string; at: Date };

async function loadEvents(from: Date, to: Date, s: Awaited<ReturnType<typeof scope>>): Promise<Ev[]> {
  const ids = s.allowedSchemes.map((x) => x.id);
  if (!ids.length || (s.members && !s.members.length)) return [];
  const rows = await db.schemeEvent.findMany({
    where: { at: { gte: from, lt: to }, schemeId: { in: ids }, ...(s.members ? { memberId: { in: s.members } } : {}) },
    select: { schemeId: true, memberId: true, type: true, at: true },
  });
  return s.pairs ? rows.filter((r) => s.pairs!.has(`${r.memberId}:${r.schemeId}`)) : rows;
}

async function loadApps(s: Awaited<ReturnType<typeof scope>>) {
  const ids = s.allowedSchemes.map((x) => x.id);
  if (!ids.length || (s.members && !s.members.length)) return [];
  const rows = await db.schemeApplication.findMany({
    where: { schemeId: { in: ids }, ...(s.members ? { memberId: { in: s.members } } : {}) },
    select: { id: true, memberId: true, schemeId: true, stage: true, submittedAt: true, submittedSource: true, decidedAt: true, outcomeSource: true, updatedAt: true, reference: true },
  });
  return s.pairs ? rows.filter((r) => s.pairs!.has(`${r.memberId}:${r.schemeId}`)) : rows;
}

function totals(ev: Ev[], apps: Awaited<ReturnType<typeof loadApps>>, from: Date, to: Date) {
  const by = (t: string | string[]) => { const ts = Array.isArray(t) ? t : [t]; return ev.filter((e) => ts.includes(e.type)); };
  const uniq = (rows: Ev[], key: (e: Ev) => string = (e) => e.memberId) => new Set(rows.map(key)).size;
  const pair = (e: Ev) => `${e.memberId}:${e.schemeId}`;
  const inR = (d: Date | null) => !!d && d >= from && d < to;
  const submitted = apps.filter((a) => inR(a.submittedAt));
  const approved = apps.filter((a) => a.stage === "approved" && inR(a.decidedAt));
  const rejected = apps.filter((a) => a.stage === "rejected" && inR(a.decidedAt));
  const viewRows = by(["view", "detail"]);
  const engagedRows = ev.filter((e) => ENGAGE.has(e.type));
  const viewers = uniq(viewRows), engaged = uniq(engagedRows);
  return {
    views: viewRows.length, impressions: by("view").length, detailOpens: by("detail").length,
    uniqueMembers: uniq(ev), viewers, engaged,
    eligibility: by("eligibility").length, eligibilityMembers: uniq(by("eligibility")),
    bookmarks: by("bookmark").length, unbookmarks: by("unbookmark").length, shares: by("share").length, revisits: by("revisit").length,
    applyClicks: by("apply_click").length, applyMembers: uniq(by("apply_click")),
    redirects: by("redirect").length, redirectMembers: uniq(by("redirect")),
    submitted: submitted.length, submittedByMember: submitted.filter((a) => a.submittedSource === "member").length, submittedByAdmin: submitted.filter((a) => a.submittedSource === "admin").length,
    approved: approved.length, rejected: rejected.length,
    engagementRate: pct(engaged, viewers), conversionRate: pct(submitted.length, viewers), redirectRate: pct(by("redirect").length, by("apply_click").length),
    funnel: [
      { label: "Viewed", value: uniq(viewRows, pair) },
      { label: "Engaged", value: uniq(engagedRows, pair) },
      { label: "Eligibility checked", value: uniq(by("eligibility"), pair) },
      { label: "Apply clicked", value: uniq(by("apply_click"), pair) },
      { label: "Redirected", value: uniq(by("redirect"), pair) },
      { label: "Application submitted (confirmed)", value: submitted.length },
      { label: "Approved (confirmed)", value: approved.length },
      { label: "Rejected (confirmed)", value: rejected.length },
    ],
  };
}

export type SchemeRow = {
  id: number; name: string; category: string; status: string; views: number; members: number; eligibility: number; bookmarks: number;
  applyClicks: number; redirects: number; submitted: number; approved: number; rejected: number; engagementRate: number | null; conversionRate: number | null;
};

export async function schemeAnalytics(range: Range, f: Filters) {
  const s = await scope(f);
  const prevFrom = new Date(range.from.getTime() - (range.to.getTime() - range.from.getTime()));
  const [ev, prevEv, apps] = await Promise.all([loadEvents(range.from, range.to, s), loadEvents(prevFrom, range.from, s), loadApps(s)]);
  const k = totals(ev, apps, range.from, range.to);
  const prev = totals(prevEv, apps, prevFrom, range.from);

  // Trend: per IST day (per week when the range is longer than 92 days).
  const step = range.days > 92 ? 7 : 1;
  const buckets: { label: string; start: Date; end: Date }[] = [];
  for (let t = range.from.getTime(); t < range.to.getTime(); t += step * 864e5) {
    const st = new Date(t);
    buckets.push({ label: new Date(t + IST).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), start: st, end: new Date(Math.min(t + step * 864e5, range.to.getTime())) });
  }
  const idx = (d: Date) => Math.min(buckets.length - 1, Math.floor((d.getTime() - range.from.getTime()) / (step * 864e5)));
  const engagedSets = buckets.map(() => new Set<string>());
  const viewsV = buckets.map(() => 0), applyV = buckets.map(() => 0);
  for (const e of ev) {
    const i = idx(e.at);
    if (i < 0) continue;
    if (e.type === "view" || e.type === "detail") viewsV[i]++;
    if (ENGAGE.has(e.type)) engagedSets[i].add(e.memberId);
    if (e.type === "apply_click") applyV[i]++;
  }

  // Per scheme
  const rows = new Map<number, SchemeRow>();
  const viewerSets = new Map<number, Set<string>>(), engagedBy = new Map<number, Set<string>>(), memberSets = new Map<number, Set<string>>();
  for (const sc of s.allowedSchemes) {
    rows.set(sc.id, { id: sc.id, name: sc.name, category: sc.category, status: sc.status, views: 0, members: 0, eligibility: 0, bookmarks: 0, applyClicks: 0, redirects: 0, submitted: 0, approved: 0, rejected: 0, engagementRate: null, conversionRate: null });
    viewerSets.set(sc.id, new Set()); engagedBy.set(sc.id, new Set()); memberSets.set(sc.id, new Set());
  }
  for (const e of ev) {
    const r = rows.get(e.schemeId);
    if (!r) continue;
    memberSets.get(e.schemeId)!.add(e.memberId);
    if (e.type === "view" || e.type === "detail") { r.views++; viewerSets.get(e.schemeId)!.add(e.memberId); }
    if (ENGAGE.has(e.type)) engagedBy.get(e.schemeId)!.add(e.memberId);
    if (e.type === "eligibility") r.eligibility++;
    if (e.type === "bookmark") r.bookmarks++;
    if (e.type === "apply_click") r.applyClicks++;
    if (e.type === "redirect") r.redirects++;
  }
  const inR = (d: Date | null) => !!d && d >= range.from && d < range.to;
  for (const a of apps) {
    const r = rows.get(a.schemeId);
    if (!r) continue;
    if (inR(a.submittedAt)) r.submitted++;
    if (a.stage === "approved" && inR(a.decidedAt)) r.approved++;
    if (a.stage === "rejected" && inR(a.decidedAt)) r.rejected++;
  }
  for (const r of rows.values()) {
    r.members = memberSets.get(r.id)!.size;
    const v = viewerSets.get(r.id)!.size;
    r.engagementRate = pct(engagedBy.get(r.id)!.size, v);
    r.conversionRate = pct(r.submitted, v);
  }
  const schemeRows = [...rows.values()];

  // Category performance
  const cats = new Map<string, { label: string; views: number; applyClicks: number; submitted: number }>();
  for (const r of schemeRows) {
    const c = cats.get(r.category) ?? { label: r.category, views: 0, applyClicks: 0, submitted: 0 };
    c.views += r.views; c.applyClicks += r.applyClicks; c.submitted += r.submitted;
    cats.set(r.category, c);
  }

  // Member engagement distribution: events per member in the period
  const perMember = new Map<string, number>();
  for (const e of ev) perMember.set(e.memberId, (perMember.get(e.memberId) ?? 0) + 1);
  const bands: [string, number, number][] = [["1 action", 1, 1], ["2–4 actions", 2, 4], ["5–9 actions", 5, 9], ["10–24 actions", 10, 24], ["25 or more", 25, Infinity]];
  const distribution = bands.map(([label, lo, hi]) => ({ label, value: [...perMember.values()].filter((n) => n >= lo && n <= hi).length }));

  // Drop-off between consecutive funnel steps (behaviour steps, then confirmed submission)
  const fl = k.funnel.slice(0, 6);
  const dropoff = fl.slice(1).map((st, i) => ({ label: `${fl[i].label} → ${st.label}`, from: fl[i].value, to: st.value, lost: Math.max(0, fl[i].value - st.value), rate: fl[i].value ? Math.round((Math.max(0, fl[i].value - st.value) / fl[i].value) * 100) : null }));

  // Kanban counts: current stage of every application in scope (not limited by the date range)
  const stageCounts = STAGES.map((st) => ({ stage: st, count: apps.filter((a) => a.stage === st).length }));

  return {
    range, filters: f, kpis: k, prev,
    trend: { labels: buckets.map((b) => b.label), views: viewsV, engaged: engagedSets.map((x) => x.size), applyClicks: applyV, step },
    schemes: schemeRows, categories: [...cats.values()].sort((a, b) => b.views - a.views), distribution, dropoff, stageCounts,
    schemeOptions: s.schemes.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
export type SchemeAnalytics = Awaited<ReturnType<typeof schemeAnalytics>>;

export const SORT_KEYS = ["name", "category", "views", "members", "eligibility", "bookmarks", "applyClicks", "redirects", "submitted", "approved", "engagementRate", "conversionRate"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const isSortKey = (s: unknown): s is SortKey => typeof s === "string" && (SORT_KEYS as readonly string[]).includes(s);

export function sortRows(rows: SchemeRow[], key: SortKey, dir: "asc" | "desc", q: string) {
  const ql = q.trim().toLowerCase();
  const list = ql ? rows.filter((r) => `${r.name} ${r.category}`.toLowerCase().includes(ql)) : rows;
  const m = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = a[key], y = b[key];
    if (typeof x === "string" || typeof y === "string") return String(x).localeCompare(String(y)) * m;
    return (((x ?? -1) as number) - ((y ?? -1) as number)) * m || a.name.localeCompare(b.name);
  });
}

export const TABLE_COLUMNS: { key: SortKey; label: string; pct?: boolean }[] = [
  { key: "name", label: "Scheme" }, { key: "category", label: "Category" }, { key: "views", label: "Views" }, { key: "members", label: "Unique members" },
  { key: "eligibility", label: "Eligibility checks" }, { key: "bookmarks", label: "Bookmarks" }, { key: "applyClicks", label: "Apply clicks" },
  { key: "redirects", label: "Redirects" }, { key: "submitted", label: "Confirmed applications" }, { key: "approved", label: "Approvals" },
  { key: "engagementRate", label: "Engagement rate", pct: true }, { key: "conversionRate", label: "Application conversion", pct: true },
];

const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n\r]|^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
export function schemeCsv(rows: SchemeRow[]) {
  const head = [...TABLE_COLUMNS.map((c) => c.label), "Rejections"];
  const body = rows.map((r) => [...TABLE_COLUMNS.map((c) => (c.pct ? (r[c.key] === null ? "" : `${r[c.key]}%`) : r[c.key])), r.rejected]);
  return "﻿" + [head, ...body].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
/** Excel 2003 XML spreadsheet (opens in Excel and LibreOffice). Numbers stay numbers. */
export function schemeXls(rows: SchemeRow[]) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cell = (v: unknown) => typeof v === "number" ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell><Data ss:Type="String">${esc(v === null || v === undefined ? "" : String(v))}</Data></Cell>`;
  const head = [...TABLE_COLUMNS.map((c) => c.label + (c.pct ? " (%)" : "")), "Rejections"];
  const body = rows.map((r) => [...TABLE_COLUMNS.map((c) => r[c.key]), r.rejected]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Scheme performance"><Table>`
    + [head, ...body].map((l) => `<Row>${l.map(cell).join("")}</Row>`).join("") + `</Table></Worksheet></Workbook>`;
}

/** One member's scheme activity for the admin member record. */
export async function memberSchemeActivity(memberId: string) {
  const [counts, apps, events] = await Promise.all([
    db.schemeEvent.groupBy({ by: ["type"], where: { memberId }, _count: true }),
    db.schemeApplication.findMany({ where: { memberId }, orderBy: { updatedAt: "desc" }, include: { logs: { orderBy: { at: "desc" }, take: 20 } } }),
    db.schemeEvent.findMany({ where: { memberId }, orderBy: { at: "desc" }, take: 300, select: { id: true, schemeId: true, type: true, source: true, device: true, meta: true, at: true } }),
  ]);
  const ids = [...new Set([...apps.map((a) => a.schemeId), ...events.map((e) => e.schemeId)])];
  const names = Object.fromEntries((await db.scheme.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  const c = Object.fromEntries(counts.map((x) => [x.type, x._count])) as Record<string, number>;
  const n = (t: string) => c[t] ?? 0;
  return {
    counts: {
      viewed: new Set(events.filter((e) => e.type === "view" || e.type === "detail").map((e) => e.schemeId)).size,
      views: n("view") + n("detail"), saved: n("bookmark"), eligibility: n("eligibility"), applyClicks: n("apply_click"), redirects: n("redirect"),
      memberConfirmed: apps.filter((a) => a.submittedAt && a.submittedSource === "member").length,
      confirmedOutcomes: apps.filter((a) => a.stage === "approved" || a.stage === "rejected").length,
    },
    applications: apps.map((a) => ({ id: a.id, schemeId: a.schemeId, scheme: names[a.schemeId] ?? `Scheme ${a.schemeId}`, stage: a.stage, submittedSource: a.submittedSource, outcomeSource: a.outcomeSource, reference: a.reference, updatedAt: a.updatedAt.toISOString(), logs: a.logs.map((l) => ({ from: l.from, to: l.to, by: l.by, reason: l.reason, at: l.at.toISOString() })) })),
    timeline: events.map((e) => ({ id: e.id, scheme: names[e.schemeId] ?? `Scheme ${e.schemeId}`, schemeId: e.schemeId, type: e.type, source: e.source, device: e.device, meta: e.meta, at: e.at.toISOString() })),
  };
}
