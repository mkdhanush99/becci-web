"use server";
import { emailMember } from "@/lib/email";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { istWhen, loadState, passCode, passImage, phase, regNo, saveState } from "@/lib/events";
import type { RsvpChoice } from "@/lib/meetings";
import * as one from "@/lib/one-to-one";
import type { MeetingInput } from "@/lib/one-to-one";


type R = { ok: true } | { error: string; field?: string };
const done = <T extends R>(r: T) => { if ("ok" in r) { revalidatePath("/meetings"); revalidatePath("/biz-connect"); } return r; };

export async function requestMeeting(i: MeetingInput) {
  const me = await requireMember();
  return done(await one.requestMeeting(me, i));
}
export async function answerMeeting(id: string, answer: "accept" | "decline", note = "") {
  const me = await requireMember();
  return done(await one.respond(me, id, answer, note));
}
export async function proposeMeetingTime(id: string, i: { date: string; time: string; minutes: number; mode?: string; place?: string }) {
  const me = await requireMember();
  return done(await one.propose(me, id, i));
}
export async function cancelMeeting(id: string, note: string) {
  const me = await requireMember();
  return done(await one.cancelMeeting(me, id, note));
}
export async function markMeetingMet(id: string) {
  const me = await requireMember();
  return done(await one.completeMeeting(me, id));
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
    await emailMember(me.id, "eventTicket", { event: ev.title, when: istWhen(ev.date), venue: ev.location, regNo: regNo(eventId, me.id), qrSrc: passImage(code) }, { entity: `ticket:${eventId}:${Date.now()}` });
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
