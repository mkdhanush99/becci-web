// Member dashboard: the business command centre. Real data only — every number links to the page that owns it,
// and nothing is shown that the application does not record (no invented metrics, enquiries or Passport state).
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ago, greeting, memberView, membershipLabel, recentActivity } from "@/lib/member-view";
import { primaryBusiness } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion } from "@/lib/business";
import { parsePartnerReq } from "@/lib/exchange";
import { formatMemberNo, daysLeft } from "@/lib/membership";
import { canInvoice } from "@/lib/invoices";
import { Icon, StatusPill, cx } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";
import { ReadinessRing } from "@/design/ReadinessRing";
import { KpiNumber } from "@/design/KpiNumber";
import type { IconName } from "@/design/icon-data";
import { MiniPassport } from "@/design/passport/PassportDocument";
import { getPassportHub } from "@/lib/passport";
import { unreadTotal } from "@/lib/dm";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning"; profile?: boolean };
const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];
const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function Dashboard() {
  const m = await requireMember();
  const now = new Date();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null);
  const invoicing = canInvoice(m);
  const [activity, myReqCount, respondingReqCount, myPartnerCount, partnerReqPosts, refs, pendingConn, meetings, events, refToAck, meetToAnswer, passport, category, payReports, unpaidInv, newEnquiries, connections, unreadMsgs] = await Promise.all([
    recentActivity(m.id),
    db.listing.count({ where: { memberId: m.id, kind: { in: ["BUY", "RFQ"] }, status: { not: "closed" } } }),
    db.listing.count({ where: { memberId: { not: m.id }, kind: { in: ["BUY", "RFQ"] }, replies: { some: { fromId: m.id } } } }),
    db.listing.count({ where: { memberId: m.id, kind: "PARTNERSHIP" } }),
    db.post.findMany({ where: { kind: "PARTNER_REQ" }, select: { body: true }, take: 200 }),
    db.referral.findMany({ where: { OR: [{ fromId: m.id }, { toId: m.id }] }, select: { fromId: true, toId: true, status: true, confirmedValue: true, verified: true } }),
    db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: now } } }),
    db.meeting.findMany({ where: { status: "accepted", startsAt: { gte: now }, OR: [{ requesterId: m.id }, { inviteeId: m.id }] }, orderBy: { startsAt: "asc" }, take: 5, select: { id: true, topic: true, startsAt: true, mode: true, requesterId: true, inviteeId: true } }),
    db.event.findMany({ where: { date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, take: 5, select: { id: true, title: true, date: true, location: true } }),
    db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }),
    db.meeting.count({ where: { status: "requested", awaitingId: m.id } }),
    db.passport.findUnique({ where: { memberId: m.id }, select: { slug: true, status: true, audience: true } }),
    m.categoryId ? db.category.findUnique({ where: { id: m.categoryId }, select: { name: true } }) : null,
    invoicing ? db.invoicePayment.count({ where: { status: "pending", invoice: { memberId: m.id } } }) : 0,
    invoicing ? db.invoice.count({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null } }) : 0,
    db.passportEnquiry.count({ where: { toId: m.id, status: "new" } }),
    db.contactRequest.count({ where: { status: "approved", expiresAt: { gt: now }, OR: [{ fromId: m.id }, { toId: m.id }] } }),
    unreadTotal(m.id),
  ]);
  const partnerReqs = partnerReqPosts.map((p) => parsePartnerReq(p.body)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const partnerReceivedCount = partnerReqs.filter((r) => r.toId === m.id).length;
  const partnerSentCount = partnerReqs.filter((r) => r.fromId === m.id).length;
  const given = refs.filter((r) => r.fromId === m.id), received = refs.filter((r) => r.toId === m.id);
  const verifiedWon = refs.filter((r) => r.status === "WON" && r.verified).reduce((s, r) => s + r.confirmedValue, 0);
  const openGiven = given.filter((r) => OPEN_REF.includes(r.status)).length;
  const others = await db.member.findMany({ where: { id: { in: meetings.map((x) => (x.requesterId === m.id ? x.inviteeId : x.requesterId)) } }, select: { id: true, name: true } });
  const nameOf = new Map(others.map((o) => [o.id, o.name]));
  const schedule = [
    ...meetings.map((x) => ({ key: `m${x.id}`, at: x.startsAt, title: x.topic, sub: `1:1 with ${nameOf.get(x.requesterId === m.id ? x.inviteeId : x.requesterId) ?? "a member"} · ${x.mode === "online" ? "Online" : "In person"}`, href: "/meetings", kind: "1:1" })),
    ...events.map((e) => ({ key: `e${e.id}`, at: e.date, title: e.title, sub: e.location, href: "/meetings?tab=calendar", kind: "Event" })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 5);

  // Identity and membership facts
  const ms = membershipLabel(m.status);
  const memberNo = formatMemberNo(m.memberNo);
  const left = m.status === "ACTIVE" ? daysLeft(m.validUntil) : null;
  const pActive = !!m.tempNo && !["REJECTED", "CANCELLED", "EXPIRED", "OTP_PENDING", "DRAFT", "HOLD"].includes(m.status);
  const pState = !passport ? null : !pActive ? "Not active" : passport.status === "hidden" ? "Hidden" : passport.audience === "members" ? "BECCI members only" : "Live";

  // Needs your attention: one list of genuine pending items (existing counts only), most urgent first,
  // each with one verb, and at most one profile step.
  const steps: Step[] = [];
  if (m.status === "TEMPORARY" && m.role === "member") steps.push({ icon: "id-card", title: "Apply for BECCI membership", sub: "Your Passport is ready · membership is a separate application", href: "/apply", cta: "Apply", tone: "warning" });
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(m.status)) steps.push({ icon: "alert-circle", title: "BECCI needs more information", sub: m.statusNote || "Update your application and resubmit.", href: "/app", cta: "Update", tone: "warning" });
  if (left !== null && left <= 30) steps.push({ icon: "clock", title: left < 0 ? "Your membership term has ended" : `Membership renews in ${left} day${left === 1 ? "" : "s"}`, sub: "Renewals are recorded by the Secretariat", href: "/profile", cta: "Renew", tone: "warning" });
  if (unreadMsgs) steps.push({ icon: "message", title: `${unreadMsgs} message${unreadMsgs === 1 ? "" : "s"} to reply to`, sub: "Members are waiting for your answer", href: "/messages", cta: "Reply", tone: "warning" });
  if (newEnquiries) steps.push({ icon: "mail", title: `${newEnquiries} new enquir${newEnquiries === 1 ? "y" : "ies"} from your Passport`, sub: "Reply through BECCI", href: "/enquiries", cta: "Reply", tone: "warning" });
  if (meetToAnswer) steps.push({ icon: "calendar", title: `${meetToAnswer} 1:1 meeting request${meetToAnswer === 1 ? "" : "s"} to answer`, sub: "Accept, decline or propose a new time", href: "/meetings", cta: "Answer", tone: "warning" });
  if (refToAck) steps.push({ icon: "share", title: `${refToAck} referral${refToAck === 1 ? "" : "s"} to acknowledge`, sub: "Members passed you a lead", href: "/referrals", cta: "Acknowledge", tone: "warning" });
  if (pendingConn) steps.push({ icon: "users", title: `${pendingConn} connection request${pendingConn === 1 ? "" : "s"}`, sub: "Accept or decline in Community", href: "/community?tab=connections", cta: "Answer" });
  if (payReports) steps.push({ icon: "file-text", title: `${payReports} customer payment${payReports === 1 ? "" : "s"} to confirm`, sub: "Check your bank or UPI app, then confirm", href: "/invoices", cta: "Confirm" });
  const profileSteps: Step[] = [];
  if (!v.roles.length) profileSteps.push({ icon: "briefcase", title: "Tell us what you do", sub: "Choose your roles · 1 min", href: "/onboarding/profession", cta: "Add", profile: true });
  if (v.resume) profileSteps.push({ icon: "user", title: `Complete your ${v.resume.title.toLowerCase()} profile`, sub: `Next: ${v.resume.nextStep} · ${v.resume.done} of ${v.resume.total} steps done`, href: v.resume.nextHref!, cta: "Continue", profile: true });
  if (v.hasBusinessRole && !v.business) profileSteps.push({ icon: "building", title: "Add your business", sub: "Name, category and description · 5 min", href: "/businesses/new", cta: "Add", profile: true });
  else if (v.business && !v.business.core) profileSteps.push({ icon: "building", title: `Complete ${v.business.name}`, sub: `${v.business.pct}% complete · category, set-up and description`, href: `/businesses/${v.business.id}/identity`, cta: "Continue", profile: true });
  if (!passport) profileSteps.push({ icon: "lock", title: "Review privacy and share your Passport", sub: "You decide what is public · link, QR and PDF", href: "/passport", cta: "Review", profile: true });
  if (profileSteps[0]) steps.push(profileSteps[0]);

  // Lead metrics first (business won, referrals received); the rest stay quiet. Requirements live in the exchange, never twice.
  const kpis: { label: string; value: number; money?: boolean; sub: string; zero: string; href: string; lead?: boolean }[] = [
    { label: "Verified business", value: verifiedWon, money: true, sub: "Referrals given and received, confirmed by BECCI", zero: "Close a referral to see it here", href: "/growth-tracker", lead: true },
    { label: "Referrals received", value: received.length, sub: refToAck ? `${refToAck} to acknowledge` : "All acknowledged", zero: "Share your Passport to get referred", href: "/referrals", lead: true },
    { label: "Connections", value: connections, sub: pendingConn ? `${pendingConn} request${pendingConn === 1 ? "" : "s"} waiting` : "No requests waiting", zero: "Find members to connect", href: "/community?tab=connections" },
    { label: "Referrals given", value: given.length, sub: `${openGiven} still open`, zero: "Give your first referral", href: "/referrals?tab=given" },
    { label: "Meetings & events ahead", value: meetings.length + events.length, sub: `${meetings.length} 1:1 · ${events.length} chapter event${events.length === 1 ? "" : "s"}`, zero: "Book a 1:1 meeting", href: "/meetings" },
  ];
  if (invoicing) kpis.push({ label: "Unpaid invoices", value: unpaidInv, sub: payReports ? `${payReports} payment${payReports === 1 ? "" : "s"} reported` : "Issued and not yet paid", zero: "Nothing outstanding", href: "/invoices?status=unpaid" });
  const leadKpis = kpis.filter((k) => k.lead), restKpis = kpis.filter((k) => !k.lead);

  const actions: { label: string; href: string; icon: IconName }[] = [
    { label: invoicing ? "Create invoice" : "View invoices", href: invoicing ? "/invoices/new" : "/invoices", icon: "file-text" },
    { label: "Send a referral", href: "/referrals?new=1", icon: "share" },
    { label: "Find businesses", href: "/community", icon: "search" },
    { label: "Post a requirement", href: "/requirements?new=1", icon: "briefcase" },
    { label: "Explore schemes", href: "/opportunities", icon: "star" },
    { label: "Book a 1:1", href: "/meetings", icon: "calendar" },
  ];

  const exchange: [string, number, string][] = [
    ["My requirements", myReqCount, "/requirements?tab=mine"], ["Responding to", respondingReqCount, "/requirements?tab=responding"],
    ["My collaboration posts", myPartnerCount, "/partnerships?tab=mine"], ["Partnership requests in", partnerReceivedCount, "/partnerships?tab=received"],
    ["Partnership requests out", partnerSentCount, "/partnerships?tab=sent"],
  ];
  const facts: [string, ReactNode][] = [
    ["Membership no.", <span key="n" data-member-no>{memberNo ?? (m.status === "ACTIVE" ? <Link href="/support" className="text-[#174A78] hover:underline" title="The Secretariat will add it">Not issued yet</Link> : "Issued on approval")}</span>],
    ["Registration", v.registrationId],
    ...(m.validUntil && m.status === "ACTIVE" ? [["Valid until", m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })] as [string, ReactNode]] : []),
    ["Business", v.business ? <Link key="b" href="/businesses" className="hover:underline">{v.business.name}</Link> : <Link key="b" href={v.hasBusinessRole ? "/businesses/new" : "/onboarding/profession"} className="text-[#174A78] hover:underline">Not added yet</Link>],
  ];
  const unread = activity.filter((a) => a.unread).length;
  // The real Passport document (public view) — only when the member already has one; never created from here.
  const mini = passport ? (await getPassportHub()).view : null;

  const stat = (k: (typeof kpis)[number], big?: boolean) => (
    <Link href={k.href} className="v3-stat" data-hue={k.money ? "gold" : undefined} data-kpi={k.label}>
      <span className="v3-k">{k.label}</span>
      <span className={cx("v3-num", big ? "text-[32px] leading-10 lg:text-[40px] lg:leading-[48px]" : "text-[22px] leading-8")}>{k.money ? inr(k.value) : <KpiNumber value={k.value} />}</span>
      {k.value === 0
        ? <span className="t-caption inline-flex items-center gap-1 truncate text-[#174A78]">{k.zero}<Icon name="arrow-right" size={12} /></span>
        : <span className="t-caption truncate text-[#667085]">{k.sub}</span>}
    </Link>
  );
  const restGrid = (cls: string) => (
    <ul className={cx("v3-grid grid-cols-2 lg:grid-cols-3 max-lg:[&>li:last-child:nth-child(odd)]:col-span-2 lg:[&>li:last-child:nth-child(3n+1)]:col-span-3 lg:[&>li:last-child:nth-child(3n+2)]:col-span-2", cls)} role="list">
      {restKpis.map((k) => <li key={k.label}>{stat(k)}</li>)}
    </ul>
  );

  return (
    <main data-ds3 data-dashboard className="flex w-full max-w-[1440px] flex-col gap-8 px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
      {/* A. What needs you (the lead), then who you are */}
      <section aria-labelledby="hello" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="t-body-m text-[#344054]">{greeting()}, <span className="font-medium text-[#081A30]">{m.name}</span></p>
          <h1 id="hello" className="v3-display">{steps.length ? <>{steps.length} thing{steps.length === 1 ? "" : "s"} need{steps.length === 1 ? "s" : ""} you today.</> : "You're all caught up."}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={ms.tone}>{ms.label}</StatusPill>
            {category && <span className="v3-chip">{category.name}</span>}
            {pState && <span className="v3-chip" data-hue={pState === "Live" ? "emerald" : "navy"}>{pState === "Live" && <i />}Passport: {pState}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {steps[0] && <Link href={steps[0].href} className="v3-btn v3-btn-solid" data-hero-next>{steps[0].title}<Icon name="arrow-right" size={16} /></Link>}
            <Link href="/passport" className={cx("v3-btn", steps[0] ? "v3-btn-line" : "v3-btn-solid")}><Icon name="id-card" size={16} />Digital Passport</Link>
          </div>
        </div>
        <div className="flex min-w-0 flex-col border-t border-[#E3E8EF] pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <Link href="/profile/completion" className="group flex items-center gap-4 pb-4" aria-label={`Profile ${v.completion}% complete. See what is missing`}>
            <ReadinessRing light value={v.completion} label="Profile" size={64} className="[&_.t-caption]:hidden" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="v3-k">Profile completion</span>
              <span className="t-label-m text-[#081A30]">{v.completion >= 100 ? "Complete" : `${100 - v.completion}% to go`}</span>
              {!steps[0]?.profile && v.completion < 100 && <span className="v3-link group-hover:underline">See what is missing<Icon name="arrow-right" size={14} /></span>}
            </span>
          </Link>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#EEF1F5] pt-4">
            {facts.map(([k, val], i) => (
              <div key={k} className={cx("flex min-w-0 flex-col gap-0.5", i === facts.length - 1 && facts.length % 2 === 1 && "col-span-2")}>
                <dt className="v3-k">{k}</dt>
                <dd className="t-label-m truncate text-[#081A30]">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-8">
          {/* B. Needs your attention — the one container on the screen */}
          <section aria-labelledby="next-steps" className="v3-panel overflow-hidden">
            <div className="v3-head">
              <h2 id="next-steps" className="v3-h2 flex-1 !text-[17px]">Needs your attention</h2>
              {steps.length > 0 && <span className="v3-count" data-hot data-hue="gold">{steps.length}</span>}
            </div>
            {steps.length ? (
              <ul className="divide-y divide-[#EEF1F5]" role="list">
                {steps.map((s) => (
                  <li key={s.title}>
                    <Link href={s.href} className="v3-row" data-hue={s.tone ? "gold" : undefined}>
                      <span className="v3-ico"><Icon name={s.icon} size={17} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-[#081A30]">{s.title}</span><span className="t-body-s truncate text-[#667085]">{s.sub}</span></span>
                      <span className="v3-link !hidden sm:!inline-flex">{s.cta}<Icon name="arrow-right" size={14} /></span>
                      <Icon name="chevron-right" size={18} className="text-[#98A2B3] sm:hidden" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-wrap items-center gap-3 px-5 py-5">
                <Icon name="check-circle" size={20} className="text-status-success" />
                <p className="t-body-m flex-1 text-[#081A30]">Nothing is waiting on you. A good moment to pass on a referral.</p>
                <Link href="/referrals?new=1" className="v3-link">Send a referral<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>

          {/* C. Activity: two lead numbers, the rest quieter (collapsed on phones) */}
          <section aria-labelledby="overview" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3"><h2 id="overview" className="v3-over">Your activity</h2><Link href="/growth-tracker" className="v3-link">Growth Tracker<Icon name="arrow-right" size={14} /></Link></div>
            <ul className="v3-grid grid-cols-2" role="list">
              {leadKpis.map((k) => <li key={k.label}>{stat(k, true)}</li>)}
            </ul>
            <div className="max-sm:hidden">{restGrid("")}</div>
            <details className="group sm:hidden">
              <summary className="v3-link min-h-11 cursor-pointer list-none">
                <span className="group-open:hidden">Show all activity ({restKpis.length})</span><span className="hidden group-open:inline">Show less</span>
                <Icon name="chevron-down" size={14} className="transition-transform group-open:rotate-180" />
              </summary>
              {restGrid("mt-1")}
            </details>
          </section>

          {/* D. Start something */}
          <section aria-labelledby="quick" className="flex flex-col gap-3">
            <h2 id="quick" className="v3-over">Start something</h2>
            <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3" role="list">
              {actions.map((a) => (
                <li key={a.label}>
                  <Link href={a.href} className="v3-node h-full !min-h-14">
                    <span className="v3-ico sm"><Icon name={a.icon} size={16} /></span>
                    <span className="v3-node-t min-w-0 flex-1">{a.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* E. Biz Connect exchange */}
          <section aria-labelledby="exchange" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="exchange" className="v3-over">Biz Connect exchange</h2>
              <span className="flex gap-4"><Link href="/requirements" className="v3-link">Requirements</Link><Link href="/partnerships" className="v3-link">Partnerships</Link></span>
            </div>
            <ul className="v3-grid grid-cols-2 sm:grid-cols-5" role="list">
              {exchange.map(([label, n, href]) => (
                <li key={label} className="max-sm:last:col-span-2">
                  <Link href={href} className="flex h-full flex-col justify-between gap-1 px-4 py-3.5 hover:bg-[#F8FAFC]">
                    <span className="v3-k">{label}</span>
                    <span className="v3-num text-[22px] leading-8"><KpiNumber value={n} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          {/* F. The Passport itself, not a description of it */}
          <section aria-labelledby="passport" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="passport" className="v3-over">Digital Business Passport</h2>
              <Link href="/passport" className="v3-link">{passport ? "Open" : "Set up"}<Icon name="arrow-right" size={14} /></Link>
            </div>
            {mini ? (
              <>
                <Link href="/passport" aria-label="Open your Digital Business Passport" className="block transition-transform duration-200 hover:-translate-y-0.5 [&_dl>div:nth-child(n+4)]:hidden">
                  <MiniPassport view={mini} />
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="t-caption flex-1 text-[#667085]">{pState === "Live" && !mini.sections.length ? "Live, but empty · add what visitors see" : `${pState} · link, QR and PDF`}</span>
                  {passport?.status === "live" && pActive && mini.sections.length > 0 && <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share link" />}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3 rounded-[16px] border border-dashed border-[#D0D7E2] p-5">
                <p className="t-body-m text-[#081A30]">Your Passport replaces the visiting card: one link, a QR code and a PDF.</p>
                <p className="t-body-s text-[#667085]">You decide which details are public before anything is shared.</p>
                <Link href="/passport" className="v3-link">Review privacy and set it up<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>

          {/* G. Upcoming */}
          <section aria-labelledby="schedule" className="v3-sec">
            <div className="v3-head"><h2 id="schedule" className="v3-h2 flex-1 !text-[17px]">Upcoming</h2><Link href="/meetings?tab=calendar" className="v3-link">Calendar<Icon name="arrow-right" size={14} /></Link></div>
            {schedule.length ? (
              <ul className="divide-y divide-[#EEF1F5]" role="list">
                {schedule.map((s) => (
                  <li key={s.key}>
                    <Link href={s.href} className="v3-row !items-start">
                      <span className="flex w-11 shrink-0 flex-col items-center rounded-[10px] border border-[#E3E8EF] py-1 leading-none text-[#10365C]">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-[#667085]">{s.at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                        <span className="text-[17px] font-semibold leading-6">{s.at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-label-m truncate text-[#081A30]">{s.title}</span>
                        <span className="t-caption truncate text-[#667085]">{when(s.at)} · {s.kind} · {s.sub}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-1 py-2">
                <p className="t-body-s text-[#081A30]">Your calendar is clear.</p>
                <Link href="/meetings" className="v3-link self-start">Request a 1:1 meeting<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>

          {/* H. Recent activity */}
          <section aria-labelledby="activity" className="v3-sec">
            <div className="v3-head"><h2 id="activity" className="v3-h2 flex-1 !text-[17px]">Recent activity</h2>{unread ? <span className="v3-tag" data-hue="gold"><i />{unread} new</span> : null}<Link href="/notifications" className="v3-link">All</Link></div>
            {activity.length ? (
              <ol className="flex flex-col py-1" role="list">
                {activity.map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < activity.length - 1 && <span className="absolute bottom-0 left-[3.5px] top-3 w-px bg-[#E3E8EF]" aria-hidden />}
                    <span className={cx("relative mt-1.5 size-2 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-[#D0D7E2]")} aria-hidden />
                    <span className="flex min-w-0 flex-col"><span className={cx("t-body-s text-[#081A30]", a.unread && "font-medium")}>{a.text}</span><span className="t-caption text-[#667085]">{ago(a.at)}</span></span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex flex-col gap-1 py-2">
                <p className="t-body-s text-[#081A30]">Updates about your registration and membership will appear here.</p>
                <Link href="/profile/completion" className="v3-link self-start">Complete your profile<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
