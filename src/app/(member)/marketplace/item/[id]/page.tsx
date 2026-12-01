// Marketplace item detail page (/marketplace/item/[id]).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadMarketplaceData } from "@/lib/marketplace-server";
import { Card, MemberPage, StatusPill } from "@/design/ui";
import { ItemDetailClient } from "./ItemDetailClient";

export const metadata: Metadata = { title: "Listing details" };

export default async function MarketplaceItemPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const itemId = (await params).id;
  const { marketItems, savedItems } = await loadMarketplaceData(me.id, me.data);
  const item = marketItems.find((i) => i.id === itemId);
  if (!item) notFound();

  const related = marketItems
    .filter((i) => i.id !== item.id && (i.businessId === item.businessId || i.categoryGroup === item.categoryGroup))
    .slice(0, 4);

  return (
    <MemberPage crumb="Marketplace" back="/marketplace" title={item.name} lead={`${item.businessName}${item.place ? ` · ${item.place}` : ""}`}>
      <div className="flex flex-col gap-6">
        <Card className="flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={item.kind === "service" ? "info" : "neutral"}>{item.kind === "service" ? "Service" : "Product"}</StatusPill>
            {item.featured && <StatusPill tone="warning">Featured</StatusPill>}
            <StatusPill tone={item.sellerVerified ? "success" : "self"}>{item.sellerStatusLabel}</StatusPill>
          </div>

          <p className="t-h3 text-text-accent">{item.priceDisplay}</p>
          {item.shortDesc && <p className="t-body-m text-text-primary">{item.shortDesc}</p>}

          <dl className="grid gap-3 border-t border-border-subtle pt-4 text-sm sm:grid-cols-2">
            {item.groupName && <div><dt className="t-caption text-text-tertiary">Category / group</dt><dd className="text-text-primary">{item.groupName}</dd></div>}
            {item.availability && <div><dt className="t-caption text-text-tertiary">Availability</dt><dd className="text-text-primary">{item.availability.replace(/_/g, " ")}</dd></div>}
            {item.minOrder && <div><dt className="t-caption text-text-tertiary">Minimum order</dt><dd className="text-text-primary">{item.minOrder}</dd></div>}
            {item.unit && <div><dt className="t-caption text-text-tertiary">Unit</dt><dd className="text-text-primary">{item.unit}</dd></div>}
            {item.sku && <div><dt className="t-caption text-text-tertiary">SKU / code</dt><dd className="text-text-primary">{item.sku}</dd></div>}
            {item.duration && <div><dt className="t-caption text-text-tertiary">Duration</dt><dd className="text-text-primary">{item.duration}</dd></div>}
            {item.serviceArea && <div><dt className="t-caption text-text-tertiary">Service area</dt><dd className="text-text-primary">{item.serviceArea}</dd></div>}
            {item.place && <div><dt className="t-caption text-text-tertiary">Business location</dt><dd className="text-text-primary">{item.place}</dd></div>}
          </dl>

          <ItemDetailClient item={item} initialSaved={savedItems.includes(item.id)} isOwner={item.sellerId === me.id} />
        </Card>

        {related.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="t-h3 text-text-primary">Related products &amp; services</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {related.map((r) => (
                <Card key={r.id} className="flex flex-col gap-1.5 p-4">
                  <Link href={`/marketplace/item/${r.id}`} className="t-body-m-strong text-text-primary hover:text-text-accent hover:underline">{r.name}</Link>
                  <p className="t-caption text-text-secondary">{r.businessName} · {r.priceDisplay}</p>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </MemberPage>
  );
}
