// Admin jurisdiction (state-wise and district-wise administrators). Pure module: no server imports, unit-tested in
// scripts/test-jurisdiction.ts. Server enforcement lives in auth.ts (requireAdmin) and jurisdiction-server.ts.
//
// Rules (fail closed):
//  - Only state_admin and district_admin are scoped. Every other role is national.
//  - A state administrator sees members whose state is one of adminStates.
//  - A district administrator sees members whose "State/District" pair is one of adminDistricts.
//  - A scoped administrator with no assignment sees nobody.
//  - A member with no state recorded is outside every scope (only national roles see them).
import { isScopedRole } from "./admin-roles";

export type Scope =
  | { national: true }
  | { national: false; kind: "state"; states: string[] }
  | { national: false; kind: "district"; districts: { state: string; district: string }[] };

const list = (raw: string | null | undefined): string[] => {
  try { const v = JSON.parse(raw || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()) : []; } catch { return []; }
};
export const pair = (state: string, district: string) => `${state}/${district}`;
export const splitPair = (p: string) => { const i = p.indexOf("/"); return i > 0 ? { state: p.slice(0, i), district: p.slice(i + 1) } : null; };

export function scopeOf(a: { adminRole: string; adminStates?: string | null; adminDistricts?: string | null }): Scope {
  if (!isScopedRole(a.adminRole)) return { national: true };
  if (a.adminRole === "state_admin") return { national: false, kind: "state", states: list(a.adminStates) };
  return { national: false, kind: "district", districts: list(a.adminDistricts).map(splitPair).filter((x): x is { state: string; district: string } => !!x && !!x.district) };
}

/** Prisma `where` fragment for Member rows inside the scope. Never matches anything for an empty scoped assignment. */
export function memberWhere(s: Scope): Record<string, unknown> {
  if (s.national) return {};
  if (s.kind === "state") return s.states.length ? { state: { in: s.states } } : { id: { in: [] } };
  return s.districts.length ? { OR: s.districts.map((d) => ({ state: d.state, district: d.district })) } : { id: { in: [] } };
}

export function inScope(s: Scope, m: { state: string; district: string }): boolean {
  if (s.national) return true;
  if (!m.state) return false;
  if (s.kind === "state") return s.states.includes(m.state);
  return s.districts.some((d) => d.state === m.state && d.district === m.district);
}

/** States the administrator may filter by (national: null = any). */
export const scopeStates = (s: Scope): string[] | null => (s.national ? null : s.kind === "state" ? s.states : [...new Set(s.districts.map((d) => d.state))]);

export function describeScope(s: Scope): string {
  if (s.national) return "All states";
  if (s.kind === "state") return s.states.length ? s.states.join(", ") : "No state assigned";
  return s.districts.length ? s.districts.map((d) => `${d.district} (${d.state})`).join(", ") : "No district assigned";
}

/**
 * Parse what a Super admin typed for a jurisdiction. State administrators: states separated by commas or semicolons.
 * District administrators: "State/District" pairs. Names must match the registration lists exactly (case-insensitive);
 * districts are checked against the list where one exists for that state.
 */
export function parseScopeInput(role: string, text: string, states: string[], districts: Record<string, string[]>): { states: string[]; districts: string[] } | { error: string } {
  const parts = text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
  const canon = (s: string) => states.find((x) => x.toLowerCase() === s.toLowerCase());
  if (role === "state_admin") {
    if (!parts.length) return { error: "Enter at least one state." };
    const out: string[] = [];
    for (const p of parts) { const c = canon(p); if (!c) return { error: `“${p}” is not a state in the registration list.` }; if (!out.includes(c)) out.push(c); }
    return { states: out, districts: [] };
  }
  if (role === "district_admin") {
    if (!parts.length) return { error: "Enter at least one district as State/District, for example Telangana/Hyderabad." };
    const out: string[] = [];
    for (const p of parts) {
      const sp = splitPair(p); const st = sp && canon(sp.state.trim());
      if (!sp || !st || !sp.district.trim()) return { error: `Write “${p}” as State/District, for example Telangana/Hyderabad.` };
      const known = districts[st]; let d = sp.district.trim();
      if (known) { const k = known.find((x) => x.toLowerCase() === d.toLowerCase()); if (!k) return { error: `“${d}” is not a district of ${st} in the registration list.` }; d = k; }
      const v = pair(st, d); if (!out.includes(v)) out.push(v);
    }
    return { states: [...new Set(out.map((x) => splitPair(x)!.state))], districts: out };
  }
  return { states: [], districts: [] };
}
