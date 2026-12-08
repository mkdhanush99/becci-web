// Biz Connect: what needs the member now (design audit F4/F5). Performance numbers live in Growth Tracker only.
// v3 design language: tool strip (one hued block per tool, live counts), the reply queue, and shortcuts. Real counts only.
import type { Metadata } from "next";
import Link from "next/link";
import { Icon, StatusPill } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { meetingCounts } from "@/lib/one-to-one";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect" };

const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];

export default async function BizConnectHubPage() {
  const me = await requireMember();
  const now = new Date();
  const [toAck, givenOpen, mc, upcomingEvents, visitors, passport, myReqs, responding, myPartner, wonVerified] = await Promise.all([
    db.referral.count({ where: { toId: me.id, status: "SUBMITTED" } }),
    db.referral.count({ where: { fromId: me.id, status: { in: OPEN_REF } } }),
    meetingCounts(me.id),
    db.event.count({ where: { date: { gte: now } } }),
    db.invitation.count({ where: { inviterId: me.id } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { status: true } }),
    db.listing.count({ where: { memberId: me.id, kind: { in: ["BUY", "RFQ"] }, status: { not: "closed" } } }),
    db.listing.count({ where: { memberId: { not: me.id }, kind: { in: ["BUY", "RFQ"] }, replies: { some: { fromId: me.id } } } }),
    db.listing.count({ where: { memberId: me.id, kind: "PARTNERSHIP" } }),
    db.referral.count({ where: { fromId: me.id, status: "WON", verified: true } }),
  ]);
  const requestsToMe = mc.toAnswer;
  const confirmedAhead = mc.ahead;

  // One block per tool; the number is the tool's own live count. Gold edge only where something waits on the member.
  const tools: { label: string; href: string; icon: IconName; n: number; unit: string; hot?: boolean }[] = [
    { label: "Referrals", href: "/referrals", icon: "share", n: toAck + givenOpen, unit: toAck ? `${toAck} to acknowledge` : "open referrals", hot: toAck > 0 },
    { label: "Requirements", href: "/requirements", icon: "search", n: myReqs, unit: responding ? `open · ${responding} replied` : "open requirements" },
    { label: "Partnerships", href: "/partnerships", icon: "users", n: myPartner, unit: "collaboration posts" },
    { label: "Meetings & events", href: "/meetings", icon: "calendar", n: requestsToMe + confirmedAhead, unit: requestsToMe ? `${requestsToMe} to answer` : "1:1s ahead", hot: requestsToMe > 0 },
    { label: "Visitors", href: "/visitors", icon: "user", n: visitors, unit: "guests invited" },
    { label: "Growth Tracker", href: "/growth-tracker", icon: "award", n: wonVerified, unit: "verified wins" },
  ];

  // The queue holds only what waits on the member; tool totals live in the strip above, never twice.
  const queue: { icon: IconName; title: string; sub: string; n: number; href: string; act?: boolean; none: string }[] = [
    { icon: "award", title: "Referrals waiting for your acknowledgement", sub: "Members passed you a lead", n: toAck, href: "/referrals", act: true, none: "None waiting" },
    { icon: "calendar", title: "1:1 meeting requests to answer", sub: "Accept, decline or propose a new time", n: requestsToMe, href: "/meetings", act: true, none: "None waiting" },
    { icon: "calendar", title: "Upcoming chapter events", sub: "RSVP and check in with QR", n: upcomingEvents, href: "/meetings?tab=calendar", none: "None scheduled" },
  ];
  const urgent = queue.filter((q) => q.act && q.n > 0).length;

  const shortcuts: { label: string; href: string; icon: IconName }[] = [
    { label: "Give a referral", href: "/referrals?new=1", icon: "share" },
    { label: "Post a requirement", href: "/requirements?new=1", icon: "search" },
    { label: "Request a 1:1 meeting", href: "/meetings", icon: "calendar" },
    { label: "Find members to connect", href: "/community", icon: "users" },
  ];

  return (
    <main data-ds3 className="flex w-full min-w-0 max-w-[1440px] flex-col gap-7 px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between" data-page-header>
        <div className="flex max-w-[760px] flex-col gap-3">
          <p className="v3-over">Grow your business · Biz Connect</p>
          <h1 className="v3-display">Biz Connect.<br /><span className="v3-soft">{urgent ? `${urgent} item${urgent === 1 ? "" : "s"} need${urgent === 1 ? "s" : ""} your reply.` : "Nothing needs your reply right now."}</span></h1>
          {passport && <span><StatusPill tone={passport.status === "live" ? "success" : "neutral"}>Passport {passport.status === "live" ? "live" : "hidden"}</StatusPill></span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/referrals?new=1" className="v3-btn v3-btn-solid"><Icon name="share" size={16} />Give a referral</Link>
          <Link href="/requirements?new=1" className="v3-btn v3-btn-line"><Icon name="plus" size={16} />Post a requirement</Link>
        </div>
      </header>

      {/* Tool strip: neutral cards, one live count each; a gold edge marks a tool that has something waiting */}
      <nav aria-labelledby="bc-tools" className="flex flex-col gap-3">
        <h2 id="bc-tools" className="v3-over">Your tools</h2>
        <ul className="v3-strip grid-cols-1 sm:grid-cols-3 xl:grid-cols-6" role="list">
          {tools.map((t) => (
            <li key={t.href} className="contents">
              <Link href={t.href} data-tool={t.label} data-hot={t.hot ? "" : undefined}>
                <span className="flex items-center justify-between gap-2">
                  <span className="v3-ico sm" data-hue={t.hot ? "gold" : undefined}><Icon name={t.icon} size={16} /></span>
                  <Icon name="arrow-right" size={16} className="text-[#98A2B3] max-sm:hidden" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col sm:mt-2">
                  <span className="text-[15px] font-semibold leading-5 text-[#081A30]">{t.label}</span>
                  <span className="t-caption truncate text-[#667085] sm:hidden">{t.unit}</span>
                </span>
                <span className="flex items-baseline gap-1.5"><span className="v3-num text-[22px] leading-7 sm:text-[26px]">{t.n}</span><span className="t-caption truncate text-[#667085] max-sm:hidden">{t.unit}</span></span>
                <Icon name="chevron-right" size={18} className="text-[#98A2B3] sm:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="bc-queue" className="v3-panel min-w-0 self-start overflow-hidden">
          <div className="v3-head">
            <h2 id="bc-queue" className="v3-h2 flex-1 !text-[17px]">Waiting on you</h2>
            {urgent > 0 && <span className="v3-count" data-hot data-hue="gold">{urgent}</span>}
          </div>
          <ul className="divide-y divide-[#EEF1F5]" role="list">
            {queue.map((q) => (
              <li key={q.title}>
                <Link href={q.href} className="v3-row !py-3.5" data-hue={q.act && q.n ? "gold" : undefined}>
                  <span className="v3-ico"><Icon name={q.icon} size={17} /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-[#081A30]">{q.title}</span><span className="t-caption text-[#667085]">{q.n ? q.sub : q.none}</span></span>
                  {q.n > 0 && <span className="v3-count" data-hot={q.act ? "" : undefined}>{q.n}</span>}
                  <Icon name="chevron-right" size={18} className="text-[#98A2B3]" />
                </Link>
              </li>
            ))}
          </ul>
          {urgent === 0 && <p className="t-body-s border-t border-[#EEF1F5] px-5 py-4 text-[#667085]">Nothing is waiting on you. <Link href="/referrals?new=1" className="v3-link">Pass on a referral<Icon name="arrow-right" size={14} /></Link></p>}
        </section>

        <div className="flex min-w-0 flex-col gap-8">
          <section aria-labelledby="bc-start" className="flex flex-col gap-3">
            <h2 id="bc-start" className="v3-over">Start something</h2>
            <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1" role="list">
              {shortcuts.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="v3-node h-full !min-h-14">
                    <span className="v3-ico sm"><Icon name={s.icon} size={16} /></span>
                    <span className="v3-node-t min-w-0 flex-1">{s.label}</span>
                    <Icon name="arrow-right" size={16} className="text-[#98A2B3]" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="v3-sec flex flex-col gap-2 pt-4" aria-labelledby="bc-more">
            <h2 id="bc-more" className="t-label-m text-[#081A30]">Results and saved contacts</h2>
            <p className="t-body-s text-[#667085]">Referral performance and the chapter leaderboard are in Growth Tracker. Private notes and saved members are in Connections.</p>
            <span className="mt-1 flex flex-wrap gap-4">
              <Link href="/growth-tracker" className="v3-link">Growth Tracker<Icon name="arrow-right" size={14} /></Link>
              <Link href="/connections" className="v3-link">Connections<Icon name="arrow-right" size={14} /></Link>
            </span>
          </section>
        </div>
      </div>
    </main>
  );
}
