import type { Metadata } from "next";
import { ButtonLink, Card, PageHeader, StatusPill } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BECCI Biz Connect" };

export default async function BizConnectHubPage() {
  const me = await requireMember();

  const [refsSent, refsReceived, wonValue, oneToOnes, upcomingEvents, visitors, passport] = await Promise.all([
    db.referral.count({ where: { fromId: me.id } }),
    db.referral.count({ where: { toId: me.id } }),
    db.referral.aggregate({
      where: { status: "WON", OR: [{ fromId: me.id }, { toId: me.id }] },
      _sum: { confirmedValue: true },
    }),
    db.post.count({ where: { kind: "MEETING_1TO1", link: { contains: me.id } } }),
    db.event.count({ where: { date: { gte: new Date() } } }),
    db.invitation.count({ where: { inviterId: me.id } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { slug: true, status: true } }),
  ]);

  const totalWon = wonValue._sum.confirmedValue ?? 0;

  const modules = [
    {
      title: "Business Growth Tracker & Leaderboard",
      desc: "Track referral conversion, verified business value, and chapter performance.",
      href: "/growth-tracker",
      cta: "Open Growth Tracker",
    },
    {
      title: "Referrals",
      desc: "Pass and track qualified business referrals through closure.",
      href: "/referrals",
      cta: "Manage referrals",
    },
    {
      title: "1:1 Meetings & Chapter Calendar",
      desc: "Schedule one-to-one member meetings, RSVP to chapter events, and check in via QR.",
      href: "/meetings",
      cta: "Open Meetings",
    },
    {
      title: "Visitor Invitations",
      desc: "Invite prospective business owners to chapter meetings and record follow-ups.",
      href: "/visitors",
      cta: "Manage visitors",
    },
    {
      title: "Connections & Private Notes",
      desc: "Bookmark members, keep private meeting notes, and set follow-up reminders.",
      href: "/connections",
      cta: "Open Connections",
    },
    {
      title: "Digital Business Passport",
      desc: "Share your verified BECCI identity, QR code, and vCard contact.",
      href: passport ? `/passport` : "/businesses",
      cta: passport ? "View Passport" : "Set up business",
    },
  ];

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Core Module"
        title="BECCI Biz Connect"
        lead="Your unified workspace for referrals, one-to-one meetings, chapter activities, visitors, and business growth."
        actions={
          passport && (
            <StatusPill tone={passport.status === "live" ? "success" : "neutral"}>
              Passport: {passport.status}
            </StatusPill>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="t-caption text-text-secondary">Referrals (Sent / Received)</p>
          <p className="t-h3 mt-1 text-text-primary">{refsSent} / {refsReceived}</p>
        </Card>
        <Card className="p-5">
          <p className="t-caption text-text-secondary">Closed Referral Value</p>
          <p className="t-h3 mt-1 text-text-primary">₹{totalWon.toLocaleString("en-IN")}</p>
        </Card>
        <Card className="p-5">
          <p className="t-caption text-text-secondary">1:1 Meetings / Upcoming Events</p>
          <p className="t-h3 mt-1 text-text-primary">{oneToOnes} / {upcomingEvents}</p>
        </Card>
        <Card className="p-5">
          <p className="t-caption text-text-secondary">Visitors Invited</p>
          <p className="t-h3 mt-1 text-text-primary">{visitors}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {modules.map((mod) => (
          <Card key={mod.href} className="flex flex-col justify-between gap-4 p-5">
            <div>
              <h2 className="t-h4 text-text-primary">{mod.title}</h2>
              <p className="t-body-s mt-1 text-text-secondary">{mod.desc}</p>
            </div>
            <ButtonLink href={mod.href} variant="secondary">{mod.cta}</ButtonLink>
          </Card>
        ))}
      </div>
    </main>
  );
}
