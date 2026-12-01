// Figma H3 · Service form (37:1123 desktop, 24:3003 mobile). itemId = "new" to add.
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import { parseItem, serviceAreas } from "@/lib/catalogue";
import { ServiceForm } from "./ServiceForm";

export default async function Service({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const me = await requireMember();
  const { id, itemId } = await params;
  const b = await ownBusiness(me.id, id);
  if (!b || b.archivedAt) notFound();
  const it = itemId === "new" ? null : await db.catalogueItem.findFirst({ where: { id: itemId, businessId: b.id, kind: "service" } });
  if (itemId !== "new" && !it) notFound();
  const reg = JSON.parse(me.data || "{}").reg ?? {};
  const d = it ? parseItem(it.data) : {};
  return <ServiceForm bizId={b.id} itemId={it?.id ?? null} crumb={`Businesses / ${b.name} / Catalogue`} areas={serviceAreas(reg.district ?? "", reg.state ?? "")}
    initial={{ name: it?.name ?? "", visibility: (it?.visibility as "public") ?? "public", featured: it?.featured ?? false, ...d }} />;
}
