import "server-only";
// Business Impact Ledger server side: the transactions a member can link an outcome to, status moves (optimistic on
// version, claim released on rejection or withdrawal), history, audit and notifications.
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { OUT_STATUS, RELEASES_CLAIM, type OutStatus } from "./impact";

export type SourceItem = { kind: "referral" | "enquiry" | "opportunity" | "consortium"; ref: string; label: string; parties: string[]; also?: { kind: "opportunity"; ref: string; label: string }[] };

/** Transactions the member took part in that can back an outcome. Nothing else can be linked. */
export async function eligibleSources(memberId: string): Promise<SourceItem[]> {
  const [refs, enqs, myResp, myOpps, parts] = await Promise.all([
    db.referral.findMany({ where: { status: "WON", OR: [{ fromId: memberId }, { toId: memberId }] }, orderBy: { id: "desc" }, take: 100 }),
    db.passportEnquiry.findMany({ where: { status: { in: ["responded", "closed"] }, OR: [{ toId: memberId }, { fromMemberId: memberId }] }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.opportunityResponse.findMany({ where: { memberId, status: "shortlisted" }, take: 100 }),
    db.opportunity.findMany({ where: { ownerId: memberId }, select: { id: true } }),
    db.consortiumMember.findMany({ where: { memberId, status: "accepted" }, select: { consortiumId: true } }),
  ]);
  const ownerResp = await db.opportunityResponse.findMany({ where: { opportunityId: { in: myOpps.map((o) => o.id) }, status: "shortlisted" }, take: 200 });
  const resp = [...myResp, ...ownerResp];
  const opps = Object.fromEntries((await db.opportunity.findMany({ where: { id: { in: resp.map((r) => r.opportunityId) } }, select: { id: true, ref: true, title: true, ownerId: true } })).map((o) => [o.id, o]));
  const cons = await db.consortium.findMany({ where: { id: { in: parts.map((p) => p.consortiumId) }, status: { in: ["formed", "completed"] } } });
  const conParts = await db.consortiumMember.findMany({ where: { consortiumId: { in: cons.map((c) => c.id) }, status: "accepted" }, select: { consortiumId: true, memberId: true } });
  // A consortium formed for an Exchange opportunity also claims its participants' shortlisted responses to it, so the
  // same deal cannot be recorded again from the opportunity side.
  const conResp = await db.opportunityResponse.findMany({ where: { status: "shortlisted", OR: cons.filter((c) => c.opportunityId).map((c) => ({ opportunityId: c.opportunityId!, memberId: { in: conParts.filter((p) => p.consortiumId === c.id).map((p) => p.memberId) } })) } });
  const conOpps = Object.fromEntries((await db.opportunity.findMany({ where: { id: { in: conResp.map((r) => r.opportunityId) } }, select: { id: true, ref: true, title: true } })).map((o) => [o.id, o]));
  return [
    ...refs.map((r) => ({ kind: "referral" as const, ref: String(r.id), label: `Referral #${r.id} · ${r.prospect}`.slice(0, 120), parties: [r.fromId === memberId ? r.toId : r.fromId] })),
    ...enqs.map((e) => ({ kind: "enquiry" as const, ref: e.id, label: `${e.ref} · ${e.subject}`.slice(0, 120), parties: [e.toId === memberId ? e.fromMemberId : e.toId].filter(Boolean) as string[] })),
    ...resp.filter((r) => opps[r.opportunityId]).map((r) => ({ kind: "opportunity" as const, ref: r.id, label: `${opps[r.opportunityId].ref} · ${opps[r.opportunityId].title}`.slice(0, 120), parties: [r.memberId === memberId ? opps[r.opportunityId].ownerId : r.memberId] })),
    ...cons.map((c) => ({ kind: "consortium" as const, ref: c.id, label: `${c.ref} · ${c.name}`.slice(0, 120), parties: conParts.filter((p) => p.consortiumId === c.id && p.memberId !== memberId).map((p) => p.memberId),
      also: conResp.filter((r) => r.opportunityId === c.opportunityId && conOpps[r.opportunityId]).map((r) => ({ kind: "opportunity" as const, ref: r.id, label: `${conOpps[r.opportunityId].ref} · ${conOpps[r.opportunityId].title}`.slice(0, 120) })) })),
  ];
}

/** Location, sector and home chapter at submission, for reporting by state, district, industry and chapter. */
export async function snapshot(memberId: string) {
  const m = await db.member.findUnique({ where: { id: memberId }, select: { state: true, district: true, data: true } });
  let industry = ""; try { industry = String(JSON.parse(m?.data || "{}").sector || ""); } catch { /* none */ }
  const home = await db.chapterMember.findFirst({ where: { memberId, home: true, status: "active" }, select: { chapterId: true } });
  return { state: m?.state ?? "", district: m?.district ?? "", industry: industry.slice(0, 80), chapterId: home?.chapterId ?? null };
}

type Out = { id: string; ref: string; memberId: string; title: string; status: string; version: number };
export async function moveOutcome(o: Out, to: OutStatus, by: "owner" | "reviewer", actorId: string, note = "", data: Record<string, unknown> = {}): Promise<string | null> {
  const r = await db.businessOutcome.updateMany({ where: { id: o.id, status: o.status, version: o.version }, data: { status: to, version: { increment: 1 }, ...data } });
  if (r.count !== 1) return "This outcome changed a moment ago. Reload the page.";
  if (RELEASES_CLAIM.includes(to)) await db.outcomeLink.updateMany({ where: { outcomeId: o.id }, data: { claimKey: null } });
  await db.outcomeEvent.create({ data: { outcomeId: o.id, actorId, from: o.status, to, note: note.slice(0, 1000) } });
  if (by === "reviewer") {
    await audit(actorId, `outcome:${to}`, o.ref, note);
    await notify(o.memberId, `${OUT_STATUS[to]}: ${o.title}`.slice(0, 140), note, `/impact/${o.id}`);
  }
  return null;
}
