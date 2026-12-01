// BECCI Business Growth Tracker — Signature Feature 2 (/referrals).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { REF_STAGES } from "@/lib/referrals";
import { ReferralsClient, type RefTab } from "./ReferralsClient";

export const metadata: Metadata = { title: "Business Growth Tracker" };

const TABS: RefTab[] = ["received", "given", "growth"];

export default async function ReferralsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab: RefTab = TABS.includes(sp.tab as RefTab) ? (sp.tab as RefTab) : "received";

  const [members, businesses, received, given, allRefs, board] = await Promise.all([
    db.member.findMany({
      where: { status: { in: ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"] }, role: "member" },
      select: { id: true, name: true, data: true },
      orderBy: { name: "asc" },
    }),
    db.business.findMany({
      where: { archivedAt: null, primary: true },
      select: { memberId: true, name: true },
    }),
    db.referral.findMany({ where: { toId: me.id }, orderBy: { updatedAt: "desc" } }),
    db.referral.findMany({ where: { fromId: me.id }, orderBy: { updatedAt: "desc" } }),
    db.referral.findMany({ select: { fromId: true, status: true, confirmedValue: true, verified: true, orders: true } }),
    db.referral.groupBy({
      by: ["fromId"],
      where: { verified: true },
      _sum: { confirmedValue: true, orders: true },
      _count: true,
      orderBy: { _sum: { confirmedValue: "desc" } },
      take: 8,
    }),
  ]);

  const bizMap = new Map(businesses.map((b) => [b.memberId, b.name]));
  const memberMap = new Map(members.map((m) => {
    let district = "", state = "";
    try {
      const reg = JSON.parse(m.data || "{}").reg ?? {};
      district = typeof reg.district === "string" ? reg.district : "";
      state = typeof reg.state === "string" ? reg.state : "";
    } catch {}
    return [m.id, { name: m.name, business: bizMap.get(m.id) ?? "", place: [district, state].filter(Boolean).join(", ") || "Unassigned" }] as const;
  }));

  let notesMap: Record<string, { note: string; followUpDate: string }> = {};
  try {
    const bdp = JSON.parse(me.data || "{}").bdp ?? {};
    if (bdp.referralNotes && typeof bdp.referralNotes === "object") notesMap = bdp.referralNotes;
  } catch {}

  const mapRow = (r: typeof received[number], dir: "received" | "given") => {
    const peerId = dir === "received" ? r.fromId : r.toId;
    const peer = memberMap.get(peerId);
    const n = notesMap[String(r.id)];
    return {
      id: r.id,
      peerName: peer?.name ?? "BECCI member",
      peerBiz: peer?.business ?? "",
      prospect: r.prospect,
      prospectContact: r.prospectContact,
      details: r.details,
      status: r.status,
      estValue: r.estValue,
      confirmedValue: r.confirmedValue,
      orders: r.orders,
      rating: r.rating,
      verified: r.verified,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      privateNote: n?.note ?? "",
      followUpDate: n?.followUpDate ?? "",
    };
  };

  // Funnel counts for member's own referrals (given + received)
  const mineAll = [...received, ...given];
  const funnel = REF_STAGES.map((st) => ({
    key: st.key,
    label: st.label,
    count: mineAll.filter((r) => (st.key === "WON" ? r.status === "WON" || r.status === "NOT_CONVERTED" : r.status === st.key)).length,
  }));

  // Chapter / District performance summary (real DB aggregates)
  const chapterAgg = new Map<string, { chapter: string; count: number; won: number; verifiedValue: number }>();
  for (const r of allRefs) {
    const ch = memberMap.get(r.fromId)?.place ?? "Unassigned";
    const cur = chapterAgg.get(ch) ?? { chapter: ch, count: 0, won: 0, verifiedValue: 0 };
    cur.count += 1;
    if (r.status === "WON" || r.confirmedValue > 0) cur.won += 1;
    if (r.verified) cur.verifiedValue += r.confirmedValue;
    chapterAgg.set(ch, cur);
  }
  const chapters = [...chapterAgg.values()].sort((a, b) => b.verifiedValue - a.verifiedValue || b.count - a.count).slice(0, 8);

  const peers = members
    .filter((m) => m.id !== me.id)
    .map((m) => ({ id: m.id, label: bizMap.get(m.id) ? `${m.name} — ${bizMap.get(m.id)}` : m.name }));

  const leaderboard = board.map((b) => ({
    name: memberMap.get(b.fromId)?.name ?? "BECCI member",
    business: memberMap.get(b.fromId)?.business ?? "",
    value: b._sum.confirmedValue ?? 0,
    orders: b._sum.orders ?? 0,
    count: b._count,
  }));

  return (
    <ReferralsClient
      initialTab={initialTab}
      received={received.map((r) => mapRow(r, "received"))}
      given={given.map((r) => mapRow(r, "given"))}
      peers={peers}
      funnel={funnel}
      chapters={chapters}
      leaderboard={leaderboard}
    />
  );
}
