// Figma H4 · Manage catalogue — groups and order (37:1428 desktop, 12:1175 mobile).
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import { ManageForm } from "./ManageForm";

export default async function Manage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const b = await ownBusiness(me.id, id);
  if (!b || b.archivedAt) notFound();
  const items = await db.catalogueItem.findMany({ where: { businessId: b.id, kind: "product" }, orderBy: { position: "asc" }, select: { id: true, name: true, groupName: true } });
  return <ManageForm bizId={b.id} crumb={`Businesses / ${b.name} / Catalogue`} groups={b.d.catalogueGroups ?? []} items={items.map((x) => ({ id: x.id, name: x.name, group: x.groupName }))} />;
}
