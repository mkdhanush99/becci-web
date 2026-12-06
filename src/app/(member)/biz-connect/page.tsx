// Biz Connect: what needs the member now (design audit F4/F5). Performance numbers live in Growth Tracker only.
import type { Metadata } from "next";
import Link from "next/link";
import { Icon, PageHeader, StatusPill } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { meetingCounts } from "@/lib/one-to-one";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect" };

const TOOLS: { label: string; sub: string; href: string; icon: IconName }[] = [
  { label: "Referrals", sub: "Give and track business referrals", href: "/referrals", icon: "share" },
  { label: "Requirements", sub: "Post what you need, respond to others", href: "/requirements", icon: "search" },
  { label: "Partnerships", sub: "Collaboration requests", href: "/partnerships", icon: "users" },
  { label: "Meetings & events", sub: "1:1s and chapter calendar", href: "/meetings", icon: "calendar" },
  { label: "Visitors", sub: "Guests you invited", href: "/visitors", icon: "user" },
  { label: "Growth Tracker", sub: "Your results and leaderboard", href: "/growth-tracker", icon: "award" },
];

const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];

export default async function BizConnectHubPage() {
  const me = await requireMember();
  const now = new Date();
  const [toAck, givenOpen, mc, upcomingEvents, visitors, passport] = await Promise.all([
    db.referral.count({ where: { toId: me.id, status: "SUBMITTED" } }),
    db.referral.count({ where: { fromId: me.id, status: { in: OPEN_REF } } }),
    meetingCounts(me.id),
    db.event.count({ where: { date: { gte: now } } }),
    db.invitation.count({ where: { inviterId: me.id } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { status: true } }),
  ]);
  const requestsToMe = mc.toAnswer;
  const confirmedAhead = mc.ahead;

  const queue: { icon: IconName; title: string; sub: string; n: number; href: string; act?: boolean }[] = [
    { icon: "award", title: "Referrals waiting for your acknowledgement", sub: "Members passed you a lead", n: toAck, href: "/referrals", act: true },
    { icon: "calendar", title: "1:1 meeting requests to answer", sub: "Accept, decline or propose a new time", n: requestsToMe, href: "/meetings", act: true },
    { icon: "calendar", title: "Accepted 1:1 meetings ahead", sub: "Mark them as met afterwards", n: confirmedAhead, href: "/meetings" },
    { icon: "award", title: "Referrals you gave that are still open", sub: "Follow up until they close", n: givenOpen, href: "/referrals?tab=given" },
    { icon: "calendar", title: "Upcoming chapter events", sub: "RSVP and check in with QR", n: upcomingEvents, href: "/meetings?tab=calendar" },
    { icon: "users", title: "Visitors you invited", sub: "Record follow-ups", n: visitors, href: "/visitors" },
  ];
  const urgent = queue.filter((q) => q.act && q.n > 0).length;

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        title="Biz Connect"
        lead={urgent ? `${urgent} item${urgent === 1 ? "" : "s"} need${urgent === 1 ? "s" : ""} your reply.` : "Nothing needs your reply right now."}
        actions={passport && <StatusPill tone={passport.status === "live" ? "success" : "neutral"}>Passport {passport.status === "live" ? "live" : "hidden"}</StatusPill>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-labelledby="bc-queue" className="flex min-w-0 flex-col gap-3">
      <h2 id="bc-queue" className="t-h4 text-text-primary">Your queue</h2>
      <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
        {queue.map((q) => (
          <li key={q.title}>
            <Link href={q.href} className="ds-motion flex items-center gap-4 px-5 py-4 hover:bg-bg-subtle">
              <Icon name={q.icon} size={20} className="text-text-secondary" />
              <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m text-text-primary">{q.title}</span><span className="t-caption text-text-secondary">{q.sub}</span></span>
              <span className={`t-label-s rounded-full px-2 py-0.5 tabular-nums ${q.act && q.n ? "bg-status-warning-bg text-status-warning" : "bg-bg-muted text-text-secondary"}`}>{q.n}</span>
              <Icon name="chevron-right" size={18} className="text-text-secondary" />
            </Link>
          </li>
        ))}
      </ul>
      </section>
      <nav aria-labelledby="bc-tools" className="flex flex-col gap-3">
        <h2 id="bc-tools" className="t-h4 text-text-primary">Biz Connect tools</h2>
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1" role="list">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="lift flex h-full items-center gap-3 rounded-ds-md border border-border-default bg-bg-surface px-3 py-2.5 hover:bg-bg-subtle">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-ds-sm bg-bg-accent-soft text-text-accent"><Icon name={t.icon} size={17} /></span>
                <span className="flex min-w-0 flex-col"><span className="t-label-m text-text-primary">{t.label}</span><span className="t-caption hidden truncate text-text-secondary sm:block">{t.sub}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      </div>
      <p className="t-body-s text-text-secondary">
        Your referral performance and the chapter leaderboard are in <Link href="/growth-tracker" className="text-text-accent hover:underline">Growth Tracker</Link>. Private notes and saved members are in <Link href="/connections" className="text-text-accent hover:underline">Connections</Link>.
      </p>
    </main>
  );
}
