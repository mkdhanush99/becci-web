"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, can, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { KINDS } from "@/lib/market";
import { SECTORS } from "@/lib/org";

export async function createListing(fd: FormData) {
  const m = await requireMember();
  if (!can(m, "marketplace")) return;
  const s = (k: string, n = 200) => String(fd.get(k) || "").trim().slice(0, n);
  const kind = s("kind") in KINDS ? s("kind") : "SELL";
  const title = s("title", 150), description = s("description", 3000);
  if (!title || !description) return;
  const since = new Date(Date.now() - 7 * 86400_000);
  const [today, dupe] = await Promise.all([
    db.listing.count({ where: { memberId: m.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } }),
    db.listing.findFirst({ where: { memberId: m.id, title, createdAt: { gt: since } } }),
  ]);
  if (today >= 5 || dupe) redirect("/app/marketplace?err=limit");
  await db.listing.create({ data: { memberId: m.id, kind, title, description, category: SECTORS.includes(s("category")) ? s("category") : "Other", location: s("location"), quantity: s("quantity"), budget: s("budget") } });
  redirect("/app/marketplace?posted=1");
}

export async function replyListing(id: number, fd: FormData) {
  const m = await requireMember();
  if (!can(m, "marketplace")) return;
  const l = await db.listing.findFirst({ where: { id, status: "approved" } });
  const body = String(fd.get("body") || "").trim().slice(0, 2000);
  if (!l || !body) return;
  const recent = await db.listingReply.count({ where: { fromId: m.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 20) return;
  await db.listingReply.create({ data: { listingId: id, fromId: m.id, body } });
  if (l.memberId !== m.id) await notify(l.memberId, `New enquiry on “${l.title}”`, `From ${m.name}`, `/app/marketplace/${id}`);
  revalidatePath(`/app/marketplace/${id}`);
}

export async function closeListing(id: number) {
  const m = await requireMember();
  await db.listing.updateMany({ where: { id, memberId: m.id }, data: { status: "closed" } });
  revalidatePath("/app/marketplace");
}

export async function reportListing(id: number) {
  const m = await requireMember();
  await audit(m.id, "listing:report", `listing ${id}`);
  await db.listing.updateMany({ where: { id, status: "approved" }, data: { modNote: "Reported by a member — review" } });
  redirect(`/app/marketplace/${id}?reported=1`);
}
