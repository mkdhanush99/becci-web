// Figma H1 · Catalogue overview (12:16 desktop, 37:2816 mobile) + H2 product drawer (12:437 / 37:3004).
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import { availabilityStatus, itemSub, parseItem, priceText } from "@/lib/catalogue";
import { CatalogueView, type Row } from "./CatalogueView";

export const metadata = { title: "Catalogue · BECCI Digital Passport" };

export default async function Catalogue({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const b = await ownBusiness(me.id, id);
  if (!b || b.archivedAt) notFound();
  const items = await db.catalogueItem.findMany({ where: { businessId: b.id }, orderBy: { position: "asc" } });
  const rows: Row[] = items.map((it) => {
    const d = parseItem(it.data);
    return {
      id: it.id, kind: it.kind as Row["kind"], name: it.name, group: it.groupName, sub: itemSub(it.kind as Row["kind"], it.groupName, d),
      price: priceText(d.price), featured: it.featured, visibility: it.visibility as Row["visibility"],
      status: it.kind === "product" ? availabilityStatus(d) : null, photo: d.photos?.[0] ?? null,
      form: { name: it.name, group: it.groupName, ...d, visibility: it.visibility as Row["visibility"], featured: it.featured },
    };
  });
  return <CatalogueView bizId={b.id} bizName={b.name} tab={sp.tab === "services" ? "service" : "product"} rows={rows} groups={b.d.catalogueGroups ?? []} />;
}
