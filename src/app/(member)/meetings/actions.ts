"use server";
import { emailMember } from "@/lib/email";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { istWhen, loadState, passCode, passImage, phase, regNo, saveState } from "@/lib/events";
import { parseOneToOne, type OneToOneData, type OneToOneStatus, type RsvpChoice } from "@/lib/meetings";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function requestOneToOne(payload: {
  toId: string; title: string; dateTime: string; mode: "in_person" | "online"; location: string; agenda: string;
}) {
  const me = await requireMember();
  if (!payload.toId || payload.toId === me.id) return { error: "Select another BECCI member." };
  const title = clean(payload.title, 120) || "1:1 Business Meeting";
  const dateTime = clean(payload.dateTime, 40);
  const location = clean(payload.location, 140);
  const agenda = String(payload.agenda ?? "").trim().slice(0, 600);
  if (!dateTime) return { error: "Choose a date and time." };
  if (!location) return { error: "Enter a meeting location or video link." };

  const peer = await db.member.findUnique({ where: { id: payload.toId }, select: { id: true, name: true } });
  if (!peer) return { error: "Member not found." };

  const recent = await db.auditLog.count({ where: { actorId: me.id, action: "meeting.request", at: { gt: new Date(Date.now() - 86400_000) } } });
  if (recent >= 15) return { error: "Daily meeting request limit reached." };

  const body: OneToOneData = {
    fromId: me.id, toId: peer.id, fromName: me.name, toName: peer.name,
    dateTime, mode: payload.mode === "online" ? "online" : "in_person", location, agenda, status: "REQUESTED",
  };
  const post = await db.post.create({
    data: { kind: "MEETING_1TO1", title, body: JSON.stringify(body), link: `${me.id}:${peer.id}` },
  });
  emailMember(peer.id, "meeting", { title, when: dateTime.replace("T", " "), venue: "See details in the portal", change: "invited" }, { entity: `mtg:${me.id}:${dateTime}` });
  await notify(peer.id, `${me.name} requested a 1:1 meeting`, `${title} · ${dateTime.replace("T", " ")}`, "/meetings");
  await audit(me.id, "meeting.request", `1:1 ${post.id} -> ${peer.id}`);
  revalidatePath("/meetings");
  return { ok: true as const };
}

export async function updateOneToOne(id: number, status: OneToOneStatus) {
  const me = await requireMember();
  const post = await db.post.findFirst({ where: { id, kind: "MEETING_1TO1" } });
  const parsed = post ? parseOneToOne(post) : null;
  if (!post || !parsed) return { error: "Meeting not found." };
  if (parsed.fromId !== me.id && parsed.toId !== me.id) return { error: "Not allowed." };
  if (status === "CONFIRMED" && parsed.toId !== me.id) return { error: "Only the recipient can confirm." };

  const next: OneToOneData = { ...parsed, status };
  await db.post.update({ where: { id }, data: { body: JSON.stringify(next) } });
  const otherId = parsed.fromId === me.id ? parsed.toId : parsed.fromId;
  if (status === "CONFIRMED" || status === "CANCELLED") emailMember(otherId, "meeting", { title: parsed.title, when: String(parsed.dateTime ?? "").replace("T", " "), venue: parsed.location || "See details in the portal", change: status === "CONFIRMED" ? "confirmed" : "cancelled" }, { entity: `mtg:${id}:${status}` });
  await notify(otherId, `1:1 meeting ${status.toLowerCase()}`, `${me.name}: ${parsed.title}`, "/meetings");
  await audit(me.id, `meeting.${status.toLowerCase()}`, `1:1 ${id}`);
  revalidatePath("/meetings");
  return { ok: true as const };
}

export async function setEventRsvp(eventId: number, choice: RsvpChoice) {
  const me = await requireMember();
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev) return { error: "Event not found." };
  const ph = phase(ev);
  if (ph === "cancelled") return { error: "This event was cancelled." };
  if (ph === "ended") return { error: "This event has ended." };

  const { post, state } = await loadState(eventId);
  if (state.attendance[me.id] && choice !== "GOING") return { error: "You are already checked in to this event." };
  const was = state.rsvps[me.id];
  state.rsvps[me.id] = choice;
  await saveState(eventId, post?.id, state);
  await audit(me.id, `event.rsvp_${choice.toLowerCase()}`, `event:${eventId}`);
  // Registration: the entry pass (signed QR reference) by email. Cancelling a registration tells the member it is done.
  if (choice === "GOING" && was !== "GOING") {
    const code = passCode(eventId, me.id);
    emailMember(me.id, "eventTicket", { event: ev.title, when: istWhen(ev.date), venue: ev.location, regNo: regNo(eventId, me.id), qrSrc: passImage(code) }, { entity: `ticket:${eventId}:${Date.now()}` });
    await notify(me.id, `Registered: ${ev.title}`, "Your entry pass is ready. Show it at the registration desk.", `/meetings/pass/${eventId}`);
  }
  if (was === "GOING" && choice !== "GOING") await notify(me.id, `Registration cancelled: ${ev.title}`, "Your entry pass no longer works. You can register again before the event.", "/meetings?tab=calendar");
  revalidatePath("/meetings");
  revalidatePath("/admin/meetings");
  return { ok: true as const };
}

export async function checkInEventQr(eventId: number, token: string, skipRevalidate = false) {
  const me = await requireMember();
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev) return { error: "Event not found." };
  if (ev.cancelledAt) return { error: "This event was cancelled." };
  if (phase(ev) === "upcoming") return { error: "Check-in opens on the day of the event." };
  const { post, state } = await loadState(eventId);
  if (!post) return { error: "Meeting QR session not found." };
  if (!token || state.qrToken !== token) return { error: "Invalid or expired QR check-in token." };

  if (!state.attendance[me.id]) state.attendance[me.id] = { name: me.name, at: new Date().toISOString(), method: "qr" };
  if (!state.rsvps[me.id]) state.rsvps[me.id] = "GOING";
  await saveState(eventId, post.id, state);
  await audit(me.id, "event.qr_checkin", `event:${eventId}`);
  if (!skipRevalidate) {
    revalidatePath("/meetings");
    revalidatePath("/admin/meetings");
  }
  return { ok: true as const };
}
