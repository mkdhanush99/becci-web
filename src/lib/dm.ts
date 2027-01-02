import "server-only";
// Direct messages between connected members: sent / delivered / seen ticks, typing, online + last seen, push.
// Presence and read receipts are reciprocal: switch yours off and you stop seeing other people's.
// Admins have no reader for message text; a reported message is copied into the moderation case only.
import { avatarUrl } from "./avatar";
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { pushTo } from "./push";
import { connectedIds } from "./one-to-one";

const LIVE = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
export const MAX_LEN = 2000;
const PER_MINUTE = 30, PER_DAY = 500;
const ONLINE_MS = 75_000, TYPING_MS = 6_000, VIEWING_MS = 20_000, TOUCH_MS = 25_000;

type Me = { id: string; name: string };
type Conv = { id: string; aId: string; bId: string; aViewAt: Date | null; bViewAt: Date | null; aTypingUntil: Date | null; bTypingUntil: Date | null; blockedBy: string; lastAt: Date };
type Person = { id: string; name: string; lastActiveAt: Date | null; dmShowPresence: boolean; dmReceipts: boolean; status: string };
export type Tick = "sent" | "delivered" | "seen";
export type MsgView = { id: number; mine: boolean; body: string; at: string; status: Tick | null };
export type ChatState = { typing: boolean; online: boolean; presence: string | null; canSend: boolean; blocked: "me" | "them" | null; reason: string | null };
export type ConvView = ChatState & { id: string; peer: { id: string; name: string; business: string; photo?: string | null }; last: MsgView | null; unread: number; lastAt: string };

const side = (c: Conv, meId: string) => (c.aId === meId ? "a" : "b");
const peerOf = (c: Conv, meId: string) => (c.aId === meId ? c.bId : c.aId);
const clean = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\n{4,}/g, "\n\n\n").trim();
const PERSON = { id: true, name: true, lastActiveAt: true, dmShowPresence: true, dmReceipts: true, status: true, data: true } as const;

const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const istTime = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);

/** "Online", "Last seen today at 3:42 pm", "Last seen yesterday at …", "Last seen 12 Nov" — or null when hidden. */
export function presenceFor(viewer: { dmShowPresence: boolean }, peer: Person, now = new Date()): { online: boolean; label: string | null } {
  if (!viewer.dmShowPresence || !peer.dmShowPresence || !peer.lastActiveAt) return { online: false, label: null };
  const t = peer.lastActiveAt;
  if (now.getTime() - t.getTime() < ONLINE_MS) return { online: true, label: "Online" };
  const today = istDay(now), day = istDay(t), yest = istDay(new Date(now.getTime() - 864e5));
  if (day === today) return { online: false, label: `Last seen today at ${istTime(t)}` };
  if (day === yest) return { online: false, label: `Last seen yesterday at ${istTime(t)}` };
  const opts: Intl.DateTimeFormatOptions = { timeZone: "Asia/Kolkata", day: "numeric", month: "short", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) };
  return { online: false, label: `Last seen ${t.toLocaleDateString("en-IN", opts)}` };
}

/** Marks the member active (throttled) and every message waiting for them as delivered. Called by the portal heartbeat. */
export async function touch(memberId: string) {
  const now = new Date();
  await db.member.updateMany({ where: { id: memberId, OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(now.getTime() - TOUCH_MS) } }] }, data: { lastActiveAt: now } });
  await db.message.updateMany({ where: { deliveredAt: null, senderId: { not: memberId }, conversation: { OR: [{ aId: memberId }, { bId: memberId }] } }, data: { deliveredAt: now } });
}

async function canMessage(meId: string, peer: Person | null, c: Conv | null) {
  if (!peer || !LIVE.includes(peer.status)) return "This member can't receive messages right now.";
  if (c?.blockedBy === meId) return "You blocked this member. Unblock to send messages.";
  if (c?.blockedBy) return "You can't send messages in this chat.";
  if (!(await connectedIds(meId)).includes(peer.id)) return "You can message only members you are connected with.";
  return null;
}

function tick(m: { deliveredAt: Date | null; readAt: Date | null }, receipts: boolean): Tick {
  if (m.readAt && receipts) return "seen";
  return m.deliveredAt || m.readAt ? "delivered" : "sent";
}

const view = (m: { id: number; senderId: string; body: string; createdAt: Date; deliveredAt: Date | null; readAt: Date | null }, meId: string, receipts: boolean): MsgView =>
  ({ id: m.id, mine: m.senderId === meId, body: m.body, at: m.createdAt.toISOString(), status: m.senderId === meId ? tick(m, receipts) : null });

async function state(me: Person, c: Conv, peer: Person, now = new Date()): Promise<ChatState> {
  const s = side(c, me.id);
  const pr = c.blockedBy ? { online: false, label: null } : presenceFor(me, peer, now);
  const until = s === "a" ? c.bTypingUntil : c.aTypingUntil;
  const reason = await canMessage(me.id, peer, c);
  return {
    typing: !c.blockedBy && !!until && until > now && now.getTime() - (peer.lastActiveAt?.getTime() ?? 0) < ONLINE_MS,
    online: pr.online, presence: pr.label, canSend: !reason, reason,
    blocked: c.blockedBy === me.id ? "me" : c.blockedBy ? "them" : null,
  };
}

async function load(meId: string, convId: string) {
  const c = await db.conversation.findUnique({ where: { id: String(convId) } });
  if (!c || (c.aId !== meId && c.bId !== meId)) return null;
  return c;
}

/** Find or start the chat with a connection. */
export async function openWith(me: Me, peerId: string): Promise<{ id: string } | { error: string }> {
  if (peerId === me.id) return { error: "You can't message yourself." };
  const [aId, bId] = [me.id, String(peerId)].sort();
  const existing = await db.conversation.findUnique({ where: { aId_bId: { aId, bId } } });
  if (existing) return { id: existing.id };
  const peer = await db.member.findUnique({ where: { id: String(peerId) }, select: PERSON });
  const why = await canMessage(me.id, peer, null);
  if (why) return { error: why };
  const c = await db.conversation.upsert({ where: { aId_bId: { aId, bId } }, create: { aId, bId }, update: {} });
  return { id: c.id };
}

export async function inbox(meId: string): Promise<ConvView[]> {
  const me = await db.member.findUnique({ where: { id: meId }, select: PERSON });
  if (!me) return [];
  const convs = await db.conversation.findMany({ where: { OR: [{ aId: meId }, { bId: meId }] }, orderBy: { lastAt: "desc" }, take: 100 });
  if (!convs.length) return [];
  const ids = convs.map((c) => peerOf(c, meId));
  const [peers, biz, unread, lasts] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids } }, select: PERSON }),
    db.business.findMany({ where: { memberId: { in: ids }, archivedAt: null, primary: true }, select: { memberId: true, name: true } }),
    db.message.groupBy({ by: ["conversationId"], where: { conversationId: { in: convs.map((c) => c.id) }, senderId: { not: meId }, readAt: null }, _count: { _all: true } }),
    Promise.all(convs.map((c) => db.message.findFirst({ where: { conversationId: c.id }, orderBy: { id: "desc" } }))),
  ]);
  const P = new Map(peers.map((p) => [p.id, p])), B = new Map(biz.map((b) => [b.memberId, b.name])), U = new Map(unread.map((u) => [u.conversationId, u._count._all]));
  const now = new Date();
  const out: ConvView[] = [];
  for (const [i, c] of convs.entries()) {
    const peer = P.get(peerOf(c, meId));
    if (!peer) continue;
    const last = lasts[i];
    if (!last && c.blockedBy !== meId && !(await connectedIds(meId)).includes(peer.id)) continue; // empty chat with a former connection
    out.push({ id: c.id, peer: { id: peer.id, name: peer.name, business: B.get(peer.id) ?? "", photo: avatarUrl(peer.id, peer.data) }, last: last ? view(last, meId, me.dmReceipts && peer.dmReceipts) : null,
      unread: U.get(c.id) ?? 0, lastAt: c.lastAt.toISOString(), ...(await state(me, c, peer, now)) });
  }
  return out;
}

export async function unreadTotal(meId: string) {
  return db.message.count({ where: { readAt: null, senderId: { not: meId }, conversation: { OR: [{ aId: meId }, { bId: meId }] } } });
}

/**
 * One poll of an open chat. `after` = newest message id the client holds (0 = initial load: latest 60).
 * `visible` = the tab is in front, so incoming messages count as seen.
 */
export async function sync(meId: string, convId: string, after: number, visible: boolean, before = 0) {
  const c = await load(meId, convId);
  if (!c) return null;
  const now = new Date();
  const s = side(c, meId);
  const [me, peer] = await Promise.all([db.member.findUnique({ where: { id: meId }, select: PERSON }), db.member.findUnique({ where: { id: peerOf(c, meId) }, select: PERSON })]);
  if (!me || !peer) return null;
  await touch(meId);
  if (visible) {
    await db.message.updateMany({ where: { conversationId: c.id, senderId: { not: meId }, readAt: null }, data: { readAt: now } });
    await db.conversation.update({ where: { id: c.id }, data: s === "a" ? { aViewAt: now } : { bViewAt: now } });
    await db.notification.updateMany({ where: { memberId: meId, readAt: null, link: `/messages?c=${c.id}` }, data: { readAt: now } });
  }
  const receipts = me.dmReceipts && peer.dmReceipts;
  let rows;
  if (before > 0) rows = (await db.message.findMany({ where: { conversationId: c.id, id: { lt: before } }, orderBy: { id: "desc" }, take: 60 })).reverse();
  else if (after > 0) rows = await db.message.findMany({ where: { conversationId: c.id, id: { gt: after } }, orderBy: { id: "asc" }, take: 200 });
  else rows = (await db.message.findMany({ where: { conversationId: c.id }, orderBy: { id: "desc" }, take: 60 })).reverse();
  // Tick updates for my recent messages the client already holds.
  const mine = after > 0 ? await db.message.findMany({ where: { conversationId: c.id, senderId: meId, id: { lte: after } }, orderBy: { id: "desc" }, take: 60, select: { id: true, deliveredAt: true, readAt: true } }) : [];
  return {
    messages: rows.map((m) => view(m, meId, receipts)),
    ticks: mine.map((m) => ({ id: m.id, status: tick(m, receipts) })),
    more: before > 0 ? rows.length === 60 : after === 0 ? rows.length === 60 : undefined,
    peer: { id: peer.id, name: peer.name, photo: avatarUrl(peer.id, peer.data) },
    ...(await state(me, c, peer, now)),
  };
}

export async function typing(meId: string, convId: string) {
  const c = await load(meId, convId);
  if (!c || c.blockedBy) return;
  const until = new Date(Date.now() + TYPING_MS);
  await db.conversation.update({ where: { id: c.id }, data: side(c, meId) === "a" ? { aTypingUntil: until } : { bTypingUntil: until } });
}

export async function send(me: Me, convId: string, text: string): Promise<{ message: MsgView } | { error: string }> {
  const body = clean(text);
  if (!body) return { error: "Type a message." };
  if (body.length > MAX_LEN) return { error: `Messages can be up to ${MAX_LEN} characters.` };
  const c = await load(me.id, convId);
  if (!c) return { error: "Chat not found." };
  const peer = await db.member.findUnique({ where: { id: peerOf(c, me.id) }, select: PERSON });
  const why = await canMessage(me.id, peer, c);
  if (why || !peer) return { error: why ?? "This member can't receive messages right now." };
  const now = Date.now();
  const [minute, day] = await Promise.all([
    db.message.count({ where: { senderId: me.id, createdAt: { gt: new Date(now - 60_000) } } }),
    db.message.count({ where: { senderId: me.id, createdAt: { gt: new Date(now - 864e5) } } }),
  ]);
  if (minute >= PER_MINUTE) return { error: "You're sending messages too fast. Wait a moment." };
  if (day >= PER_DAY) return { error: "Daily message limit reached. Try again tomorrow." };

  const s = side(c, me.id);
  const unreadBefore = await db.message.count({ where: { conversationId: c.id, senderId: me.id, readAt: null } });
  const peerOnlineNow = !!peer.lastActiveAt && now - peer.lastActiveAt.getTime() < ONLINE_MS;
  const m = await db.message.create({ data: { conversationId: c.id, senderId: me.id, body, deliveredAt: peerOnlineNow ? new Date() : null } });
  await db.conversation.update({ where: { id: c.id }, data: { lastAt: m.createdAt, ...(s === "a" ? { aTypingUntil: null } : { bTypingUntil: null }) } });
  await db.member.update({ where: { id: me.id }, data: { lastActiveAt: new Date() } });

  // Alert the other member unless they have this chat open right now. No message text leaves the portal.
  const peerView = s === "a" ? c.bViewAt : c.aViewAt;
  const viewing = !!peerView && now - peerView.getTime() < VIEWING_MS;
  if (!viewing) {
    const link = `/messages?c=${c.id}`;
    if (unreadBefore === 0) await notify(peer.id, `New message from ${me.name}`, "Open Messages to read and reply.", link);
    const n = unreadBefore + 1;
    await pushTo(peer.id, { title: me.name, body: n > 1 ? `${n} new messages` : "New message", url: link, tag: `dm-${c.id}` });
  }
  const me2 = await db.member.findUnique({ where: { id: me.id }, select: { dmReceipts: true } });
  return { message: view(m, me.id, !!me2?.dmReceipts && peer.dmReceipts) };
}

export async function setBlocked(me: Me, convId: string, block: boolean): Promise<{ ok: true } | { error: string }> {
  const c = await load(me.id, convId);
  if (!c) return { error: "Chat not found." };
  if (block) {
    if (c.blockedBy && c.blockedBy !== me.id) return { ok: true }; // already blocked by the other side: nothing to change
    await db.conversation.update({ where: { id: c.id }, data: { blockedBy: me.id, aTypingUntil: null, bTypingUntil: null } });
    await audit(me.id, "dm.block", `member ${peerOf(c, me.id)}`);
  } else {
    if (c.blockedBy !== me.id) return { error: "Nothing to unblock." };
    await db.conversation.update({ where: { id: c.id }, data: { blockedBy: "" } });
    await audit(me.id, "dm.unblock", `member ${peerOf(c, me.id)}`);
  }
  return { ok: true };
}

export async function report(me: Me, messageId: number, reason: string): Promise<{ ok: true } | { error: string }> {
  const why = clean(reason).slice(0, 500);
  if (why.length < 5) return { error: "Tell us briefly what's wrong (at least 5 characters)." };
  const m = await db.message.findUnique({ where: { id: Number(messageId) }, include: { conversation: true } });
  if (!m || (m.conversation.aId !== me.id && m.conversation.bId !== me.id)) return { error: "Message not found." };
  if (m.senderId === me.id) return { error: "You can't report your own message." };
  await db.moderationCase.upsert({
    where: { itemKind_itemRef_source: { itemKind: "other", itemRef: `dm:${m.id}`, source: "reported" } },
    create: { source: "reported", itemKind: "other", itemRef: `dm:${m.id}`, memberId: m.senderId, reporterId: me.id, title: `Reported direct message: “${m.body.slice(0, 140)}”`, reason: why },
    update: { reason: why, status: "open" },
  });
  await audit(me.id, "dm.report", `message ${m.id}`, why);
  return { ok: true };
}

export async function saveSettings(meId: string, s: { presence: boolean; receipts: boolean }) {
  await db.member.update({ where: { id: meId }, data: { dmShowPresence: !!s.presence, dmReceipts: !!s.receipts } });
  await audit(meId, "dm.settings", `member ${meId}`, `presence=${!!s.presence} receipts=${!!s.receipts}`);
}
