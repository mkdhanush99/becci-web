import type { Metadata } from "next";
import { Card, PageHeader, StatusPill } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Growth Tracker & Leaderboard" };

export default async function GrowthTrackerPage() {
  const me = await requireMember();

  const [allRefs, activeMembers, upcomingEvents, oneToOnes] = await Promise.all([
    db.referral.findMany({
      select: {
        id: true,
        fromId: true,
        toId: true,
        status: true,
        confirmedValue: true,
        verified: true,
        rating: true,
      },
    }),
    db.member.findMany({
      where: { status: { in: ["ACTIVE", "APPROVED"] } },
      select: { id: true, name: true, profession: true },
    }),
    db.event.count({ where: { date: { gte: new Date() } } }),
    db.post.count({ where: { kind: "MEETING_1TO1" } }),
  ]);

  const memberMap = new Map(activeMembers.map((m) => [m.id, m]));

  // Personal stats
  const mySent = allRefs.filter((r) => r.fromId === me.id);
  const myReceived = allRefs.filter((r) => r.toId === me.id);
  const myWon = allRefs.filter((r) => r.status === "WON" && (r.fromId === me.id || r.toId === me.id));
  const myWonValue = myWon.reduce((s, r) => s + r.confirmedValue, 0);
  const myRatings = mySent.filter((r) => r.rating > 0).map((r) => r.rating);
  const myAvgRating = myRatings.length ? (myRatings.reduce((a, b) => a + b, 0) / myRatings.length).toFixed(1) : "—";

  // Chapter-wide stats
  const chapterWon = allRefs.filter((r) => r.status === "WON");
  const chapterValue = chapterWon.reduce((s, r) => s + r.confirmedValue, 0);
  const verifiedValue = chapterWon.filter((r) => r.verified).reduce((s, r) => s + r.confirmedValue, 0);

  // Leaderboard aggregation (only active/approved members, no private contact info)
  const boardMap = new Map<string, { id: string; name: string; profession: string; given: number; wonValue: number }>();
  for (const m of activeMembers) {
    boardMap.set(m.id, { id: m.id, name: m.name, profession: m.profession || "Member", given: 0, wonValue: 0 });
  }
  for (const r of allRefs) {
    const giver = boardMap.get(r.fromId);
    if (giver) {
      giver.given += 1;
      if (r.status === "WON") giver.wonValue += r.confirmedValue;
    }
  }
  const leaderboard = [...boardMap.values()]
    .filter((row) => row.given > 0 || row.wonValue > 0)
    .sort((a, b) => b.wonValue - a.wonValue || b.given - a.given)
    .slice(0, 10);

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Biz Connect"
        title="Business Growth Tracker & Leaderboard"
        lead="Track your referral pipeline, chapter-wide business closure, and top contributing BECCI members."
      />

      <section className="space-y-3">
        <h2 className="t-h4 text-text-primary">My Performance Summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Referrals Given / Received</p>
            <p className="t-h3 mt-1 text-text-primary">{mySent.length} / {myReceived.length}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Closed Won Referrals</p>
            <p className="t-h3 mt-1 text-text-primary">{myWon.length}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Business Value Recorded</p>
            <p className="t-h3 mt-1 text-text-primary">₹{myWonValue.toLocaleString("en-IN")}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Giver Rating</p>
            <p className="t-h3 mt-1 text-text-primary">{myAvgRating}{myRatings.length ? " / 5" : ""}</p>
          </Card>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="t-h4 text-text-primary">Chapter &amp; Platform Summary</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Active / Approved Members</p>
            <p className="t-h3 mt-1 text-text-primary">{memberMap.size}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Total Closed Business</p>
            <p className="t-h3 mt-1 text-text-primary">₹{chapterValue.toLocaleString("en-IN")}</p>
            <p className="t-caption mt-1 text-text-tertiary">Verified: ₹{verifiedValue.toLocaleString("en-IN")}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">Total Referrals Tracked</p>
            <p className="t-h3 mt-1 text-text-primary">{allRefs.length}</p>
          </Card>
          <Card className="p-5">
            <p className="t-caption text-text-secondary">1:1 Meetings / Upcoming Events</p>
            <p className="t-h3 mt-1 text-text-primary">{oneToOnes} / {upcomingEvents}</p>
          </Card>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="t-h4 text-text-primary">Member Leaderboard</h2>
        <Card className="overflow-x-auto p-0">
          {leaderboard.length === 0 ? (
            <p className="p-6 text-sm text-text-secondary">No referral activity recorded yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-default bg-bg-subtle text-xs uppercase text-text-secondary">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Referrals Given</th>
                  <th className="px-4 py-3">Closed Business Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {leaderboard.map((row, idx) => (
                  <tr key={row.id} className={row.id === me.id ? "bg-bg-accent-soft/40" : ""}>
                    <td className="px-4 py-3 font-mono font-semibold text-text-primary">#{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-text-primary">{row.name}</span>
                        {row.id === me.id && <StatusPill tone="info">You</StatusPill>}
                      </div>
                      <span className="t-caption text-text-secondary">{row.profession}</span>
                    </td>
                    <td className="px-4 py-3 text-text-primary">{row.given}</td>
                    <td className="px-4 py-3 font-medium text-text-primary">₹{row.wonValue.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </section>
    </main>
  );
}
