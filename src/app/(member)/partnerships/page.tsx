import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { parsePartnerMeta, parsePartnerReq, type PartnerReqData } from "@/lib/exchange";
import { PartnershipsClient, type PartnershipRow } from "./PartnershipsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Partnerships & Collaboration" };

export default async function PartnershipsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab =
    sp.tab === "mine" ? "mine"
    : sp.tab === "received" ? "received"
    : sp.tab === "sent" ? "sent"
    : "discover";

  const [listings, metaPosts, reqPosts] = await Promise.all([
    db.listing.findMany({
      where: {
        kind: "PARTNERSHIP",
        OR: [{ status: "approved" }, { memberId: me.id }],
      },
      include: { replies: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    db.post.findMany({ where: { kind: "PARTNER_META" }, take: 200 }),
    db.post.findMany({ where: { kind: "PARTNER_REQ" }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);

  const metaMap = new Map<number, { partnershipType: string; capabilities: string }>();
  for (const p of metaPosts) {
    const id = Number(p.link);
    if (Number.isInteger(id)) metaMap.set(id, parsePartnerMeta(p.body));
  }

  const allIds = [
    ...listings.map((l) => l.memberId),
    ...listings.flatMap((l) => l.replies.map((r) => r.fromId)),
  ];
  const who = await people(allIds);

  const rows: PartnershipRow[] = listings.map((l) => {
    const meta = metaMap.get(l.id) ?? parsePartnerMeta(null);
    return {
      id: l.id,
      memberId: l.memberId,
      authorName: who[l.memberId]?.name ?? "BECCI Member",
      authorBusiness: who[l.memberId]?.business ?? "",
      title: l.title,
      description: l.description,
      category: l.category,
      location: l.location,
      status: l.status,
      partnershipType: meta.partnershipType,
      capabilities: meta.capabilities,
      createdAt: l.createdAt.toISOString(),
      replies: l.replies.map((r) => ({
        id: r.id,
        fromId: r.fromId,
        fromName: who[r.fromId]?.name ?? "BECCI Member",
        fromBusiness: who[r.fromId]?.business ?? "",
        body: r.body,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  const requests: (PartnerReqData & { id: number })[] = [];
  for (const p of reqPosts) {
    const parsed = parsePartnerReq(p.body);
    if (parsed && (parsed.fromId === me.id || parsed.toId === me.id)) {
      requests.push({ id: p.id, ...parsed });
    }
  }

  return <PartnershipsClient meId={me.id} initialTab={initialTab} rows={rows} requests={requests} />;
}
