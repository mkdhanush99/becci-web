// Visitor Invitations & Management (/visitors).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { VisitorsClient } from "./VisitorsClient";

export const metadata: Metadata = { title: "Visitors" };

const stageOf = (s?: string) =>
  !s ? "Invited" : s === "OTP_PENDING" ? "Applied" : s === "ACTIVE" ? "Activated" : s === "APPROVED" ? "Approved" : ["REJECTED", "CANCELLED"].includes(s) ? "Closed" : "OTP done";

export default async function VisitorsPage() {
  const me = await requireMember();
  const invites = await db.invitation.findMany({ where: { inviterId: me.id }, orderBy: { createdAt: "desc" } });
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
    stage: stageOf(statusByToken.get(i.token)),
    createdAt: i.createdAt.toISOString(),
    note: vNotes[String(i.id)]?.note ?? "",
    followUpDate: vNotes[String(i.id)]?.followUpDate ?? "",
  }));

  return <VisitorsClient rows={rows} />;
}
