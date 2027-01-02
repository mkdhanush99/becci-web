"use server";
import { revalidatePath } from "next/cache";
import { adminAlert, emailMember } from "@/lib/email";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/people";
import { SECTORS } from "@/lib/org";
import { parsePartnerMeta, parsePartnerReq, PARTNERSHIP_TYPES } from "@/lib/exchange";

export async function createPartnership(input: {
  title: string;
  description: string;
  partnershipType: string;
  capabilities: string;
  category: string;
  location: string;
}) {
  const me = await requireMember();
  const title = input.title.trim().slice(0, 150);
  const description = input.description.trim().slice(0, 3000);
  const partnershipType = PARTNERSHIP_TYPES.includes(input.partnershipType as (typeof PARTNERSHIP_TYPES)[number])
    ? input.partnershipType
    : PARTNERSHIP_TYPES[0];
  const capabilities = input.capabilities.trim().slice(0, 300);
  const category = SECTORS.includes(input.category) ? input.category : "Other";
  const location = input.location.trim().slice(0, 120);

  if (!title || !description) return { error: "Title and description are required." };

  const since = new Date(Date.now() - 7 * 86400_000);
  const [todayCount, dupe] = await Promise.all([
    db.listing.count({ where: { memberId: me.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } }),
    db.listing.findFirst({ where: { memberId: me.id, title, createdAt: { gt: since } } }),
  ]);
  if (todayCount >= 5) return { error: "Daily posting limit reached (max 5 per 24 hours)." };
  if (dupe) return { error: "You already published a partnership opportunity with this title recently." };

  const listing = await db.listing.create({
    data: {
      memberId: me.id,
      kind: "PARTNERSHIP",
      title,
      description,
      category,
      location,
      status: "approved",
    },
  });

  await db.post.create({
    data: {
      kind: "PARTNER_META",
      title: `listing:${listing.id}`,
      body: JSON.stringify({ partnershipType, capabilities }),
      link: String(listing.id),
    },
  });

  await audit(me.id, "partnership.create", `listing ${listing.id}: ${title}`);
  revalidatePath("/partnerships");
  revalidatePath("/dashboard");
  revalidatePath("/admin/partnerships");
  return { ok: true as const, id: listing.id };
}

export async function closePartnership(listingId: number) {
  const me = await requireMember();
  await db.listing.updateMany({ where: { id: listingId, memberId: me.id, kind: "PARTNERSHIP" }, data: { status: "closed" } });
  await audit(me.id, "partnership.close", `listing ${listingId}`);
  revalidatePath("/partnerships");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function sendPartnerRequest(listingId: number, messageInput: string) {
  const me = await requireMember();
  const message = messageInput.trim().slice(0, 1000);
  if (!message) return { error: "Please include an introduction or collaboration proposal." };

  const listing = await db.listing.findFirst({
    where: { id: listingId, kind: "PARTNERSHIP", status: "approved" },
  });
  if (!listing) return { error: "Collaboration opportunity not found or closed." };
  if (listing.memberId === me.id) return { error: "You cannot send a collaboration request to your own listing." };

  const [owner, metaPost, existingReqs] = await Promise.all([
    db.member.findUnique({ where: { id: listing.memberId }, select: { id: true, name: true } }),
    db.post.findFirst({ where: { kind: "PARTNER_META", title: `listing:${listingId}` } }),
    db.post.findMany({ where: { kind: "PARTNER_REQ", link: String(listingId) } }),
  ]);

  const alreadyPending = existingReqs.some((p) => {
    const req = parsePartnerReq(p.body);
    return req && req.fromId === me.id && req.status === "PENDING";
  });
  if (alreadyPending) return { error: "You already have a pending collaboration request on this opportunity." };

  const meta = parsePartnerMeta(metaPost?.body);
  const payload = {
    listingId,
    listingTitle: listing.title,
    fromId: me.id,
    fromName: me.name,
    toId: listing.memberId,
    toName: owner?.name ?? "BECCI Member",
    partnershipType: meta.partnershipType,
    message,
    status: "PENDING" as const,
    createdAt: new Date().toISOString(),
  };

  const created = await db.post.create({
    data: {
      kind: "PARTNER_REQ",
      title: `partner:${listingId}:${me.id}`,
      body: JSON.stringify(payload),
      link: String(listingId),
    },
  });

  await emailMember(listing.memberId, "partnership", { title: listing.title, from: me.name, kind: "response" }, { entity: `preq:${created.id}` });
  await notify(
    listing.memberId,
    `New collaboration request from ${me.name}`,
    listing.title,
    `/partnerships?tab=received`,
  );
  await audit(me.id, "partnership.request", `listing ${listingId} req ${created.id}`);
  revalidatePath("/partnerships");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function decidePartnerRequest(reqPostId: number, decision: "ACCEPTED" | "DECLINED", noteInput: string) {
  const me = await requireMember();
  const post = await db.post.findFirst({ where: { id: reqPostId, kind: "PARTNER_REQ" } });
  const parsed = parsePartnerReq(post?.body);
  if (!post || !parsed || parsed.toId !== me.id) return { error: "Collaboration request not found." };
  if (parsed.status !== "PENDING") return { error: "This request has already been decided." };

  const updated = {
    ...parsed,
    status: decision,
    note: noteInput.trim().slice(0, 400),
    decidedAt: new Date().toISOString(),
  };
  await db.post.update({ where: { id: reqPostId }, data: { body: JSON.stringify(updated) } });
  await emailMember(parsed.fromId, "partnership", { title: parsed.listingTitle, from: me.name, kind: decision === "ACCEPTED" ? "accepted" : "declined" }, { entity: `preq:${reqPostId}:${decision}` });
  await notify(
    parsed.fromId,
    `Collaboration request ${decision.toLowerCase()}`,
    `${me.name} ${decision.toLowerCase()} your request for "${parsed.listingTitle}".`,
    `/partnerships?tab=sent`,
  );
  await audit(me.id, `partnership.${decision.toLowerCase()}`, `req ${reqPostId}`);
  revalidatePath("/partnerships");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function replyPartnership(listingId: number, bodyInput: string) {
  const me = await requireMember();
  const body = bodyInput.trim().slice(0, 2000);
  if (!body) return { error: "Message cannot be empty." };

  const listing = await db.listing.findFirst({ where: { id: listingId, kind: "PARTNERSHIP", status: "approved" } });
  if (!listing) return { error: "Collaboration listing is closed." };

  const recent = await db.listingReply.count({
    where: { fromId: me.id, createdAt: { gt: new Date(Date.now() - 3600_000) } },
  });
  if (recent >= 20) return { error: "Hourly discussion limit reached." };

  await db.listingReply.create({ data: { listingId, fromId: me.id, body } });
  if (listing.memberId !== me.id) {
    await notify(listing.memberId, `New discussion message on "${listing.title}"`, `From ${me.name}`, `/partnerships?tab=mine`);
  }
  await audit(me.id, "partnership.discuss", `listing ${listingId}`);
  revalidatePath("/partnerships");
  return { ok: true as const };
}

export async function reportPartnership(listingId: number, reasonInput: string) {
  const me = await requireMember();
  const reason = reasonInput.trim().slice(0, 250) || "Reported by a member — review";
  await db.listing.updateMany({
    where: { id: listingId, kind: "PARTNERSHIP", status: "approved" },
    data: { modNote: `Reported: ${reason}` },
  });
  await audit(me.id, "listing:report", `listing ${listingId}: ${reason}`);
  await adminAlert("moderation", "Partnership reported", `Listing #${listingId} · ${reason.slice(0, 80)}`, "/admin/moderation?tab=reported", `report:listing:${listingId}`);
  revalidatePath("/partnerships");
  revalidatePath("/admin/partnerships");
  revalidatePath("/admin/marketplace");
  return { ok: true as const };
}
