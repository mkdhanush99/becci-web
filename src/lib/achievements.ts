import "server-only";
import { db } from "./db";

// Public figures: only approved + activated members, only admin-verified referral business,
// names only with consent. Detailed metrics stay in the member portal.
export async function achievements() {
  const [members, value, topNet, invites] = await Promise.all([
    db.member.count({ where: { status: "ACTIVE", role: "member" } }),
    db.referral.aggregate({ where: { verified: true }, _sum: { confirmedValue: true } }),
    db.referral.groupBy({ by: ["fromId"], where: { verified: true }, _sum: { confirmedValue: true }, orderBy: { _sum: { confirmedValue: "desc" } }, take: 1 }),
    db.member.findMany({ where: { status: "ACTIVE", invitedBy: { not: "" } }, select: { invitedBy: true } }),
  ]);
  // Top inviter = most activated invitees.
  const tokens = await db.invitation.findMany({ where: { token: { in: invites.map((i) => i.invitedBy) } }, select: { inviterId: true } });
  const tally = tokens.reduce<Record<string, number>>((a, t) => ((a[t.inviterId] = (a[t.inviterId] ?? 0) + 1), a), {});
  const topInviterId = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
  const ids = [topNet[0]?.fromId, topInviterId].filter(Boolean) as string[];
  const named = await db.member.findMany({ where: { id: { in: ids }, publicConsent: true, status: "ACTIVE" }, select: { id: true, name: true } });
  const nameOf = (id?: string) => named.find((n) => n.id === id)?.name ?? null;
  return {
    members,
    verifiedValue: value._sum.confirmedValue ?? 0,
    topNetworker: topNet[0] ? nameOf(topNet[0].fromId) : null,
    topInviter: topInviterId ? nameOf(topInviterId) : null,
  };
}
