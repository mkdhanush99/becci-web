import "server-only";
// Chapter events: registration, personal entry passes, check-in, cancellation and day-before reminders.
// State (RSVPs, attendance, the organiser's shared QR token) lives in the EVENT_RSVP post for the event.
// A personal pass is `<eventId>-<memberId>-<signature>`: a signed check-in reference with no personal details.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { emailMember } from "./email";
import { notify } from "./people";
import { parseEventState, type EventAttendanceState } from "./meetings";
import { otpSecret } from "./secrets";

export const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const istWhen = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";
const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** "YYYY-MM-DDTHH:MM" typed in the admin form is Indian time, whatever the server's zone is. */
export const fromIstInput = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+05:30`) : null);

const sig = (eventId: number, memberId: string) => createHmac("sha256", otpSecret()).update(`event-pass:${eventId}:${memberId}`).digest("base64url").slice(0, 16);
export const passCode = (eventId: number, memberId: string) => `${eventId}-${memberId}-${sig(eventId, memberId)}`;
export function parsePass(code: string): { eventId: number; memberId: string } | null {
  const m = /^(\d{1,9})-([a-z0-9]{8,40})-([A-Za-z0-9_-]{16})$/.exec(code.trim());
  if (!m) return null;
  const eventId = Number(m[1]), want = Buffer.from(sig(eventId, m[2])), got = Buffer.from(m[3]);
  return want.length === got.length && timingSafeEqual(want, got) ? { eventId, memberId: m[2] } : null;
}
/** What the pass QR encodes: the organiser's check-in screen for this pass. */
export const passUrl = (code: string) => `${site()}/admin/meetings/${code.split("-")[0]}?pass=${encodeURIComponent(code)}`;
export const passImage = (code: string) => `${site()}/api/events/pass?c=${encodeURIComponent(code)}`;
export const regNo = (eventId: number, memberId: string) => `EVT-${eventId}-${memberId.slice(-6).toUpperCase()}`;

export type EventPhase = "upcoming" | "today" | "ended" | "cancelled";
export function phase(e: { date: Date; cancelledAt: Date | null }, now = new Date()): EventPhase {
  if (e.cancelledAt) return "cancelled";
  if (istDay(e.date) === istDay(now)) return "today";
  return e.date > now ? "upcoming" : "ended";
}

export async function loadState(eventId: number) {
  const post = await db.post.findFirst({ where: { kind: "EVENT_RSVP", title: `event:${eventId}` } });
  return { post, state: parseEventState(post?.body, randomBytes(8).toString("hex")) };
}
export async function saveState(eventId: number, postId: number | undefined, state: EventAttendanceState) {
  const body = JSON.stringify(state);
  if (postId) await db.post.update({ where: { id: postId }, data: { body } });
  else await db.post.create({ data: { kind: "EVENT_RSVP", title: `event:${eventId}`, body, link: String(eventId) } });
}

export type CheckIn = { ok: true; name: string; already: boolean; at: string } | { ok: false; error: string };

/** Organiser checks a member in by pass code (scanned QR or typed) or from the register (method "admin"). */
export async function checkInMember(adminId: string, eventId: number, memberId: string, method: "pass" | "admin"): Promise<CheckIn> {
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev) return { ok: false, error: "Event not found." };
  if (ev.cancelledAt) return { ok: false, error: "This event was cancelled." };
  if (phase(ev) === "upcoming") return { ok: false, error: "Check-in opens on the day of the event." };
  const m = await db.member.findUnique({ where: { id: memberId }, select: { id: true, name: true } });
  if (!m) return { ok: false, error: "Member not found." };
  const { post, state } = await loadState(eventId);
  if (state.rsvps[memberId] !== "GOING") return { ok: false, error: `${m.name} is not registered for this event.` };
  const prev = state.attendance[memberId];
  if (prev) return { ok: true, name: m.name, already: true, at: prev.at };
  const at = new Date().toISOString();
  state.attendance[memberId] = { name: m.name, at, method: method === "pass" ? "qr" : "admin" };
  await saveState(eventId, post?.id, state);
  await audit(adminId, `event.checkin_${method}`, `event:${eventId}`, regNo(eventId, memberId));
  return { ok: true, name: m.name, already: false, at };
}

/** Accepts the scanned pass (signed) or the reference printed under it (EVT-<event>-<6 characters>), which the
 *  organiser types when a phone cannot scan; the reference matches only members registered for this event. */
export async function checkInByPass(adminId: string, eventId: number, code: string): Promise<CheckIn> {
  const ref = /^EVT-(\d{1,9})-([A-Z0-9]{6})$/i.exec(code.trim());
  if (ref) {
    if (Number(ref[1]) !== eventId) return { ok: false, error: "This reference is for a different event." };
    const { state } = await loadState(eventId);
    const hits = Object.keys(state.rsvps).filter((id) => state.rsvps[id] === "GOING" && id.slice(-6).toUpperCase() === ref[2].toUpperCase());
    if (hits.length !== 1) return { ok: false, error: "No registration matches this reference. Check it with the member's pass." };
    return checkInMember(adminId, eventId, hits[0], "pass");
  }
  const p = parsePass(code);
  if (!p) return { ok: false, error: "This pass is not valid. Check the code or ask the member to open their pass again." };
  if (p.eventId !== eventId) return { ok: false, error: "This pass is for a different event." };
  return checkInMember(adminId, eventId, p.memberId, "pass");
}

/** Cancel an event and tell everyone who registered or said maybe. */
export async function cancelEvent(adminId: string, eventId: number, reason: string) {
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev) throw new Error("Event not found.");
  if (ev.cancelledAt) return 0;
  await db.event.update({ where: { id: eventId }, data: { cancelledAt: new Date(), cancelReason: reason } });
  const { state } = await loadState(eventId);
  const told = Object.entries(state.rsvps).filter(([, v]) => v !== "DECLINED").map(([id]) => id);
  for (const id of told) {
    await emailMember(id, "meeting", { title: ev.title, when: istWhen(ev.date), venue: ev.location, change: "cancelled" }, { entity: `event-cancel:${eventId}` });
    await notify(id, `Event cancelled: ${ev.title}`, reason || "The Secretariat cancelled this event.", "/meetings?tab=calendar");
  }
  await audit(adminId, "event.cancel", `event:${eventId}`, `${reason} · ${told.length} told`);
  return told.length;
}

/** Daily job: remind registered members of tomorrow's events (Indian dates). Idempotent per event and member. */
export async function runEventJobs(now = new Date()) {
  const tomorrow = istDay(new Date(now.getTime() + 864e5));
  const events = await db.event.findMany({ where: { cancelledAt: null, date: { gt: now, lt: new Date(now.getTime() + 3 * 864e5) } } });
  let reminded = 0;
  for (const ev of events.filter((e) => istDay(e.date) === tomorrow)) {
    const { state } = await loadState(ev.id);
    for (const [id, v] of Object.entries(state.rsvps)) {
      if (v !== "GOING") continue;
      await emailMember(id, "eventReminder", { event: ev.title, when: `Tomorrow, ${ev.date.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" })} IST`, venue: ev.location }, { entity: `event-reminder:${ev.id}` });
      reminded++;
    }
  }
  return { tomorrow, events: events.filter((e) => istDay(e.date) === tomorrow).length, reminded };
}
