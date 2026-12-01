"use server";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/people";
import { parseEventMeta, parseEventReg } from "@/lib/events";

export async function createEvent(fd: FormData) {
  const admin = await requireAdmin();
  const title = String(fd.get("title") || "").trim().slice(0, 140);
  const dateStr = String(fd.get("date") || "");
  const location = String(fd.get("location") || "").trim().slice(0, 140);
  const description = String(fd.get("description") || "").trim().slice(0, 800);
  const capacity = Math.max(0, Math.round(Number(fd.get("capacity")) || 0));
  if (!title || !dateStr || !location) return;

  const ev = await db.event.create({
    data: { title, date: new Date(dateStr), location, description, membersOnly: true },
  });
  await db.post.create({
    data: {
      kind: "EVENT_META",
      title: `eventmeta:${ev.id}`,
      link: String(ev.id),
      body: JSON.stringify({ capacity, cancelled: false }),
    },
  });
  await audit(admin.id, "event.create", `event ${ev.id}: ${title} (cap ${capacity})`);
  revalidatePath("/admin/events");
  revalidatePath("/chapter-events");
}

export async function toggleEventCancelled(fd: FormData) {
  const admin = await requireAdmin();
  const eventId = Number(fd.get("eventId"));
  const cancelled = fd.get("cancelled") === "1";
  if (!Number.isInteger(eventId) || eventId <= 0) return;

  const existing = await db.post.findFirst({ where: { kind: "EVENT_META", link: String(eventId) } });
  const prev = parseEventMeta(existing?.body);
  const nextBody = JSON.stringify({ ...prev, cancelled });

  if (existing) {
    await db.post.update({ where: { id: existing.id }, data: { body: nextBody } });
  } else {
    await db.post.create({
      data: { kind: "EVENT_META", title: `eventmeta:${eventId}`, link: String(eventId), body: nextBody },
    });
  }

  if (cancelled) {
    const regPosts = await db.post.findMany({ where: { kind: "EVENT_REG", link: String(eventId) } });
    const memberIds = [...new Set(regPosts.map((p) => parseEventReg(p.body)).filter((r) => r && r.status !== "CANCELLED").map((r) => r!.memberId))];
    for (const mid of memberIds) {
      await notify(mid, "Event cancelled", `Event #${eventId} has been cancelled by the secretariat.`, "/chapter-events");
    }
  }

  await audit(admin.id, cancelled ? "event.cancel" : "event.reopen", `event ${eventId}`);
  revalidatePath("/admin/events");
  revalidatePath("/chapter-events");
}

export async function markRegAttended(fd: FormData) {
  const admin = await requireAdmin();
  const postId = Number(fd.get("postId"));
  if (!Number.isInteger(postId) || postId <= 0) return;

  const p = await db.post.findFirst({ where: { id: postId, kind: "EVENT_REG" } });
  const r = parseEventReg(p?.body);
  if (!p || !r) return;

  await db.post.update({
    where: { id: postId },
    data: { body: JSON.stringify({ ...r, status: "ATTENDED", attendedAt: new Date().toISOString() }) },
  });
  await audit(admin.id, "event.attendance_mark", `event ${r.eventId}: ${r.attendeeName}`);
  revalidatePath("/admin/events");
  revalidatePath("/chapter-events");
}
