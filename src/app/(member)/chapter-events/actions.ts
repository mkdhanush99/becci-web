"use server";
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEventMeta, parseEventReg } from "@/lib/events";

export async function registerForEvent(eventId: number) {
  const me = await requireMember();
  const [ev, metaPost, regPosts] = await Promise.all([
    db.event.findUnique({ where: { id: eventId } }),
    db.post.findFirst({ where: { kind: "EVENT_META", link: String(eventId) } }),
    db.post.findMany({ where: { kind: "EVENT_REG", link: String(eventId) } }),
  ]);
  if (!ev) return { error: "Event not found." };

  const meta = parseEventMeta(metaPost?.body);
  if (meta.cancelled) return { error: "This event has been cancelled." };

  const regs = regPosts.map((p) => ({ id: p.id, r: parseEventReg(p.body) })).filter((x) => x.r);
  const activeCount = regs.filter((x) => x.r!.status !== "CANCELLED").length;
  if (meta.capacity > 0 && activeCount >= meta.capacity) {
    return { error: "Event capacity is full." };
  }

  const existing = regs.find((x) => x.r!.memberId === me.id && x.r!.attendeeType === "MEMBER");
  if (existing && existing.r!.status !== "CANCELLED") {
    return { error: "You are already registered for this event." };
  }

  const payload = {
    eventId,
    memberId: me.id,
    attendeeName: me.name,
    attendeeType: "MEMBER" as const,
    status: "REGISTERED" as const,
    registeredAt: new Date().toISOString(),
  };

  if (existing) {
    await db.post.update({ where: { id: existing.id }, data: { body: JSON.stringify(payload) } });
  } else {
    await db.post.create({
      data: { kind: "EVENT_REG", title: `eventreg:${eventId}:${me.id}`, link: String(eventId), body: JSON.stringify(payload) },
    });
  }
  await audit(me.id, "event.register", `event ${eventId}`);
  revalidatePath("/chapter-events");
  revalidatePath("/admin/events");
  return { ok: true as const };
}

export async function cancelEventRegistration(eventId: number) {
  const me = await requireMember();
  const regPosts = await db.post.findMany({ where: { kind: "EVENT_REG", link: String(eventId) } });
  for (const p of regPosts) {
    const r = parseEventReg(p.body);
    if (r && r.memberId === me.id && r.attendeeType === "MEMBER" && r.status === "REGISTERED") {
      await db.post.update({ where: { id: p.id }, data: { body: JSON.stringify({ ...r, status: "CANCELLED" }) } });
      await audit(me.id, "event.cancel_reg", `event ${eventId}`);
    }
  }
  revalidatePath("/chapter-events");
  revalidatePath("/admin/events");
  return { ok: true as const };
}

export async function registerVisitorForEvent(eventId: number, nameInput: string, mobileInput: string) {
  const me = await requireMember();
  const attendeeName = nameInput.trim().slice(0, 100);
  const visitorMobile = mobileInput.replace(/\D/g, "").slice(-10);
  if (!attendeeName || visitorMobile.length !== 10) return { error: "Valid visitor name and 10-digit mobile are required." };

  const [ev, metaPost, regPosts] = await Promise.all([
    db.event.findUnique({ where: { id: eventId } }),
    db.post.findFirst({ where: { kind: "EVENT_META", link: String(eventId) } }),
    db.post.findMany({ where: { kind: "EVENT_REG", link: String(eventId) } }),
  ]);
  if (!ev) return { error: "Event not found." };
  const meta = parseEventMeta(metaPost?.body);
  if (meta.cancelled) return { error: "This event has been cancelled." };

  const activeCount = regPosts.map((p) => parseEventReg(p.body)).filter((r) => r && r.status !== "CANCELLED").length;
  if (meta.capacity > 0 && activeCount >= meta.capacity) return { error: "Event capacity is full." };

  await db.post.create({
    data: {
      kind: "EVENT_REG",
      title: `eventreg:${eventId}:v:${visitorMobile}`,
      link: String(eventId),
      body: JSON.stringify({
        eventId,
        memberId: me.id,
        attendeeName,
        attendeeType: "VISITOR",
        visitorMobile,
        status: "REGISTERED",
        registeredAt: new Date().toISOString(),
      }),
    },
  });
  await audit(me.id, "event.visitor_register", `event ${eventId}: ${attendeeName}`);
  revalidatePath("/chapter-events");
  revalidatePath("/admin/events");
  return { ok: true as const };
}
