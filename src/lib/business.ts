// Business builder domain (Figma 07 — G0–G6). Shared by pages, server actions and the Passport filter.
// No secrets here: registration numbers are encrypted in business-server.ts; only masked values leave the server.
import type { Vis } from "@/design/ui";

export type BizKind = "products" | "services" | "both";
export type RegVis = "public" | "members" | "private" | "never";
export type StoredReg = { ct: string; masked: string; vis: RegVis; at: string };
export type BizData = {
  kind?: BizKind; brand?: string;
  website?: string; websiteVis?: Vis; email?: string; emailVis?: Vis; phone?: string; phoneVis?: Vis; contact?: string; contactVis?: Vis;
  established?: string; teamSize?: string; logoDoc?: string; coverDoc?: string;
  categories?: string[]; suggested?: string; constitution?: string;
  shortDesc?: string; fullDesc?: string;
  regs?: Record<string, StoredReg>;
  catalogueGroups?: string[]; // product groups (Figma H4)
  albums?: Album[]; // Figma L1/L2
  documents?: BizDocument[]; // Figma I1
};
export type Photo = { doc: string; caption: string; vis: "public" | "members" | "private" };
export type Album = { id: string; name: string; video: string; vis: "public" | "members" | "private"; photos: Photo[] };
export type BizDocument = { id: string; title: string; doc?: string; url?: string; size?: number; at: string; vis: "public" | "members" | "private" };
export const DEFAULT_ALBUMS = ["Products", "Facilities", "Events", "Awards"];
export const MAX_PHOTOS_TOTAL = 60, MAX_DOCUMENTS = 20;
/** YouTube video link → canonical watch URL, or null. */
export function youtubeVideo(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  const m = s.match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#].*)?$/);
  return m ? `https://www.youtube.com/watch?v=${m[1]}` : null;
}
export const parseBiz = (s: string): BizData => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

export const KINDS: { value: BizKind; label: string }[] = [
  { value: "products", label: "Makes products" }, { value: "services", label: "Provides services" }, { value: "both", label: "Both" },
];
export const TEAM_SIZES = ["Just me", "1–5 people", "6–20 people", "21–50 people", "51–200 people", "200+ people"];
export const YEARS = Array.from({ length: new Date().getFullYear() - 1949 }, (_, i) => String(new Date().getFullYear() - i));

// Figma G4 — order and copy as designed.
export const CONSTITUTIONS = ["Proprietorship", "Partnership", "LLP", "One Person Company (OPC)", "Private limited company", "Public limited company", "Producer company", "Cooperative", "Self-help group (SHG)", "Society / Trust", "Other"];
const COMPANY = ["One Person Company (OPC)", "Private limited company", "Public limited company", "Producer company"];

// Figma G3 — hierarchical categories (group › category). BECCI can extend this list; members can suggest.
export const TAXONOMY: { group: string; items: string[] }[] = [
  { group: "Food processing", items: ["Pickles & condiments", "Spices & masalas", "Ready-to-eat foods", "Bakery & confectionery", "Dairy products", "Millets & grains", "Beverages", "Sweets & snacks"] },
  { group: "Retail", items: ["Grocery & staples", "Clothing & textiles", "Electronics", "Pharmacy", "Hardware & building materials", "Stationery & books"] },
  { group: "Manufacturing", items: ["Engineering & fabrication", "Plastics & packaging", "Furniture & woodwork", "Chemicals", "Auto components", "Electrical equipment"] },
  { group: "Textiles & handloom", items: ["Handloom weaving", "Garment making", "Embroidery & tailoring", "Dyeing & printing"] },
  { group: "Handicrafts", items: ["Pottery", "Bamboo & cane", "Metal craft", "Jewellery", "Leather goods", "Toys & dolls"] },
  { group: "Professional services", items: ["Accounting & tax", "Legal services", "Consulting", "Architecture & design", "IT & software", "Marketing & advertising"] },
  { group: "Personal services", items: ["Beauty & wellness", "Tailoring", "Repair & maintenance", "Laundry", "Photography", "Event services"] },
  { group: "Construction & real estate", items: ["Civil contracting", "Interior works", "Electrical contracting", "Plumbing", "Real estate services"] },
  { group: "Agriculture", items: ["Farming", "Dairy & poultry", "Fisheries", "Nursery & horticulture", "Farm equipment", "Organic produce"] },
  { group: "Transport & logistics", items: ["Goods transport", "Passenger transport", "Courier & delivery", "Warehousing"] },
  { group: "Education & training", items: ["Tuition & coaching", "Skill training", "Schools", "Online courses"] },
  { group: "Healthcare", items: ["Clinic", "Diagnostics", "Ayurveda & traditional medicine", "Medical supplies"] },
  { group: "Hospitality & tourism", items: ["Restaurant & catering", "Hotel & lodging", "Travel agency"] },
];
export const CATEGORY_IDS = TAXONOMY.flatMap((g) => g.items.map((i) => `${g.group} › ${i}`));
export const categoryItem = (id: string) => id.split(" › ")[1] ?? id;
export const categoryGroup = (id: string) => id.split(" › ")[0] ?? "";
export const MAX_CATEGORIES = 3;

// Figma G5 — registrations and identifiers. Format checks only; adding a number does not verify it.
export type RegDef = { key: string; label: string; re: RegExp; example: string; mask: (v: string) => string; fixedVis?: RegVis };
const dots = (n: number) => "•".repeat(Math.max(3, n));
const keep = (head: number, tail: number) => (v: string) => `${v.slice(0, head)}${dots(v.length - head - tail)}${v.slice(-tail)}`;
export const REGISTRATIONS: RegDef[] = [
  { key: "udyam", label: "Udyam", re: /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/, example: "UDYAM-TS-02-0012345", mask: (v) => `${v.slice(0, 12)}${dots(5)}${v.slice(-2)}` },
  { key: "fssai", label: "FSSAI licence", re: /^\d{14}$/, example: "14 digits", mask: keep(4, 3) },
  { key: "gstin", label: "GSTIN", re: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, example: "36ABCDE1234F1Z5", mask: keep(2, 3) },
  { key: "pan", label: "PAN (business)", re: /^[A-Z]{5}\d{4}[A-Z]$/, example: "ABCDE1234F", mask: (v) => `${dots(5)}${v.slice(-5)}`, fixedVis: "never" },
  { key: "trademark", label: "Trademark", re: /^\d{5,8}$/, example: "Application number", mask: keep(0, 3) },
  { key: "cin", label: "CIN", re: /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/, example: "U15400TG2019PTC123456", mask: keep(1, 6) },
  { key: "llpin", label: "LLPIN", re: /^[A-Z]{3}-\d{4}$/, example: "AAB-1234", mask: keep(0, 4) },
  { key: "iec", label: "IEC", re: /^[A-Z0-9]{10}$/, example: "10 characters", mask: keep(0, 3) },
  { key: "epfo", label: "EPFO", re: /^[A-Z]{5}\d{7,17}$/, example: "TSHYD0012345000", mask: keep(5, 3) },
  { key: "esic", label: "ESIC", re: /^\d{17}$/, example: "17 digits", mask: keep(0, 4) },
  { key: "dpiit", label: "DPIIT recognition", re: /^DIPP\d{3,7}$/, example: "DIPP12345", mask: keep(4, 2) },
  { key: "gem", label: "GeM seller ID", re: /^[A-Z0-9-]{6,30}$/, example: "Seller ID", mask: keep(0, 4) },
  { key: "licence", label: "Professional licence", re: /^[A-Z0-9/ -]{4,30}$/, example: "Licence number", mask: keep(0, 3) },
];
export const regDef = (k: string) => REGISTRATIONS.find((r) => r.key === k);
export const normaliseReg = (v: string) => v.toUpperCase().replace(/\s+/g, " ").trim();

/** Rows shown first for this constitution + categories; the rest sit behind "Show other registrations". */
export function registrationsFor(constitution: string | undefined, categories: string[] | undefined) {
  const main = ["udyam", "gstin", "pan", "trademark"];
  if ((categories ?? []).some((c) => ["Food processing", "Hospitality & tourism"].includes(categoryGroup(c)))) main.splice(1, 0, "fssai");
  if (constitution && COMPANY.includes(constitution)) main.push("cin");
  if (constitution === "LLP") main.push("llpin");
  return { main: main.map((k) => regDef(k)!), other: REGISTRATIONS.filter((r) => !main.includes(r.key)) };
}
export function registrationsLead(constitution?: string, categories?: string[]) {
  if (!constitution) return "Add only what applies — none are required. Choose how the business is set up to see the most relevant ones.";
  const g = categories?.[0] ? ` in ${categoryGroup(categories[0]).toLowerCase()}` : "";
  return `Shown for a ${constitution.replace(/ \(.*\)$/, "").toLowerCase()}${g}. Add only what applies — none are required.`;
}

// Builder sections in Figma order. "Identity" first: G1 → G2 → G3 → G4 → G5 → G6.
export const SECTIONS = [
  { key: "identity", label: "Identity" }, { key: "category", label: "Category" }, { key: "constitution", label: "Constitution" },
  { key: "registrations", label: "Registrations" }, { key: "description", label: "Description" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];
export const nextSection = (k: SectionKey): SectionKey | null => { const i = SECTIONS.findIndex((s) => s.key === k); return SECTIONS[i + 1]?.key ?? null; };

/** Completion weights (no Figma spec; recorded in DECISIONS.md). */
export function bizCompletion(name: string, d: BizData) {
  const parts = {
    identity: !!name && !!d.logoDoc && !!(d.website || d.email || d.phone),
    category: (d.categories?.length ?? 0) > 0,
    constitution: !!d.constitution,
    registrations: Object.keys(d.regs ?? {}).length > 0,
    description: !!d.shortDesc && !!d.fullDesc,
  };
  const pct = (name ? 10 : 0) + (d.logoDoc ? 10 : 0) + ((d.website || d.email || d.phone) ? 10 : 0) +
    (parts.category ? 20 : 0) + (parts.constitution ? 15 : 0) + (parts.description ? 25 : 0) + (parts.registrations ? 10 : 0);
  return { pct, parts, core: !!name && parts.category && parts.constitution && parts.description };
}

export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "B";
export function safeWebsite(v: string) {
  const s = v.trim();
  if (!s) return "";
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" ? (u.hostname.includes(".") ? u.toString().replace(/\/$/, "") : null) : null; } catch { return null; }
}
