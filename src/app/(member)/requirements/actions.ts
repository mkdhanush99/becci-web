"use server";
import { revalidatePath } from "next/cache";
import { adminAlert, emailMember } from "@/lib/email";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/people";
import { SECTORS } from "@/lib/org";
import { parseReqMeta, REQ_STATUSES, type ReqMode, type ReqStatus } from "@/lib/exchange";

export async function createRequirement(input: {
  title: string;
  description: string;
  category: string;
  productOrService: ReqMode;
  quantity: string;
  location: string;
  budget: string;
  expectedDate: string;
}) {
  const me = await requireMember();
  const title = input.title.trim().slice(0, 150);
  const description = input.description.trim().slice(0, 3000);
  const category = SECTORS.includes(input.category) ? input.category : "Other";
  const productOrService: ReqMode = input.productOrService === "Service" ? "Service" : "Product";
  const quantity = input.quantity.trim().slice(0, 200);
  const location = input.location.trim().slice(0, 120);
  const budget = input.budget.trim().slice(0, 120);
  const expectedDate = input.expectedDate.trim().slice(0, 20);

  if (!title || !description) return { error: "Title and description are required." };

  const since = new Date(Date.now() - 7 * 86400_000);
  const [todayCount, dupe] = await Promise.all([
    db.listing.count({ where: { memberId: me.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } }),
    db.listing.findFirst({ where: { memberId: me.id, title, createdAt: { gt: since } } }),
  ]);
  if (todayCount >= 5) return { error: "Daily posting limit reached (max 5 per 24 hours)." };
  if (dupe) return { error: "You already posted a requirement with this title recently." };

  const listing = await db.listing.create({
    data: {
      memberId: me.id,
      kind: "BUY",
      title,
      description,
      category,
      location,
      quantity,
      budget,
      status: "approved",
    },
  });

  await db.post.create({
    data: {
      kind: "REQ_META",
      title: `listing:${listing.id}`,
      body: JSON.stringify({ productOrService, expectedDate, reqStatus: "OPEN" }),
      link: String(listing.id),
    },
  });

  await audit(me.id, "requirement.create", `listing ${listing.id}: ${title}`);
  revalidatePath("/requirements");
  revalidatePath("/dashboard");
  revalidatePath("/admin/partnerships");
  return { ok: true as const, id: listing.id };
}

export async function editRequirement(
  listingId: number,
  input: {
    title: string;
    description: string;
    category: string;
    productOrService: ReqMode;
    quantity: string;
    location: string;
    budget: string;
    expectedDate: string;
  },
) {
  const me = await requireMember();
  const existing = await db.listing.findUnique({ where: { id: listingId } });
  if (!existing || existing.memberId !== me.id) return { error: "Requirement not found." };

  const title = input.title.trim().slice(0, 150);
  const description = input.description.trim().slice(0, 3000);
  if (!title || !description) return { error: "Title and description are required." };

  await db.listing.update({
    where: { id: listingId },
    data: {
      title,
      description,
      category: SECTORS.includes(input.category) ? input.category : "Other",
      location: input.location.trim().slice(0, 120),
      quantity: input.quantity.trim().slice(0, 200),
      budget: input.budget.trim().slice(0, 120),
    },
  });

  const metaPost = await db.post.findFirst({ where: { kind: "REQ_META", title: `listing:${listingId}` } });
  const prev = parseReqMeta(metaPost?.body);
  const nextBody = JSON.stringify({
    ...prev,
    productOrService: input.productOrService === "Service" ? "Service" : "Product",
    expectedDate: input.expectedDate.trim().slice(0, 20),
  });
  if (metaPost) {
    await db.post.update({ where: { id: metaPost.id }, data: { body: nextBody } });
  } else {
    await db.post.create({ data: { kind: "REQ_META", title: `listing:${listingId}`, body: nextBody, link: String(listingId) } });
  }

  await audit(me.id, "requirement.edit", `listing ${listingId}`);
  revalidatePath("/requirements");
  return { ok: true as const };
}

export async function updateRequirementStatus(listingId: number, reqStatus: ReqStatus) {
  const me = await requireMember();
  if (!REQ_STATUSES.includes(reqStatus)) return { error: "Invalid status." };

  const existing = await db.listing.findUnique({ where: { id: listingId } });
  if (!existing || existing.memberId !== me.id) return { error: "Requirement not found." };

  const listingStatus = reqStatus === "CLOSED" || reqStatus === "FULFILLED" ? "closed" : "approved";
  await db.listing.update({ where: { id: listingId }, data: { status: listingStatus } });

  const metaPost = await db.post.findFirst({ where: { kind: "REQ_META", title: `listing:${listingId}` } });
  const prev = parseReqMeta(metaPost?.body);
  const nextBody = JSON.stringify({ ...prev, reqStatus });
  if (metaPost) {
    await db.post.update({ where: { id: metaPost.id }, data: { body: nextBody } });
  } else {
    await db.post.create({ data: { kind: "REQ_META", title: `listing:${listingId}`, body: nextBody, link: String(listingId) } });
  }

  await audit(me.id, "requirement.status", `listing ${listingId} -> ${reqStatus}`);
  revalidatePath("/requirements");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function respondRequirement(listingId: number, bodyInput: string) {
  const me = await requireMember();
  const body = bodyInput.trim().slice(0, 2000);
  if (!body) return { error: "Response message cannot be empty." };

  const listing = await db.listing.findFirst({
    where: { id: listingId, kind: { in: ["BUY", "RFQ"] }, status: "approved" },
  });
  if (!listing) return { error: "Requirement is no longer open for responses." };

  const recent = await db.listingReply.count({
    where: { fromId: me.id, createdAt: { gt: new Date(Date.now() - 3600_000) } },
  });
  if (recent >= 20) return { error: "Hourly response limit reached. Please try again later." };

  await db.listingReply.create({ data: { listingId, fromId: me.id, body } });
  if (listing.memberId !== me.id) {
    // One email per responder per requirement; further replies are in-app only (no email for every reply).
    await emailMember(listing.memberId, "partnership", { title: listing.title, from: me.name, kind: "response" }, { entity: `req-resp:${listingId}:${me.id}` });
    await notify(
      listing.memberId,
      `New response on "${listing.title}"`,
      `From ${me.name}`,
      `/requirements?tab=mine`,
    );
  }
  await audit(me.id, "requirement.respond", `listing ${listingId}`);
  revalidatePath("/requirements");
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function reportRequirement(listingId: number, reasonInput: string) {
  const me = await requireMember();
  const reason = reasonInput.trim().slice(0, 250) || "Reported by a member — review";
  await db.listing.updateMany({
    where: { id: listingId, status: "approved" },
    data: { modNote: `Reported: ${reason}` },
  });
  await adminAlert("moderation", "Requirement reported", `Listing #${listingId} · ${reason.slice(0, 80)}`, "/admin/moderation?tab=reported", `report:listing:${listingId}`);
  await audit(me.id, "listing:report", `listing ${listingId}: ${reason}`);
  revalidatePath("/requirements");
  revalidatePath("/admin/partnerships");
  revalidatePath("/admin/marketplace");
  return { ok: true as const };
}
