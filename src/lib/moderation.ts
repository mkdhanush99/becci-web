import "server-only";
// Figma U5 — one moderation queue built from the live sources. Moderation is not endorsement or verification.
import { db } from "./db";

export type ModSource = "reported" | "new" | "link" | "escalated";
export type ModItem = {
  key: string; source: ModSource; itemKind: "listing" | "catalogue"; itemRef: string; memberId: string;
  kindLabel: string; title: string; reason: string; visibility: string; createdAt: Date; caseId?: number;
};
const LISTING_LABEL: Record<string, string> = { PARTNERSHIP: "Partnership", REQUIREMENT: "Requirement", RFQ: "RFQ", ENQUIRY: "Enquiry", BUY: "Buy request", SELL: "Sell offer" };
export const keyOf = (i: { itemKind: string; itemRef: string; source: string }) => `${i.itemKind}:${i.itemRef}:${i.source}`;

export async function moderationQueue(): Promise<Record<ModSource, ModItem[]>> {
  const [listings, reports, escalated] = await Promise.all([
    db.listing.findMany({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { startsWith: "Reported" } }] }, orderBy: { createdAt: "asc" } }),
    db.post.findMany({ where: { kind: "MARKET_MOD", body: { startsWith: "REPORTED:" } }, orderBy: { createdAt: "asc" } }),
    db.moderationCase.findMany({ where: { status: "escalated" }, orderBy: { createdAt: "asc" } }),
  ]);
  const items = await db.catalogueItem.findMany({ where: { id: { in: reports.map((r) => r.title) } }, select: { id: true, name: true, kind: true, visibility: true, businessId: true } });
  const biz = await db.business.findMany({ where: { id: { in: items.map((i) => i.businessId) } }, select: { id: true, memberId: true, name: true } });
  const itemMap = new Map(items.map((i) => [i.id, i])), bizMap = new Map(biz.map((b) => [b.id, b]));
  const escalatedRefs = new Set(escalated.map((c) => `${c.itemKind}:${c.itemRef}`));

  const reported: ModItem[] = [], fresh: ModItem[] = [];
  for (const l of listings) {
    if (escalatedRefs.has(`listing:${l.id}`)) continue;
    const base = { itemKind: "listing" as const, itemRef: String(l.id), memberId: l.memberId, kindLabel: LISTING_LABEL[l.kind] ?? l.kind, title: l.title, visibility: "Members", createdAt: l.createdAt };
    if (l.status === "pending") fresh.push({ ...base, source: "new", key: keyOf({ ...base, source: "new" }), reason: "New public item awaiting review" });
    else reported.push({ ...base, source: "reported", key: keyOf({ ...base, source: "reported" }), reason: l.modNote.replace(/^Reported:\s*/, "") });
  }
  const seen = new Set<string>();
  for (const r of reports) {
    const it = itemMap.get(r.title);
    if (!it || seen.has(it.id) || escalatedRefs.has(`catalogue:${it.id}`)) continue;
    seen.add(it.id);
    const b = bizMap.get(it.businessId);
    const base = { itemKind: "catalogue" as const, itemRef: it.id, memberId: b?.memberId ?? "", kindLabel: it.kind === "service" ? "Service" : "Product", title: b ? `${it.name} · ${b.name}` : it.name, visibility: it.visibility === "public" ? "Public" : it.visibility === "members" ? "Members" : "Private", createdAt: r.createdAt };
    reported.push({ ...base, source: "reported", key: keyOf({ ...base, source: "reported" }), reason: r.body.replace(/^REPORTED:\s*/, "") });
  }
  const esc: ModItem[] = escalated.map((c) => ({ key: keyOf({ itemKind: c.itemKind, itemRef: c.itemRef, source: "escalated" }), source: "escalated", itemKind: c.itemKind as ModItem["itemKind"], itemRef: c.itemRef, memberId: c.memberId, kindLabel: c.itemKind === "catalogue" ? "Catalogue item" : "Listing", title: c.title, reason: c.reason, visibility: "", createdAt: c.createdAt, caseId: c.id }));
  // Links: no member reporting route exists for presence links in this release, so the tab is honestly empty.
  return { reported, new: fresh, link: [], escalated: esc };
}

export async function moderationCount() {
  const q = await moderationQueue();
  return q.reported.length + q.new.length + q.escalated.length;
}
