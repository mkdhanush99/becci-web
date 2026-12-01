import "server-only";
import { db } from "./db";
import { categoryItem, parseBiz } from "./business";
import { projectMarketItem, type MarketListing, type MarketSupplier } from "./marketplace";

export async function loadMarketplaceData(memberId: string, memberDataJson: string) {
  const [items, businesses, passports, modPosts, listings] = await Promise.all([
    db.catalogueItem.findMany({
      where: { visibility: { in: ["public", "members"] } },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    db.business.findMany({
      where: { archivedAt: null },
      select: { id: true, memberId: true, name: true, visibility: true, data: true },
    }),
    db.passport.findMany({
      where: { status: "live" },
      select: { memberId: true, slug: true },
    }),
    db.post.findMany({
      where: { kind: "MARKET_MOD" },
      select: { title: true, body: true },
    }),
    db.listing.findMany({
      where: { kind: { in: ["ENQUIRY", "RFQ"] }, status: { not: "rejected" } },
      include: { replies: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
  ]);

  const ownerIds = [...new Set(businesses.map((b) => b.memberId))];
  const owners = ownerIds.length
    ? await db.member.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true, status: true, data: true } })
    : [];

  const bizMap = new Map(businesses.map((b) => [b.id, b]));
  const ownerMap = new Map(owners.map((o) => [o.id, o]));
  const slugMap = new Map(passports.map((p) => [p.memberId, p.slug]));

  const hiddenItemIds = new Set(
    modPosts.filter((p) => p.body.startsWith("HIDDEN:")).map((p) => p.title),
  );

  const marketItems: MarketListing[] = [];
  const countByBiz = new Map<string, number>();

  for (const it of items) {
    if (hiddenItemIds.has(it.id)) continue;
    const biz = bizMap.get(it.businessId);
    if (!biz) continue;
    countByBiz.set(biz.id, (countByBiz.get(biz.id) ?? 0) + 1);
    marketItems.push(projectMarketItem(it, biz, ownerMap.get(biz.memberId), slugMap.get(biz.memberId) ?? null));
  }

  const suppliers: MarketSupplier[] = businesses.map((b) => {
    const bd = parseBiz(b.data);
    const owner = ownerMap.get(b.memberId);
    let district = "", state = "";
    try {
      const reg = JSON.parse(owner?.data || "{}").reg ?? {};
      district = typeof reg.district === "string" ? reg.district : "";
      state = typeof reg.state === "string" ? reg.state : "";
    } catch {}
    const sellerVerified = owner?.status === "ACTIVE";
    return {
      id: b.id,
      name: b.name,
      sellerId: b.memberId,
      sellerVerified,
      sellerStatusLabel: sellerVerified ? "Active BECCI member" : "Pending BECCI review",
      categories: (bd.categories ?? []).map(categoryItem),
      constitution: bd.constitution?.replace(/ \(.*\)$/, "") || "",
      shortDesc: bd.shortDesc || "",
      place: [district, state].filter(Boolean).join(", "),
      state,
      itemCount: countByBiz.get(b.id) ?? 0,
      passportSlug: slugMap.get(b.memberId) ?? null,
    };
  });

  let savedItems: string[] = [];
  let savedSuppliers: string[] = [];
  try {
    const bdp = JSON.parse(memberDataJson || "{}").bdp ?? {};
    if (Array.isArray(bdp.savedMarketItems)) savedItems = bdp.savedMarketItems.filter((x: unknown): x is string => typeof x === "string");
    if (Array.isArray(bdp.savedSuppliers)) savedSuppliers = bdp.savedSuppliers.filter((x: unknown): x is string => typeof x === "string");
  } catch {}

  const myBizIds = new Set(businesses.filter((b) => b.memberId === memberId).map((b) => b.id));

  return {
    marketItems,
    suppliers,
    savedItems,
    savedSuppliers,
    listings,
    myBizIds,
    ownerNames: new Map(owners.map((o) => [o.id, o.name])),
  };
}
