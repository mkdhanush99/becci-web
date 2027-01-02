import "server-only";
// One-to-one business meetings between connected members.
// Flow: request → the invitee accepts, declines or proposes a new time (then the requester answers, at most 3 times)
// → accepted → after the start time either member marks it as met. Either member can cancel an open or accepted
// meeting with a reason. Only members with an approved connection can meet; times are entered and shown in IST.
// Every change is audited and the other member is told by notification and email; a reminder goes the day before.
import { avatarUrl } from "./avatar";
import { db } from "./db";
import { audit } from "./auth";
import { emailMember } from "./email";
import { notify } from "./people";
import { nextNumber } from "./counter";
import { fromIstInput, istWhen, site } from "./events";

export const DURATIONS = [30, 45, 60, 90] as const;
export const MAX_PROPOSALS = 3, PER_DAY = 15, MAX_AHEAD_DAYS = 90, MIN_LEAD_MIN = 60;
const LIVE = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];

export type MeetingStatus = "requested" | "accepted" | "declined" | "cancelled" | "completed";
export type MeetingInput = { inviteeId: string; topic: string; agenda: string; mode: string; place: string; date: string; time: string; minutes: number };
type Me = { id: string; name: string };
type Fail = { error: string; field?: string };

const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const year = () => istDay(new Date()).slice(0, 4);
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const isHttps = (v: string) => { try { return new URL(v).protocol === "https:"; } catch { return false; } };
const where = (m: { mode: string; place: string }) => (m.mode === "online" ? "Online (link in the portal)" : m.place);

/** Member ids this member has an approved connection with. */
export async function connectedIds(meId: string) {
  const rows = await db.contactRequest.findMany({ where: { status: "approved", OR: [{ fromId: meId }, { toId: meId }] }, select: { fromId: true, toId: true } });
  return [...new Set(rows.map((r) => (r.fromId === meId ? r.toId : r.fromId)))];
}

/** Connected members who can be invited (live accounts only), with their primary business name. */
export async function peersFor(meId: string) {
  const ids = await connectedIds(meId);
  if (!ids.length) return [];
  const [members, biz] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids }, status: { in: LIVE } }, select: { id: true, name: true, data: true }, orderBy: { name: "asc" } }),
    db.business.findMany({ where: { memberId: { in: ids }, archivedAt: null, primary: true }, select: { memberId: true, name: true } }),
  ]);
  const b = new Map(biz.map((x) => [x.memberId, x.name]));
  return members.map((m) => ({ id: m.id, name: m.name, business: b.get(m.id) ?? "", photo: avatarUrl(m.id, m.data) }));
}

function parseWhen(date: string, time: string, minutes: number, now = new Date()): { at: Date } | Fail {
  const at = fromIstInput(`${clean(date, 10)}T${clean(time, 5)}`);
  if (!at || isNaN(at.getTime())) return { error: "Choose a date and time.", field: "date" };
  if (at.getTime() < now.getTime() + MIN_LEAD_MIN * 6e4) return { error: "Choose a time at least one hour from now.", field: "date" };
  if (at.getTime() > now.getTime() + MAX_AHEAD_DAYS * 864e5) return { error: `Choose a date within the next ${MAX_AHEAD_DAYS} days.`, field: "date" };
  if (!(DURATIONS as readonly number[]).includes(minutes)) return { error: "Choose how long the meeting will take.", field: "minutes" };
  return { at };
}

function parsePlace(mode: string, place: string): { mode: "in_person" | "online"; place: string } | Fail {
  const m = mode === "online" ? "online" : "in_person";
  const p = clean(place, 300);
  if (m === "online" && !isHttps(p)) return { error: "Paste the meeting link (it must start with https://).", field: "place" };
  if (m === "in_person" && p.length < 3) return { error: "Enter the venue or area.", field: "place" };
  return { mode: m, place: m === "in_person" ? p.slice(0, 140) : p };
}

/** Accepted meetings of this member that overlap [at, at+minutes). */
async function clash(memberId: string, at: Date, minutes: number, exceptId?: string) {
  const end = new Date(at.getTime() + minutes * 6e4);
  const near = await db.meeting.findMany({
    where: { status: "accepted", id: exceptId ? { not: exceptId } : undefined, OR: [{ requesterId: memberId }, { inviteeId: memberId }], startsAt: { lt: end, gt: new Date(at.getTime() - 180 * 6e4) } },
    select: { startsAt: true, minutes: true },
  });
  return near.some((m) => m.startsAt.getTime() + m.minutes * 6e4 > at.getTime());
}

export async function requestMeeting(me: Me, i: MeetingInput): Promise<{ ok: true; id: string; ref: string } | Fail> {
  if (!i.inviteeId || i.inviteeId === me.id) return { error: "Choose a connection to meet.", field: "inviteeId" };
  const topic = clean(i.topic, 120);
  if (topic.length < 3) return { error: "Say what the meeting is about.", field: "topic" };
  const when = parseWhen(i.date, i.time, Number(i.minutes));
  if ("error" in when) return when;
  const place = parsePlace(i.mode, i.place);
  if ("error" in place) return place;
  if (!(await connectedIds(me.id)).includes(i.inviteeId)) return { error: "You can meet only members you are connected with. Connect first from Connections.", field: "inviteeId" };
  const peer = await db.member.findFirst({ where: { id: i.inviteeId, status: { in: LIVE } }, select: { id: true, name: true } });
  if (!peer) return { error: "This member cannot take meeting requests right now.", field: "inviteeId" };
  const today = await db.meeting.count({ where: { requesterId: me.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (today >= PER_DAY) return { error: `Daily limit reached (${PER_DAY} requests). Try again tomorrow.` };
  const open = await db.meeting.findFirst({ where: { status: "requested", OR: [{ requesterId: me.id, inviteeId: peer.id }, { requesterId: peer.id, inviteeId: me.id }] } });
  if (open) return { error: `There is already a meeting request with ${peer.name} waiting for an answer.`, field: "inviteeId" };
  if (await clash(me.id, when.at, Number(i.minutes))) return { error: "You already have an accepted meeting at that time.", field: "date" };
  const ref = `MTG-${year()}-${String(await nextNumber(`meeting-${year()}`)).padStart(6, "0")}`;
  const m = await db.meeting.create({ data: { ref, requesterId: me.id, inviteeId: peer.id, awaitingId: peer.id, topic, agenda: String(i.agenda ?? "").trim().slice(0, 600), mode: place.mode, place: place.place, startsAt: when.at, minutes: Number(i.minutes) } });
  await audit(me.id, "one2one.request", ref, peer.id);
  await emailMember(peer.id, "meeting", { title: topic, when: istWhen(when.at), venue: where(m), change: "invited" }, { entity: `one2one:${ref}:invited` });
  await notify(peer.id, `${me.name} asked to meet`, `${topic} · ${istWhen(when.at)}`, "/meetings");
  return { ok: true, id: m.id, ref };
}

async function mine(meId: string, id: string) {
  const m = await db.meeting.findUnique({ where: { id } });
  return m && (m.requesterId === meId || m.inviteeId === meId) ? m : null;
}
const other = (m: { requesterId: string; inviteeId: string }, meId: string) => (m.requesterId === meId ? m.inviteeId : m.requesterId);

/** Accept or decline a request that is waiting on this member. */
export async function respond(me: Me, id: string, answer: "accept" | "decline", note = ""): Promise<{ ok: true } | Fail> {
  const m = await mine(me.id, id);
  if (!m) return { error: "Meeting not found." };
  if (m.status !== "requested" || m.awaitingId !== me.id) return { error: "This request was already answered. Reload the page." };
  const peerId = other(m, me.id);
  if (answer === "accept") {
    if (m.startsAt <= new Date()) return { error: "This time has passed. Propose a new time instead." };
    if (await clash(me.id, m.startsAt, m.minutes, m.id)) return { error: "You already have an accepted meeting at that time. Propose a new time instead." };
    await db.meeting.update({ where: { id }, data: { status: "accepted", awaitingId: null } });
    await audit(me.id, "one2one.accept", m.ref);
    await emailMember(peerId, "meeting", { title: m.topic, when: istWhen(m.startsAt), venue: where(m), change: "confirmed" }, { entity: `one2one:${m.ref}:confirmed:${m.proposals}` });
    await notify(peerId, `${me.name} accepted your meeting`, `${m.topic} · ${istWhen(m.startsAt)}`, "/meetings");
  } else {
    const reason = clean(note, 300);
    await db.meeting.update({ where: { id }, data: { status: "declined", awaitingId: null, note: reason, closedById: me.id } });
    await audit(me.id, "one2one.decline", m.ref);
    await emailMember(peerId, "meeting", { title: m.topic, when: istWhen(m.startsAt), venue: where(m), change: "declined" }, { entity: `one2one:${m.ref}:declined` });
    await notify(peerId, `${me.name} declined the meeting`, reason || m.topic, "/meetings");
  }
  return { ok: true };
}

/** Propose another time (and optionally place) for a request waiting on this member, or for an accepted meeting. */
export async function propose(me: Me, id: string, i: { date: string; time: string; minutes: number; mode?: string; place?: string }): Promise<{ ok: true } | Fail> {
  const m = await mine(me.id, id);
  if (!m) return { error: "Meeting not found." };
  const canPropose = (m.status === "requested" && m.awaitingId === me.id) || m.status === "accepted";
  if (!canPropose) return { error: "You can't change the time of this meeting now. Reload the page." };
  if (m.proposals >= MAX_PROPOSALS) return { error: "This meeting was rescheduled 3 times. Cancel it and send a new request when you've agreed a time." };
  const when = parseWhen(i.date, i.time, Number(i.minutes));
  if ("error" in when) return when;
  const place = parsePlace(i.mode ?? m.mode, i.place ?? m.place);
  if ("error" in place) return place;
  if (await clash(me.id, when.at, Number(i.minutes), m.id)) return { error: "You already have an accepted meeting at that time.", field: "date" };
  const peerId = other(m, me.id);
  await db.meeting.update({ where: { id }, data: { status: "requested", awaitingId: peerId, startsAt: when.at, minutes: Number(i.minutes), mode: place.mode, place: place.place, proposals: { increment: 1 }, remindedAt: null } });
  await audit(me.id, "one2one.propose", m.ref, when.at.toISOString());
  await emailMember(peerId, "meeting", { title: m.topic, when: istWhen(when.at), venue: where(place), change: "rescheduled" }, { entity: `one2one:${m.ref}:rescheduled:${m.proposals + 1}` });
  await notify(peerId, `${me.name} proposed a new time`, `${m.topic} · ${istWhen(when.at)}`, "/meetings");
  return { ok: true };
}

export async function cancelMeeting(me: Me, id: string, note: string): Promise<{ ok: true } | Fail> {
  const m = await mine(me.id, id);
  if (!m) return { error: "Meeting not found." };
  if (!["requested", "accepted"].includes(m.status)) return { error: "This meeting is already closed. Reload the page." };
  const reason = clean(note, 300);
  if (m.status === "accepted" && reason.length < 3) return { error: "Tell the other member why you're cancelling.", field: "note" };
  const peerId = other(m, me.id);
  await db.meeting.update({ where: { id }, data: { status: "cancelled", awaitingId: null, note: reason, closedById: me.id } });
  await audit(me.id, "one2one.cancel", m.ref);
  await emailMember(peerId, "meeting", { title: m.topic, when: istWhen(m.startsAt), venue: where(m), change: "cancelled" }, { entity: `one2one:${m.ref}:cancelled` });
  await notify(peerId, `${me.name} cancelled the meeting`, reason || m.topic, "/meetings");
  return { ok: true };
}

/** After the start time, either member records that the meeting took place. */
export async function completeMeeting(me: Me, id: string): Promise<{ ok: true } | Fail> {
  const m = await mine(me.id, id);
  if (!m) return { error: "Meeting not found." };
  if (m.status !== "accepted") return { error: "Only an accepted meeting can be marked as met." };
  if (m.startsAt > new Date()) return { error: "You can mark it as met once the meeting has started." };
  await db.meeting.update({ where: { id }, data: { status: "completed", completedAt: new Date(), closedById: me.id } });
  await audit(me.id, "one2one.complete", m.ref);
  await notify(other(m, me.id), `${me.name} marked your meeting as met`, m.topic, "/meetings");
  return { ok: true };
}

export type MeetingView = {
  id: string; ref: string; topic: string; agenda: string; mode: "in_person" | "online"; place: string; startsAt: string; when: string; day: string; month: string; time: string;
  minutes: number; status: MeetingStatus; incoming: boolean; awaitingMe: boolean; awaitingThem: boolean; peer: { id: string; name: string; business: string };
  proposals: number; note: string; closedByMe: boolean; past: boolean; canPropose: boolean;
};

/** Everything this member sees: waiting on them, upcoming, and the last 60 days of history. */
export async function listFor(meId: string): Promise<MeetingView[]> {
  const since = new Date(Date.now() - 60 * 864e5);
  const rows = await db.meeting.findMany({
    where: { OR: [{ requesterId: meId }, { inviteeId: meId }], AND: [{ OR: [{ status: { in: ["requested", "accepted"] } }, { updatedAt: { gt: since } }] }] },
    orderBy: { startsAt: "asc" }, take: 200,
  });
  const ids = [...new Set(rows.map((r) => other(r, meId)))];
  const [people, biz] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    db.business.findMany({ where: { memberId: { in: ids }, archivedAt: null, primary: true }, select: { memberId: true, name: true } }),
  ]);
  const name = new Map(people.map((p) => [p.id, p.name])), b = new Map(biz.map((x) => [x.memberId, x.name]));
  const now = Date.now();
  return rows.map((r) => {
    const pid = other(r, meId);
    const ist = (o: Intl.DateTimeFormatOptions) => r.startsAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...o });
    return {
      id: r.id, ref: r.ref, topic: r.topic, agenda: r.agenda, mode: r.mode === "online" ? "online" : "in_person",
      // An online link reaches the invitee only once the meeting is accepted.
      place: r.mode === "online" && r.status !== "accepted" && r.requesterId !== meId ? "" : r.place,
      startsAt: r.startsAt.toISOString(), when: istWhen(r.startsAt), day: ist({ day: "numeric" }), month: ist({ month: "short" }), time: ist({ hour: "numeric", minute: "2-digit" }),
      minutes: r.minutes, status: r.status as MeetingStatus, incoming: r.inviteeId === meId, awaitingMe: r.awaitingId === meId, awaitingThem: !!r.awaitingId && r.awaitingId !== meId,
      peer: { id: pid, name: name.get(pid) ?? "BECCI member", business: b.get(pid) ?? "" }, proposals: r.proposals, note: r.note,
      closedByMe: r.closedById === meId, past: r.startsAt.getTime() + r.minutes * 6e4 < now,
      canPropose: r.proposals < MAX_PROPOSALS && ((r.status === "requested" && r.awaitingId === meId) || r.status === "accepted"),
    };
  });
}

/** Calendar file for one accepted meeting, for one of its two members. */
export async function icsFor(meId: string, id: string) {
  const m = await mine(meId, id);
  if (!m || m.status !== "accepted") return null;
  const peer = await db.member.findUnique({ where: { id: other(m, meId) }, select: { name: true } });
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const end = new Date(m.startsAt.getTime() + m.minutes * 6e4);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BECCI//Digital Passport//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${m.ref}@becci.in`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(m.startsAt)}`, `DTEND:${z(end)}`,
    `SUMMARY:${esc(`1:1 with ${peer?.name ?? "BECCI member"}: ${m.topic}`)}`,
    `LOCATION:${esc(m.place)}`, `DESCRIPTION:${esc(`${m.agenda ? m.agenda + "\n\n" : ""}BECCI meeting ${m.ref}. ${site()}/meetings`)}`,
    ...(m.mode === "online" ? [`URL:${m.place}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:BECCI 1:1 meeting in 30 minutes", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

/** Daily job: remind both members of accepted meetings tomorrow (Indian dates). Once per meeting and time. */
export async function runMeetingReminders(now = new Date()) {
  const tomorrow = istDay(new Date(now.getTime() + 864e5));
  const due = (await db.meeting.findMany({ where: { status: "accepted", remindedAt: null, startsAt: { gt: now, lt: new Date(now.getTime() + 3 * 864e5) } } }))
    .filter((m) => istDay(m.startsAt) === tomorrow);
  for (const m of due) {
    for (const id of [m.requesterId, m.inviteeId]) {
      await emailMember(id, "meeting", { title: m.topic, when: istWhen(m.startsAt), venue: where(m), change: "reminder" }, { entity: `one2one:${m.ref}:reminder:${m.startsAt.toISOString()}` });
      await notify(id, `Tomorrow: ${m.topic}`, istWhen(m.startsAt), "/meetings");
    }
    await db.meeting.update({ where: { id: m.id }, data: { remindedAt: now } });
  }
  return { reminded: due.length };
}

/** Counts for dashboards (this member). */
export async function meetingCounts(meId: string) {
  const [toAnswer, ahead, met] = await Promise.all([
    db.meeting.count({ where: { status: "requested", awaitingId: meId } }),
    db.meeting.count({ where: { status: "accepted", startsAt: { gte: new Date() }, OR: [{ requesterId: meId }, { inviteeId: meId }] } }),
    db.meeting.count({ where: { status: "completed", OR: [{ requesterId: meId }, { inviteeId: meId }] } }),
  ]);
  return { toAnswer, ahead, met };
}
