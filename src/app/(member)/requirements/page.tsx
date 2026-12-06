import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { parseReqMeta, type ReqMode, type ReqStatus } from "@/lib/exchange";
import { parseRfqMeta } from "@/lib/marketplace";
import { RequirementsClient, type RequirementRow } from "./RequirementsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Requirements Exchange" };

export default async function RequirementsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab = sp.tab === "mine" ? "mine" : sp.tab === "responding" ? "responding" : "browse";

  const [listings, metaPosts] = await Promise.all([
    db.listing.findMany({
      where: {
        kind: { in: ["BUY", "RFQ"] },
        OR: [{ status: "approved" }, { memberId: me.id }],
      },
      include: { replies: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    db.post.findMany({ where: { kind: "REQ_META" }, take: 200 }),
  ]);

  const metaMap = new Map<number, { productOrService: ReqMode; expectedDate: string; reqStatus: ReqStatus }>();
  for (const p of metaPosts) {
    const id = Number(p.link);
    if (Number.isInteger(id)) metaMap.set(id, parseReqMeta(p.body));
  }

  const allMemberIds = [
    ...listings.map((l) => l.memberId),
    ...listings.flatMap((l) => l.replies.map((r) => r.fromId)),
  ];
  const who = await people(allMemberIds);

  const rows: RequirementRow[] = listings.map((l) => {
    const meta = metaMap.get(l.id) ?? parseReqMeta(null);
    return {
      id: l.id,
      memberId: l.memberId,
      authorName: who[l.memberId]?.name ?? "BECCI Member",
      authorBusiness: who[l.memberId]?.business ?? "",
      title: l.title,
      // Marketplace RFQs store { text, meta } as JSON; show only the member's text.
      description: l.kind === "RFQ" ? parseRfqMeta(l.description).text : l.description,
      category: l.category,
      location: l.location,
      quantity: l.quantity,
      budget: l.budget,
      status: l.status,
      modNote: l.modNote,
      productOrService: meta.productOrService,
      expectedDate: meta.expectedDate,
      reqStatus: l.status === "closed" ? "CLOSED" : meta.reqStatus,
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

  return <RequirementsClient meId={me.id} initialTab={initialTab} initialQ={(sp.q ?? "").slice(0, 60)} rows={rows} />;
}
