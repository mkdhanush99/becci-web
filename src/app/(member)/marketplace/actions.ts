"use server";
// Marketplace & B2B Commerce — Phase 2 server actions.
// All mutations require an authenticated member, validate on the server, rate-limit, and audit.
import { revalidatePath } from "next/cache";
import { adminAlert, emailMember } from "@/lib/email";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { parseRfqMeta, type RfqQuoteMeta } from "@/lib/marketplace";

const DAY = 86400_000;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function toggleSaveMarketItem(itemId: string) {
  const me = await requireMember();
  const id = clean(itemId, 60);
  if (!id) return { error: "Invalid item." };
  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const list = Array.isArray(bdp.savedMarketItems) ? bdp.savedMarketItems.filter((x): x is string => typeof x === "string") : [];
  const exists = list.includes(id);
  const next = exists ? list.filter((x) => x !== id) : [...list, id];

  await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, savedMarketItems: next } }) } });
  await audit(me.id, exists ? "market.item_unsaved" : "market.item_saved", id);
  revalidatePath("/marketplace");
  return { ok: true as const, saved: !exists, savedIds: next };
}

export async function toggleSaveSupplier(bizId: string) {
  const me = await requireMember();
  const id = clean(bizId, 60);
  if (!id) return { error: "Invalid supplier." };
  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const list = Array.isArray(bdp.savedSuppliers) ? bdp.savedSuppliers.filter((x): x is string => typeof x === "string") : [];
  const exists = list.includes(id);
  const next = exists ? list.filter((x) => x !== id) : [...list, id];

  await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, savedSuppliers: next } }) } });
  await audit(me.id, exists ? "market.supplier_unsaved" : "market.supplier_saved", id);
  revalidatePath("/marketplace");
  return { ok: true as const, saved: !exists, savedIds: next };
}

export async function sendMarketEnquiry(payload: {
  itemId: string; quantity?: string; expectedDate?: string; deliveryLocation?: string; message: string;
}) {
  const me = await requireMember();
  const msg = String(payload.message ?? "").trim().slice(0, 1000);
  if (msg.length < 10) return { error: "Please describe your requirement (at least 10 characters)." };

  const item = await db.catalogueItem.findFirst({ where: { id: payload.itemId, visibility: { in: ["public", "members"] } } });
  if (!item) return { error: "Listing not found." };
  const biz = await db.business.findFirst({ where: { id: item.businessId, archivedAt: null } });
  if (!biz) return { error: "Supplier not found." };
  if (biz.memberId === me.id) return { error: "You cannot send an enquiry to your own business." };

  const today = await db.listing.count({ where: { memberId: me.id, kind: "ENQUIRY", createdAt: { gt: new Date(Date.now() - DAY) } } });
  if (today >= 15) return { error: "Daily enquiry limit reached. Try again tomorrow." };

  const meta: RfqQuoteMeta = {
    type: "ENQUIRY",
    targetBusinessId: biz.id,
    targetBusinessName: biz.name,
    targetItemId: item.id,
    targetItemName: item.name,
    deliveryLocation: clean(payload.deliveryLocation, 120),
    expectedDate: clean(payload.expectedDate, 20),
    workflowStatus: "OPEN",
  };

  await db.listing.create({
    data: {
      memberId: me.id,
      kind: "ENQUIRY",
      title: `Enquiry: ${item.name}`,
      description: JSON.stringify({ text: msg, meta }),
      category: item.groupName || item.kind,
      location: meta.deliveryLocation || "",
      quantity: clean(payload.quantity, 60),
      status: "approved",
    },
  });
  emailMember(biz.memberId, "marketEnquiry", { item: item.name }, { entity: `enq:${item.id}:${me.id}:${new Date().toISOString().slice(0, 13)}` });
  await notify(biz.memberId, `New marketplace enquiry for ${item.name}`, `${me.name}: ${msg.slice(0, 100)}`, "/marketplace?tab=enquiries");
  await audit(me.id, "market.enquiry_send", `${item.id} -> ${biz.id}`);
  revalidatePath("/marketplace");
  return { ok: true as const };
}

export async function submitRfq(payload: {
  title: string; category: string; quantity: string; specs: string;
  deliveryLocation: string; expectedDate: string; budget?: string; targetBusinessId?: string;
}) {
  const me = await requireMember();
  const title = clean(payload.title, 140);
  const category = clean(payload.category, 80) || "General";
  const quantity = clean(payload.quantity, 80);
  const specs = String(payload.specs ?? "").trim().slice(0, 1200);
  const deliveryLocation = clean(payload.deliveryLocation, 120);
  const expectedDate = clean(payload.expectedDate, 20);
  const budget = clean(payload.budget, 60);

  if (title.length < 4) return { error: "Enter a title for your request (at least 4 characters)." };
  if (!quantity) return { error: "Enter the required quantity or scope." };
  if (specs.length < 10) return { error: "Provide product or service specifications (at least 10 characters)." };
  if (!deliveryLocation) return { error: "Enter the delivery location." };

  const today = await db.listing.count({ where: { memberId: me.id, kind: "RFQ", createdAt: { gt: new Date(Date.now() - DAY) } } });
  if (today >= 10) return { error: "You can send 10 quote requests a day. Try again tomorrow." };

  let targetBiz: { id: string; memberId: string; name: string } | null = null;
  if (payload.targetBusinessId) {
    targetBiz = await db.business.findFirst({ where: { id: payload.targetBusinessId, archivedAt: null }, select: { id: true, memberId: true, name: true } });
  }

  const meta: RfqQuoteMeta = {
    type: "RFQ",
    targetBusinessId: targetBiz?.id,
    targetBusinessName: targetBiz?.name,
    specs,
    deliveryLocation,
    expectedDate,
    workflowStatus: "OPEN",
  };

  await db.listing.create({
    data: {
      memberId: me.id,
      kind: "RFQ",
      title,
      description: JSON.stringify({ text: specs, meta }),
      category,
      location: deliveryLocation,
      quantity,
      budget,
      status: "approved",
    },
  });
  if (targetBiz && targetBiz.memberId !== me.id) {
    emailMember(targetBiz.memberId, "marketEnquiry", { item: `RFQ: ${title}` }, { entity: `rfq:${me.id}:${title}` });
    await notify(targetBiz.memberId, `New RFQ: ${title}`, `${me.name} requested a quote (${quantity}).`, "/marketplace?tab=enquiries");
  }
  await audit(me.id, "market.rfq_submit", title);
  revalidatePath("/marketplace");
  return { ok: true as const };
}

export async function replyMarketEnquiry(listingId: number, payload: { price?: string; leadTime?: string; notes: string }) {
  const me = await requireMember();
  const notes = String(payload.notes ?? "").trim().slice(0, 800);
  if (notes.length < 4) return { error: "Write a response or quotation note (at least 4 characters)." };

  const l = await db.listing.findFirst({ where: { id: listingId, kind: { in: ["ENQUIRY", "RFQ"] }, status: "approved" } });
  if (!l) return { error: "This enquiry or quote request was not found." };

  const { text, meta } = parseRfqMeta(l.description);
  const replyBody = JSON.stringify({
    price: clean(payload.price, 60),
    leadTime: clean(payload.leadTime, 60),
    notes,
  });

  await db.listingReply.create({ data: { listingId, fromId: me.id, body: replyBody } });
  if (meta.workflowStatus === "OPEN") {
    await db.listing.update({
      where: { id: listingId },
      data: { description: JSON.stringify({ text, meta: { ...meta, workflowStatus: "QUOTED" } }) },
    });
  }
  if (l.memberId !== me.id) {
    emailMember(l.memberId, "rfqResponse", { title: l.title }, { entity: `quote:${l.id}:${me.id}` });
    await notify(l.memberId, `New quote/reply on "${l.title}"`, `${me.name}: ${notes.slice(0, 100)}`, "/marketplace?tab=enquiries");
  }
  await audit(me.id, "market.enquiry_reply", `listing ${listingId}`);
  revalidatePath("/marketplace");
  return { ok: true as const };
}

export async function updateEnquiryStatus(listingId: number, status: "ACCEPTED" | "CLOSED") {
  const me = await requireMember();
  const l = await db.listing.findFirst({ where: { id: listingId, memberId: me.id } });
  if (!l) return { error: "Only the buyer can update this enquiry status." };

  const { text, meta } = parseRfqMeta(l.description);
  await db.listing.update({
    where: { id: listingId },
    data: {
      description: JSON.stringify({ text, meta: { ...meta, workflowStatus: status } }),
      ...(status === "CLOSED" ? { status: "closed" } : {}),
    },
  });
  await audit(me.id, `market.enquiry_${status.toLowerCase()}`, `listing ${listingId}`);
  revalidatePath("/marketplace");
  return { ok: true as const };
}

export async function reportMarketItem(itemId: string, reason: string) {
  const me = await requireMember();
  const r = clean(reason, 300);
  if (r.length < 5) return { error: "Please state why you are reporting this listing (at least 5 characters)." };

  const item = await db.catalogueItem.findUnique({ where: { id: itemId }, select: { id: true, name: true } });
  if (!item) return { error: "Listing not found." };

  await db.post.create({
    data: { kind: "MARKET_MOD", title: item.id, body: `REPORTED: ${r}`, link: `${me.id}:${item.name}` },
  });
  await audit(me.id, "market.item_reported", `${item.id}: ${r}`);
  adminAlert("moderation", "Marketplace listing reported", `${item.name.slice(0, 80)} · ${r.slice(0, 80)}`, "/admin/moderation?tab=reported", `report:catalogue:${item.id}`);
  revalidatePath("/marketplace");
  revalidatePath("/admin/marketplace");
  return { ok: true as const };
}
