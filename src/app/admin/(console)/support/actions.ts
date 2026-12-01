"use server";
import { revalidatePath } from "next/cache";
import { emailMember } from "@/lib/email";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/people";
import { TICKET_STATUS } from "@/lib/tickets";

export async function staffUpdate(id: number, fd: FormData) {
  const admin = await requireAdmin();
  const t = await db.ticket.findUnique({ where: { id } });
  if (!t) return;
  const body = String(fd.get("body") || "").trim().slice(0, 5000);
  const status = String(fd.get("status")) in TICKET_STATUS ? String(fd.get("status")) : t.status;
  const priority = ["low", "normal", "high"].includes(String(fd.get("priority"))) ? String(fd.get("priority")) : t.priority;
  if (body) await db.ticketMessage.create({ data: { ticketId: id, authorId: admin.id, staff: true, body } });
  await db.ticket.update({ where: { id }, data: { status, priority, assigneeId: t.assigneeId || admin.id, ...(body && !t.firstReplyAt ? { firstReplyAt: new Date() } : {}) } });
  if (body || status !== t.status) emailMember(t.memberId, "ticketUpdate", { ref: `T-${String(id).padStart(6, "0")}`, subject: t.subject, status: body ? undefined : TICKET_STATUS[status]?.toLowerCase() }, { entity: `ticket:${id}:${body ? `reply:${Date.now()}` : status}` });
  if (body || status !== t.status) await notify(t.memberId, `Support #${id}: ${body ? "new reply" : TICKET_STATUS[status]}`, t.subject, `/app/support/${id}`);
  await audit(admin.id, "ticket:update", `#${id} ${status}${body ? " +reply" : ""}`);
  revalidatePath(`/admin/support/${id}`);
}
