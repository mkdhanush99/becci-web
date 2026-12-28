import "server-only";
// Requirements for the app: the same query and meta as /requirements (approved BUY/RFQ listings, plus the member's own).
// Responses are shown in full only to the person who posted the requirement; others see their own replies.
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { parseReqMeta } from "@/lib/exchange";
import { parseRfqMeta } from "@/lib/marketplace";
import { avatarUrl } from "@/lib/avatar";

export async function loadRequirements(meId: string, onlyId?: number) {
  const [listings, metaPosts] = await Promise.all([
    db.listing.findMany({
      where: { kind: { in: ["BUY", "RFQ"] }, OR: [{ status: "approved" }, { memberId: meId }], ...(onlyId ? { id: onlyId } : {}) },
      include: { replies: { orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "desc" }, take: 80,
    }),
    db.post.findMany({ where: { kind: "REQ_META", ...(onlyId ? { link: String(onlyId) } : {}) }, take: 200 }),
  ]);
  const meta = new Map<number, ReturnType<typeof parseReqMeta>>();
  for (const p of metaPosts) { const id = Number(p.link); if (Number.isInteger(id)) meta.set(id, parseReqMeta(p.body)); }
  const ids = [...new Set([...listings.map((l) => l.memberId), ...listings.flatMap((l) => l.replies.map((r) => r.fromId))])];
  const [who, photos] = await Promise.all([people(ids), db.member.findMany({ where: { id: { in: ids } }, select: { id: true, data: true } })]);
  const face = new Map(photos.map((p) => [p.id, avatarUrl(p.id, p.data)]));
  return listings.map((l) => {
    const mt = meta.get(l.id) ?? parseReqMeta(null);
    const mine = l.memberId === meId;
    const replies = l.replies.filter((r) => mine || r.fromId === meId).map((r) => ({
      id: r.id, mine: r.fromId === meId, avatar: face.get(r.fromId) ?? null, name: who[r.fromId]?.name ?? "BECCI Member", business: who[r.fromId]?.business ?? "", body: r.body, at: r.createdAt,
    }));
    return {
      id: l.id, mine, avatar: face.get(l.memberId) ?? null, author: who[l.memberId]?.name ?? "BECCI Member", business: who[l.memberId]?.business ?? "",
      title: l.title, description: l.kind === "RFQ" ? parseRfqMeta(l.description).text : l.description,
      category: l.category, location: l.location, quantity: l.quantity, budget: l.budget, listingStatus: l.status,
      mode: mt.productOrService, expectedDate: mt.expectedDate, reqStatus: l.status === "closed" ? "CLOSED" : mt.reqStatus,
      at: l.createdAt, responses: l.replies.length, replied: l.replies.some((r) => r.fromId === meId), replies,
    };
  });
}
export type Req = Awaited<ReturnType<typeof loadRequirements>>[number];
export const REQ_PILL: Record<string, [string, string]> = { OPEN: ["mx-pill-info", "Open"], IN_PROGRESS: ["mx-pill-warn", "In progress"], FULFILLED: ["mx-pill-ok", "Fulfilled"], CLOSED: ["mx-pill-muted", "Closed"] };
