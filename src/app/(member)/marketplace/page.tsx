// BECCI Marketplace & B2B Commerce — Phase 2 (/marketplace).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { loadMarketplaceData } from "@/lib/marketplace-server";
import { parseQuoteReply, parseRfqMeta } from "@/lib/marketplace";
import { MarketplaceClient, type MarketTab } from "./MarketplaceClient";

export const metadata: Metadata = { title: "Marketplace & B2B Commerce" };

const TABS: MarketTab[] = ["discover", "suppliers", "saved", "enquiries"];

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<{ tab?: string; cat?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab: MarketTab = TABS.includes(sp.tab as MarketTab) ? (sp.tab as MarketTab) : "discover";

  const { marketItems, suppliers, savedItems, savedSuppliers, listings, myBizIds, ownerNames } = await loadMarketplaceData(me.id, me.data);

  const enquiries = listings
    .filter((l) => {
      const { meta } = parseRfqMeta(l.description);
      // Show if I am the buyer, or it targets my business, or it is an open RFQ
      return l.memberId === me.id || (meta.targetBusinessId && myBizIds.has(meta.targetBusinessId)) || (l.kind === "RFQ" && !meta.targetBusinessId);
    })
    .map((l) => {
      const { text, meta } = parseRfqMeta(l.description);
      return {
        id: l.id,
        kind: l.kind,
        title: l.title,
        category: l.category,
        location: l.location,
        quantity: l.quantity,
        budget: l.budget,
        text,
        meta,
        isMine: l.memberId === me.id,
        buyerName: ownerNames.get(l.memberId) ?? "BECCI member",
        createdAt: l.createdAt.toISOString(),
        replies: l.replies.map((r) => ({
          id: r.id,
          authorName: ownerNames.get(r.fromId) ?? "Supplier",
          isMine: r.fromId === me.id,
          quote: parseQuoteReply(r.body),
          createdAt: r.createdAt.toISOString(),
        })),
      };
    });

  return (
    <MarketplaceClient
      initialTab={initialTab}
      initialCategory={sp.cat ?? ""}
      items={marketItems}
      suppliers={suppliers}
      initialSavedItems={savedItems}
      initialSavedSuppliers={savedSuppliers}
      enquiries={enquiries}
    />
  );
}
