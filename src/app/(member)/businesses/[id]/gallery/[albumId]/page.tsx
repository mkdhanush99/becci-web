// Figma L2 · Album / portfolio item detail (37:2249 desktop, 24:3099 mobile).
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import { albumsOf } from "../actions";
import { AlbumForm } from "./AlbumForm";

export default async function Album({ params }: { params: Promise<{ id: string; albumId: string }> }) {
  const me = await requireMember();
  const { id, albumId } = await params;
  const b = await ownBusiness(me.id, id);
  if (!b || b.archivedAt) notFound();
  const a = (await albumsOf(b.d)).find((x) => x.id === albumId);
  if (!a) notFound();
  return <AlbumForm bizId={b.id} crumb={`Businesses / ${b.name} / Gallery`} album={a} />;
}
