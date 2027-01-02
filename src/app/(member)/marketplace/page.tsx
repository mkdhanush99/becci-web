// BECCI Marketplace & B2B Commerce — Phase 2 (/marketplace).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { loadMarketplaceData } from "@/lib/marketplace-server";
import { parseQuoteReply, parseRfqMeta } from "@/lib/marketplace";
import { MarketplaceClient, type MarketTab } from "./MarketplaceClient";
import Link from "next/link";
import { featuredAds } from "@/lib/market-ad";

export const metadata: Metadata = { title: "Marketplace" };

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

  const ads = await featuredAds();
  return (
    <>
    <section aria-labelledby="mp-promo" className="w-full max-w-[1280px] px-4 pt-6 sm:px-6 lg:px-8" data-member-promotions>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mp-promo" className="t-label-m text-text-secondary">Member promotions</h2>
        <Link href="/marketplace/promote" className="t-label-m text-text-accent hover:underline">Your listing</Link>
      </div>
      {ads.length > 0 && (
        <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ads.map((a) => (
            <li key={a.id} className="flex flex-col gap-1 rounded-[10px] border border-border-default bg-bg-surface p-4" data-promo={a.id}>
              <span className="t-label-m text-text-primary">{a.title}</span>
              <span className="t-body-s line-clamp-3 text-text-secondary">{a.description}</span>
              <span className="t-caption text-text-tertiary">{a.businessName || a.owner}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
    <MarketplaceClient
      initialTab={initialTab}
      initialCategory={sp.cat ?? ""}
      items={marketItems}
      suppliers={suppliers}
      initialSavedItems={savedItems}
      initialSavedSuppliers={savedSuppliers}
      enquiries={enquiries}
    />
    </>
  );
}
