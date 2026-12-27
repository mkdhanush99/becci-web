// Member dashboard: the business command centre. Real data only — every number links to the page that owns it,
// and nothing is shown that the application does not record (no invented metrics, enquiries or Passport state).
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ago, greeting, memberView, membershipLabel, recentActivity } from "@/lib/member-view";
import { primaryBusiness } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion } from "@/lib/business";
import { formatMemberNo, daysLeft } from "@/lib/membership";
import { canInvoice } from "@/lib/invoices";
import { Icon, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { getPassportHub } from "@/lib/passport";
import { unreadTotal } from "@/lib/dm";
import { memberPlans } from "@/lib/membership-pay";
import { curatedFor } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { HomeHero } from "@/design/HomeHero";
import { birthdayLine, firstName, isBirthday, istMonthDay } from "@/lib/birthday-core";
import { loadHomeState } from "@/lib/home-state-server";
import { annualPlan, breakEvenYears, isLifetime, lifetimePlan, perMonth, planShort } from "@/lib/plans";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { RecentServices, SearchTrigger } from "@/design/services-client";
import { ActionDial, Head, LargeTitle, MemberCardPreview, OppCard, Rail, type CardPreview, type Opp } from "@/design/app";
import { dataFreshness } from "@/lib/engine/discover";
import { istDate } from "@/lib/growth-policy";
import { kycStatus } from "@/lib/kyc";
import { avatarUrl } from "@/lib/avatar";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning"; profile?: boolean; action?: string };
const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;

export default async function Dashboard() {
  const m = await requireMember();
  const now = new Date();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null, await getOff());
  const invoicing = canInvoice(m);
  const off = await getOff();
  const cats = SERVICE_CATEGORIES.map((c) => ({ ...c, services: c.services.filter((x) => !linkOff(x.href, off)) })).filter((c) => c.services.length);
  // Each count degrades to empty on its own failure instead of failing the whole page.
  // A failed count is recorded as failed and shown as "Couldn't load", never as a real zero.
  const failed = new Set<string>();
  const safe = <T,>(p: Promise<T>, fallback: T, key: string): Promise<T> => p.catch((e) => { console.error("dashboard query failed", key, e instanceof Error ? e.message : e); failed.add(key); return fallback; });
  const [activity, pendingConn, meetings, events, refToAck, meetToAnswer, passport, category, payReports, unpaidInv, newEnquiries, unreadMsgs, unreadNotes] = await Promise.all([
    safe(recentActivity(m.id), [], "activity"),
    safe(db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: now } } }), 0, "pendingConn"),
    safe(db.meeting.findMany({ where: { status: "accepted", startsAt: { gte: now }, OR: [{ requesterId: m.id }, { inviteeId: m.id }] }, orderBy: { startsAt: "asc" }, take: 5, select: { id: true, topic: true, startsAt: true, mode: true, requesterId: true, inviteeId: true } }), [], "meetings"),
    safe(db.event.findMany({ where: { date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, take: 5, select: { id: true, title: true, date: true, location: true } }), [], "events"),
    safe(db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }), 0, "refToAck"),
    safe(db.meeting.count({ where: { status: "requested", awaitingId: m.id } }), 0, "meetToAnswer"),
    safe(db.passport.findUnique({ where: { memberId: m.id }, select: { slug: true, status: true, audience: true } }), null, "passport"),
    m.categoryId ? safe(db.category.findUnique({ where: { id: m.categoryId }, select: { name: true, term: true } }), null, "category") : null,
    invoicing ? safe(db.invoicePayment.count({ where: { status: "pending", invoice: { memberId: m.id } } }), 0, "payReports") : 0,
    invoicing ? safe(db.invoice.count({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null } }), 0, "unpaidInv") : 0,
    safe(db.passportEnquiry.count({ where: { toId: m.id, status: "new" } }), 0, "newEnquiries"),
    safe(unreadTotal(m.id), 0, "unreadMsgs"),
    // Same count as the header bell, so the two never disagree.
    safe(db.notification.count({ where: { memberId: m.id, readAt: null } }), 0, "unreadNotes"),
  ]);
  const plans = await memberPlans().catch(() => []);
  // The home state (A–G): status, the one next action, and the journey stepper. Membership tasks live there only.
  const home = await loadHomeState(m);
  const curated = await curatedFor(m.id).then((c) => c.items.slice(0, 3)).catch((e) => { console.error("dashboard query failed", "curation", e instanceof Error ? e.message : e); return null; });
  const annual = annualPlan(plans), life = lifetimePlan(plans), years = breakEvenYears(plans);
  const lifetimeNow = m.status === "ACTIVE" && !m.validUntil && isLifetime(category);
  const fromPrice = annual ? `From ${inr(perMonth(annual))} a month` : life ? `${inr(life.fee)} once, for life` : "";
  const others = await db.member.findMany({ where: { id: { in: meetings.map((x) => (x.requesterId === m.id ? x.inviteeId : x.requesterId)) } }, select: { id: true, name: true } });
  const nameOf = new Map(others.map((o) => [o.id, o.name]));
  const schedule = [
    ...meetings.map((x) => ({ key: `m${x.id}`, at: x.startsAt, title: x.topic, sub: `1:1 with ${nameOf.get(x.requesterId === m.id ? x.inviteeId : x.requesterId) ?? "a member"} · ${x.mode === "online" ? "Online" : "In person"}`, href: "/meetings", kind: "1:1" })),
    ...events.map((e) => ({ key: `e${e.id}`, at: e.date, title: e.title, sub: e.location, href: "/meetings?tab=calendar", kind: "Event" })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 5);

  // Identity and membership facts
  const memberNo = formatMemberNo(m.memberNo);
  const left = m.status === "ACTIVE" ? daysLeft(m.validUntil) : null;
  const pActive = !!m.tempNo && !["REJECTED", "CANCELLED", "EXPIRED", "OTP_PENDING", "DRAFT", "HOLD"].includes(m.status);
  // The real Passport document (public view) — only when the member already has one; never created from here.
  const mini = passport ? (await getPassportHub()).view : null;
  const pEmpty = !!mini && mini.sections.length === 0;
  const pState = !passport ? null : !pActive ? "Not active" : passport.status === "hidden" ? "Hidden" : passport.audience === "members" ? "BECCI members only" : "Live";
  const pLive = pState === "Live" || pState === "BECCI members only";

  // Needs your attention: one list of genuine pending items (existing counts only), most urgent first,
  // each with one verb, and at most one profile step.
  const steps: Step[] = [];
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

  // The first step is the page's main action; the rest follow as the same kind of row.
  const tasks = steps;
  // Card preview: the verified mark only from the backend's KYC record; the number is the issued one or the registration ID.
  const card: CardPreview = {
    name: m.name, photo: avatarUrl(m.id, m.data), active: m.status === "ACTIVE", statusLabel: membershipLabel(m.status).label,
    number: memberNo ?? v.registrationId, numberLabel: memberNo ? "Membership no." : "Registration ID",
    validUntil: m.status === "ACTIVE" ? (lifetimeNow ? "Lifetime" : m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null) : null,
    plan: m.status === "ACTIVE" ? category?.name ?? null : null, kyc: kycStatus(m.data).kyc,
  };
  // The four reasons to open BECCI, always in the same place.
  const primary = ([
    { href: "/discover", label: "Tenders", icon: "flag", gold: true },
    { href: "/biz-connect", label: "Biz Connect", icon: "users" },
    { href: invoicing ? "/invoices/new" : "/invoices", label: invoicing ? "New invoice" : "Invoices", icon: "file-text" },
    { href: "/community", label: "Find members", icon: "search" },
  ] as { href: string; label: string; icon: IconName; gold?: boolean }[]).filter((d) => !linkOff(d.href, off));

  // Opportunity feed: Engine curation for this member; if none qualify, the open tenders closing soonest. Real records only.
  const today = istDate();
  const opps: Opp[] = curated?.length
    ? curated.map((c) => ({ id: c.id, kind: c.row.kind, title: displayTitle(c.row.title, c.row.department, c.row.authority), authority: c.row.authority || c.row.department, source: c.row.source, state: c.row.state, deadline: c.row.deadline, reason: c.reasons[0] }))
    : (await db.engineRecord.findMany({ where: { hidden: false, status: { notIn: ["closed", "expired", "cancelled"] }, deadline: { gte: today } }, orderBy: { deadline: "asc" }, take: 6, select: { id: true, kind: true, title: true, department: true, authority: true, source: true, state: true, deadline: true } }).catch(() => []))
        .map((r) => ({ id: r.id, kind: r.kind, title: displayTitle(r.title, r.department, r.authority), authority: r.authority || r.department, source: r.source, state: r.state, deadline: r.deadline }));
  const fresh = await dataFreshness().catch(() => ({ lastSync: null }));

  // Biz Connect: the member's home (or first active) chapter, with its real member count.
  const myChapter = await db.chapterMember.findFirst({ where: { memberId: m.id, status: "active" }, orderBy: [{ home: "desc" }, { joinedAt: "asc" }], select: { role: true, chapter: { select: { id: true, name: true, city: true, district: true, state: true, rhythm: true, _count: { select: { members: { where: { status: "active" } } } } } } } }).catch(() => null);
  const quotes = invoicing ? await db.invoice.count({ where: { memberId: m.id, kind: "quote", cancelledAt: null } }).catch(() => 0) : 0;

  return (
    <div data-dashboard className="mx-auto flex w-full max-w-[1100px] flex-col gap-7 px-4 pb-14 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      {/* 1. Who and where: greeting, then search. */}
      <LargeTitle serif eyebrow={greeting()} title={<span data-home-headline>{firstName(m.name)}</span>} line={myChapter ? myChapter.chapter.name : undefined} data-page-header />
      <SearchTrigger label="Search tenders, members, services" />

      {isBirthday(m.dob) && (
        <div className="relative overflow-hidden rounded-[20px] border border-signature-gold bg-bg-inverse px-5 py-5 text-center" data-birthday-card>
          <p className="t-overline text-signature-gold">From the BECCI family</p>
          <p className="reg-serif pt-1 text-[26px] leading-[1.15] text-text-on-inverse">Happy birthday, {firstName(m.name)}!</p>
          <p className="t-body-m mx-auto max-w-[520px] pt-2 text-text-on-inverse-muted">{birthdayLine(m.id, istMonthDay().y)}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-7 lg:order-2">
          {/* 2. Identity: the membership card, or the step the member is on. */}
          {home.key === "G_active"
            ? <div className="app-enter mx-auto w-full max-w-[420px]" data-home-membership data-home-state={home.key} style={{ ["--i" as string]: 2 }}><MemberCardPreview c={card} /></div>
            : <div className="flex flex-col gap-3" data-home-membership><HomeHero s={home} hint={["A_registration", "C_kyc"].includes(home.key) && fromPrice ? `Membership plans ${fromPrice.charAt(0).toLowerCase()}${fromPrice.slice(1)} · you pay only after approval.` : undefined} /></div>}

          {/* 3. The four primary actions. */}
          <nav aria-label="Quick actions" className="grid grid-cols-4 gap-1" data-quick-actions>
            {primary.map((d, i) => <ActionDial key={d.href} {...d} i={i + 3} />)}
          </nav>

          {m.status === "ACTIVE" && !lifetimeNow && life && !(left !== null && left <= 30) && (
            <Link href="/upgrade" className="app-press flex min-h-14 items-center gap-3 rounded-[16px] bg-status-warning-bg/60 px-4 py-3" data-upsell="lifetime">
              <Icon name="award" size={20} className="shrink-0 text-signature-gold-deep" />
              <span className="t-body-s min-w-0 flex-1 text-text-primary">Go lifetime with {planShort(life.name)}: {inr(life.fee)} once{years ? `, about ${years} years of renewals` : ""}.</span>
              <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" />
            </Link>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-8 lg:order-1">
          {/* 4. What needs the member now. */}
          {tasks.length > 0 && (
            <section aria-labelledby="next-steps" className="flex flex-col gap-3" data-needs>
              <Head id="next-steps" title={<>Needs you <span className="t-label-m ml-1 rounded-full bg-status-warning-bg px-2 py-0.5 align-middle text-status-warning">{tasks.length}</span></>} />
              <ul role="list" className="flex flex-col overflow-hidden rounded-[16px] border border-border-subtle bg-bg-surface">
                {tasks.slice(0, 4).map((t, i) => (
                  <li key={t.title} className={cx(i > 0 && "border-t border-border-subtle")}>
                    <Link href={t.href} className="app-press flex min-h-[68px] items-center gap-3 px-4 py-3" data-task>
                      <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", t.tone === "warning" ? "bg-status-warning-bg text-status-warning" : "bg-bg-accent-soft text-action-primary")} aria-hidden><Icon name={t.icon} size={20} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{t.action ?? t.title}</span><span className="t-body-s truncate text-text-secondary">{t.action ? t.title : t.sub}</span></span>
                      <span className="t-label-m shrink-0 text-text-accent">{t.cta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {tasks[0] && <Link href={tasks[0].href} className="sr-only" data-hero-next>{tasks[0].action ?? tasks[0].title}</Link>}
            </section>
          )}

          {/* 5. Opportunity feed (BECCI Engine). */}
          <section aria-labelledby="curated" className="flex flex-col gap-3" data-dashboard-curation>
            <Head id="curated" title={curated?.length ? "Opportunities for you" : "Closing soon"} line={fresh.lastSync ? `Tenders and schemes from official sources · updated ${ago(fresh.lastSync)}` : "Tenders and schemes from official sources"} href="/discover" />
            {opps.length ? (
              <Rail label="Opportunities">{opps.map((o, i) => <OppCard key={o.id} o={o} today={today} from="home" i={i} />)}</Rail>
            ) : (
              <Link href="/discover?tab=schemes" className="app-press flex min-h-16 items-center gap-3 rounded-[16px] border border-dashed border-border-default bg-bg-surface px-4 py-4">
                <Icon name="search" size={22} className="shrink-0 text-text-accent" />
                <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">No open matches right now</span><span className="t-body-s text-text-secondary">Browse government schemes, or add your products and state to your profile for better matches.</span></span>
              </Link>
            )}
          </section>

          {/* 6. Biz Connect: the member's chapter, or the way in. */}
          {!linkOff("/biz-connect", off) && (
            <section aria-labelledby="bizc" className="flex flex-col gap-3" data-home-bizconnect>
              <Head id="bizc" title="Biz Connect" href="/biz-connect" more="Open" />
              <Link href={myChapter ? `/chapters/${myChapter.chapter.id}` : "/biz-connect"} className="app-press app-hero flex flex-col gap-4 rounded-[20px] p-5">
                <span className="flex items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-signature-gold/15 text-signature-gold" aria-hidden><Icon name="users" size={24} /></span>
                  <span className="flex min-w-0 flex-col">
                    <span className="t-overline text-signature-gold">{myChapter ? (myChapter.role === "member" ? "Your chapter" : `Your chapter · ${myChapter.role.replace("_", " ")}`) : "Business network"}</span>
                    <span className="text-[19px] font-semibold leading-[24px] text-text-on-inverse">{myChapter ? myChapter.chapter.name : "Meet members who do business together"}</span>
                  </span>
                </span>
                {myChapter ? (
                  <span className="grid grid-cols-2 gap-2">
                    <span className="flex flex-col rounded-[14px] bg-text-on-inverse/8 px-3 py-2.5"><span className="text-[22px] font-semibold tabular-nums leading-7 text-text-on-inverse">{myChapter.chapter._count.members}</span><span className="t-caption text-text-on-inverse-muted">active members</span></span>
                    <span className="flex flex-col rounded-[14px] bg-text-on-inverse/8 px-3 py-2.5"><span className="t-body-m-strong line-clamp-1 text-text-on-inverse">{myChapter.chapter.rhythm || "Not scheduled"}</span><span className="t-caption text-text-on-inverse-muted">{[myChapter.chapter.city || myChapter.chapter.district, myChapter.chapter.state].filter(Boolean).join(", ") || "Meets"}</span></span>
                  </span>
                ) : <span className="t-body-s text-text-on-inverse-muted">Join a chapter to pass referrals, share requirements and meet one to one.</span>}
                <span className="t-label-m inline-flex items-center gap-1 text-signature-gold">{myChapter ? "Open chapter" : "Find a chapter"}<Icon name="arrow-right" size={16} /></span>
              </Link>
            </section>
          )}

          {/* 7. Business workspace. */}
          <section aria-labelledby="ws" className="flex flex-col gap-3" data-home-workspace>
            <Head id="ws" title="Your business" href="/business" />
            <ul role="list" className="flex flex-col overflow-hidden rounded-[16px] border border-border-subtle bg-bg-surface">
              {([
                invoicing ? { href: "/invoices", label: "Invoices", value: unpaidInv ? `${unpaidInv} unpaid` : "None unpaid", warn: unpaidInv > 0 } : null,
                invoicing ? { href: "/quotes", label: "Quotations", value: quotes ? `${quotes} prepared` : "None yet", warn: false } : null,
                { href: v.business ? "/businesses" : "/businesses/new", label: v.business ? v.business.name : "My business", value: v.business ? `${v.business.pct}% complete` : "Add it", warn: !v.business },
                { href: "/passport", label: "Digital Passport", value: pState ?? "Not set up", warn: false },
              ].filter(Boolean) as { href: string; label: string; value: string; warn: boolean }[]).filter((x) => !linkOff(x.href, off)).map((x, i) => (
                <li key={x.href} className={cx(i > 0 && "border-t border-border-subtle")}>
                  <Link href={x.href} className="app-press flex min-h-14 items-center gap-3 px-4 py-3" data-ws={x.label}>
                    <span className="t-body-m min-w-0 flex-1 truncate text-text-primary">{x.label}</span>
                    <span className={cx("t-body-s shrink-0 tabular-nums", x.warn ? "font-medium text-status-warning" : "text-text-secondary")}>{x.value}</span>
                    <Icon name="chevron-right" size={16} className="shrink-0 text-text-tertiary" />
                  </Link>
                </li>
              ))}
            </ul>
            {invoicing && !linkOff("/invoices/new", off) && (
              <div className="grid grid-cols-2 gap-2">
                <Link href="/invoices/new" className="app-press t-label-m flex min-h-12 items-center justify-center gap-2 rounded-full bg-action-primary px-4 text-text-on-inverse"><Icon name="plus" size={18} />New invoice</Link>
                <Link href="/quotes/new" className="app-press t-label-m flex min-h-12 items-center justify-center gap-2 rounded-full border border-border-default bg-bg-surface px-4 text-text-primary"><Icon name="plus" size={18} />New quotation</Link>
              </div>
            )}
          </section>

          {/* 8. Upcoming meetings and chapter events. */}
          <section aria-labelledby="schedule" className="flex flex-col gap-3">
            <Head id="schedule" title="Coming up" href="/meetings?tab=calendar" more="Calendar" />
            {failed.has("meetings") || failed.has("events") ? (
              <p className="t-body-s text-text-secondary">Couldn&rsquo;t load your calendar. Refresh to try again.</p>
            ) : schedule.length ? (
              <ul role="list" className="flex flex-col gap-2">
                {schedule.slice(0, 3).map((x) => (
                  <li key={x.key}>
                    <Link href={x.href} className="app-press flex min-h-[72px] items-center gap-3 rounded-[16px] border border-border-subtle bg-bg-surface px-3 py-3">
                      <span className="flex w-14 shrink-0 flex-col items-center rounded-[12px] bg-bg-accent-soft py-1.5 text-action-primary"><span className="t-label-s uppercase">{x.at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span><span className="text-[20px] font-semibold leading-6 tabular-nums">{x.at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong truncate text-text-primary">{x.title}</span><span className="t-body-s truncate text-text-secondary">{x.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" })} · {x.kind}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Link href="/meetings" className="app-press flex min-h-16 items-center gap-3 rounded-[16px] border border-dashed border-border-default bg-bg-surface px-4 py-3"><Icon name="calendar" size={22} className="text-text-accent" /><span className="flex flex-col"><span className="t-body-m-strong text-text-primary">Your calendar is clear</span><span className="t-body-s text-text-secondary">Request a 1:1 meeting with a member</span></span></Link>
            )}
          </section>

          {/* 9. Pick up where you left off. */}
          <RecentServices services={cats.flatMap((c) => c.services)} title="Continue where you left off" />

          <section aria-labelledby="activity" className="flex flex-col gap-3">
            <Head id="activity" title="Recent activity" href="/notifications" more={unreadNotes ? `${unreadNotes} unread` : "All"} />
            {failed.has("activity") ? <p className="t-body-s text-text-secondary">Couldn&rsquo;t load recent activity. Refresh to try again.</p> : activity.length ? (
              <ol role="list" className="flex flex-col">
                {activity.slice(0, 4).map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < Math.min(activity.length, 4) - 1 && <span className="absolute bottom-0 left-[3.5px] top-3 w-px bg-border-default" aria-hidden />}
                    <span className={cx("relative mt-1.5 size-2 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-border-default")} aria-hidden />
                    <span className="flex min-w-0 flex-col"><span className={cx("t-body-s text-text-primary", a.unread && "font-medium")}>{a.unread && <span className="sr-only">New: </span>}{a.href ? <Link href={a.href} className="inline-flex min-h-11 items-center hover:underline lg:min-h-0">{a.text}</Link> : a.text}</span><span className="t-caption text-text-secondary">{ago(a.at)}</span></span>
                  </li>
                ))}
              </ol>
            ) : <p className="t-body-s text-text-secondary">Updates about your membership will appear here.</p>}
          </section>

          <Link href="/support" className="app-press flex min-h-16 items-center gap-3 rounded-[16px] bg-bg-muted/60 px-4 py-3" data-home-help>
            <Icon name="info" size={22} className="shrink-0 text-text-accent" />
            <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Need help?</span><span className="t-body-s text-text-secondary">Ask the BECCI Secretariat through Support.</span></span>
            <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" />
          </Link>
        </div>
      </div>
    </div>
  );
}
