import "server-only";
// Complimentary Marketplace listing (membership policy §5.3 B, §6.6): one per Associate or Biz Connect member,
// content-approved by BECCI, shown while the entitlement lasts (Associate: maintenance paid; Biz Connect: active).
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { today, upkeepPaidUntil } from "./membership";
import { bizActive } from "./levels-server";

type M = { id: string; status: string; categoryId: number | null; validUntil: Date | null; upkeepUntil: Date | null; validFrom: Date | null; memberSince: Date | null };

/** Why the member can or cannot have the listing shown right now. */
export async function adEntitlement(m: M): Promise<{ ok: boolean; why: string }> {
  const biz = await db.bizConnect.findUnique({ where: { memberId: m.id }, select: { status: true, validUntil: true } });
  if (bizActive(biz)) return { ok: true, why: "Included in your Biz Connect membership." };
  const cat = m.categoryId ? await db.category.findUnique({ where: { id: m.categoryId }, select: { term: true } }) : null;
  if (m.status !== "ACTIVE" || cat?.term !== "lifetime" || m.validUntil) return { ok: false, why: "The complimentary listing is an Associate and Biz Connect benefit." };
  if (upkeepPaidUntil(m) < today()) return { ok: false, why: "Paused: pay the annual maintenance fee to show your listing again." };
  return { ok: true, why: "Included in your Associate membership while the maintenance fee is paid." };
}

export async function saveAd(m: M, x: { businessId: string; title: string; description: string }) {
  const e = await adEntitlement(m);
  if (!e.ok) return { error: e.why };
  const title = x.title.trim().slice(0, 90), description = x.description.trim().slice(0, 600);
  if (title.length < 5) return { error: "Give the listing a title (at least 5 characters)." };
  if (description.length < 20) return { error: "Describe your business, product or service (at least 20 characters)." };
  const biz = x.businessId ? await db.business.findFirst({ where: { id: x.businessId, memberId: m.id, archivedAt: null }, select: { id: true } }) : null;
  const data = { businessId: biz?.id ?? "", title, description, status: "pending", modNote: "", decidedBy: "" };
  await db.marketAd.upsert({ where: { memberId: m.id }, update: data, create: { memberId: m.id, ...data } });
  await audit(m.id, "market.ad_submit", m.id, title);
  return { ok: true as const };
}

export async function decideAd(adminId: string, id: string, approve: boolean, note: string) {
  const ad = await db.marketAd.update({ where: { id }, data: { status: approve ? "approved" : "rejected", modNote: note.slice(0, 300), decidedBy: adminId } });
  await audit(adminId, approve ? "market.ad_approve" : "market.ad_reject", ad.memberId, ad.title);
  await notify(ad.memberId, approve ? "Your Marketplace listing is live" : "Your Marketplace listing needs changes", note.slice(0, 200), "/marketplace/promote");
}

/** Approved listings whose owners are still entitled, newest first. */
export async function featuredAds(limit = 6) {
  const ads = await db.marketAd.findMany({ where: { status: "approved" }, orderBy: { updatedAt: "desc" }, take: 60 });
  const ms = await db.member.findMany({ where: { id: { in: ads.map((a) => a.memberId) } }, select: { id: true, name: true, status: true, categoryId: true, validUntil: true, upkeepUntil: true, validFrom: true, memberSince: true } });
  const out: (typeof ads[number] & { owner: string; businessName: string })[] = [];
  for (const a of ads) {
    const m = ms.find((x) => x.id === a.memberId);
    if (!m || !(await adEntitlement(m)).ok) continue;
    const b = a.businessId ? await db.business.findUnique({ where: { id: a.businessId }, select: { name: true } }) : null;
    out.push({ ...a, owner: m.name, businessName: b?.name ?? "" });
    if (out.length >= limit) break;
  }
  return out;
}
