import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Platform Reports · Admin" };

export default async function AdminReportsPage() {
  await requireAdmin();

  const [
    memberGroups,
    referralGroups,
    wonAgg,
    verifiedAgg,
    eventsCount,
    oneToOneCount,
    visitorCount,
    openTickets,
    openRecovery,
    openDataReqs,
  ] = await Promise.all([
    db.member.groupBy({ by: ["status"], _count: { _all: true } }),
    db.referral.groupBy({ by: ["status"], _count: { _all: true } }),
    db.referral.aggregate({ where: { status: "WON" }, _sum: { confirmedValue: true } }),
    db.referral.aggregate({ where: { status: "WON", verified: true }, _sum: { confirmedValue: true } }),
    db.event.count(),
    db.post.count({ where: { kind: "MEETING_1TO1" } }),
    db.invitation.count(),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.recoveryRequest.count({ where: { status: "OPEN" } }),
    db.dataRequest.count({ where: { status: "OPEN" } }),
  ]);

  const totalMembers = memberGroups.reduce((a, b) => a + b._count._all, 0);
  const totalReferrals = referralGroups.reduce((a, b) => a + b._count._all, 0);
  const wonValue = wonAgg._sum.confirmedValue ?? 0;
  const verifiedValue = verifiedAgg._sum.confirmedValue ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Platform &amp; Chapter Reports</h1>
          <p className="mt-1 text-sm text-slate">
            Live operational summary across membership, Biz Connect referrals, chapter activities, and support queues.
          </p>
        </div>
        <Link href="/admin/export" className="btn-ghost text-sm">Export CSV</Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <p className="text-xs uppercase text-slate">Total Members</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalMembers}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Total Referrals</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalReferrals}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Closed Business Value</p>
          <p className="mt-1 text-2xl font-bold text-navy">₹{wonValue.toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-slate">Verified: ₹{verifiedValue.toLocaleString("en-IN")}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Open Operations Queue</p>
          <p className="mt-1 text-2xl font-bold text-navy">{openTickets + openRecovery + openDataReqs}</p>
          <p className="mt-1 text-xs text-slate">{openTickets} tickets · {openRecovery} recovery · {openDataReqs} data</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="card space-y-3">
          <h2 className="text-lg font-semibold text-navy">Membership Breakdown</h2>
          {memberGroups.length === 0 ? (
            <p className="text-sm text-slate">No members recorded.</p>
          ) : (
            <ul className="divide-y divide-slate/15 text-sm">
              {memberGroups.map((g) => (
                <li key={g.status} className="flex items-center justify-between py-2">
                  <span className="font-medium text-navy">{g.status}</span>
                  <span className="font-mono text-slate">{g._count._all}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card space-y-3">
          <h2 className="text-lg font-semibold text-navy">Biz Connect Activity</h2>
          <ul className="divide-y divide-slate/15 text-sm">
            <li className="flex items-center justify-between py-2">
              <span className="text-navy">Chapter Events</span>
              <span className="font-mono text-slate">{eventsCount}</span>
            </li>
            <li className="flex items-center justify-between py-2">
              <span className="text-navy">1:1 Meetings</span>
              <span className="font-mono text-slate">{oneToOneCount}</span>
            </li>
            <li className="flex items-center justify-between py-2">
              <span className="text-navy">Visitor Invitations</span>
              <span className="font-mono text-slate">{visitorCount}</span>
            </li>
            {referralGroups.map((g) => (
              <li key={g.status} className="flex items-center justify-between py-2">
                <span className="text-navy">Referrals · {g.status}</span>
                <span className="font-mono text-slate">{g._count._all}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
