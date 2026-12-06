"use server";
// Chapter events (admin). Membership operations permission (Super admin, Membership officer); every change audited.
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { cancelEvent, checkInByPass, checkInMember, fromIstInput, type CheckIn } from "@/lib/events";

export type EState = { error?: string; values?: Record<string, string> } | null;
const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const refresh = (id?: number) => { revalidatePath("/admin/meetings"); if (id) revalidatePath(`/admin/meetings/${id}`); revalidatePath("/meetings"); };

export async function createEventAction(_: EState, fd: FormData): Promise<EState> {
  const a = await requireAdmin("operations");
  const values = { title: s(fd, "title", 140), date: s(fd, "date", 16), location: s(fd, "location", 140), description: String(fd.get("description") ?? "").trim().slice(0, 800), chapterId: s(fd, "chapterId", 10) };
  const fail = (error: string) => ({ error, values });
  if (values.title.length < 4) return fail("Enter a title (at least 4 characters).");
  const date = fromIstInput(values.date);
  if (!date) return fail("Choose the date and start time.");
  if (date.getTime() < Date.now()) return fail("The start time is in the past.");
  if (values.location.length < 3) return fail("Enter the venue or the online meeting link.");
  const chapter = values.chapterId ? await db.chapter.findFirst({ where: { id: Number(values.chapterId), status: { not: "closed" } } }) : null;
  if (values.chapterId && !chapter) return fail("Choose an open chapter, or BECCI-wide.");
  const ev = await db.event.create({ data: { title: values.title, date, location: values.location, description: values.description, membersOnly: true, chapterId: chapter?.id ?? null } });
  await db.post.create({ data: { kind: "EVENT_RSVP", title: `event:${ev.id}`, body: JSON.stringify({ rsvps: {}, attendance: {}, qrToken: randomBytes(8).toString("hex") }), link: String(ev.id) } });
  await audit(a.id, "event.create", `event:${ev.id}`, chapter ? `${values.title} (${chapter.name})` : values.title);
  if (chapter) revalidatePath(`/chapters/${chapter.slug}`);
  refresh();
  redirect(`/admin/meetings/${ev.id}?done=created`);
}

export async function checkInPassAction(eventId: number, _: CheckIn | null, fd: FormData): Promise<CheckIn> {
  const a = await requireAdmin("operations");
  const r = await checkInByPass(a.id, eventId, s(fd, "pass", 100));
  if (r.ok) refresh(eventId);
  return r;
}

export async function checkInManualAction(eventId: number, memberId: string) {
  const a = await requireAdmin("operations");
  await checkInMember(a.id, eventId, memberId, "admin");
  refresh(eventId);
}

export async function cancelEventAction(eventId: number, _: EState, fd: FormData): Promise<EState> {
  const a = await requireAdmin("operations");
  const reason = s(fd, "reason", 300);
  if (reason.length < 4) return { error: "Tell members why the event is cancelled.", values: { reason } };
  await cancelEvent(a.id, eventId, reason);
  refresh(eventId);
  redirect(`/admin/meetings/${eventId}?done=cancelled`);
}

export async function enableQrAction(eventId: number) {
  const a = await requireAdmin("operations");
  const has = await db.post.findFirst({ where: { kind: "EVENT_RSVP", title: `event:${eventId}` } });
  if (!has) {
    await db.post.create({ data: { kind: "EVENT_RSVP", title: `event:${eventId}`, body: JSON.stringify({ rsvps: {}, attendance: {}, qrToken: randomBytes(8).toString("hex") }), link: String(eventId) } });
    await audit(a.id, "event.qr_enable", `event:${eventId}`);
  }
  refresh(eventId);
}
