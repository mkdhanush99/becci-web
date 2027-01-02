import type { Metadata } from "next";
import { KpiRow, PageHeader, StatusPill } from "@/design/ui";
import { TD, TR, Table } from "@/design/admin-list";
import { inr } from "@/lib/referrals";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Growth Tracker" };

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
    db.meeting.count({ where: { status: "completed" } }),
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
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Growth Tracker"
        lead="Your referral results, chapter-wide closed business and the members who give the most."
      />

      <section className="flex flex-col gap-3">
        <h2 className="t-h3 text-text-primary">Your results</h2>
        <KpiRow items={[
          { label: "Referrals given", value: mySent.length, href: "/referrals?tab=given" },
          { label: "Referrals received", value: myReceived.length, href: "/referrals" },
          { label: "Won", value: myWon.length },
          { label: "Business value recorded", value: myWonValue, format: "inr" },
          { label: "Giver rating", value: myRatings.length ? `${myAvgRating} / 5` : "—", note: myRatings.length ? `${myRatings.length} rating${myRatings.length === 1 ? "" : "s"}` : "No ratings yet" },
        ]} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="t-h3 text-text-primary">Chapter and platform</h2>
        <KpiRow items={[
          { label: "Active members", value: memberMap.size },
          { label: "Referrals tracked", value: allRefs.length },
          { label: "Closed business", value: chapterValue, format: "inr", note: `${inr(verifiedValue)} verified` },
          { label: "1:1 meetings held", value: oneToOnes, note: `${upcomingEvents} upcoming chapter event${upcomingEvents === 1 ? "" : "s"}` },
        ]} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="t-h3 text-text-primary">Leaderboard</h2>
        {leaderboard.length === 0 ? (
          <p className="t-body-s text-text-secondary">No referral activity recorded yet.</p>
        ) : (
          <Table min={560} head={["Rank", "Member", "Referrals given", "Closed business value"]}>
            {leaderboard.map((row, idx) => (
              <tr key={row.id} className={`${TR} ${row.id === me.id ? "bg-bg-accent-soft" : ""}`}>
                <td className={TD}>{idx + 1}</td>
                <td className={TD}>
                  <span className="flex items-center gap-2"><span className="font-medium text-text-primary">{row.name}</span>{row.id === me.id && <StatusPill tone="info">You</StatusPill>}</span>
                  <span className="t-caption text-text-secondary">{row.profession}</span>
                </td>
                <td className={TD}>{row.given}</td>
                <td className={TD}>{inr(row.wonValue)}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </main>
  );
}
