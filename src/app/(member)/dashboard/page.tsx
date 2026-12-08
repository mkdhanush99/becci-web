// Member dashboard: the business command centre. Real data only — every number links to the page that owns it,
// and nothing is shown that the application does not record (no invented metrics, enquiries or Passport state).
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ago, greeting, memberView, membershipLabel, recentActivity } from "@/lib/member-view";
import { primaryBusiness } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion } from "@/lib/business";
import { parsePartnerReq } from "@/lib/exchange";
import { formatMemberNo, daysLeft } from "@/lib/membership";
import { canInvoice } from "@/lib/invoices";
import { ButtonLink, Card, Icon, StatusPill, cx } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";
import { ReadinessRing } from "@/design/ReadinessRing";
import { KpiNumber } from "@/design/KpiNumber";
import type { IconName } from "@/design/icon-data";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning" };
const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];
const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function Dashboard() {
  const m = await requireMember();
  const now = new Date();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null);
  const invoicing = canInvoice(m);
  const [activity, myReqCount, respondingReqCount, myPartnerCount, partnerReqPosts, refs, pendingConn, meetings, events, refToAck, meetToAnswer, passport, category, payReports, unpaidInv, newEnquiries, connections, schemeCount, oppPosts] = await Promise.all([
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
    db.scheme.count({ where: { status: "published" } }),
    db.post.findMany({ where: { kind: "OPPORTUNITY" }, select: { body: true }, take: 500 }),
  ]);
  // Published opportunities only (schemes + BECCI posts); drafts and illustrative samples are never counted.
  const oppCount = schemeCount + oppPosts.filter((p) => { try { return JSON.parse(p.body || "{}").status === "published"; } catch { return false; } }).length;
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

  // Needs your attention: genuine pending items only, most urgent first.
  const steps: Step[] = [];
  if (m.status === "TEMPORARY" && m.role === "member") steps.push({ icon: "id-card", title: "Apply for BECCI membership", sub: "Your Passport is ready · membership is a separate application", href: "/apply", cta: "Apply", tone: "warning" });
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(m.status)) steps.push({ icon: "alert-circle", title: "BECCI needs more information", sub: m.statusNote || "Update your application and resubmit.", href: "/app", cta: "Review", tone: "warning" });
  if (left !== null && left <= 30) steps.push({ icon: "clock", title: left < 0 ? "Your membership term has ended" : `Membership renews in ${left} day${left === 1 ? "" : "s"}`, sub: "See your term and payment receipts", href: "/profile", cta: "View", tone: "warning" });
  if (refToAck) steps.push({ icon: "share", title: `${refToAck} referral${refToAck === 1 ? "" : "s"} to acknowledge`, sub: "Members passed you a lead", href: "/referrals", cta: "Review", tone: "warning" });
  if (meetToAnswer) steps.push({ icon: "calendar", title: `${meetToAnswer} 1:1 meeting request${meetToAnswer === 1 ? "" : "s"} to answer`, sub: "Accept, decline or propose a new time", href: "/meetings", cta: "Answer", tone: "warning" });
  if (pendingConn) steps.push({ icon: "users", title: `${pendingConn} connection request${pendingConn === 1 ? "" : "s"}`, sub: "Accept or decline in Community", href: "/community?tab=connections", cta: "Review" });
  if (payReports) steps.push({ icon: "file-text", title: `${payReports} customer payment${payReports === 1 ? "" : "s"} to confirm`, sub: "Check your bank or UPI app, then confirm", href: "/invoices", cta: "Check" });
  if (newEnquiries) steps.push({ icon: "mail", title: `${newEnquiries} new enquir${newEnquiries === 1 ? "y" : "ies"} from your Passport`, sub: "Reply through BECCI", href: "/enquiries", cta: "Open" });
  if (!v.roles.length) steps.push({ icon: "briefcase", title: "Tell us what you do", sub: "Choose your roles · 1 min", href: "/onboarding/profession", cta: "Start" });
  if (v.resume) steps.push({ icon: "user", title: `Complete your ${v.resume.title.toLowerCase()} profile`, sub: `Next: ${v.resume.nextStep} · ${v.resume.done} of ${v.resume.total} steps done`, href: v.resume.nextHref!, cta: v.resume.done ? "Continue" : "Start" });
  if (v.hasBusinessRole && !v.business) steps.push({ icon: "building", title: "Add your business", sub: "Name, category and description · 5 min", href: "/businesses/new", cta: "Start" });
  else if (v.business && !v.business.core) steps.push({ icon: "building", title: `Complete ${v.business.name}`, sub: `${v.business.pct}% complete · category, set-up and description`, href: `/businesses/${v.business.id}/identity`, cta: "Continue" });
  if (!passport) steps.push({ icon: "lock", title: "Review privacy and share your Passport", sub: "You decide what is public · link, QR and PDF", href: "/passport", cta: "Open" });

  const kpis: { label: string; value: number; money?: boolean; sub: string; href: string }[] = [
    { label: "Connections", value: connections, sub: pendingConn ? `${pendingConn} request${pendingConn === 1 ? "" : "s"} waiting` : "No requests waiting", href: "/community?tab=connections" },
    { label: "Referrals received", value: received.length, sub: refToAck ? `${refToAck} to acknowledge` : "All acknowledged", href: "/referrals" },
    { label: "Referrals given", value: given.length, sub: `${openGiven} still open`, href: "/referrals?tab=given" },
    { label: "Opportunities", value: oppCount, sub: "Published schemes and openings", href: "/opportunities" },
    { label: "Meetings & events ahead", value: meetings.length + events.length, sub: `${meetings.length} 1:1 · ${events.length} chapter event${events.length === 1 ? "" : "s"}`, href: "/meetings" },
    { label: "Business won (verified)", value: verifiedWon, money: true, sub: "Closed referrals confirmed by BECCI", href: "/growth-tracker" },
    { label: "Open requirements", value: myReqCount, sub: `Responding to ${respondingReqCount}`, href: "/requirements?tab=mine" },
  ];
  if (invoicing) kpis.push({ label: "Unpaid invoices", value: unpaidInv, sub: payReports ? `${payReports} payment${payReports === 1 ? "" : "s"} reported` : "Issued and not yet paid", href: "/invoices?status=unpaid" });

  const actions: { label: string; href: string; icon: IconName }[] = [
    { label: invoicing ? "Create Invoice" : "Invoices", href: invoicing ? "/invoices/new" : "/invoices", icon: "file-text" },
    { label: "Send Referral", href: "/referrals?new=1", icon: "share" },
    { label: "Find Businesses", href: "/community", icon: "search" },
    { label: "Create Requirement", href: "/requirements?new=1", icon: "briefcase" },
    { label: "Explore Opportunities", href: "/opportunities", icon: "star" },
    { label: "Book Meeting", href: "/meetings", icon: "calendar" },
    { label: "View Digital Passport", href: "/passport", icon: "id-card" },
  ];


  return (
    <main className="flex w-full max-w-[1440px] flex-col gap-5 pb-10 lg:px-8 lg:py-6 xl:px-10" data-dashboard>
      {/* A. Identity: who I am in BECCI, membership, business, completion */}
      <section aria-labelledby="hello" className="hero-finish flex flex-col gap-5 px-4 pb-5 pt-6 sm:flex-row sm:items-center lg:rounded-ds-lg lg:px-8 lg:py-6">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className="t-overline text-text-on-inverse-muted">{greeting()}</p>
            <h1 id="hello" className="t-display-m text-text-on-inverse">{m.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={ms.tone}>{ms.label}</StatusPill>
            {category && <span className="t-label-s rounded-ds-sm border border-white/20 px-2 py-[2px] text-text-on-inverse">{category.name}</span>}
            {pState && <span className="t-label-s rounded-ds-sm border border-signature-gold/50 px-2 py-[2px] text-signature-gold">Passport: {pState}</span>}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap">
            <div><dt className="t-overline text-text-on-inverse-muted">Membership no.</dt><dd className="t-label-m text-text-on-inverse" data-member-no>{memberNo ?? "Issued on approval"}</dd></div>
            <div><dt className="t-overline text-text-on-inverse-muted">Registration</dt><dd className="t-label-m text-text-on-inverse">{v.registrationId}</dd></div>
            {m.validUntil && m.status === "ACTIVE" && <div><dt className="t-overline text-text-on-inverse-muted">Valid until</dt><dd className="t-label-m text-text-on-inverse">{m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</dd></div>}
            <div className="col-span-2"><dt className="t-overline text-text-on-inverse-muted">Business</dt><dd className="t-label-m text-text-on-inverse">{v.business ? <Link href="/businesses" className="underline-offset-2 hover:underline">{v.business.name}</Link> : <Link href={v.hasBusinessRole ? "/businesses/new" : "/onboarding/profession"} className="text-signature-gold underline-offset-2 hover:underline">Not added yet</Link>}</dd></div>
          </dl>
          {steps[0] && (
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2" data-hero-next>
              <Link href={steps[0].href} className="btn-ds ds-motion t-label-m inline-flex min-h-12 items-center gap-2 rounded-full bg-signature-gold px-6 py-3 text-bg-inverse hover:bg-signature-gold-deep">
                {steps[0].title}<Icon name="arrow-right" size={18} />
              </Link>
              <span className="t-caption text-text-on-inverse-muted">Next step{steps.length > 1 ? ` · ${steps.length - 1} more below` : ""}</span>
            </div>
          )}
        </div>
        <Link href="/profile/completion" className="flex shrink-0 items-center gap-4 self-start rounded-ds-lg sm:flex-col sm:self-center sm:text-center" aria-label={`Profile ${v.completion}% complete. See what is missing`}>
          <ReadinessRing value={v.completion} label="Profile complete" size={112} className="max-sm:!size-[72px]" />
          <span className="t-caption text-text-on-inverse-muted sm:hidden">Profile {v.completion}% complete · see what is missing</span>
        </Link>
      </section>

      <div className="flex flex-col gap-5 px-4 lg:px-0">
        {/* B. Activity overview — real counts, each opens its page */}
        <section aria-labelledby="overview">
          <h2 id="overview" className="sr-only">Activity overview</h2>
          <ul className={cx("grid grid-cols-2 gap-px overflow-hidden rounded-ds-lg border border-border-default bg-border-default sm:grid-cols-3 max-sm:[&>li:last-child:nth-child(odd)]:col-span-2 sm:max-xl:[&>li:last-child:nth-child(3n+1)]:col-span-3 sm:max-xl:[&>li:last-child:nth-child(3n+2)]:col-span-2", "xl:grid-cols-4 xl:[&>li:last-child:nth-child(4n+3)]:col-span-2")} role="list">
            {kpis.map((k) => (
              <li key={k.label} className="bg-bg-surface" data-kpi={k.label}>
                <Link href={k.href} className="ds-motion flex h-full flex-col gap-1 p-4 hover:bg-bg-subtle">
                  <span className="t-caption text-text-secondary">{k.label}</span>
                  <span className="num text-[28px] leading-8 text-text-primary">{k.money ? inr(k.value) : <KpiNumber value={k.value} />}</span>
                  <span className="t-caption text-text-tertiary">{k.sub}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-5">
            {/* C. Quick actions */}
            <section aria-labelledby="quick">
              <h2 id="quick" className="sec-title mb-3">Quick actions</h2>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 max-sm:[&>li:last-child:nth-child(odd)]:col-span-2 sm:[&>li:last-child:nth-child(4n+3)]:col-span-2" role="list">
                {actions.map((a) => (
                  <li key={a.label}>
                    <Link href={a.href} className="act-tile t-label-m h-full">
                      <span className="act-icon"><Icon name={a.icon} size={18} /></span>{a.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {/* F. Needs your attention / next actions */}
            <Card as="section" aria-labelledby="next-steps">
              <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3.5 lg:px-5">
                <h2 id="next-steps" className="t-h4 flex-1">Needs your attention</h2>
                {steps.length > 0 && <StatusPill tone={steps.some((s) => s.tone) ? "warning" : "info"}>{steps.length}</StatusPill>}
                <Link href="/profile/completion" className="t-caption text-text-secondary hover:text-text-accent hover:underline">Profile {v.completion}%</Link>
              </div>
              {steps.length ? (
                <ul className="divide-y divide-border-subtle" role="list">
                  {steps.map((s) => (
                    <li key={s.title} className="flex items-center gap-3 px-4 py-3 lg:px-5">
                      <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-full", s.tone ? "bg-status-warning-bg text-status-warning" : "bg-bg-accent-soft text-text-accent")}><Icon name={s.icon} size={17} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong">{s.title}</span><span className="t-body-s truncate text-text-secondary">{s.sub}</span></span>
                      <span className="hidden sm:block"><ButtonLink href={s.href} variant="secondary" className="!min-h-9 !px-3">{s.cta}</ButtonLink></span>
                      <Link href={s.href} aria-label={s.title} className="sm:hidden"><Icon name="chevron-right" size={20} className="text-text-tertiary" /></Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-3 px-4 py-4 t-body-s text-text-secondary lg:px-5"><Icon name="check-circle" size={18} className="text-status-success" />Nothing needs your attention right now.</p>
              )}
            </Card>

            {/* Biz Connect Exchange — requirements and partnerships at a glance */}
            <Card as="section" aria-labelledby="exchange" className="px-4 py-4 lg:px-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 id="exchange" className="t-h4">Biz Connect Exchange</h2>
                <div className="flex gap-3">
                  <Link href="/requirements" className="t-label-m text-text-accent hover:underline">Requirements</Link>
                  <Link href="/partnerships" className="t-label-m text-text-accent hover:underline">Partnerships</Link>
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="list">
                {([["My Requirements", myReqCount, "/requirements?tab=mine"], ["Requirements I'm Responding To", respondingReqCount, "/requirements?tab=responding"], ["My Collaboration Opportunities", myPartnerCount, "/partnerships?tab=mine"],
                  ["Partnership Requests Received", partnerReceivedCount, "/partnerships?tab=received"], ["Partnership Requests Sent", partnerSentCount, "/partnerships?tab=sent"]] as const).map(([label, n, href]) => (
                  <li key={label}>
                    <Link href={href} className="lift flex h-full flex-col justify-between gap-1 rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                      <span className="t-caption text-text-secondary">{label}</span>
                      <span className="num text-[24px] leading-7 text-text-primary"><KpiNumber value={n} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            {/* E. Upcoming schedule */}
            <Card as="section" aria-labelledby="schedule" className="flex flex-col">
              <div className="flex items-center border-b border-border-subtle px-5 py-3.5"><h2 id="schedule" className="t-h4 flex-1">Upcoming</h2><Link href="/meetings?tab=calendar" className="t-label-m text-text-accent hover:underline">Calendar</Link></div>
              {schedule.length ? (
                <ul className="divide-y divide-border-subtle" role="list">
                  {schedule.map((s) => (
                    <li key={s.key}>
                      <Link href={s.href} className="ds-motion flex gap-3 px-5 py-3 hover:bg-bg-subtle">
                        <span className="flex w-11 shrink-0 flex-col items-center rounded-ds-sm border border-border-default py-1 leading-none">
                          <span className="t-caption uppercase text-text-tertiary">{s.at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                          <span className="t-label-m text-text-primary">{s.at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="t-label-m truncate text-text-primary">{s.title}</span>
                          <span className="t-caption truncate text-text-secondary">{when(s.at)} · {s.sub}</span>
                        </span>
                        <span className="t-caption shrink-0 self-start rounded-ds-sm bg-bg-muted px-1.5 text-text-secondary">{s.kind}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-4 t-body-s text-text-secondary">No meetings or chapter events scheduled. <Link href="/meetings" className="text-text-accent hover:underline">Request a 1:1</Link></p>}
            </Card>

            {/* Digital Passport */}
            <section aria-labelledby="passport" className="flex flex-col gap-3 rounded-ds-lg mc-finish p-4 text-text-on-inverse">
              <div className="flex items-center gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-signature-gold/60 text-signature-gold"><Icon name="qr-code" size={20} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span id="passport" className="text-[17px] font-medium leading-6">Digital Passport</span>
                  <span className="t-caption text-text-on-inverse-muted">{pState ?? "Not set up yet"} · link, QR and PDF</span>
                </span>
                <Link href="/passport" className="t-label-m shrink-0 text-signature-gold hover:underline">{passport ? "Open" : "Set up"}</Link>
              </div>
              {passport?.status === "live" && pActive && <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share Passport link" />}
            </section>

            {/* D. Recent activity */}
            <Card as="section" aria-labelledby="activity" className="flex flex-col">
              <div className="flex items-center border-b border-border-subtle px-5 py-3.5"><h2 id="activity" className="t-h4 flex-1">Recent activity</h2>{activity.some((a) => a.unread) ? <StatusPill tone="info">{activity.filter((a) => a.unread).length} new</StatusPill> : null}<Link href="/notifications" className="t-label-m ml-3 text-text-accent hover:underline">All</Link></div>
              {activity.length ? (
                <ul className="flex flex-col divide-y divide-border-subtle" role="list">
                  {activity.map((a, i) => (
                    <li key={i} className="flex gap-3 px-5 py-2.5">
                      <span className={cx("mt-2 size-1.5 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-border-default")} aria-hidden />
                      <span className="flex min-w-0 flex-col"><span className={cx("t-body-s", a.unread ? "font-medium text-text-primary" : "text-text-primary")}>{a.text}</span><span className="t-caption text-text-tertiary">{ago(a.at)}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-4 t-body-s text-text-secondary">Nothing yet. Updates about your registration and membership appear here.</p>}
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
