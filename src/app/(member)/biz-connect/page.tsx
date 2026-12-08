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

type Hue = "sapphire" | "emerald" | "gold" | "coral" | "violet" | "teal" | "rose" | "slate";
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

  // One block per tool; the number is the tool's own live count, the caption says what it counts.
  const tools: { label: string; sub: string; href: string; icon: IconName; hue: Hue; n: number; unit: string }[] = [
    { label: "Referrals", sub: "Give and track business referrals", href: "/referrals", icon: "share", hue: "emerald", n: toAck + givenOpen, unit: toAck ? `${toAck} to acknowledge` : "open referrals" },
    { label: "Requirements", sub: "Post what you need, respond to others", href: "/requirements", icon: "search", hue: "rose", n: myReqs, unit: responding ? `open · ${responding} replied` : "open requirements" },
    { label: "Partnerships", sub: "Collaboration requests", href: "/partnerships", icon: "users", hue: "teal", n: myPartner, unit: "collaboration posts" },
    { label: "Meetings & events", sub: "1:1s and chapter calendar", href: "/meetings", icon: "calendar", hue: "violet", n: requestsToMe + confirmedAhead, unit: requestsToMe ? `${requestsToMe} to answer` : "1:1s ahead" },
    { label: "Visitors", sub: "Guests you invited", href: "/visitors", icon: "user", hue: "sapphire", n: visitors, unit: "guests invited" },
    { label: "Growth Tracker", sub: "Your results and leaderboard", href: "/growth-tracker", icon: "award", hue: "gold", n: wonVerified, unit: "verified wins" },
  ];

  const queue: { icon: IconName; title: string; sub: string; n: number; href: string; hue: Hue; act?: boolean }[] = [
    { icon: "award", title: "Referrals waiting for your acknowledgement", sub: "Members passed you a lead", n: toAck, href: "/referrals", hue: "emerald", act: true },
    { icon: "calendar", title: "1:1 meeting requests to answer", sub: "Accept, decline or propose a new time", n: requestsToMe, href: "/meetings", hue: "violet", act: true },
    { icon: "calendar", title: "Accepted 1:1 meetings ahead", sub: "Mark them as met afterwards", n: confirmedAhead, href: "/meetings", hue: "violet" },
    { icon: "award", title: "Referrals you gave that are still open", sub: "Follow up until they close", n: givenOpen, href: "/referrals?tab=given", hue: "emerald" },
    { icon: "calendar", title: "Upcoming chapter events", sub: "RSVP and check in with QR", n: upcomingEvents, href: "/meetings?tab=calendar", hue: "teal" },
    { icon: "users", title: "Visitors you invited", sub: "Record follow-ups", n: visitors, href: "/visitors", hue: "sapphire" },
  ];
  const urgent = queue.filter((q) => q.act && q.n > 0).length;

  const shortcuts: { k: string; label: string; href: string; icon: IconName; hue: Hue }[] = [
    { k: "Referrals", label: "Give a referral", href: "/referrals?new=1", icon: "share", hue: "emerald" },
    { k: "Requirements", label: "Post a requirement", href: "/requirements?new=1", icon: "search", hue: "rose" },
    { k: "Meetings", label: "Request a 1:1 meeting", href: "/meetings", icon: "calendar", hue: "violet" },
    { k: "Directory", label: "Find members to connect", href: "/community", icon: "users", hue: "sapphire" },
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

      {/* Tool strip: one coloured block per tool, each a live count */}
      <nav aria-labelledby="bc-tools" className="flex flex-col gap-3">
        <h2 id="bc-tools" className="v3-over">Your tools</h2>
        <ul className="v3-strip grid-cols-2 md:grid-cols-3 xl:grid-cols-6" role="list">
          {tools.map((t) => (
            <li key={t.href} className="contents">
              <Link href={t.href} data-hue={t.hue} data-tool={t.label}>
                <span className="flex items-center justify-between gap-2">
                  <span className="flex size-8 items-center justify-center rounded-[9px] bg-white/70 ring-1 ring-[var(--h-bd)]"><Icon name={t.icon} size={16} /></span>
                  <Icon name="arrow-right" size={16} className="opacity-60" />
                </span>
                <span className="mt-3 text-[15px] font-semibold leading-5">{t.label}</span>
                <span className="flex items-baseline gap-1.5"><span className="v3-num !text-[var(--h-ink)] text-[26px] leading-7">{t.n}</span><span className="t-caption truncate opacity-90">{t.unit}</span></span>
                <span className="t-caption mt-auto hidden pt-1 opacity-80 sm:block">{t.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="bc-queue" className="v3-panel min-w-0 self-start overflow-hidden">
          <div className="v3-head">
            <h2 id="bc-queue" className="v3-h2 flex-1 !text-[17px]">Your queue</h2>
            {urgent > 0 && <span className="v3-tag" data-hue="gold"><i />{urgent} to reply</span>}
          </div>
          <ul className="divide-y divide-[#EEF1F5]" role="list">
            {queue.map((q) => (
              <li key={q.title}>
                <Link href={q.href} className="v3-row !py-3.5" data-hue={q.hue}>
                  <span className="v3-ico"><Icon name={q.icon} size={17} /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-[#081A30]">{q.title}</span><span className="t-caption text-[#667085]">{q.sub}</span></span>
                  <span className="v3-count" data-hot={q.act && q.n ? "" : undefined}>{q.n}</span>
                  <Icon name="chevron-right" size={18} className="text-[#98A2B3]" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="bc-start" className="flex flex-col gap-3">
            <h2 id="bc-start" className="v3-over">Start something</h2>
            <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1" role="list">
              {shortcuts.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="v3-node h-full" data-hue={s.hue}>
                    <span className="v3-ico sm"><Icon name={s.icon} size={16} /></span>
                    <span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">{s.k}</span><span className="v3-node-t">{s.label}</span></span>
                    <Icon name="arrow-right" size={16} className="text-[#98A2B3]" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="v3-tint flex flex-col gap-2 p-5" data-hue="gold" aria-labelledby="bc-more">
            <h2 id="bc-more" className="text-[15px] font-semibold leading-5">Results and saved contacts</h2>
            <p className="t-body-s opacity-90">Your referral performance and the chapter leaderboard are in Growth Tracker. Private notes and saved members are in Connections.</p>
            <span className="mt-1 flex flex-wrap gap-4">
              <Link href="/growth-tracker" className="t-label-m inline-flex items-center gap-1 hover:underline">Growth Tracker<Icon name="arrow-right" size={14} /></Link>
              <Link href="/connections" className="t-label-m inline-flex items-center gap-1 hover:underline">Connections<Icon name="arrow-right" size={14} /></Link>
            </span>
          </section>
        </div>
      </div>
    </main>
  );
}
