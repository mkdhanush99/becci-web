// Visitor Invitations & Management (/visitors).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { istWhen } from "@/lib/events";
import { MAX_SENDS, RESEND_GAP_H } from "@/lib/invitations";
import { inviteSmsReady } from "@/lib/sms";
import { VisitorsClient } from "./VisitorsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitors" };

const stageOf = (s?: string) =>
  !s ? "Invited" : s === "OTP_PENDING" ? "Applied" : s === "ACTIVE" ? "Activated" : s === "APPROVED" ? "Approved" : ["REJECTED", "CANCELLED"].includes(s) ? "Closed" : "OTP done";

export default async function VisitorsPage() {
  const me = await requireMember();
  const [invites, events] = await Promise.all([
    db.invitation.findMany({ where: { inviterId: me.id }, orderBy: { createdAt: "desc" } }),
    db.event.findMany({ where: { cancelledAt: null, date: { gt: new Date() } }, orderBy: { date: "asc" }, take: 20 }),
  ]);
  const evTitle = new Map(events.map((e) => [e.id, `${e.title} · ${istWhen(e.date)}`]));
  const joined = invites.length
    ? await db.member.findMany({ where: { invitedBy: { in: invites.map((i) => i.token) } }, select: { invitedBy: true, status: true } })
    : [];
  const statusByToken = new Map(joined.map((j) => [j.invitedBy, j.status]));

  let vNotes: Record<string, { note: string; followUpDate: string }> = {};
  try {
    const bdp = JSON.parse(me.data || "{}").bdp ?? {};
    if (bdp.visitorNotes && typeof bdp.visitorNotes === "object") vNotes = bdp.visitorNotes;
  } catch {}

  const rows = invites.map((i) => ({
    id: i.id,
    name: i.name,
    mobile: i.mobile,
    token: i.token,
    email: i.email,
    eventTitle: i.eventId ? evTitle.get(i.eventId) ?? null : null,
    consent: i.consent,
    channel: i.channel,
    sendStatus: i.sendStatus,
    sendCount: i.sendCount,
    sentAt: i.sentAt?.toISOString() ?? null,
    openedAt: i.openedAt?.toISOString() ?? null,
    canResend: i.consent && i.sendCount < MAX_SENDS && (!i.sentAt || Date.now() - i.sentAt.getTime() >= RESEND_GAP_H * 36e5),
    stage: stageOf(statusByToken.get(i.token)),
    createdAt: i.createdAt.toISOString(),
    note: vNotes[String(i.id)]?.note ?? "",
    followUpDate: vNotes[String(i.id)]?.followUpDate ?? "",
  }));

  const emailReady = !!process.env.RESEND_API_KEY || (process.env.EMAIL_TRANSPORT === "capture" && process.env.APP_ENV !== "production");
  return <VisitorsClient rows={rows} events={events.map((e) => ({ id: e.id, label: `${e.title} · ${istWhen(e.date)}` }))} smsReady={inviteSmsReady()} emailReady={emailReady} />;
}
