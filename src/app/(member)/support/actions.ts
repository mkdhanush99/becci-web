"use server";
import { revalidatePath } from "next/cache";
import { adminAlert, emailMember } from "@/lib/email";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

const CATEGORIES = ["Membership", "Verification", "Digital Passport", "Referrals & Biz Connect", "Technical", "Other"];
const PRIORITIES = ["low", "normal", "high"];

export async function createTicket(input: { subject: string; category: string; priority: string; body: string }) {
  const me = await requireMember();
  const subject = input.subject.trim().slice(0, 140);
  const body = input.body.trim().slice(0, 2000);
  const category = CATEGORIES.includes(input.category) ? input.category : "Other";
  const priority = PRIORITIES.includes(input.priority) ? input.priority : "normal";

  if (!subject) return { error: "Please enter a subject." };
  if (!body) return { error: "Please describe your question or issue." };

  const ticket = await db.ticket.create({
    data: {
      memberId: me.id,
      subject,
      category,
      priority,
      status: "pending",
      messages: { create: { authorId: me.id, staff: false, body } },
    },
  });
  await audit(me.id, "ticket.create", `#${ticket.id} ${subject}`);
  await emailMember(me.id, "ticketReceived", { ref: `T-${String(ticket.id).padStart(6, "0")}`, subject }, { entity: `ticket:${ticket.id}:new` });
  await adminAlert("support", "New support ticket", `T-${String(ticket.id).padStart(6, "0")} · ${category} · ${priority} priority`, `/admin/support/${ticket.id}`, `ticket:${ticket.id}`);
  revalidatePath("/support");
  revalidatePath("/admin/support");
  return { ok: true as const, id: ticket.id };
}

export async function replyTicket(ticketId: number, bodyInput: string) {
  const me = await requireMember();
  const body = bodyInput.trim().slice(0, 2000);
  if (!body) return { error: "Reply cannot be empty." };

  const ticket = await db.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket || ticket.memberId !== me.id) return { error: "Ticket not found." };
  if (ticket.status === "closed") return { error: "This ticket is already closed." };

  await db.ticketMessage.create({ data: { ticketId, authorId: me.id, staff: false, body } });
  await db.ticket.update({ where: { id: ticketId }, data: { updatedAt: new Date() } });
  await audit(me.id, "ticket.reply", `#${ticketId}`);
  revalidatePath("/support");
  revalidatePath("/admin/support");
  return { ok: true as const };
}
