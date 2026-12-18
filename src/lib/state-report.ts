import "server-only";
// State comparison dashboard data (admin). Aggregate counts only, computed per request from live records: no
// estimates, no sample data. Never breaks down by community, caste, disability or any other sensitive field.
// Always limited to the viewing administrator's jurisdiction.
import { db } from "./db";
import { memberWhere, scopeStates, type Scope } from "./jurisdiction";
import { ROLES, roleTitle } from "./bdp";

export type Filters = { from: string; to: string; state: string; district: string; category: string; role: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PENDING = ["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED", "CLARIFICATION", "DOCS_REQUIRED"];

export function readFilters(sp: Record<string, string | undefined>): Filters {
  // Dates are Indian calendar days (the server may run in UTC).
  const ist = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = ist(Date.now()), yearAgo = ist(Date.now() - 365 * 864e5);
  let from = DAY.test(sp.from ?? "") ? sp.from! : yearAgo, to = DAY.test(sp.to ?? "") ? sp.to! : today;
  if (from > to) [from, to] = [to, from];
  return { from, to, state: (sp.state ?? "").slice(0, 60), district: sp.state ? (sp.district ?? "").slice(0, 60) : "", category: /^\d+$/.test(sp.category ?? "") ? sp.category! : "", role: ROLES.some((r) => r.key === sp.role) ? sp.role! : "" };
}

export type Row = { key: string; registrations: number; submitted: number; active: number; pending: number; rejected: number; women: number; msme: number; businesses: number; communityVerified: number };
const empty = (key: string): Row => ({ key, registrations: 0, submitted: 0, active: 0, pending: 0, rejected: 0, women: 0, msme: 0, businesses: 0, communityVerified: 0 });
export const METRICS: { key: Exclude<keyof Row, "key">; label: string; help: string }[] = [
  { key: "registrations", label: "Registrations", help: "Mobile-confirmed registrations in the period" },
  { key: "submitted", label: "Applications submitted", help: "Registrations that submitted a membership application" },
  { key: "active", label: "Active members", help: "Membership currently active" },
  { key: "pending", label: "Pending review", help: "Submitted, under verification, recommended or waiting for the member" },
  { key: "rejected", label: "Rejected", help: "Applications rejected" },
  { key: "women", label: "Women", help: "Registrations with gender Female (self-declared)" },
  { key: "msme", label: "MSME declared", help: "Self-declared Udyam registration (not verified)" },
  { key: "businesses", label: "Business profiles", help: "Business profiles (not archived) of these members" },
  { key: "communityVerified", label: "Community certificate verified", help: "Certificates an officer verified (count only; no community shown)" },
];

export type Report = {
  filters: Filters; states: string[]; districts: string[]; categories: { id: number; name: string }[];
  byState: Row[]; byDistrict: Row[] | null; total: Row; months: string[]; trend: { name: string; values: number[] }[];
  status: { label: string; value: number }[]; roles: { label: string; value: number }[];
};

const monthKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
const monthLabel = (k: string) => new Date(`${k}-01T00:00:00+05:30`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" });

export async function stateReport(scope: Scope, f: Filters): Promise<Report> {
  const allowed = scopeStates(scope);
  const from = new Date(`${f.from}T00:00:00+05:30`), to = new Date(`${f.to}T23:59:59.999+05:30`);
  const base = { role: "member", status: { notIn: ["OTP_PENDING", "DRAFT"] }, ...memberWhere(scope) };
  // Filter options come from the whole jurisdiction, not the filtered set, so choices never disappear.
  const [locs, categories] = await Promise.all([
    db.member.findMany({ where: base, select: { state: true, district: true }, distinct: ["state", "district"] }),
    db.category.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const states = [...new Set(locs.map((l) => l.state || "Not recorded"))].filter((s) => !allowed || allowed.includes(s)).sort();
  const state = states.includes(f.state) ? f.state : "";
  const districts = state ? [...new Set(locs.filter((l) => l.state === state).map((l) => l.district || "Not recorded"))].sort() : [];
  const district = districts.includes(f.district) ? f.district : "";
  const filters = { ...f, state, district };

  const members = await db.member.findMany({
    where: {
      ...base, createdAt: { gte: from, lte: to },
      ...(state ? { state: state === "Not recorded" ? "" : state } : {}),
      ...(district ? { district: district === "Not recorded" ? "" : district } : {}),
      ...(f.category ? { categoryId: Number(f.category) } : {}),
    },
    select: { id: true, state: true, district: true, status: true, createdAt: true, submittedAt: true, data: true },
  });
  const rows = members.map((m) => {
    let d: { reg?: { gender?: string; msme?: { status?: string } }; bdp?: { primaryRole?: string } } = {};
    try { d = JSON.parse(m.data || "{}"); } catch { /* keep empty */ }
    return { ...m, gender: d.reg?.gender ?? "", msme: d.reg?.msme?.status === "Yes", role: d.bdp?.primaryRole ?? "" };
  }).filter((m) => !f.role || m.role === f.role);
  const ids = rows.map((r) => r.id);
  const [biz, cv] = await Promise.all([
    ids.length ? db.business.groupBy({ by: ["memberId"], where: { memberId: { in: ids }, archivedAt: null }, _count: true }) : [],
    ids.length ? db.communityVerification.findMany({ where: { memberId: { in: ids }, status: "verified" }, select: { memberId: true }, distinct: ["memberId"] }) : [],
  ]);
  const bizOf = new Map(biz.map((b) => [b.memberId, b._count])), cvSet = new Set(cv.map((c) => c.memberId));

  const add = (r: Row, m: (typeof rows)[number]) => {
    r.registrations++; if (m.submittedAt) r.submitted++; if (m.status === "ACTIVE") r.active++; if (PENDING.includes(m.status)) r.pending++;
    if (m.status === "REJECTED") r.rejected++; if (m.gender === "Female") r.women++; if (m.msme) r.msme++;
    r.businesses += bizOf.get(m.id) ?? 0; if (cvSet.has(m.id)) r.communityVerified++;
  };
  const group = (key: (m: (typeof rows)[number]) => string) => {
    const g = new Map<string, Row>();
    for (const m of rows) { const k = key(m); if (!g.has(k)) g.set(k, empty(k)); add(g.get(k)!, m); }
    return [...g.values()].sort((a, b) => b.registrations - a.registrations || a.key.localeCompare(b.key));
  };
  const total = empty("Total"); rows.forEach((m) => add(total, m));
  const byState = group((m) => m.state || "Not recorded");
  const byDistrict = state ? group((m) => m.district || "Not recorded") : null;

  // Monthly registrations: top three groups (states, or districts when a state is chosen) and the rest as "Other".
  const months: string[] = [];
  for (let [y, mo] = f.from.slice(0, 7).split("-").map(Number); `${y}-${String(mo).padStart(2, "0")}` <= f.to.slice(0, 7); mo === 12 ? (y++, mo = 1) : mo++) months.push(`${y}-${String(mo).padStart(2, "0")}`);
  const keyOf = (m: (typeof rows)[number]) => (state ? m.district || "Not recorded" : m.state || "Not recorded");
  const ranked = (byDistrict ?? byState).map((r) => r.key);
  const top = ranked.length > 4 ? ranked.slice(0, 3) : ranked;
  const trend = [...top, ...(ranked.length > 4 ? ["Other"] : [])].map((name) => ({ name, values: months.map((mk) => rows.filter((m) => monthKey(m.createdAt) === mk && (name === "Other" ? !top.includes(keyOf(m)) : keyOf(m) === name)).length) }));

  const STATUS_LABEL: [string, (s: string) => boolean][] = [["Active", (s) => s === "ACTIVE"], ["Pending review", (s) => PENDING.includes(s)], ["Approved, not active", (s) => s === "APPROVED"], ["Rejected", (s) => s === "REJECTED"], ["Expired", (s) => s === "EXPIRED"], ["Suspended or cancelled", (s) => s === "HOLD" || s === "CANCELLED"], ["Not applied", (s) => ["REGISTERED", "TEMPORARY", "PROFILE"].includes(s) || !["ACTIVE", "APPROVED", "REJECTED", "EXPIRED", "HOLD", "CANCELLED", ...PENDING].includes(s)]];
  const status = STATUS_LABEL.map(([label, ok]) => ({ label, value: rows.filter((m) => ok(m.status)).length })).filter((x) => x.value > 0);
  const roles = [...ROLES.map((r) => ({ label: roleTitle(r.key), value: rows.filter((m) => m.role === r.key).length })), { label: "Not chosen yet", value: rows.filter((m) => !ROLES.some((r) => r.key === m.role)).length }].filter((x) => x.value > 0).sort((a, b) => b.value - a.value);

  return { filters, states, districts, categories, byState, byDistrict, total, months: months.map(monthLabel), trend, status, roles };
}

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
export function reportCsv(r: Report, kind: "states" | "districts" | "monthly"): string {
  const f = r.filters;
  const head = [`BECCI state comparison report`, `Period ${f.from} to ${f.to}`, `State ${f.state || "all in jurisdiction"}`, `District ${f.district || "all"}`, `Category ${f.category ? r.categories.find((c) => String(c.id) === f.category)?.name ?? f.category : "all"}`, `Role ${f.role ? roleTitle(f.role) : "all"}`, `Generated ${new Date().toISOString()}`].map((x) => csvCell(x)).join("\n");
  if (kind === "monthly") return [head, "", ["Month", ...r.trend.map((s) => s.name)].map(csvCell).join(","), ...r.months.map((m, i) => [m, ...r.trend.map((s) => s.values[i])].map(csvCell).join(","))].join("\n");
  const rows = kind === "districts" ? r.byDistrict ?? [] : r.byState;
  return [head, "", [kind === "districts" ? "District" : "State", ...METRICS.map((m) => m.label), "Share of registrations %"].map(csvCell).join(","),
    ...[...rows, r.total].map((x) => [x.key, ...METRICS.map((m) => x[m.key]), r.total.registrations ? ((x.registrations / r.total.registrations) * 100).toFixed(1) : "0.0"].map(csvCell).join(","))].join("\n");
}
