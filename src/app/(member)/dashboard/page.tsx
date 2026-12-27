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
import { Icon, Progress, cx } from "@/design/ui";
import { DateBlock, EmptyLine, Hallmark, Ledger, MoreLink, RuledList, SectionTitle, TaskRow } from "@/design/register";
import { ShareButton } from "@/design/ShareButton";
import type { IconName } from "@/design/icon-data";
import { MiniPassport } from "@/design/passport/PassportDocument";
import { getPassportHub } from "@/lib/passport";
import { unreadTotal } from "@/lib/dm";
import { memberPlans } from "@/lib/membership-pay";
import { curatedFor } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { CLASS_LABEL } from "@/lib/engine/curate";
import { HomeHero } from "@/design/HomeHero";
import { birthdayLine, firstName, isBirthday, istMonthDay } from "@/lib/birthday-core";
import { loadHomeState } from "@/lib/home-state-server";
import { annualPlan, breakEvenYears, isLifetime, lifetimePlan, perMonth, planShort } from "@/lib/plans";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { CategoryGrid, RecentServices, SearchTrigger } from "@/design/services-client";
import { ActionDial, AppHero, MemberCardPreview, type CardPreview } from "@/design/app";
import { kycStatus } from "@/lib/kyc";
import { avatarUrl } from "@/lib/avatar";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning"; profile?: boolean; action?: string };
const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];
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
  const [activity, refs, pendingConn, meetings, events, refToAck, meetToAnswer, passport, category, payReports, unpaidInv, newEnquiries, connections, unreadMsgs, unreadNotes] = await Promise.all([
    safe(recentActivity(m.id), [], "activity"),
    safe(db.referral.findMany({ where: { OR: [{ fromId: m.id }, { toId: m.id }] }, select: { fromId: true, toId: true, status: true, confirmedValue: true, verified: true } }), [], "refs"),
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
    safe(db.contactRequest.count({ where: { status: "approved", expiresAt: { gt: now }, OR: [{ fromId: m.id }, { toId: m.id }] } }), 0, "connections"),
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
    ...(m.status === "ACTIVE" ? [["Valid until", lifetimeNow ? "Lifetime" : m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : <span key="vu" className="flex flex-col">Not recorded yet<span className="t-caption font-normal text-text-secondary">Renewals are recorded by the Secretariat</span></span>] as [string, ReactNode]] : []),
    ["Business", v.business ? <Link key="b" href="/businesses" className="hover:underline">{v.business.name}</Link> : <Link key="b" href={v.hasBusinessRole ? "/businesses/new" : "/onboarding/profession"} className="inline-flex min-h-11 items-center lg:min-h-0 text-text-accent hover:underline">Not added yet</Link>],
  ];

  // The first step is the page's main action; the rest follow as the same kind of row.
  const tasks = steps;
  const ledger = (k: (typeof kpis)[number]) => ({
    key: k.label, label: k.label, href: k.href, serif: !!k.money, verified: !!k.money && !k.failed && k.value > 0,
    value: k.failed ? "—" : k.money ? inr(k.value) : k.value.toLocaleString("en-IN"),
    empty: k.failed ? <span className="text-text-secondary">Couldn&rsquo;t load · refresh to try again</span> : k.value === 0 ? <span className="inline-flex items-center gap-1 text-text-accent">{k.zero}<Icon name="arrow-right" size={12} /></span> : undefined,
    note: !k.failed && k.value > 0 ? k.sub : undefined,
  });

  // Card preview: the verified mark only from the backend's KYC record; the number is the issued one or the registration ID.
  const kyc = kycStatus(m.data).kyc;
  const card: CardPreview = {
    name: m.name, photo: avatarUrl(m.id, m.data), active: m.status === "ACTIVE", statusLabel: membershipLabel(m.status).label,
    number: memberNo ?? v.registrationId, numberLabel: memberNo ? "Membership no." : "Registration ID",
    validUntil: m.status === "ACTIVE" ? (lifetimeNow ? "Lifetime" : m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null) : null,
    plan: m.status === "ACTIVE" ? category?.name ?? null : null, kyc,
  };
  const dials = ([
    { href: "/profile/card", label: "Digital ID", icon: "id-card", gold: true },
    { href: "/passport", label: "Passport", icon: "globe" },
    { href: "/messages", label: "Messages", icon: "message", badge: unreadMsgs },
    { href: "/referrals?new=1", label: "Refer", icon: "share" },
    { href: "/meetings", label: "Meet", icon: "calendar", badge: meetToAnswer },
  ] as { href: string; label: string; icon: IconName; gold?: boolean; badge?: number }[]).filter((d) => !linkOff(d.href, off)).slice(0, 4);

  return (
    <div data-dashboard className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-12 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      {/* A. Greeting, search, the membership card in miniature and the quick actions (navy band). */}
      <AppHero kicker={`${greeting()}, ${firstName(m.name)}`} title={<span data-home-headline>What would you like to do today?</span>} data-page-header>
        <div className="flex flex-col gap-5">
          <SearchTrigger />
          <div className="max-w-[420px]"><MemberCardPreview c={card} /></div>
        </div>
      </AppHero>
      {isBirthday(m.dob) && (
        <div className="relative overflow-hidden rounded-ds-lg border border-signature-gold bg-bg-inverse px-5 py-5 text-center sm:px-8" data-birthday-card>
          <p className="t-overline text-signature-gold">From the BECCI family</p>
          <p className="reg-serif pt-1 text-[28px] leading-[1.15] text-text-on-inverse sm:text-[34px]">Happy birthday, {firstName(m.name)}!</p>
          <span aria-hidden className="mx-auto my-3 block h-[2px] w-12 bg-signature-gold" />
          <p className="t-body-m mx-auto max-w-[520px] text-text-on-inverse-muted">{birthdayLine(m.id, istMonthDay().y)}</p>
        </div>
      )}
      <nav aria-label="Quick actions" className="grid grid-cols-4 gap-1 sm:flex sm:gap-6" data-quick-actions>
        {dials.map((d, i) => <ActionDial key={d.href} {...d} i={i} />)}
      </nav>

      {/* B0. Service-first: every BECCI service by what the member wants to do, then the most used and the last viewed. */}
      <section aria-labelledby="services" className="flex flex-col gap-3" data-home-services>
        <SectionTitle id="services" action={<MoreLink href="/services">All services</MoreLink>}>Services</SectionTitle>
        <CategoryGrid categories={cats.map((c) => ({ id: c.id, label: c.label, icon: c.icon, line: c.line, count: c.services.length }))} />
      </section>
      <RecentServices services={cats.flatMap((c) => c.services)} title="Continue where you left off" />

      <div className="flex flex-col gap-3" data-home-membership>
        <HomeHero s={home} hint={["A_registration", "C_kyc"].includes(home.key) && fromPrice ? `Membership plans ${fromPrice.charAt(0).toLowerCase()}${fromPrice.slice(1)} · you pay only after approval.` : undefined} />
        <Hallmark />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8 max-lg:contents">
          {/* Lifetime upgrade: a quiet offer for annual members whose renewal is not yet due (the due case is a task above). */}
          {m.status === "ACTIVE" && !lifetimeNow && life && !(left !== null && left <= 30) && (
            <Link href="/upgrade" className="reg-row flex items-center gap-4 rounded-ds-md border border-border-default px-4 py-3 max-lg:order-1" data-upsell="lifetime">
              <Icon name="award" size={20} className="shrink-0 text-text-accent" />
              <span className="t-body-s min-w-0 flex-1 text-text-primary">Go lifetime with {planShort(life.name)} — {inr(life.fee)} once{years ? `, about ${years} years of renewals` : ""}.<span className="block text-text-secondary">Never renew again.</span></span>
              <Icon name="arrow-right" size={16} className="shrink-0 text-text-accent" />
            </Link>
          )}

          {/* C. Everything that needs the member, most urgent first. The first row carries the main button. */}
          <section aria-labelledby="next-steps" className="flex flex-col gap-2 max-lg:order-1" data-needs>
            <SectionTitle id="next-steps" count={tasks.length || undefined}>Needs you</SectionTitle>
            {tasks.length ? (
              <RuledList label="Things that need you">
                {tasks.map((t, i) => <TaskRow key={t.title} icon={t.icon} title={t.action ?? t.title} sub={t.action ? t.title : t.sub} href={t.href} cta={t.cta} primary={i === 0} tone={t.tone} />)}
              </RuledList>
            ) : !inReview ? (
              <EmptyLine icon="check-circle" title="Nothing is waiting on you" action={<MoreLink href="/referrals?new=1">Give a referral</MoreLink>}>A good moment to pass on a referral to another member.</EmptyLine>
            ) : null}
            {tasks[0] && <Link href={tasks[0].href} className="sr-only" data-hero-next>{tasks[0].action ?? tasks[0].title}</Link>}
          </section>

          {/* D. The member's record with BECCI, set as a ledger. Verified money carries the BECCI seal. */}
          <section aria-labelledby="overview" className="flex flex-col gap-3 max-lg:order-3">
            <SectionTitle id="overview" action={<MoreLink href="/growth-tracker">Growth Tracker</MoreLink>}>Your record</SectionTitle>
            <Ledger label="Your record" items={[...leadKpis, ...restKpis.slice(0, 1)].map(ledger)} />
            <ul role="list" className="divide-y divide-border-subtle border-b border-border-subtle" aria-label="More activity">
              {restKpis.slice(1).map((k) => (
                <li key={k.label}>
                  <Link href={k.href} className="reg-row flex items-center gap-4 px-1 py-3 sm:px-3" data-kpi={k.label}>
                    <span className="t-body-s min-w-0 flex-1 text-text-primary">{k.label}<span className="block text-text-secondary">{k.failed ? "Couldn’t load · refresh to try again" : k.value === 0 ? k.zero : k.sub}</span></span>
                    <span className="text-[18px] font-medium tabular-nums text-text-primary">{k.failed ? "—" : k.value.toLocaleString("en-IN")}</span>
                    <Icon name="chevron-right" size={16} className="text-text-secondary" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* E0. BECCI Engine curation: the three most relevant open records, each with its first reason. */}
          <section aria-labelledby="curated" className="flex flex-col gap-2 max-lg:order-3" data-dashboard-curation>
            <SectionTitle id="curated" action={<MoreLink href="/discover">All recommendations</MoreLink>}>Opportunities for you</SectionTitle>
            <p className="t-body-s -mt-1 text-text-secondary">Tenders, procurement opportunities and government schemes that may be relevant to your business, interests and eligibility.</p>
            {curated === null ? (
              <p className="t-body-s border-y border-border-default py-4 text-text-secondary">Couldn&rsquo;t load recommendations. Refresh to try again.</p>
            ) : curated.length ? (
              <RuledList label="Recommended opportunities">
                {curated.map((c) => (
                  <li key={c.id}>
                    <Link href={`/discover/${c.id}?from=for-you`} className="reg-row flex items-center gap-4 px-1 py-3 sm:px-3">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-body-m truncate font-medium text-text-primary">{displayTitle(c.row.title, c.row.department, c.row.authority)}</span>
                        <span className="t-body-s line-clamp-1 text-text-secondary">{CLASS_LABEL[c.cls]} · {c.reasons[0]}</span>
                      </span>
                      <Icon name="chevron-right" size={16} className="text-text-secondary" />
                    </Link>
                  </li>
                ))}
              </RuledList>
            ) : (
              <EmptyLine icon="search" title="No strong matches yet" action={<MoreLink href="/discover?tab=tenders">Browse tenders and schemes</MoreLink>}>Add your products, services and state to your profile for better recommendations.</EmptyLine>
            )}
          </section>

          {/* E. Upcoming meetings and chapter events */}
          <section aria-labelledby="schedule" className="flex flex-col gap-2 max-lg:order-4">
            <SectionTitle id="schedule" action={<MoreLink href="/meetings?tab=calendar">Calendar</MoreLink>}>Upcoming</SectionTitle>
            {failed.has("meetings") || failed.has("events") ? (
              <p className="t-body-s border-y border-border-default py-4 text-text-secondary">Couldn&rsquo;t load your calendar. Refresh to try again.</p>
            ) : schedule.length ? (
              <RuledList label="Upcoming">
                {schedule.map((s) => (
                  <li key={s.key}>
                    <Link href={s.href} className="reg-row flex items-center gap-4 px-1 py-3 sm:px-3">
                      <DateBlock at={s.at} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-body-m truncate font-medium text-text-primary">{s.title}</span>
                        <span className="t-body-s truncate text-text-secondary">{s.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" })} · {s.kind} · {s.sub}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </RuledList>
            ) : (
              <EmptyLine icon="calendar" title="Your calendar is clear" action={<MoreLink href="/meetings">Request a 1:1 meeting</MoreLink>}>Meetings you accept and chapter events appear here.</EmptyLine>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-8 max-lg:contents" aria-label="Membership and Passport">
          {/* F. The Passport itself, as the document it is */}
          <section aria-labelledby="passport" className="flex flex-col gap-3 max-lg:order-2">
            <SectionTitle id="passport" action={<MoreLink href="/passport">{passport ? "Open" : "Set up"}</MoreLink>}>Digital Business Passport</SectionTitle>
            {mini ? (
              <>
                <Link href="/passport" aria-label="Open your Digital Business Passport" className="block transition-transform duration-200 ease-out hover:-translate-y-0.5 [&_dl>div:nth-child(n+4)]:hidden">
                  <MiniPassport view={mini} />
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="t-caption flex-1 text-text-secondary">{pLive && pEmpty ? "Live · nothing shown yet" : `${pState} · link, QR and PDF`}</span>
                  {passport?.status === "live" && pActive && mini.sections.length > 0 && <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share link" />}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2 rounded-[10px] border border-dashed border-border-strong/50 p-5">
                <p className="t-body-m text-text-primary">Your Passport replaces the visiting card: one link, a QR code and a PDF.</p>
                <p className="t-body-s text-text-secondary">You decide which details are public before anything is shared.</p>
                <MoreLink href="/passport" className="self-start">Review privacy and set it up</MoreLink>
              </div>
            )}
          </section>

          {/* G. Membership facts and profile completion */}
          <section aria-labelledby="membership" className="flex flex-col gap-3 max-lg:order-5">
            <SectionTitle id="membership" action={<MoreLink href="/profile">Details</MoreLink>}>Membership</SectionTitle>
            <div className="rounded-[10px] border border-border-default">
              {v.completion >= 100 ? (
                <p className="t-label-m flex items-center gap-2 border-b border-border-subtle px-4 py-3 text-text-primary" data-profile-complete><Icon name="check-circle" size={18} className="text-status-success" />Profile complete</p>
              ) : (
                <Link href="/profile/completion" className="reg-row group flex flex-col gap-2 border-b border-border-subtle px-4 py-3" aria-label={`Profile ${v.completion}% complete. See what is missing`}>
                  <span className="flex items-baseline justify-between gap-3"><span className="t-body-s text-text-secondary">Profile completion</span><span className="t-label-m tabular-nums text-text-primary">{v.completion}%</span></span>
                  <Progress bare label="Profile completion" value={v.completion} />
                  {!steps[0]?.profile && <span className="t-caption text-text-accent group-hover:underline">See what is missing</span>}
                </Link>
              )}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4">
                {facts.map(([k, val], i) => (
                  <div key={k} className={cx("flex min-w-0 flex-col gap-0.5", i === facts.length - 1 && facts.length % 2 === 1 && "col-span-2")}>
                    <dt className="t-caption text-text-secondary">{k}</dt>
                    <dd className="t-label-m min-w-0 break-words text-text-primary">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* H. Recent activity, as a timeline */}
          <section aria-labelledby="activity" className="flex flex-col gap-3 max-lg:order-6">
            <SectionTitle id="activity" action={<MoreLink href="/notifications" data-unread={unreadNotes || undefined}>{unreadNotes ? <>All · {unreadNotes} unread</> : "All"}</MoreLink>}>Recent activity</SectionTitle>
            {failed.has("activity") ? (
              <p className="t-body-s text-text-secondary">Couldn&rsquo;t load recent activity. Refresh to try again.</p>
            ) : activity.length ? (
              <ol className="flex flex-col" role="list">
                {activity.map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < activity.length - 1 && <span className="absolute bottom-0 left-[3.5px] top-3 w-px bg-border-default" aria-hidden />}
                    <span className={cx("relative mt-1.5 size-2 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-border-default")} aria-hidden />
                    <span className="flex min-w-0 flex-col"><span className={cx("t-body-s text-text-primary", a.unread && "font-medium")}>{a.unread && <span className="sr-only">New: </span>}{a.href ? <Link href={a.href} className="inline-flex min-h-11 items-center hover:underline lg:min-h-0">{a.text}</Link> : a.text}{a.n > 1 && <span className="text-text-secondary"> ×{a.n}</span>}</span><span className="t-caption text-text-secondary">{ago(a.at)}</span></span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="t-body-s text-text-secondary">Updates about your registration and membership will appear here. <Link href="/profile/completion" className="text-text-accent hover:underline">Complete your profile</Link></p>
            )}
          </section>
        </aside>
      </div>
      {/* Help: always one tap away, never a dead end. */}
      <Link href="/support" className="reg-row flex min-h-16 items-center gap-3 rounded-ds-md border border-border-default px-4 py-3" data-home-help>
        <Icon name="info" size={22} className="shrink-0 text-text-accent" />
        <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Need help?</span><span className="t-body-s text-text-secondary">Ask the BECCI Secretariat through Support.</span></span>
        <Icon name="arrow-right" size={18} className="shrink-0 text-text-accent" />
      </Link>
    </div>
  );
}
