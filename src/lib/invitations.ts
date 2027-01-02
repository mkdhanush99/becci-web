import "server-only";
// Visitor invitations. A member invites a business owner; BECCI sends the invitation by SMS or email only when the
// member confirms the visitor agreed to hear from BECCI, never to someone who opted out, at most 3 times per
// invitation and once a day. The link opens a public invitation page; registering through it links the new member to
// the invitation. Personal data kept to the minimum: name, mobile, optional email.
import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { audit } from "./auth";
import { sendNow } from "./email";
import { notify } from "./people";
import { sendInviteSms } from "./sms";
import { istWhen, phase, site } from "./events";
import { otpSecret } from "./secrets";

export const INVITE_COOKIE = "becci_invite";
export const MAX_SENDS = 3, RESEND_GAP_H = 24, PER_DAY = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const optKey = (v: string) => createHmac("sha256", otpSecret()).update(`optout:${v.trim().toLowerCase()}`).digest("hex");
export const inviteUrl = (token: string) => `${site()}/invite/${token}`;
export const optOutUrl = (token: string) => `${site()}/invite/${token}/stop`;
const first = (n: string) => n.split(/\s+/)[0] ?? n;

export async function optedOut(mobile: string, email: string) {
  const keys = [optKey(mobile), ...(email ? [optKey(email)] : [])];
  return (await db.contactOptOut.count({ where: { key: { in: keys } } })) > 0;
}

export type InviteInput = { name: string; mobile: string; email: string; eventId: number | null; note: string; channel: "link" | "sms" | "email"; consent: boolean };
export type InviteResult = { ok: true; id: number; status: string } | { error: string; field?: string };

export async function createInvitation(me: { id: string; name: string; mobile: string }, i: InviteInput): Promise<InviteResult> {
  if (i.name.length < 2) return { error: "Enter the visitor's full name.", field: "name" };
  if (!/^[6-9]\d{9}$/.test(i.mobile)) return { error: "Enter a valid 10-digit Indian mobile number.", field: "mobile" };
  if (i.mobile === me.mobile) return { error: "You cannot invite yourself.", field: "mobile" };
  if (i.email && !EMAIL.test(i.email)) return { error: "Enter a valid email address, or leave it empty.", field: "email" };
  if (i.channel === "email" && !i.email) return { error: "Add the visitor's email to send by email.", field: "email" };
  if (i.channel !== "link" && !i.consent) return { error: "Confirm the visitor agreed to receive this invitation from BECCI.", field: "consent" };
  if (await db.member.findFirst({ where: { mobile: i.mobile, status: { notIn: ["OTP_PENDING", "DRAFT"] } } })) return { error: "This person is already registered with BECCI.", field: "mobile" };
  if (i.eventId) {
    const ev = await db.event.findUnique({ where: { id: i.eventId } });
    if (!ev || !["upcoming", "today"].includes(phase(ev))) return { error: "Choose an upcoming chapter meeting, or none.", field: "eventId" };
  }
  const today = await db.invitation.count({ where: { inviterId: me.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (today >= PER_DAY) return { error: "Daily invitation limit reached (20). Try again tomorrow." };
  const data = { name: i.name, email: i.email.toLowerCase(), eventId: i.eventId, consent: i.consent };
  const inv = await db.invitation.upsert({
    where: { inviterId_mobile: { inviterId: me.id, mobile: i.mobile } },
    update: data,
    create: { inviterId: me.id, mobile: i.mobile, token: randomBytes(9).toString("base64url"), ...data },
  });
  await audit(me.id, "visitor.invite", `${inv.id}`, i.channel);
  const status = i.channel === "link" ? "link" : await deliver(me, inv.id, i.channel);
  return { ok: true, id: inv.id, status };
}

/** Send (or re-send) an invitation by SMS or email. Returns the outcome; only "sent" means it reached the provider. */
export async function deliver(me: { id: string; name: string }, id: number, channel: "sms" | "email"): Promise<string> {
  const inv = await db.invitation.findFirst({ where: { id, inviterId: me.id } });
  if (!inv) return "not_found";
  if (!inv.consent) return "no_consent";
  if (inv.sendCount >= MAX_SENDS) return "limit";
  if (inv.sentAt && Date.now() - inv.sentAt.getTime() < RESEND_GAP_H * 36e5) return "too_soon";
  if (await db.member.findFirst({ where: { mobile: inv.mobile, status: { notIn: ["OTP_PENDING", "DRAFT"] } } })) return "registered";
  if (await optedOut(inv.mobile, inv.email)) {
    await db.invitation.update({ where: { id }, data: { channel, sendStatus: "opted_out" } });
    return "opted_out";
  }
  const ev = inv.eventId ? await db.event.findUnique({ where: { id: inv.eventId } }) : null;
  const event = ev && ["upcoming", "today"].includes(phase(ev)) ? `${ev.title} · ${istWhen(ev.date)}` : undefined;
  let status = "failed";
  if (channel === "email") {
    if (!inv.email) return "no_email";
    // Sent inline so the member sees the real outcome. "skipped" without a provider is reported as not configured.
    const r = await sendNow("visitorInvite", { email: inv.email, name: inv.name }, { name: inv.name, inviter: me.name, link: inviteUrl(inv.token), event, optOut: optOutUrl(inv.token) }, { entity: `invite:${inv.id}:${inv.sendCount + 1}` });
    const log = r.status === "skipped" && r.id ? await db.emailLog.findUnique({ where: { id: r.id }, select: { detail: true } }) : null;
    status = r.status === "sent" ? "sent" : log?.detail === "email provider not configured" ? "not_configured" : "failed";
  } else {
    try { status = await sendInviteSms(inv.mobile, first(me.name), inviteUrl(inv.token)); } catch { status = "failed"; }
  }
  await db.invitation.update({ where: { id }, data: { channel, sendStatus: status, ...(status === "sent" ? { sendCount: { increment: 1 }, sentAt: new Date() } : {}) } });
  await audit(me.id, `visitor.send_${channel}`, `${inv.id}`, status);
  return status;
}

/** Public invitation page: the invitation by token, marked opened the first time. */
export async function openInvitation(token: string) {
  const inv = await db.invitation.findUnique({ where: { token } });
  if (!inv) return null;
  if (!inv.openedAt) await db.invitation.update({ where: { id: inv.id }, data: { openedAt: new Date() } });
  const [inviter, ev] = await Promise.all([
    db.member.findUnique({ where: { id: inv.inviterId }, select: { name: true, status: true } }),
    inv.eventId ? db.event.findUnique({ where: { id: inv.eventId } }) : null,
  ]);
  return { inv, inviter: inviter?.name ?? "A BECCI member", event: ev && ["upcoming", "today"].includes(phase(ev)) ? ev : null };
}

export async function stopInvitations(token: string) {
  const inv = await db.invitation.findUnique({ where: { token } });
  if (!inv) return false;
  for (const v of [inv.mobile, inv.email].filter(Boolean)) await db.contactOptOut.upsert({ where: { key: optKey(v) }, update: {}, create: { key: optKey(v) } });
  await audit(`visitor:${inv.id}`, "visitor.opt_out", `${inv.id}`);
  return true;
}

/** After a new registration is confirmed: link it to the invitation that brought the visitor, tell the inviter. */
export async function claimInvitation(member: { id: string; name: string; mobile: string }) {
  const jar = await cookies();
  const token = jar.get(INVITE_COOKIE)?.value;
  const inv = token
    ? await db.invitation.findUnique({ where: { token } })
    : await db.invitation.findFirst({ where: { mobile: member.mobile }, orderBy: { createdAt: "desc" } });
  if (token) jar.delete(INVITE_COOKIE);
  if (!inv || inv.inviterId === member.id) return;
  await db.member.update({ where: { id: member.id }, data: { invitedBy: inv.token } });
  await notify(inv.inviterId, `${member.name} registered`, "A visitor you invited completed BECCI registration.", "/visitors");
}
