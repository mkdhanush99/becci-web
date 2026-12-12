// Engine JSON → EngineRecord columns. Pure (no database), shared by the sync and tests.
// Missing values stay empty: "Not published", "Not stated" and null all become "" and are shown as "Not published".
import { createHash } from "node:crypto";

export type Json = Record<string, unknown>;
export type RecordKind = "tender" | "opportunity" | "scheme";

const PLACEHOLDER = /^(not (published|stated|available|applicable|specified)|n\/?a|nil|none|null|unknown|-+)$/i;
export const val = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  const s = String(v).trim();
  return PLACEHOLDER.test(s) ? "" : s;
};
const day = (v: unknown) => { const s = val(v); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ""; };
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const safeUrl = (v: unknown) => { const s = val(v); return /^https?:\/\//i.test(s) ? s : ""; };

// Fields that change on every crawl without changing the record itself; left out of the checksum.
const VOLATILE = new Set(["verified_at", "last_crawled_at", "last_verified_at", "days_remaining", "updated_at", "missing_from_last_sync", "similar_schemes"]);
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as Json).filter((k) => !VOLATILE.has(k)).sort().map((k) => [k, stable((v as Json)[k])]));
  return v;
}
export const checksum = (j: Json) => createHash("sha256").update(JSON.stringify(stable(j))).digest("hex");

/** GeM titles are a list of category codes ("GeM Bid GEM/2026/R/1: 1043,1044"); show the bid number and buyer instead. */
export { displayTitle } from "./title";

export type Mapped = {
  kind: RecordKind; slug: string; title: string; summary: string; category: string; procurement: string;
  state: string; district: string; scope: string; industry: string; authority: string; department: string; source: string;
  refNo: string; publishedOn: string; deadline: string; status: string; originalUrl: string; applyUrl: string;
  communities: string; categories: string; search: string; engineVerifiedAt: string; engineUpdatedAt: string;
};

const searchOf = (...parts: string[]) => parts.filter(Boolean).join(" ").toLowerCase().replace(/\s+/g, " ").slice(0, 4000);

/** Tender or other opportunity from /api/v1/tenders or /api/v1/opportunities. */
export function mapOpportunity(o: Json): Mapped {
  const td = obj(o.tender_detail);
  const kind: RecordKind = val(o.category) === "tender" ? "tender" : "opportunity";
  const authority = val(td.issuing_authority) || val(o.issuing_organisation);
  const department = val(td.department);
  const state = val(o.state) === "National" ? "" : val(o.state);
  const title = val(o.title);
  return {
    kind, slug: val(o.slug), title, summary: val(o.description).slice(0, 600),
    category: val(o.category), procurement: val(td.tender_category) || (kind === "tender" ? val(o.subcategory) : ""),
    state, district: val(o.city), scope: val(o.location_type) || (state ? "state" : "national"),
    industry: val(td.sector) || val(o.industry), authority, department, source: val(o.publisher),
    refNo: val(td.reference_number) || val(o.reference_number), publishedOn: day(o.published_date),
    deadline: day(o.deadline), status: val(td.tender_status) === "cancelled" ? "cancelled" : val(o.expiry_status) || val(td.tender_status),
    originalUrl: safeUrl(o.original_url), applyUrl: safeUrl(o.application_url),
    communities: "", categories: "",
    search: searchOf(title, val(o.description), authority, department, val(o.publisher), val(o.reference_number), val(o.industry), val(td.product_category), state),
    engineVerifiedAt: val(o.verified_at), engineUpdatedAt: val(o.verified_at),
  };
}

/** Scheme from /api/v1/schemes-directory/schemes/{slug} (or the list item when detail is unavailable). */
export function mapScheme(s: Json): Mapped {
  const geos = arr(s.geographies).map(obj);
  const states = [...new Set(geos.map((g) => val(g.state_name)).filter((n) => n && !/all india|central/i.test(n)))];
  const districts = [...new Set(geos.map((g) => val(g.district_name)).filter(Boolean))];
  const cats = arr(s.categories).map((c) => val(obj(c).name)).filter(Boolean);
  const comm = arr(s.community_eligibility).map(val).filter(Boolean);
  const title = val(s.name);
  return {
    kind: "scheme", slug: val(s.slug), title, summary: val(s.short_description).slice(0, 600),
    category: val(s.scheme_type), procurement: "",
    state: states.join(", "), district: districts.join(", "), scope: val(s.geo_level) || (states.length ? "state" : "national"),
    industry: arr(s.business_type_eligibility).map(val).filter(Boolean).join(", "),
    authority: val(s.issuing_ministry), department: val(s.issuing_department) || val(s.implementing_agency),
    source: val(s.application_portal) || val(s.implementing_agency), refNo: "",
    publishedOn: day(s.launch_date) || day(s.source_published_at), deadline: day(s.application_deadline),
    status: s.is_expired === true ? "expired" : val(s.application_status),
    originalUrl: safeUrl(s.official_website_url) || safeUrl(arr(s.source_urls)[0]), applyUrl: safeUrl(s.official_application_url),
    communities: comm.join(", "), categories: cats.join(" | "),
    search: searchOf(title, val(s.short_description), val(s.issuing_ministry), val(s.issuing_department), cats.join(" "), states.join(" "), arr(s.alternative_names).map(val).join(" "), val(s.financial_benefits)),
    engineVerifiedAt: val(s.last_verified_at), engineUpdatedAt: val(s.updated_at),
  };
}

export type AssetRef = { id: string; assetType: string; title: string; mime: string; size: number; sha256: string; url: string; originalUrl: string; attribution: string; placeholder: boolean };
export function schemeAssets(s: Json): AssetRef[] {
  const list = [...arr(s.assets), s.logo].map(obj).filter((a) => val(a.id) && val(a.url).startsWith("/api/v1/schemes-directory/assets/"));
  const seen = new Set<string>();
  return list.filter((a) => !seen.has(val(a.id)) && seen.add(val(a.id))).map((a) => ({
    id: val(a.id), assetType: val(a.asset_type), title: val(a.title), mime: val(a.mime_type), size: Number(a.file_size) || 0,
    sha256: val(a.sha256_checksum), url: val(a.url), originalUrl: safeUrl(a.original_source_url), attribution: val(a.source_attribution), placeholder: a.is_placeholder === true,
  }));
}
