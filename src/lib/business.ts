// Business builder domain (Figma 07 — G0–G6). Shared by pages, server actions and the Passport filter.
// No secrets here: registration numbers are encrypted in business-server.ts; only masked values leave the server.
import type { Vis } from "@/design/ui";

export type BizKind = "products" | "trading" | "services" | "both";
export type RegVis = "public" | "members" | "private" | "never";
/** `fetched`: the number was looked up with its issuing register through IDSPay when the business was added. A lookup is
 *  not a BECCI verification — the Passport badge still comes only from an officer-approved request (`verified`). */
export type StoredReg = { ct: string; masked: string; vis: RegVis; at: string; verified?: { at: string; ref: string }; fetched?: { source: "udyam" | "gst" | "cin"; at: string; ref: string } };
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
  hours?: BizHours; // Figma J1
  locations?: BizLocation[]; // Figma K1 — business premises only; a home address is reduced to district/state
  serviceArea?: BizServiceArea; // Figma K2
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
  { value: "products", label: "Makes products" }, { value: "trading", label: "Sells products (trading)" }, { value: "services", label: "Provides services" }, { value: "both", label: "Both" },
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
  return {
    pct, parts, core: !!name && parts.category && parts.constitution,
    // T2 "Operating hours" / "Locations" sections (J1, K1/K2). Not part of the builder percentage above.
    hours: hasHours(d.hours), locations: (d.locations?.length ?? 0) > 0 || !!d.serviceArea,
  };
}

export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "B";
export function safeWebsite(v: string) {
  const s = v.trim();
  if (!s) return "";
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" ? (u.hostname.includes(".") ? u.toString().replace(/\/$/, "") : null) : null; } catch { return null; }
}

// ---------------------------------------------------------------------------------------------------------------
// Figma 08 · J1 Operating hours, K1/K2 Locations and service area. Pure helpers shared by the pages, the server
// actions (validation) and the Passport filter (display lines). Untrusted input is cleaned by clean*() only.
// ---------------------------------------------------------------------------------------------------------------
export type PlaceVis = "public" | "members" | "private";
export const PLACE_VIS: PlaceVis[] = ["public", "members", "private"];
const placeVis = (v: unknown, d: PlaceVis = "public"): PlaceVis => (PLACE_VIS.includes(v as PlaceVis) ? (v as PlaceVis) : d);
const tidy = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export const DAYS = [
  { key: "mon", short: "Mon", label: "Monday" }, { key: "tue", short: "Tue", label: "Tuesday" }, { key: "wed", short: "Wed", label: "Wednesday" },
  { key: "thu", short: "Thu", label: "Thursday" }, { key: "fri", short: "Fri", label: "Friday" }, { key: "sat", short: "Sat", label: "Saturday" },
  { key: "sun", short: "Sun", label: "Sunday" },
] as const;
export type DayKey = (typeof DAYS)[number]["key"];
export type Slot = { from: string; to: string }; // 24-hour "HH:MM"
export type DayHours = { open: boolean; slots: Slot[] }; // up to 2 sessions (a break in between)
export type HoursMode = "set" | "always" | "appointment";
export type Closure = { date: string; label: string }; // "YYYY-MM-DD", e.g. a festival holiday
export type BizHours = { mode: HoursMode; days: Record<DayKey, DayHours>; note?: string; closures?: Closure[]; vis: PlaceVis };
export const HOURS_MODES: { value: HoursMode; label: string; sub: string }[] = [
  { value: "set", label: "Open on set days and times", sub: "Choose the days and opening times below" },
  { value: "always", label: "Open 24 hours, every day", sub: "For example a pharmacy or emergency service" },
  { value: "appointment", label: "By appointment only", sub: "Customers send an enquiry first" },
];
export const MAX_SLOTS = 2, MAX_CLOSURES = 10;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function defaultHours(): BizHours {
  return { mode: "set", vis: "public", note: "", closures: [], days: Object.fromEntries(DAYS.map((d) => [d.key, { open: d.key !== "sun", slots: [{ from: "09:00", to: "18:00" }] }])) as Record<DayKey, DayHours> };
}
export const hasHours = (h?: BizHours) => !!h && (h.mode !== "set" || DAYS.some((d) => h.days?.[d.key]?.open));

/** "13:30" → "1:30 pm". */
export function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
const daySig = (d?: DayHours) => (d?.open ? d.slots.map((s) => `${s.from}-${s.to}`).join(",") : "closed");
const dayText = (d?: DayHours) => (d?.open ? d.slots.map((s) => `${fmtTime(s.from)} – ${fmtTime(s.to)}`).join(", ") : "Closed");

/** Weekly hours as display lines; consecutive days with the same times are grouped ("Mon – Sat · 9:00 am – 6:00 pm"). */
export function hoursLines(h?: BizHours): string[] {
  if (!hasHours(h)) return [];
  const out: string[] = [];
  if (h!.mode === "always") out.push("Open 24 hours, every day");
  else if (h!.mode === "appointment") out.push("By appointment only");
  else {
    for (let i = 0; i < DAYS.length;) {
      let j = i;
      const sig = daySig(h!.days[DAYS[i].key]);
      while (j + 1 < DAYS.length && daySig(h!.days[DAYS[j + 1].key]) === sig) j++;
      out.push(`${i === j ? DAYS[i].short : `${DAYS[i].short} – ${DAYS[j].short}`} · ${dayText(h!.days[DAYS[i].key])}`);
      i = j + 1;
    }
  }
  if (h!.note) out.push(h!.note);
  return out;
}
const istDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d); // YYYY-MM-DD
/** Upcoming closures only (today onwards, India time), soonest first. */
export function closureLines(cs: Closure[] | undefined, now = new Date(), max = 3) {
  const today = istDay(now);
  return (cs ?? []).filter((c) => c.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, max)
    .map((c) => `Closed ${new Date(`${c.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}${c.label ? ` (${c.label})` : ""}`);
}

/** Server-side validation of the J1 form (posted as JSON). Errors are keyed by day key, "days" or "closures". */
export function cleanHours(input: unknown): { hours: BizHours; errors: Record<string, string> } {
  const x = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const mode: HoursMode = HOURS_MODES.some((m) => m.value === x.mode) ? (x.mode as HoursMode) : "set";
  const raw = (x.days && typeof x.days === "object" ? x.days : {}) as Record<string, { open?: unknown; slots?: unknown }>;
  const days = {} as Record<DayKey, DayHours>;
  for (const d of DAYS) {
    const r = raw[d.key] ?? {};
    const open = r.open === true;
    const slots = (Array.isArray(r.slots) ? r.slots : []).slice(0, MAX_SLOTS).map((s) => ({ from: String(s?.from ?? ""), to: String(s?.to ?? "") }));
    if (open && mode === "set") {
      if (!slots.length || slots.some((s) => !TIME.test(s.from) || !TIME.test(s.to))) errors[d.key] = `Enter opening and closing times for ${d.label}, or mark it closed.`;
      else if (slots.some((s) => s.from >= s.to)) errors[d.key] = `On ${d.label}, the closing time must be after the opening time.`;
      else if (slots.length === 2 && slots[1].from < slots[0].to) errors[d.key] = `On ${d.label}, the second session must start after the first one ends.`;
    }
    days[d.key] = { open, slots: slots.filter((s) => TIME.test(s.from) && TIME.test(s.to)) };
  }
  if (mode === "set" && !DAYS.some((d) => days[d.key].open)) errors.days = "Mark at least one day as open, or choose “By appointment only”.";
  const closures: Closure[] = [];
  for (const c of (Array.isArray(x.closures) ? x.closures : []).slice(0, MAX_CLOSURES)) {
    const date = String(c?.date ?? ""), label = tidy(c?.label, 60);
    if (!date && !label) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) { errors.closures = "Enter a valid date for each closure."; continue; }
    if (!closures.some((k) => k.date === date)) closures.push({ date, label });
  }
  closures.sort((a, b) => a.date.localeCompare(b.date));
  return { hours: { mode, days, note: tidy(x.note, 120), closures, vis: placeVis(x.vis) }, errors };
}

// K1 — locations. Business premises only. A home address is never shown: "home" keeps only district and state.
export type LocationKind = "shop" | "office" | "unit" | "warehouse" | "stall" | "home" | "other";
export type LocationShow = "full" | "area" | "city";
export type BizLocation = { id: string; name: string; kind: LocationKind; line1: string; area: string; city: string; district: string; state: string; pin: string; show: LocationShow; vis: PlaceVis };
export const LOCATION_KINDS: { value: LocationKind; label: string }[] = [
  { value: "shop", label: "Shop or showroom" }, { value: "office", label: "Office" }, { value: "unit", label: "Factory or workshop" },
  { value: "warehouse", label: "Warehouse or godown" }, { value: "stall", label: "Market stall or kiosk" },
  { value: "home", label: "I work from home" }, { value: "other", label: "Other premises" },
];
export const LOCATION_SHOW: { value: LocationShow; label: string; sub: string }[] = [
  { value: "full", label: "Full address", sub: "Building, street, area, city and PIN code" },
  { value: "area", label: "Area and city", sub: "Customers know roughly where you are" },
  { value: "city", label: "City only", sub: "The least detail" },
];
export const MAX_LOCATIONS = 10;
export const kindLabel = (k: string) => LOCATION_KINDS.find((x) => x.value === k)?.label ?? "Premises";

/** One display line for a location. Home-based: never any address line, only "district, state". */
export function locationLine(l: BizLocation): string {
  if (l.kind === "home") return `Home-based business · ${[l.district, l.state].filter(Boolean).join(", ") || "Address not shown"}`;
  const head = l.name || kindLabel(l.kind);
  const where = l.show === "full" ? [l.line1, l.area, [l.city, l.pin].filter(Boolean).join(" ")] : l.show === "area" ? [l.area, l.city] : [l.city, l.state];
  return `${head} · ${where.filter(Boolean).join(", ")}`;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export type HomeAddress = { street?: string; area?: string; city?: string; pin?: string };
/** True when a "business" address is the member's registered home address (same street line, or same PIN and area). */
export function matchesHome(l: Pick<BizLocation, "line1" | "area" | "pin">, home: HomeAddress) {
  const st = norm(String(home.street ?? "")), ar = norm(String(home.area ?? ""));
  if (st && norm(l.line1) === st) return true;
  return !!home.pin && l.pin === String(home.pin) && !!ar && norm(l.area) === ar;
}

/** Server-side validation of one K1 location. A match with the home address is forced to "home" (address dropped). */
export function cleanLocation(input: unknown, home: HomeAddress, states: readonly string[]): { location: BizLocation; errors: Record<string, string>; becameHome: boolean } {
  const x = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  let kind = LOCATION_KINDS.some((k) => k.value === x.kind) ? (x.kind as LocationKind) : ("" as LocationKind);
  const l: BizLocation = {
    id: /^[a-z0-9]{6,24}$/.test(String(x.id ?? "")) ? String(x.id) : "", name: tidy(x.name, 60), kind,
    line1: tidy(x.line1, 120), area: tidy(x.area, 80), city: tidy(x.city, 60), district: tidy(x.district, 60), state: tidy(x.state, 60),
    pin: tidy(x.pin, 6), show: LOCATION_SHOW.some((s) => s.value === x.show) ? (x.show as LocationShow) : "area", vis: placeVis(x.vis),
  };
  if (!kind) errors.kind = "Choose what kind of place this is.";
  if (!states.includes(l.state)) errors.state = "Choose the state.";
  if (!l.district) errors.district = "Enter the district.";
  let becameHome = false;
  if (kind && kind !== "home") {
    if (l.line1.length < 3) errors.line1 = "Enter the building and street.";
    if (!l.city) errors.city = "Enter the city or town.";
    if (l.pin && !/^[1-9]\d{5}$/.test(l.pin)) errors.pin = "Enter a 6-digit PIN code.";
    if (matchesHome(l, home)) { kind = "home"; becameHome = true; }
  }
  if (kind === "home") Object.assign(l, { kind, name: "", line1: "", area: "", city: "", pin: "", show: "city" as LocationShow });
  return { location: l, errors, becameHome };
}

// K2 — service area.
export type ServiceScope = "premises" | "local" | "state" | "india" | "online";
export type BizServiceArea = { scope: ServiceScope; places: string[]; delivery: boolean; vis: PlaceVis };
export const SERVICE_SCOPES: { value: ServiceScope; label: string; sub: string }[] = [
  { value: "premises", label: "Customers come to us", sub: "At your shop, office or unit" },
  { value: "local", label: "Nearby areas", sub: "Name the towns, localities or districts you cover" },
  { value: "state", label: "Whole state", sub: "Choose the states you serve" },
  { value: "india", label: "All of India", sub: "You deliver or work anywhere in India" },
  { value: "online", label: "Online only", sub: "You work remotely or sell online" },
];
export const MAX_PLACES = 10;
export function serviceAreaText(sa?: BizServiceArea | null): string | null {
  if (!sa) return null;
  const p = sa.places.join(", ");
  const base = sa.scope === "premises" ? "At our premises" : sa.scope === "local" ? p || "Nearby areas" : sa.scope === "state" ? (p ? `Across ${p}` : "Statewide") : sa.scope === "india" ? "Pan-India" : "Online";
  return sa.delivery && sa.scope !== "online" ? `${base} · Delivers or travels to customers` : base;
}
export function cleanServiceArea(input: unknown, states: readonly string[]): { serviceArea: BizServiceArea; errors: Record<string, string> } {
  const x = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const scope = SERVICE_SCOPES.some((s) => s.value === x.scope) ? (x.scope as ServiceScope) : ("" as ServiceScope);
  let places = [...new Set((Array.isArray(x.places) ? x.places : []).map((p) => tidy(p, 60)).filter(Boolean))].slice(0, MAX_PLACES);
  if (!scope) errors.scope = "Choose where you serve customers.";
  if (scope === "state") { places = places.filter((p) => states.includes(p)); if (!places.length) errors.places = "Choose at least one state."; }
  else if (scope === "local") { if (!places.length) errors.places = "Add at least one town, locality or district."; }
  else places = [];
  return { serviceArea: { scope, places, delivery: x.delivery === true && scope !== "online", vis: placeVis(x.vis) }, errors };
}
