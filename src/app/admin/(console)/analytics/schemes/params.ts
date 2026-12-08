// Shared query-string handling for the scheme analytics page and its export.
import { parseFilters, parseRange } from "@/lib/scheme-analytics";

export type SP = Record<string, string | undefined>;
export const readParams = (sp: SP) => ({ range: parseRange(sp.r, sp.from, sp.to), filters: parseFilters(sp) });
/** Keep only the filter keys, so links and exports carry the current view. */
export function qs(sp: SP, patch: SP = {}) {
  const keep = ["r", "from", "to", "scheme", "category", "member", "chapter", "status", "q", "sort", "dir", "page"];
  const u = new URLSearchParams();
  for (const k of keep) { const v = k in patch ? patch[k] : sp[k]; if (v) u.set(k, v); }
  const s = u.toString();
  return s ? `?${s}` : "";
}
