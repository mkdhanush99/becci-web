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
import { formatMemberNo, daysLeft } from "@/lib/membership";
import { canInvoice } from "@/lib/invoices";
import { Icon, StatusPill, cx } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";
import { ReadinessRing } from "@/design/ReadinessRing";
import type { IconName } from "@/design/icon-data";
import { MiniPassport } from "@/design/passport/PassportDocument";
import { getPassportHub } from "@/lib/passport";
import { unreadTotal } from "@/lib/dm";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning"; profile?: boolean; action?: string };
const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];
const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;

export default async function Dashboard() {
  const m = await requireMember();
  const now = new Date();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null);
  const invoicing = canInvoice(m);
  // Each count degrades to empty on its own failure instead of failing the whole page.
  // A failed count is recorded as failed and shown as "Couldn't load", never as a real zero.
  const failed = new Set<string>();
  const safe = <T,>(p: Promise<T>, fallback: T, key: string): Promise<T> => p.catch((e) => { console.error("dashboard query failed", key, e instanceof Error ? e.message : e); failed.add(key); return fallback; });
  const [activity, refs, pendingConn, meetings, events, refToAck, meetToAnswer, passport, category, payReports, unpaidInv, newEnquiries, connections, unreadMsgs, unreadNotes] = await Promise.all([
    safe(recentActivity(m.id), [], "activity"),
    safe(db.referral.findMany({ where: { OR: [{ fromId: m.id }, { toId: m.id }] }, select: { fromId: true, toId: true, status: true, confirmedValue: true, verified: true } }), [], "refs"),
    safe(db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: now } } }), 0, "pendingConn"),
    safe(db.meeting.findMany({ where: { status: "accepted", startsAt: { gte: now }, OR: [{ requesterId: m.id }, { inviteeId: m.id }] }, orderBy: { startsAt: "asc" }, take: 5, select: { id: true, topic: true, startsAt: true, mode: true, requesterId: true, inviteeId: true } }), [], "meetings"),
    safe(db.event.findMany({ where: { date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, take: 5, select: { id: true, title: true, date: true, location: true } }), [], "events"),
    safe(db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }), 0, "refToAck"),
    safe(db.meeting.count({ where: { status: "requested", awaitingId: m.id } }), 0, "meetToAnswer"),
    safe(db.passport.findUnique({ where: { memberId: m.id }, select: { slug: true, status: true, audience: true } }), null, "passport"),
    m.categoryId ? safe(db.category.findUnique({ where: { id: m.categoryId }, select: { name: true } }), null, "category") : null,
    invoicing ? safe(db.invoicePayment.count({ where: { status: "pending", invoice: { memberId: m.id } } }), 0, "payReports") : 0,
    invoicing ? safe(db.invoice.count({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null } }), 0, "unpaidInv") : 0,
    safe(db.passportEnquiry.count({ where: { toId: m.id, status: "new" } }), 0, "newEnquiries"),
    safe(db.contactRequest.count({ where: { status: "approved", expiresAt: { gt: now }, OR: [{ fromId: m.id }, { toId: m.id }] } }), 0, "connections"),
    safe(unreadTotal(m.id), 0, "unreadMsgs"),
    // Same count as the header bell, so the two never disagree.
    safe(db.notification.count({ where: { memberId: m.id, readAt: null } }), 0, "unreadNotes"),
  ]);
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
  // The real Passport document (public view) — only when the member already has one; never created from here.
  const mini = passport ? (await getPassportHub()).view : null;
  const pEmpty = !!mini && mini.sections.length === 0;
  const pState = !passport ? null : !pActive ? "Not active" : passport.status === "hidden" ? "Hidden" : passport.audience === "members" ? "BECCI members only" : "Live";
  const pLive = pState === "Live" || pState === "BECCI members only";
  // Waiting on BECCI: a submitted application under review is a state, not "nothing to do".
  const inReview = ["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"].includes(m.status);

  // Needs your attention: one list of genuine pending items (existing counts only), most urgent first,
  // each with one verb, and at most one profile step.
  const steps: Step[] = [];
  if (m.status === "TEMPORARY" && m.role === "member") steps.push({ icon: "id-card", title: "Apply for BECCI membership", sub: "Your Passport is ready · membership is a separate application", href: "/apply", cta: "Apply", tone: "warning" });
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(m.status)) steps.push({ icon: "alert-circle", title: "BECCI needs more information", action: "Update your application", sub: m.statusNote || "Update your application and resubmit.", href: "/app", cta: "Update", tone: "warning" });
  if (left !== null && left <= 30) steps.push({ icon: "clock", title: left < 0 ? "Your membership term has ended" : `Membership renews in ${left} day${left === 1 ? "" : "s"}`, sub: "Renewals are recorded by the Secretariat", href: "/profile", cta: "How to renew", tone: "warning" });
  if (unreadMsgs) steps.push({ icon: "message", title: `${unreadMsgs} message${unreadMsgs === 1 ? "" : "s"} to reply to`, sub: "Members are waiting for your answer", href: "/messages", cta: "Reply", tone: "warning" });
  if (newEnquiries) steps.push({ icon: "mail", title: `${newEnquiries} new enquir${newEnquiries === 1 ? "y" : "ies"} from your Passport`, sub: "Reply through BECCI", href: "/enquiries", cta: "Reply", tone: "warning" });
  if (meetToAnswer) steps.push({ icon: "calendar", title: `${meetToAnswer} 1:1 meeting request${meetToAnswer === 1 ? "" : "s"} to answer`, sub: "Accept, decline or propose a new time", href: "/meetings", cta: "Answer", tone: "warning" });
  if (refToAck) steps.push({ icon: "share", title: `${refToAck} referral${refToAck === 1 ? "" : "s"} to acknowledge`, sub: "Members passed you a lead", href: "/referrals", cta: "Acknowledge", tone: "warning" });
  if (pendingConn) steps.push({ icon: "users", title: `${pendingConn} connection request${pendingConn === 1 ? "" : "s"}`, sub: "Accept or decline in Community", href: "/community?tab=connections", cta: "Answer" });
  if (payReports) steps.push({ icon: "file-text", title: `${payReports} customer payment${payReports === 1 ? "" : "s"} to confirm`, sub: "Check your bank or UPI app, then confirm", href: "/invoices", cta: "Confirm" });
  if (pLive && pEmpty) steps.push({ icon: "id-card", title: "Your Passport is live, but empty", sub: "Only your name card is public · choose what visitors see", href: "/passport#visitors", cta: "Add", action: "Add what visitors see" });
  const profileSteps: Step[] = [];
  if (!v.roles.length) profileSteps.push({ icon: "briefcase", title: "Tell us what you do", sub: "Choose your roles · 1 min", href: "/onboarding/profession", cta: "Add", profile: true });
  if (v.resume) profileSteps.push({ icon: "user", title: `Complete your ${v.resume.title.toLowerCase()} profile`, sub: `Next: ${v.resume.nextStep} · ${v.resume.done} of ${v.resume.total} steps done`, href: v.resume.nextHref!, cta: "Continue", profile: true });
  if (v.hasBusinessRole && !v.business) profileSteps.push({ icon: "building", title: "Add your business", sub: "Name, category and description · 5 min", href: "/businesses/new", cta: "Add", profile: true });
  else if (v.business && !v.business.core) profileSteps.push({ icon: "building", title: `Complete ${v.business.name}`, sub: `${v.business.pct}% complete · category, set-up and description`, href: `/businesses/${v.business.id}/identity`, cta: "Continue", profile: true });
  if (!passport) profileSteps.push({ icon: "lock", title: "Review privacy and share your Passport", sub: "You decide what is public · link, QR and PDF", href: "/passport", cta: "Review", profile: true });
  if (profileSteps[0]) steps.push(profileSteps[0]);
  const rest = steps.slice(1);

  // Lead metrics first (business won, referrals received); the rest stay quiet. Requirements live in the exchange, never twice.
  const kpis: { label: string; value: number; money?: boolean; sub: string; zero: string; href: string; lead?: boolean; failed?: boolean }[] = [
    { label: "Verified referral value", value: verifiedWon, money: true, sub: "Won referrals, given and received, confirmed by BECCI", zero: "Close a referral to see it here", href: "/growth-tracker", lead: true, failed: failed.has("refs") },
    { label: "Referrals received", value: received.length, sub: refToAck ? `${refToAck} to acknowledge` : "All acknowledged", zero: "Share your Passport to get referred", href: "/referrals", lead: true, failed: failed.has("refs") },
    { label: "Connections", value: connections, sub: pendingConn ? `${pendingConn} request${pendingConn === 1 ? "" : "s"} waiting` : "No requests waiting", zero: "Find members to connect", href: "/community", failed: failed.has("connections") },
    { label: "Referrals given", value: given.length, sub: `${openGiven} still open`, zero: "Give your first referral", href: "/referrals?tab=given", failed: failed.has("refs") },
    { label: "Meetings & events ahead", value: meetings.length + events.length, sub: [meetings.length ? `${meetings.length} 1:1` : "", events.length ? `${events.length} chapter event${events.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "), zero: "Book a 1:1 meeting", href: "/meetings", failed: failed.has("meetings") || failed.has("events") },
  ];
  if (invoicing) kpis.push({ label: "Unpaid invoices", value: unpaidInv, sub: payReports ? `${payReports} payment${payReports === 1 ? "" : "s"} reported` : "Issued and not yet paid", zero: "Nothing outstanding", href: "/invoices?status=unpaid", failed: failed.has("unpaidInv") });
  const leadKpis = kpis.filter((k) => k.lead), restKpis = kpis.filter((k) => !k.lead);

  const facts: [string, ReactNode][] = [
    ["Membership no.", <span key="n" data-member-no className="flex flex-col">{memberNo ?? (m.status === "ACTIVE" ? <>Not issued yet<span className="t-caption font-normal text-text-secondary">The Secretariat adds it</span><Link href="/support" className="t-caption inline-flex min-h-11 w-fit items-center font-normal text-text-accent underline-offset-2 hover:underline lg:min-h-0">Ask Support</Link></> : "Issued on approval")}</span>],
    ["Registration", v.registrationId],
    ...(m.status === "ACTIVE" ? [["Valid until", m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : <span key="vu" className="flex flex-col">Not recorded yet<span className="t-caption font-normal text-text-secondary">Renewals are recorded by the Secretariat</span></span>] as [string, ReactNode]] : []),
    ["Business", v.business ? <Link key="b" href="/businesses" className="hover:underline">{v.business.name}</Link> : <Link key="b" href={v.hasBusinessRole ? "/businesses/new" : "/onboarding/profession"} className="inline-flex min-h-11 items-center lg:min-h-0 text-text-accent hover:underline">Not added yet</Link>],
  ];

  const stat = (k: (typeof kpis)[number], big?: boolean) => (
    <Link href={k.href} className="v3-stat" data-hue={k.money ? "gold" : undefined} data-kpi={k.label}>
      <span className="v3-k">{k.label}</span>
      <span className={cx("v3-num", big ? "text-[32px] leading-10 lg:text-[40px] lg:leading-[48px]" : "text-[22px] leading-8")}>{k.failed ? "—" : k.money ? inr(k.value) : k.value.toLocaleString("en-IN")}</span>
      {k.failed
        ? <span className="t-caption text-text-secondary">Couldn&rsquo;t load · refresh to try again</span>
        : k.value === 0
        ? <span className={cx("t-caption inline-flex items-center gap-1 text-text-accent", big ? "line-clamp-2" : "truncate")}>{k.zero}<Icon name="arrow-right" size={12} /></span>
        : <span className={cx("t-caption text-text-secondary", big ? "line-clamp-2" : "truncate")}>{k.sub}</span>}
    </Link>
  );
  const restGrid = (cls: string) => (
    <ul className={cx("v3-grid grid-cols-2 lg:grid-cols-3 max-lg:[&>li:last-child:nth-child(odd)]:col-span-2 lg:[&>li:last-child:nth-child(3n+1)]:col-span-3 lg:[&>li:last-child:nth-child(3n+2)]:col-span-2", cls)} role="list">
      {restKpis.map((k) => <li key={k.label}>{stat(k)}</li>)}
    </ul>
  );

  return (
    <div data-ds3 data-dashboard className="flex w-full max-w-[1440px] flex-col gap-8 px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
      {/* A. What needs you (the lead), then who you are */}
      <section aria-labelledby="hello" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="t-body-m text-[#344054]">{greeting()}, <span className="font-medium text-text-primary">{m.name}</span></p>
          <h1 id="hello" className="v3-display">{steps.length ? <>{steps.length} thing{steps.length === 1 ? "" : "s"} need{steps.length === 1 ? "s" : ""} you.</> : inReview ? "BECCI is reviewing your application." : failed.size ? "Some updates couldn't load." : "You're all caught up."}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={ms.tone}>{ms.label}</StatusPill>
            {category && <span className="v3-chip">{category.name}</span>}
            {pState && (pLive && pEmpty
              ? <span className="v3-chip" data-hue="gold">Passport: Live · empty</span>
              : <span className="v3-chip" data-hue={pState === "Live" ? "emerald" : "navy"}>{pState === "Live" && <i />}Passport: {pState}</span>)}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {steps[0] && <Link href={steps[0].href} className="v3-btn v3-btn-solid" data-hero-next>{steps[0].action ?? steps[0].title}<Icon name="arrow-right" size={16} /></Link>}
            <Link href="/passport" className={cx("v3-btn lg:hidden", steps[0] ? "v3-btn-line" : "v3-btn-solid")}><Icon name="id-card" size={16} />Digital Passport</Link>
          </div>
        </div>
        <div className="flex min-w-0 flex-col border-t border-border-default pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          {v.completion >= 100 ? (
            <p className="t-label-m flex items-center gap-2 pb-4 text-text-primary" data-profile-complete><Icon name="check-circle" size={18} className="text-status-success" />Profile complete</p>
          ) : (
          <Link href="/profile/completion" className="group flex items-center gap-4 pb-4" aria-label={`Profile ${v.completion}% complete. See what is missing`}>
            <ReadinessRing light value={v.completion} label="Profile" size={64} className="[&_.t-caption]:hidden" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="v3-k">Profile completion</span>
              <span className="t-label-m text-text-primary">{v.completion}% complete</span>
              {!steps[0]?.profile && <span className="v3-link group-hover:underline">See what is missing<Icon name="arrow-right" size={14} /></span>}
            </span>
          </Link>
          )}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border-subtle pt-4">
            {facts.map(([k, val], i) => (
              <div key={k} className={cx("flex min-w-0 flex-col gap-0.5", i === facts.length - 1 && facts.length % 2 === 1 && "col-span-2")}>
                <dt className="v3-k">{k}</dt>
                <dd className="t-label-m min-w-0 break-words text-text-primary">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Phone: the two columns dissolve so the Passport sits right after what needs doing. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-8 max-lg:contents">
          {/* B. Waiting on BECCI is a state of its own, shown whenever the application is under review. */}
          {inReview && (
            <section aria-labelledby="application" className="v3-panel overflow-hidden max-lg:order-1" data-review="">
              <div className="v3-head"><h2 id="application" className="v3-over flex-1">Your application</h2></div>
              <div className="flex flex-wrap items-start gap-3 px-5 py-5 sm:items-center">
                <Icon name="check-circle" size={20} className="mt-0.5 shrink-0 text-status-success sm:mt-0" />
                <p className="t-body-m min-w-0 flex-1 text-text-primary">
                  {steps.length ? "BECCI is reviewing your application." : "Nothing is needed from you while BECCI reviews it."}
                  {(m.submittedAt || m.appRef) && <span className="t-body-s block text-text-secondary">{m.submittedAt ? `Submitted ${m.submittedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` : ""}{m.submittedAt && m.appRef ? " · " : ""}{m.appRef ? `Ref ${m.appRef}` : ""}</span>}
                </p>
                <Link href="/apply" className="v3-link max-sm:basis-full max-sm:pl-8">View application<Icon name="arrow-right" size={14} /></Link>
              </div>
            </section>
          )}

          {/* C. Everything after the hero's one next step */}
          {rest.length > 0 && (
            <section aria-labelledby="next-steps" className="v3-panel overflow-hidden max-lg:order-1">
              <div className="v3-head"><h2 id="next-steps" className="v3-over flex-1">Also waiting</h2></div>
              <ul className="divide-y divide-border-subtle" role="list">
                {rest.map((s) => (
                  <li key={s.title}>
                    <Link href={s.href} className="v3-row" data-hue={s.tone ? "gold" : undefined}>
                      <span className="v3-ico"><Icon name={s.icon} size={17} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-text-primary">{s.title}</span><span className="t-body-s truncate text-text-secondary">{s.sub}</span></span>
                      <span className="v3-link !hidden sm:!inline-flex">{s.cta}<Icon name="arrow-right" size={14} /></span>
                      <Icon name="chevron-right" size={18} className="text-border-strong sm:hidden" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!steps.length && !inReview && (
            <section aria-labelledby="next-steps" className="v3-panel overflow-hidden max-lg:order-1">
              <div className="v3-head"><h2 id="next-steps" className="v3-over flex-1">Needs your attention</h2></div>
              <div className="flex flex-wrap items-center gap-3 px-5 py-5">
                <Icon name="check-circle" size={20} className="text-status-success" />
                <p className="t-body-m flex-1 text-text-primary">Nothing is waiting on you. A good moment to pass on a referral.</p>
                <Link href="/referrals?new=1" className="v3-link">Give a referral<Icon name="arrow-right" size={14} /></Link>
              </div>
            </section>
          )}

          <section aria-labelledby="overview" className="flex flex-col gap-3 max-lg:order-3">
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
        </div>

        <div className="flex min-w-0 flex-col gap-8 max-lg:contents">
          {/* F. The Passport itself, not a description of it */}
          <section aria-labelledby="passport" className="flex flex-col gap-3 max-lg:order-2">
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
                  {pLive && pEmpty
                    ? <span className="t-caption flex-1 text-text-secondary">Live · nothing shown yet</span>
                    : <span className="t-caption flex-1 text-text-secondary">{pState} · link, QR and PDF</span>}
                  {passport?.status === "live" && pActive && mini.sections.length > 0 && <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share link" />}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3 rounded-[16px] border border-dashed border-[#D0D7E2] p-5">
                <p className="t-body-m text-text-primary">Your Passport replaces the visiting card: one link, a QR code and a PDF.</p>
                <p className="t-body-s text-text-secondary">You decide which details are public before anything is shared.</p>
                <Link href="/passport" className="v3-link">Review privacy and set it up<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>

          {/* G. Upcoming */}
          <section aria-labelledby="schedule" className="v3-sec flex flex-col gap-3 !border-t-0 max-lg:order-4">
            <div className="flex items-baseline justify-between gap-3"><h2 id="schedule" className="v3-over flex-1">Upcoming</h2><Link href="/meetings?tab=calendar" className="v3-link">Calendar<Icon name="arrow-right" size={14} /></Link></div>
            {failed.has("meetings") || failed.has("events") ? (
              <p className="t-body-s py-2 text-text-secondary">Couldn&rsquo;t load your calendar. Refresh to try again.</p>
            ) : schedule.length ? (
              <ul className="divide-y divide-border-subtle" role="list">
                {schedule.map((s) => (
                  <li key={s.key}>
                    <Link href={s.href} className="v3-row !items-start">
                      <span className="flex w-11 shrink-0 flex-col items-center rounded-[10px] border border-border-default py-1 leading-none text-action-primary">
                        <span className="text-[11px] font-medium uppercase tracking-wide text-text-secondary">{s.at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                        <span className="text-[17px] font-semibold leading-6">{s.at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-label-m truncate text-text-primary">{s.title}</span>
                        <span className="t-caption truncate text-text-secondary">{s.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" })} · {s.kind} · {s.sub}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-1 py-2">
                <p className="t-body-s text-text-primary">Your calendar is clear.</p>
                <Link href="/meetings" className="v3-link self-start">Request a 1:1 meeting<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>

          {/* H. Recent activity */}
          <section aria-labelledby="activity" className="v3-sec flex flex-col gap-3 !border-t-0 max-lg:order-5">
            <div className="flex items-baseline justify-between gap-3"><h2 id="activity" className="v3-over flex-1">Recent activity</h2><Link href="/notifications" className="v3-link" data-unread={unreadNotes || undefined}>{unreadNotes ? <>All · <span className="font-semibold text-text-primary">{unreadNotes} unread</span></> : "All"}<Icon name="arrow-right" size={14} /></Link></div>
            {failed.has("activity") ? (
              <p className="t-body-s py-2 text-text-secondary">Couldn&rsquo;t load recent activity. Refresh to try again.</p>
            ) : activity.length ? (
              <ol className="flex flex-col py-1" role="list">
                {activity.map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < activity.length - 1 && <span className="absolute bottom-0 left-[3.5px] top-3 w-px bg-border-default" aria-hidden />}
                    <span className={cx("relative mt-1.5 size-2 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-[#D0D7E2]")} aria-hidden />
                    <span className="flex min-w-0 flex-col"><span className={cx("t-body-s text-text-primary", a.unread && "font-medium")}>{a.unread && <span className="sr-only">New: </span>}{a.href ? <Link href={a.href} className="inline-flex min-h-11 items-center hover:underline lg:min-h-0">{a.text}</Link> : a.text}{a.n > 1 && <span className="text-text-secondary"> ×{a.n}</span>}</span><span className="t-caption text-text-secondary">{ago(a.at)}</span></span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex flex-col gap-1 py-2">
                <p className="t-body-s text-text-primary">Updates about your registration and membership will appear here.</p>
                <Link href="/profile/completion" className="v3-link self-start">Complete your profile<Icon name="arrow-right" size={14} /></Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
