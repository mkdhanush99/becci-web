"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireMember } from "@/lib/auth";
import { TICKET_CATEGORIES } from "@/lib/tickets";

export async function createTicket(fd: FormData) {
  const m = await requireMember();
  if (!can(m, "support")) return;
  const subject = String(fd.get("subject") || "").trim().slice(0, 150), body = String(fd.get("body") || "").trim().slice(0, 5000);
  const category = TICKET_CATEGORIES.includes(String(fd.get("category"))) ? String(fd.get("category")) : TICKET_CATEGORIES[7];
  if (!subject || !body) return;
  const open = await db.ticket.count({ where: { memberId: m.id, status: { in: ["pending", "in_progress"] } } });
  if (open >= 10) return;
  const t = await db.ticket.create({ data: { memberId: m.id, subject, category, messages: { create: { authorId: m.id, body } } } });
  redirect(`/app/support/${t.id}`);
}

export async function memberReply(id: number, fd: FormData) {
  const m = await requireMember();
  const t = await db.ticket.findFirst({ where: { id, memberId: m.id } }); // own tickets only
  const body = String(fd.get("body") || "").trim().slice(0, 5000);
  if (!t || !body || t.status === "closed") return;
  await db.ticketMessage.create({ data: { ticketId: id, authorId: m.id, body } });
  await db.ticket.update({ where: { id }, data: { status: t.status === "resolved" ? "pending" : t.status } });
  revalidatePath(`/app/support/${id}`);
}
