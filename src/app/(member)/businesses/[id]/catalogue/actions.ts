"use server";
// Catalogue mutations (H1–H4). Owner-checked through the business; every change audited.
import { revalidatePath } from "next/cache";
import { saveBusinessData } from "@/lib/save-json";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import {
  AVAILABILITY, DURATIONS, MAX_GROUPS, MAX_ITEMS, MAX_PHOTOS, PRODUCT_PRICING, SERVICE_CATEGORIES, SERVICE_PRICING, UNITS, parseAmount, parseItem,
  type ItemData, type ItemKind, type ItemVis, type PriceMode,
} from "@/lib/catalogue";

export type ItemResult = { errors?: Record<string, string>; values?: Record<string, string>; ok?: boolean } | null;
const VIS: ItemVis[] = ["public", "members", "private"];
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const vis = (v: unknown, d: ItemVis): ItemVis => (VIS.includes(v as ItemVis) ? (v as ItemVis) : d);

async function biz(bizId: string) {
  const me = await requireMember();
  const b = await ownBusiness(me.id, bizId);
  if (!b || b.archivedAt) redirect("/businesses");
  return { me, b };
}
async function item(bizId: string, itemId: string) {
  const { me, b } = await biz(bizId);
  const it = await db.catalogueItem.findFirst({ where: { id: itemId, businessId: b.id } });
  if (!it) throw new Error("Item not found");
  return { me, b, it };
}
const done = (bizId: string) => { revalidatePath(`/businesses/${bizId}/catalogue`, "layout"); revalidatePath("/businesses"); };

function pricing(fd: FormData, modes: { value: PriceMode }[], e: Record<string, string>): ItemData["price"] {
  const mode = String(fd.get("priceMode") ?? "") as PriceMode;
  if (!modes.some((m) => m.value === mode)) { e.priceMode = "Choose how the price is shown."; return undefined; }
  if (mode === "range") {
    const from = parseAmount(fd.get("priceFrom")), to = parseAmount(fd.get("priceTo"));
    if (from == null) e.priceFrom = "Enter the lowest price in rupees.";
    if (to == null) e.priceTo = "Enter the highest price in rupees.";
    if (from != null && to != null && to < from) e.priceTo = "The highest price must be more than the lowest.";
    return { mode, from: from ?? undefined, to: to ?? undefined };
  }
  if (["fixed", "from", "per_person"].includes(mode)) {
    const amount = parseAmount(fd.get("priceAmount"));
    if (amount == null) e.priceAmount = "Enter the price in rupees.";
    return { mode, amount: amount ?? undefined };
  }
  return { mode };
}
const echo = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v).slice(0, 2000)]));

async function upsert(me: { id: string }, bizId: string, kind: ItemKind, itemId: string | null, name: string, groupName: string, visibility: ItemVis, featured: boolean, d: ItemData) {
  if (itemId) {
    const existing = await db.catalogueItem.findFirst({ where: { id: itemId, businessId: bizId, kind } });
    if (!existing) throw new Error("Item not found");
    await db.catalogueItem.update({ where: { id: itemId }, data: { name, groupName, visibility, featured, data: JSON.stringify({ ...parseItem(existing.data), ...d }) } });
    await audit(me.id, `catalogue.${kind}_update`, `item ${itemId}`);
    return itemId;
  }
  const count = await db.catalogueItem.count({ where: { businessId: bizId } });
  if (count >= MAX_ITEMS) throw new Error(`A business can list up to ${MAX_ITEMS} items.`);
  const last = await db.catalogueItem.findFirst({ where: { businessId: bizId, kind }, orderBy: { position: "desc" } });
  const it = await db.catalogueItem.create({ data: { businessId: bizId, kind, name, groupName, visibility, featured, position: (last?.position ?? -1) + 1, data: JSON.stringify(d) } });
  await audit(me.id, `catalogue.${kind}_create`, `item ${it.id}`);
  return it.id;
}

/** H2 — product drawer. Returns errors (with echoed values) or ok; the client closes the drawer. */
export async function saveProduct(bizId: string, itemId: string | null, _: ItemResult, fd: FormData): Promise<ItemResult> {
  const { me, b } = await biz(bizId);
  const e: Record<string, string> = {};
  const name = clean(fd.get("name"), 120);
  if (name.length < 2) e.name = "Enter the product name.";
  const groups = b.d.catalogueGroups ?? [];
  const group = clean(fd.get("group"), 60);
  const price = pricing(fd, PRODUCT_PRICING, e);
  const unit = String(fd.get("unit") ?? ""), availability = String(fd.get("availability") ?? "in_stock");
  const photoIds = fd.getAll("photo").map(String).filter(Boolean).slice(0, MAX_PHOTOS);
  const owned = photoIds.length ? await db.document.findMany({ where: { id: { in: photoIds }, memberId: me.id, kind: "catalogue_photo" }, select: { id: true } }) : [];
  if (Object.keys(e).length) return { errors: e, values: echo(fd) };
  const d: ItemData = {
    sku: clean(fd.get("sku"), 40), unit: UNITS.includes(unit) ? unit : "", minOrder: clean(fd.get("minOrder"), 60), price,
    availability: AVAILABILITY.some((a) => a.value === availability) ? (availability as ItemData["availability"]) : "in_stock",
    seasonal: fd.get("seasonal") === "on", enquiry: fd.get("enquiry") === "on", priceVis: vis(fd.get("priceVis"), "public"),
    photos: photoIds.filter((id) => owned.some((o) => o.id === id)),
  };
  try { await upsert(me, b.id, "product", itemId, name, groups.includes(group) ? group : "", vis(fd.get("visibility"), "public"), fd.get("featured") === "on", d); }
  catch (x) { return { errors: { name: (x as Error).message }, values: echo(fd) }; }
  done(b.id);
  return { ok: true };
}

/** H3 — service page form. */
export async function saveService(bizId: string, itemId: string | null, _: ItemResult, fd: FormData): Promise<ItemResult> {
  const { me, b } = await biz(bizId);
  const e: Record<string, string> = {};
  const name = clean(fd.get("name"), 120);
  if (name.length < 2) e.name = "Enter the service name.";
  const category = String(fd.get("category") ?? "");
  if (!SERVICE_CATEGORIES.includes(category)) e.category = "Choose a category.";
  const area = clean(fd.get("serviceArea"), 80);
  if (!area) e.serviceArea = "Choose where you provide this service.";
  const price = pricing(fd, SERVICE_PRICING, e);
  const duration = String(fd.get("duration") ?? "");
  if (Object.keys(e).length) return { errors: e, values: echo(fd) };
  const d: ItemData = {
    category, shortDesc: clean(fd.get("shortDesc"), 160), duration: DURATIONS.includes(duration) ? duration : "", serviceArea: area, price,
    enquiry: fd.get("enquiry") === "on", priceVis: vis(fd.get("priceVis"), "public"),
  };
  try { await upsert(me, b.id, "service", itemId, name, "", vis(fd.get("visibility"), "public"), fd.get("featured") === "on", d); }
  catch (x) { return { errors: { name: (x as Error).message }, values: echo(fd) }; }
  done(b.id);
  redirect(`/businesses/${b.id}/catalogue?tab=services`);
}

/** H1 row actions. */
export async function toggleFeatured(bizId: string, itemId: string) {
  const { me, it } = await item(bizId, itemId);
  await db.catalogueItem.update({ where: { id: it.id }, data: { featured: !it.featured } });
  await audit(me.id, "catalogue.featured", `item ${it.id}`);
  done(bizId);
}
export async function setItemVisibility(bizId: string, itemId: string, v: ItemVis) {
  if (!VIS.includes(v)) return;
  const { me, it } = await item(bizId, itemId);
  await db.catalogueItem.update({ where: { id: it.id }, data: { visibility: v } });
  await audit(me.id, `catalogue.visibility_${v}`, `item ${it.id}`);
  done(bizId);
}
export async function moveItem(bizId: string, itemId: string, dir: -1 | 1) {
  const { me, it } = await item(bizId, itemId);
  const list = await db.catalogueItem.findMany({ where: { businessId: it.businessId, kind: it.kind }, orderBy: { position: "asc" } });
  const i = list.findIndex((x) => x.id === it.id), j = i + (dir < 0 ? -1 : 1);
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((x, k) => db.catalogueItem.update({ where: { id: x.id }, data: { position: k } })));
  await audit(me.id, "catalogue.reorder", `item ${it.id}`);
  done(bizId);
}
export async function deleteItem(bizId: string, itemId: string) {
  const { me, it } = await item(bizId, itemId);
  await db.catalogueItem.delete({ where: { id: it.id } });
  await audit(me.id, `catalogue.${it.kind}_delete`, `item ${it.id} ${it.name.slice(0, 40)}`);
  done(bizId);
}

/** H4 — groups and order for products. `order` lists every product id in display order with its group. */
export async function saveCatalogueOrder(bizId: string, groups: string[], order: { id: string; group: string }[]) {
  const { me, b } = await biz(bizId);
  const g = [...new Set((Array.isArray(groups) ? groups : []).map((x) => clean(x, 60)).filter(Boolean))].slice(0, MAX_GROUPS);
  const items = await db.catalogueItem.findMany({ where: { businessId: b.id, kind: "product" }, select: { id: true } });
  const ids = new Set(items.map((x) => x.id));
  const seen = new Set<string>();
  const clean2 = (Array.isArray(order) ? order : []).filter((o) => ids.has(o.id) && !seen.has(o.id) && seen.add(o.id));
  for (const x of items) if (!seen.has(x.id)) clean2.push({ id: x.id, group: "" });
  await saveBusinessData(b.id, b.data, { ...b.d, catalogueGroups: g });
  await db.$transaction([
    ...clean2.map((o, k) => db.catalogueItem.update({ where: { id: o.id }, data: { position: k, groupName: g.includes(o.group) ? o.group : "" } })),
  ]);
  await audit(me.id, "catalogue.manage", `business ${b.id}`);
  done(b.id);
  redirect(`/businesses/${b.id}/catalogue`);
}
