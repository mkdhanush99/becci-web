// Business Networking & Community — Phase 2 (/networking).
// Reuses Member, Business, ContactRequest, Listing, Referral, Post and Notification models.
import type { Metadata } from "next";
import { avatarUrl } from "@/lib/avatar";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectDirectoryMember, type DirectoryMember } from "@/lib/networking";
import { NetworkingClient, type TabKey } from "./NetworkingClient";

export const metadata: Metadata = { title: "Networking & Community" };

const TABS: TabKey[] = ["discover", "connections", "communities", "collaborate"];

export default async function NetworkingPage({ searchParams }: { searchParams: Promise<{ tab?: string; group?: string; q?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab: TabKey = TABS.includes(sp.tab as TabKey) ? (sp.tab as TabKey) : "discover";

  const [members, businesses, passports, reqs, discussions, listings, referrals, notes] = await Promise.all([
    db.member.findMany({
      where: { status: { in: ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"] }, role: "member", id: { not: me.id } },
      select: { id: true, name: true, status: true, mobile: true, email: true, mobileVis: true, emailVis: true, data: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.business.findMany({
      where: { archivedAt: null, primary: true },
      select: { memberId: true, name: true, visibility: true, data: true },
    }),
    db.passport.findMany({
      where: { status: "live", audience: "public" },
      select: { memberId: true, slug: true },
    }),
    db.contactRequest.findMany({
      where: { OR: [{ fromId: me.id }, { toId: me.id }] },
      orderBy: { createdAt: "desc" },
    }),
    db.post.findMany({
      where: { kind: { startsWith: "COMMUNITY:" } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.listing.findMany({
      where: { kind: { in: ["PARTNERSHIP", "RFQ"] }, status: "approved" },
      include: { replies: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    db.referral.findMany({
      where: { OR: [{ fromId: me.id }, { toId: me.id }] },
      orderBy: { updatedAt: "desc" },
      take: 40,
    }),
    db.notification.findMany({
      where: { memberId: me.id, link: { startsWith: "/community" } },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  const bizByMember = new Map(businesses.map((b) => [b.memberId, b]));
  const slugByMember = new Map(passports.map((p) => [p.memberId, p.slug]));
  const now = new Date();

  const connFor = (peerId: string): { state: DirectoryMember["connState"]; id?: number } => {
    const active = reqs.find((r) => ((r.fromId === me.id && r.toId === peerId) || (r.fromId === peerId && r.toId === me.id)) && r.expiresAt > now && (r.status === "approved" || r.status === "pending"));
    if (!active) return { state: "none" };
    if (active.status === "approved") return { state: "connected", id: active.id };
    return { state: active.fromId === me.id ? "sent" : "incoming", id: active.id };
  };

  const directory = members.map((m) => projectDirectoryMember(m, bizByMember.get(m.id), slugByMember.get(m.id) ?? null, connFor(m.id)));
  const photos: Record<string, string> = Object.fromEntries([me, ...members].flatMap((m) => { const u = avatarUrl(m.id, m.data); return u ? [[m.id, u]] : []; }));
  const memberNames = new Map([[me.id, me.name], ...members.map((m) => [m.id, m.name] as const)]);

  const myCommunities: string[] = (() => {
    try {
      const bdp = JSON.parse(me.data || "{}").bdp ?? {};
      return Array.isArray(bdp.communities) ? bdp.communities.filter((x: unknown): x is string => typeof x === "string") : [];
    } catch { return []; }
  })();

  const incoming = reqs.filter((r) => r.toId === me.id && r.status === "pending" && r.expiresAt > now).map((r) => ({
    id: r.id, peerId: r.fromId, peerName: memberNames.get(r.fromId) ?? "BECCI member", message: r.message, createdAt: r.createdAt.toISOString(),
  }));
  const sent = reqs.filter((r) => r.fromId === me.id && r.status === "pending" && r.expiresAt > now).map((r) => ({
    id: r.id, peerId: r.toId, peerName: memberNames.get(r.toId) ?? "BECCI member", message: r.message, createdAt: r.createdAt.toISOString(),
  }));
  const connected = reqs.filter((r) => (r.fromId === me.id || r.toId === me.id) && r.status === "approved" && r.expiresAt > now).map((r) => {
    const peerId = r.fromId === me.id ? r.toId : r.fromId;
    const dm = directory.find((d) => d.id === peerId);
    return {
      id: r.id, peerId, peerName: dm?.name ?? memberNames.get(peerId) ?? "BECCI member",
      headline: dm?.headline ?? "BECCI member", place: dm?.place ?? "",
      expiresAt: r.expiresAt.toISOString(), contact: dm?.sharedContact ?? null,
    };
  });

  const parsedDiscussions = discussions.map((p) => {
    const groupId = p.kind.replace("COMMUNITY:", "");
    const parts = p.link.startsWith("member:") ? p.link.split(":") : [];
    const authorName = parts.slice(2).join(":") || "BECCI member";
    return { id: p.id, groupId, title: p.title, body: p.body, authorName, createdAt: p.createdAt.toISOString() };
  });

  const collabPosts = listings.map((l) => ({
    id: l.id, kind: l.kind, title: l.title, category: l.category, location: l.location, description: l.description,
    authorName: memberNames.get(l.memberId) ?? "BECCI member", isMine: l.memberId === me.id, createdAt: l.createdAt.toISOString(),
    replies: l.replies.map((rp) => ({ id: rp.id, authorName: memberNames.get(rp.fromId) ?? "BECCI member", body: rp.body, createdAt: rp.createdAt.toISOString() })),
  }));

  const referralRows = referrals.map((r) => ({
    id: r.id, direction: (r.fromId === me.id ? "sent" : "received") as "sent" | "received", peerId: r.fromId === me.id ? r.toId : r.fromId,
    peerName: memberNames.get(r.fromId === me.id ? r.toId : r.fromId) ?? "BECCI member",
    prospect: r.prospect, details: r.details, status: r.status, createdAt: r.createdAt.toISOString(),
  }));

  const activity = notes.map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt.toISOString() }));

  return (
    <NetworkingClient
      photos={photos}
      initialTab={initialTab}
      initialGroup={sp.group}
      initialQ={(sp.q ?? "").slice(0, 60)}
      directory={directory}
      incoming={incoming}
      sent={sent}
      connected={connected}
      myCommunities={myCommunities}
      discussions={parsedDiscussions}
      collaborations={collabPosts}
      referrals={referralRows}
      activity={activity}
    />
  );
}
