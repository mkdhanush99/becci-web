// BECCI Marketplace & B2B Commerce — Phase 2 pure domain types & privacy-safe projections.
// Consumes existing Business, CatalogueItem, Listing and Member data without duplicating authoring/Passport.
import { TAXONOMY, categoryGroup, categoryItem, parseBiz } from "./business";
import { hasPrice, itemSub, parseItem, priceText, type ItemKind } from "./catalogue";

export const MARKET_CATEGORIES = TAXONOMY.map((g) => g.group);

export type MarketListing = {
  id: string;
  kind: ItemKind;
  name: string;
  businessId: string;
  businessName: string;
  sellerId: string;
  sellerVerified: boolean; // true only when Member.status === "ACTIVE"
  sellerStatusLabel: string;
  categoryGroup: string;
  categories: string[];
  groupName: string;
  shortDesc: string;
  priceDisplay: string;
  availability: string;
  unit: string;
  minOrder: string;
  sku: string;
  duration: string;
  serviceArea: string;
  place: string;
  state: string;
  featured: boolean;
  passportSlug: string | null;
  createdAt: string;
};

export type MarketSupplier = {
  id: string;
  name: string;
  sellerId: string;
  sellerVerified: boolean;
  sellerStatusLabel: string;
  categories: string[];
  constitution: string;
  shortDesc: string;
  place: string;
  state: string;
  itemCount: number;
  passportSlug: string | null;
};

export type RfqQuoteMeta = {
  type: "RFQ" | "ENQUIRY";
  targetBusinessId?: string;
  targetBusinessName?: string;
  targetItemId?: string;
  targetItemName?: string;
  specs?: string;
  deliveryLocation?: string;
  expectedDate?: string;
  workflowStatus: "OPEN" | "QUOTED" | "ACCEPTED" | "CLOSED";
};

export type QuoteReplyMeta = {
  price?: string;
  leadTime?: string;
  notes: string;
};

export function parseRfqMeta(description: string): { text: string; meta: RfqQuoteMeta } {
  try {
    const j = JSON.parse(description);
    if (j && typeof j === "object" && "meta" in j) {
      return { text: String(j.text ?? ""), meta: j.meta as RfqQuoteMeta };
    }
  } catch {}
  return { text: description, meta: { type: "RFQ", workflowStatus: "OPEN" } };
}

export function parseQuoteReply(body: string): QuoteReplyMeta {
  try {
    const j = JSON.parse(body);
    if (j && typeof j === "object" && "notes" in j) return j as QuoteReplyMeta;
  } catch {}
  return { notes: body };
}

export function projectMarketItem(
  it: { id: string; businessId: string; kind: string; name: string; groupName: string; visibility: string; featured: boolean; data: string; createdAt: Date },
  biz: { id: string; memberId: string; name: string; data: string },
  owner: { status: string; data: string } | undefined,
  passportSlug: string | null,
): MarketListing {
  const d = parseItem(it.data);
  const bd = parseBiz(biz.data);
  const cats = (bd.categories ?? []).map(categoryItem);
  const grp = bd.categories?.[0] ? categoryGroup(bd.categories[0]) : "General";

  let district = "", state = "";
  try {
    const reg = JSON.parse(owner?.data || "{}").reg ?? {};
    district = typeof reg.district === "string" ? reg.district : "";
    state = typeof reg.state === "string" ? reg.state : "";
  } catch {}

  const pv = d.priceVis ?? "public";
  const priceDisplay = d.price?.mode === "hidden" || pv === "private"
    ? "Price on request"
    : hasPrice(d.price)
      ? priceText(d.price, d.unit)
      : "Price on request";

  const sellerVerified = owner?.status === "ACTIVE";
  return {
    id: it.id,
    kind: it.kind === "service" ? "service" : "product",
    name: it.name,
    businessId: biz.id,
    businessName: biz.name,
    sellerId: biz.memberId,
    sellerVerified,
    sellerStatusLabel: sellerVerified ? "Active BECCI member" : "Pending BECCI review",
    categoryGroup: grp,
    categories: cats,
    groupName: itemSub(it.kind as ItemKind, it.groupName, d),
    shortDesc: d.shortDesc || bd.shortDesc || "",
    priceDisplay,
    availability: d.availability || "in_stock",
    unit: d.unit || "",
    minOrder: d.minOrder || "",
    sku: d.sku || "",
    duration: d.duration || "",
    serviceArea: d.serviceArea || "",
    place: [district, state].filter(Boolean).join(", "),
    state,
    featured: it.featured,
    passportSlug,
    createdAt: it.createdAt.toISOString(),
  };
}
