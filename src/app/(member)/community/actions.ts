"use server";
// Business Networking & Community — Phase 2 server actions.
// All mutations require an authenticated member, validate input on the server, and write to AuditLog.
import { revalidatePath } from "next/cache";
import { saveMemberData } from "@/lib/save-json";
import { emailMember } from "@/lib/email";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { connectionDecisionError, isCommunityId } from "@/lib/networking";
import { sectionOpen } from "@/lib/levels-server";

const DAY = 86400_000;
const HOUR = 3600_000;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function sendConnectionRequest(toId: string, message = "") {
  const me = await requireMember();
  if (!toId || toId === me.id) return { error: "Invalid member." };
  const target = await db.member.findUnique({ where: { id: toId }, select: { id: true, name: true } });
  if (!target) return { error: "Member not found." };

  const [today, existing] = await Promise.all([
    db.contactRequest.count({ where: { fromId: me.id, createdAt: { gt: new Date(Date.now() - DAY) } } }),
    db.contactRequest.findFirst({
      where: {
        OR: [
          { fromId: me.id, toId, status: { in: ["pending", "approved", "blocked"] }, expiresAt: { gt: new Date() } },
          { fromId: toId, toId: me.id, status: { in: ["pending", "approved", "blocked"] }, expiresAt: { gt: new Date() } },
          { fromId: me.id, toId, status: "blocked" },
          { fromId: toId, toId: me.id, status: "blocked" },
        ],
      },
    }),
  ]);
  if (today >= 15) return { error: "Daily connection request limit reached. Try again tomorrow." };
  if (existing) return { error: "A connection or request already exists with this member." };

  await db.contactRequest.create({
    data: { fromId: me.id, toId, message: clean(message, 300), expiresAt: new Date(Date.now() + 14 * DAY) },
  });
  await emailMember(toId, "connection", { from: me.name }, { entity: `connect:${me.id}` });
  await notify(toId, `${me.name} sent a connection request`, clean(message, 120) || "Review in Community → Connections.", "/community?tab=connections");
  await audit(me.id, "networking.connect_request", toId);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function respondConnection(reqId: number, decision: "approved" | "rejected" | "blocked" | "revoked") {
  const me = await requireMember();
  if (!["approved", "rejected", "blocked", "revoked"].includes(decision)) return { error: "Not allowed." };
  const r = await db.contactRequest.findUnique({ where: { id: reqId } });
  if (!r) return { error: "Request not found." };
  const denied = connectionDecisionError(r, me.id, decision);
  if (denied) return { error: denied };

  await db.contactRequest.update({
    where: { id: reqId },
    data: {
      status: decision,
      decidedAt: new Date(),
      ...(decision === "approved" ? { expiresAt: new Date(Date.now() + 90 * DAY) } : {}),
    },
  });
  if (decision === "approved") {
    await emailMember(r.fromId, "connection", { from: me.name, accepted: true }, { entity: `connected:${me.id}` });
    await notify(r.fromId, `${me.name} accepted your connection request`, "You are now connected in BECCI Networking.", "/community?tab=connections");
  }
  await audit(me.id, `networking.connection_${decision}`, `request ${reqId}`);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function toggleCommunity(groupId: string) {
  const me = await requireMember();
  if (!isCommunityId(groupId)) return { error: "Unknown community." };
  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const current = Array.isArray(bdp.communities) ? bdp.communities.filter((x): x is string => typeof x === "string") : [];
  const joined = current.includes(groupId);
  const next = joined ? current.filter((x) => x !== groupId) : [...current, groupId];

  await saveMemberData(me.id, me.data, { ...parsed, bdp: { ...bdp, communities: next } });
  await audit(me.id, joined ? "networking.community_leave" : "networking.community_join", groupId);
  revalidatePath("/community");
  return { ok: true as const, joined: !joined, communities: next };
}

export async function postDiscussion(groupId: string, title: string, body: string) {
  const me = await requireMember();
  if (!isCommunityId(groupId)) return { error: "Unknown community." };
  const t = clean(title, 120);
  const b = String(body ?? "").trim().slice(0, 1000);
  if (t.length < 4) return { error: "Enter a topic title (at least 4 characters)." };
  if (b.length < 10) return { error: "Write a message of at least 10 characters." };

  const recent = await db.auditLog.count({ where: { actorId: me.id, action: "networking.discussion", at: { gt: new Date(Date.now() - HOUR) } } });
  if (recent >= 10) return { error: "Please wait a little before posting another discussion." };

  await db.post.create({
    data: { kind: `COMMUNITY:${groupId}`, title: t, body: b, link: `member:${me.id}:${me.name}` },
  });
  await audit(me.id, "networking.discussion", groupId);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function createCollaboration(payload: { kind: "PARTNERSHIP" | "RFQ"; title: string; category: string; location: string; description: string }) {
  const me = await requireMember();
  const kind = payload.kind === "RFQ" ? "RFQ" : "PARTNERSHIP";
  const title = clean(payload.title, 120);
  const category = clean(payload.category, 60) || "General";
  const location = clean(payload.location, 80);
  const description = String(payload.description ?? "").trim().slice(0, 1200);
  if (title.length < 4) return { error: "Enter a collaboration title (at least 4 characters)." };
  if (description.length < 15) return { error: "Describe what you are looking to collaborate on (at least 15 characters)." };

  const today = await db.listing.count({ where: { memberId: me.id, createdAt: { gt: new Date(Date.now() - DAY) } } });
  if (today >= 5) return { error: "Daily collaboration post limit reached." };

  await db.listing.create({
    data: { memberId: me.id, kind, title, category, location, description, status: "approved" },
  });
  await audit(me.id, "networking.collaboration_create", `${kind}:${title}`);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function replyCollaboration(listingId: number, body: string) {
  const me = await requireMember();
  const text = String(body ?? "").trim().slice(0, 600);
  if (text.length < 4) return { error: "Write a reply of at least 4 characters." };

  const listing = await db.listing.findFirst({ where: { id: listingId, status: "approved" } });
  if (!listing) return { error: "Collaboration post not found." };

  const recent = await db.listingReply.count({ where: { fromId: me.id, createdAt: { gt: new Date(Date.now() - HOUR) } } });
  if (recent >= 15) return { error: "Reply limit reached. Try again later." };

  await db.listingReply.create({ data: { listingId, fromId: me.id, body: text } });
  if (listing.memberId !== me.id) {
    await notify(listing.memberId, `${me.name} replied to "${listing.title}"`, text.slice(0, 120), "/community?tab=collaborate");
  }
  await audit(me.id, "networking.collaboration_reply", `listing ${listingId}`);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function sendReferral(payload: { toId: string; prospect: string; prospectContact: string; details: string }) {
  const me = await requireMember();
  if (!(await sectionOpen(me, "/referrals"))) return { error: "Referrals are part of Biz Connect membership." };
  if (!payload.toId || payload.toId === me.id) return { error: "Select a member to refer to." };
  const prospect = clean(payload.prospect, 120);
  const prospectContact = clean(payload.prospectContact, 120);
  const details = String(payload.details ?? "").trim().slice(0, 800);
  if (prospect.length < 2) return { error: "Enter the prospect or company name." };
  if (details.length < 5) return { error: "Describe what the prospect needs." };

  const target = await db.member.findUnique({ where: { id: payload.toId }, select: { id: true } });
  if (!target) return { error: "Member not found." };

  await db.referral.create({
    data: { fromId: me.id, toId: payload.toId, prospect, prospectContact, details, status: "SUBMITTED" },
  });
  await emailMember(payload.toId, "referralReceived", { from: me.name }, { entity: `ref-new:${me.id}:${prospect}` });
  await notify(payload.toId, `${me.name} sent you a business referral`, `${prospect} — review in Community → Collaborate.`, "/community?tab=collaborate");
  await audit(me.id, "networking.referral_send", payload.toId);
  revalidatePath("/community");
  return { ok: true as const };
}

export async function advanceReferral(referralId: number, status: "ACKNOWLEDGED" | "WON" | "CLOSED") {
  const me = await requireMember();
  if (!(await sectionOpen(me, "/referrals"))) return { error: "Referrals are part of Biz Connect membership." };
  const r = await db.referral.findFirst({ where: { id: referralId, toId: me.id } });
  if (!r) return { error: "Referral not found." };

  await db.referral.update({
    where: { id: referralId },
    data: {
      status,
      ...(status === "ACKNOWLEDGED" ? { ackAt: new Date() } : {}),
      ...(status === "CLOSED" ? { closedAt: new Date() } : {}),
    },
  });
  if (status === "CLOSED" || status === "WON") await emailMember(r.fromId, "referralClosed", { outcome: status === "WON" ? "Won" : "Closed", other: me.name }, { entity: `ref:${referralId}:${status}` });
  else await emailMember(r.fromId, "referralStatus", { status: "Acknowledged", other: me.name }, { entity: `ref:${referralId}:${status}` });
  await notify(r.fromId, `${me.name} updated your referral (${r.prospect})`, `Status: ${status}`, "/community?tab=collaborate");
  await audit(me.id, `networking.referral_${status.toLowerCase()}`, `referral ${referralId}`);
  revalidatePath("/community");
  return { ok: true as const };
}
