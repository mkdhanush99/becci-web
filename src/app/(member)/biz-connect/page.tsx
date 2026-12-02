// Biz Connect: what needs the member now (design audit F4/F5). Performance numbers live in Growth Tracker only.
import type { Metadata } from "next";
import Link from "next/link";
import { Icon, PageHeader, StatusPill } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseOneToOne } from "@/lib/meetings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect" };

const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];

export default async function BizConnectHubPage() {
  const me = await requireMember();
  const now = new Date();
  const [toAck, givenOpen, meetingPosts, upcomingEvents, visitors, passport] = await Promise.all([
    db.referral.count({ where: { toId: me.id, status: "SUBMITTED" } }),
    db.referral.count({ where: { fromId: me.id, status: { in: OPEN_REF } } }),
    db.post.findMany({ where: { kind: "MEETING_1TO1", link: { contains: me.id } }, select: { id: true, title: true, body: true, createdAt: true } }),
    db.event.count({ where: { date: { gte: now } } }),
    db.invitation.count({ where: { inviterId: me.id } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { status: true } }),
  ]);
  const meetings = meetingPosts.map(parseOneToOne).filter((m): m is NonNullable<typeof m> => !!m);
  const requestsToMe = meetings.filter((m) => m.toId === me.id && m.status === "REQUESTED").length;
  const confirmedAhead = meetings.filter((m) => m.status === "CONFIRMED" && (!m.dateTime || new Date(m.dateTime) >= now)).length;

  const queue: { icon: IconName; title: string; sub: string; n: number; href: string; act?: boolean }[] = [
    { icon: "award", title: "Referrals waiting for your acknowledgement", sub: "Members passed you a lead", n: toAck, href: "/referrals", act: true },
    { icon: "calendar", title: "1:1 meeting requests to answer", sub: "Accept or decline", n: requestsToMe, href: "/meetings", act: true },
    { icon: "calendar", title: "Confirmed 1:1 meetings ahead", sub: "Mark them completed afterwards", n: confirmedAhead, href: "/meetings" },
    { icon: "award", title: "Referrals you gave that are still open", sub: "Follow up until they close", n: givenOpen, href: "/referrals?tab=given" },
    { icon: "calendar", title: "Upcoming chapter events", sub: "RSVP and check in with QR", n: upcomingEvents, href: "/meetings?tab=calendar" },
    { icon: "users", title: "Visitors you invited", sub: "Record follow-ups", n: visitors, href: "/visitors" },
  ];
  const urgent = queue.filter((q) => q.act && q.n > 0).length;

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        title="Biz Connect"
        lead={urgent ? `${urgent} item${urgent === 1 ? "" : "s"} need${urgent === 1 ? "s" : ""} your reply.` : "Nothing needs your reply right now."}
        actions={passport && <StatusPill tone={passport.status === "live" ? "success" : "neutral"}>Passport {passport.status === "live" ? "live" : "hidden"}</StatusPill>}
      />
      <ul className="max-w-[760px] divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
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
      <p className="t-body-s text-text-secondary">
        Your referral performance and the chapter leaderboard are in <Link href="/growth-tracker" className="text-text-accent hover:underline">Growth Tracker</Link>. Private notes and saved members are in <Link href="/connections" className="text-text-accent hover:underline">Connections</Link>.
      </p>
    </main>
  );
}
