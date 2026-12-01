// Catalogue domain (Figma 08 — H1 overview, H2 product form, H3 service form, H4 manage groups/order).
// Shared by pages, server actions and the Passport filter. Prices are member-entered, never verified.
import type { Tone } from "@/design/ui";

export type ItemKind = "product" | "service";
export type ItemVis = "public" | "members" | "private";
export type PriceMode = "fixed" | "range" | "from" | "per_person" | "request" | "hidden";
export type Availability = "in_stock" | "made_to_order" | "out_of_stock";
export type ItemData = {
  // product
  sku?: string; unit?: string; minOrder?: string; availability?: Availability; seasonal?: boolean; photos?: string[];
  // service
  category?: string; shortDesc?: string; duration?: string; serviceArea?: string;
  // both
  price?: { mode: PriceMode; amount?: number; from?: number; to?: number };
  priceVis?: ItemVis; enquiry?: boolean;
};
export const parseItem = (s: string): ItemData => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

export const MAX_ITEMS = 200, MAX_PHOTOS = 8, MAX_GROUPS = 20;
export const UNITS = ["Jar", "Pack", "Bottle", "Box", "Piece", "Dozen", "Kg", "Gram", "Litre", "Metre", "Set", "Pair"];
export const SERVICE_CATEGORIES = ["Training", "Consultation", "Installation", "Repair and maintenance", "Design", "Delivery", "Catering", "Event services", "Other"];
export const DURATIONS = ["30 minutes", "1 hour", "2 hours", "3 hours", "Half day", "Full day", "Multi-day", "Ongoing"];
export const PRODUCT_PRICING: { value: PriceMode; label: string }[] = [
  { value: "fixed", label: "Fixed price" }, { value: "range", label: "Price range" }, { value: "from", label: "Starting from" },
  { value: "request", label: "On request" }, { value: "hidden", label: "Hide price" },
];
export const SERVICE_PRICING: { value: PriceMode; label: string }[] = [
  { value: "fixed", label: "Fixed" }, { value: "per_person", label: "Per person" }, { value: "request", label: "On request" }, { value: "hidden", label: "Hide price" },
];
export const AVAILABILITY: { value: Availability; label: string }[] = [
  { value: "in_stock", label: "In stock" }, { value: "made_to_order", label: "Made to order" }, { value: "out_of_stock", label: "Out of stock" },
];
export function serviceAreas(district: string, state: string) {
  return [district && `${district} (in person)`, state && `Across ${state}`, "Pan-India", "Online", "At the customer’s location"].filter(Boolean) as string[];
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** Display price, e.g. "₹180 – ₹340", "From ₹320", "Price on request", "Price hidden". */
export function priceText(p: ItemData["price"], unit?: string): string {
  if (!p) return "Price on request";
  const per = unit ? ` / ${unit.toLowerCase()}` : "";
  switch (p.mode) {
    case "fixed": return p.amount != null ? `${inr(p.amount)}${per}` : "Price on request";
    case "range": return p.from != null && p.to != null ? `${inr(p.from)} – ${inr(p.to)}` : "Price on request";
    case "from": return p.amount != null ? `From ${inr(p.amount)}` : "Price on request";
    case "per_person": return p.amount != null ? `${inr(p.amount)} per person` : "Price on request";
    case "request": return "Price on request";
    case "hidden": return "Price hidden";
  }
}
export const hasPrice = (p: ItemData["price"]) => !!p && !["request", "hidden"].includes(p.mode);

export function availabilityStatus(d: ItemData): { label: string; tone: Tone } {
  if (d.seasonal && d.availability !== "out_of_stock") return { label: "Seasonal", tone: "info" };
  if (d.availability === "made_to_order") return { label: "Made to order", tone: "info" };
  if (d.availability === "out_of_stock") return { label: "Out of stock", tone: "neutral" };
  return { label: "In stock", tone: "success" };
}

/** Sub line under the name, e.g. "Pickles · 250 g / 500 g" or "Training · 3 hours". */
export function itemSub(kind: ItemKind, group: string, d: ItemData) {
  return kind === "product" ? [group, d.unit].filter(Boolean).join(" · ") : [d.category, d.duration].filter(Boolean).join(" · ");
}

/** Parse a rupee amount typed by a member: digits with optional commas; up to ₹10 crore. */
export function parseAmount(v: unknown): number | null {
  const s = String(v ?? "").replace(/[₹,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 100_000_000 ? n : null;
}
