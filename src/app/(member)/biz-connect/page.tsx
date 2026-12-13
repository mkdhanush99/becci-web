// Biz Connect: what needs the member now (design audit F4/F5). Performance numbers live in Growth Tracker only.
// Chamber Register: the reply queue first, then each tool once with its live count, then shortcuts. Real counts only.
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Icon, StatusPill, cx } from "@/design/ui";
import { PageHead } from "@/design/page-head";
import { Ledger, MoreLink, RuledList, SectionTitle } from "@/design/register";
import type { IconName } from "@/design/icon-data";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { meetingCounts } from "@/lib/one-to-one";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { BIZ_STATUS, bizFor } from "@/lib/bizconnect";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect" };

const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];

export default async function BizConnectHubPage() {
  const me = await requireMember();
  const now = new Date();
  const [toAck, givenOpen, mc, upcomingEvents, visitors, passport, myReqs, responding, myPartner, wonVerified, off, myBiz, bc] = await Promise.all([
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
    getOff(),
    db.business.findFirst({ where: { memberId: me.id, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }], select: { id: true } }),
    bizFor(me.id),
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

  // Business tools: quotations, invoices and the catalogue. Hidden where System configuration switches a section off.
  const business: { label: string; desc: string; href: string; icon: IconName }[] = ([
    { label: "Quotations", desc: "Create and share estimates", href: "/quotes", icon: "file-text" },
    { label: "Invoices", desc: "Generate professional bills", href: "/invoices", icon: "file-text" },
    { label: "Customers", desc: "Maintain customer records", href: "/invoices/customers", icon: "users" },
    { label: "Products & Services", desc: "Maintain a reusable catalogue", href: myBiz ? `/businesses/${myBiz.id}/catalogue/manage` : "/businesses", icon: "package" },
    { label: "Business Reports", desc: "Track quotations and invoices", href: "/invoices/reports", icon: "dashboard" },
    { label: "Marketplace", desc: "Promote products and services", href: "/marketplace", icon: "briefcase" },
  ] as const).filter((b) => !linkOff(b.href, off));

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
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-biz-connect>
      <PageHead crumbs={[{ label: "Grow" }, { label: "Biz Connect" }]} title="Biz Connect"
        description={urgent ? `${urgent} item${urgent === 1 ? " needs" : "s need"} your reply. Referrals, requirements, partnerships and meetings with other BECCI members.` : "Nothing needs your reply right now. Referrals, requirements, partnerships and meetings with other BECCI members."}
        meta={passport ? <StatusPill tone={passport.status === "live" ? "success" : "neutral"}>Passport {passport.status === "live" ? "live" : "hidden"}</StatusPill> : undefined}
        actions={<>
          <ButtonLink href="/referrals?new=1" iconLeft="share">Give a referral</ButtonLink>
          <ButtonLink href="/requirements?new=1" variant="secondary" iconLeft="plus">Post a requirement</ButtonLink>
        </>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-8">
          {/* What waits on the member: the reply queue. Counts are live; a zero row says so in words. */}
          <section aria-labelledby="bc-queue" className="flex flex-col gap-2" data-queue>
            <SectionTitle id="bc-queue" count={urgent || undefined}>Waiting on you</SectionTitle>
            <RuledList>
              {queue.map((q) => {
                const hot = !!(q.act && q.n);
                return (
                  <li key={q.title}>
                    <Link href={q.href} className="reg-row group flex items-center gap-4 px-1 py-4 sm:px-3" data-queue-item data-hot={hot || undefined}>
                      <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-[8px] border", hot ? "border-[#E9D7AE] bg-status-warning-bg text-status-warning" : "border-border-default text-text-accent")}><Icon name={q.icon} size={18} /></span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-body-m font-medium text-text-primary">{q.title}</span>
                        <span className="t-body-s text-text-secondary">{q.n ? q.sub : q.none}</span>
                      </span>
                      {q.n > 0 && <span className={cx("t-label-m min-w-7 rounded-full px-2 py-0.5 text-center tabular-nums", hot ? "bg-status-warning-bg text-status-warning" : "bg-bg-muted text-text-secondary")}>{q.n}</span>}
                      <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" />
                    </Link>
                  </li>
                );
              })}
            </RuledList>
            {urgent === 0 && <p className="t-body-s pt-1 text-text-secondary">Nothing is waiting on you. <MoreLink href="/referrals?new=1" className="ml-1">Pass on a referral</MoreLink></p>}
          </section>

          <section aria-labelledby="bc-business" className="flex flex-col gap-3" data-business-tools>
            <SectionTitle id="bc-business">Business tools</SectionTitle>
            <ul role="list" className="grid gap-px overflow-hidden rounded-[10px] border border-border-default bg-border-default sm:grid-cols-2 lg:grid-cols-3">
              {business.map((b) => (
                <li key={b.label} className="bg-bg-surface">
                  <Link href={b.href} className="reg-row group flex h-full min-h-16 items-center gap-3 px-4 py-4" data-business-tool={b.label}>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border-default text-text-accent"><Icon name={b.icon} size={18} /></span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body-m font-medium text-text-primary">{b.label}</span>
                      <span className="t-body-s text-text-secondary">{b.desc}</span>
                    </span>
                    <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Each tool once, with its own live count. A tool with something waiting says so in its note. */}
          <section aria-labelledby="bc-tools" className="flex flex-col gap-3">
            <SectionTitle id="bc-tools">Your tools</SectionTitle>
            <Ledger label="Your Biz Connect tools" items={tools.map((t) => ({
              key: t.href, label: t.label, href: t.href, value: t.n,
              note: <span className={cx(t.hot && "font-medium text-status-warning")} data-tool={t.label} data-hot={t.hot ? "" : undefined}>{t.unit}</span>,
            }))} />
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-8" aria-label="Start something and results">
          <section aria-labelledby="bc-member" className="flex flex-col gap-2 rounded-[10px] border border-border-default p-4" data-biz-membership={bc?.status ?? "none"}>
            <SectionTitle id="bc-member">Biz Connect membership</SectionTitle>
            {bc?.status === "active" && bc.validUntil
              ? <p className="t-body-s text-text-secondary">Active{bc.chapter ? ` · ${bc.chapter.name}` : ""} · valid until {bc.validUntil.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })}</p>
              : <p className="t-body-s text-text-secondary">{bc && bc.status !== "withdrawn" ? BIZ_STATUS[bc.status] : "Chapter-based business networking for business owners: referrals, gives and asks, 1:1 meetings and presentations."}</p>}
            <MoreLink href="/biz-connect/apply">{bc && !["withdrawn", "rejected"].includes(bc.status) ? "View status" : "Apply for Biz Connect"}</MoreLink>
          </section>
          <section aria-labelledby="bc-start" className="flex flex-col gap-2">
            <SectionTitle id="bc-start">Start something</SectionTitle>
            <RuledList>
              {shortcuts.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="reg-row group flex min-h-12 items-center gap-3 px-1 py-3 sm:px-2">
                    <Icon name={s.icon} size={18} className="shrink-0 text-text-accent" />
                    <span className="t-body-m min-w-0 flex-1 text-text-primary">{s.label}</span>
                    <Icon name="arrow-right" size={16} className="shrink-0 text-text-secondary transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </RuledList>
          </section>
          <section aria-labelledby="bc-more" className="flex flex-col gap-2">
            <SectionTitle id="bc-more">Results and saved contacts</SectionTitle>
            <p className="t-body-s text-text-secondary">Referral performance and the chapter leaderboard are in Growth Tracker. Private notes and saved members are in Connections.</p>
            <span className="flex flex-wrap gap-x-5">
              <MoreLink href="/growth-tracker">Growth Tracker</MoreLink>
              <MoreLink href="/connections">Connections</MoreLink>
            </span>
          </section>
        </aside>
      </div>
    </main>
  );
}
