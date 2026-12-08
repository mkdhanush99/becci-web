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

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Step = { icon: IconName; title: string; sub: string; href: string; cta: string; tone?: "warning" };
type Hue = "sapphire" | "emerald" | "gold" | "coral" | "violet" | "teal" | "rose" | "slate";
// Accent hue by meaning, the same everywhere on the screen (category colour, never decoration).
const HUE_OF: Partial<Record<IconName, Hue>> = { "id-card": "gold", "alert-circle": "coral", clock: "coral", share: "emerald", calendar: "violet", users: "sapphire", "file-text": "slate", mail: "teal", briefcase: "rose", user: "sapphire", building: "sapphire", lock: "gold", search: "sapphire", star: "coral" };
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

  const kpis: { label: string; value: number; money?: boolean; sub: string; href: string; hue: Hue }[] = [
    { label: "Connections", value: connections, sub: pendingConn ? `${pendingConn} request${pendingConn === 1 ? "" : "s"} waiting` : "No requests waiting", href: "/community?tab=connections", hue: "sapphire" },
    { label: "Referrals received", value: received.length, sub: refToAck ? `${refToAck} to acknowledge` : "All acknowledged", href: "/referrals", hue: "emerald" },
    { label: "Referrals given", value: given.length, sub: `${openGiven} still open`, href: "/referrals?tab=given", hue: "teal" },
    { label: "Opportunities", value: oppCount, sub: "Published schemes and openings", href: "/opportunities", hue: "coral" },
    { label: "Meetings & events ahead", value: meetings.length + events.length, sub: `${meetings.length} 1:1 · ${events.length} chapter event${events.length === 1 ? "" : "s"}`, href: "/meetings", hue: "violet" },
    { label: "Business won (verified)", value: verifiedWon, money: true, sub: "Closed referrals confirmed by BECCI", href: "/growth-tracker", hue: "gold" },
    { label: "Open requirements", value: myReqCount, sub: `Responding to ${respondingReqCount}`, href: "/requirements?tab=mine", hue: "rose" },
  ];
  if (invoicing) kpis.push({ label: "Unpaid invoices", value: unpaidInv, sub: payReports ? `${payReports} payment${payReports === 1 ? "" : "s"} reported` : "Issued and not yet paid", href: "/invoices?status=unpaid", hue: "slate" });

  const actions: { kind: string; label: string; href: string; icon: IconName; hue: Hue }[] = [
    { kind: "Invoices", label: invoicing ? "Create invoice" : "View invoices", href: invoicing ? "/invoices/new" : "/invoices", icon: "file-text", hue: "slate" },
    { kind: "Referrals", label: "Send a referral", href: "/referrals?new=1", icon: "share", hue: "emerald" },
    { kind: "Directory", label: "Find businesses", href: "/community", icon: "search", hue: "sapphire" },
    { kind: "Requirements", label: "Post a requirement", href: "/requirements?new=1", icon: "briefcase", hue: "rose" },
    { kind: "Opportunities", label: "Explore schemes", href: "/opportunities", icon: "star", hue: "coral" },
    { kind: "Meetings", label: "Book a 1:1", href: "/meetings", icon: "calendar", hue: "violet" },
  ];


  const exchange: [string, number, string, Hue][] = [
    ["My requirements", myReqCount, "/requirements?tab=mine", "rose"], ["Responding to", respondingReqCount, "/requirements?tab=responding", "rose"],
    ["My collaboration posts", myPartnerCount, "/partnerships?tab=mine", "teal"], ["Partnership requests in", partnerReceivedCount, "/partnerships?tab=received", "teal"],
    ["Partnership requests out", partnerSentCount, "/partnerships?tab=sent", "teal"],
  ];
  const facts: [string, ReactNode][] = [
    ["Membership no.", <span key="n" data-member-no>{memberNo ?? "Issued on approval"}</span>],
    ["Registration", v.registrationId],
    ...(m.validUntil && m.status === "ACTIVE" ? [["Valid until", m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })] as [string, ReactNode]] : []),
    ["Business", v.business ? <Link key="b" href="/businesses" className="hover:underline">{v.business.name}</Link> : <Link key="b" href={v.hasBusinessRole ? "/businesses/new" : "/onboarding/profession"} className="text-[#174A78] hover:underline">Not added yet</Link>],
  ];
  const unread = activity.filter((a) => a.unread).length;

  return (
    <main data-ds3 data-dashboard className="flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-12 pt-5 sm:px-6 lg:gap-7 lg:px-8 lg:pt-8 xl:px-10">
      {/* A. Identity and the one next step */}
      <section aria-labelledby="hello" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-stretch xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="flex min-w-0 flex-col justify-center gap-4">
          <p className="v3-over">{greeting()} · Member dashboard</p>
          <h1 id="hello" className="v3-display">{m.name}.<br /><span className="v3-soft">{steps.length ? `${steps.length} thing${steps.length === 1 ? "" : "s"} need${steps.length === 1 ? "s" : ""} you today.` : "You're all caught up."}</span></h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={ms.tone}>{ms.label}</StatusPill>
            {category && <span className="v3-chip" data-hue="sapphire"><i />{category.name}</span>}
            {pState && <span className="v3-chip" data-hue="gold"><i />Passport: {pState}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {steps[0] && <Link href={steps[0].href} className="v3-btn v3-btn-solid" data-hero-next>{steps[0].title}<Icon name="arrow-right" size={16} /></Link>}
            <Link href="/passport" className="v3-btn v3-btn-line"><Icon name="id-card" size={16} />Digital Passport</Link>
          </div>
        </div>
        <div className="v3-panel flex flex-col overflow-hidden">
          <Link href="/profile/completion" className="flex items-center gap-4 border-b border-[#EEF1F5] px-5 py-4 hover:bg-[#F8FAFC]" aria-label={`Profile ${v.completion}% complete. See what is missing`}>
            <ReadinessRing light value={v.completion} label="Profile" size={72} className="[&_.t-caption]:hidden" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="v3-over">Profile completion</span>
              <span className="t-label-m text-[#081A30]">{v.completion >= 100 ? "Complete" : `${100 - v.completion}% to go`}</span>
              <span className="v3-link">See what is missing<Icon name="arrow-right" size={14} /></span>
            </span>
          </Link>
          <dl className="grid flex-1 grid-cols-2">
            {facts.map(([k, val], i) => (
              <div key={k} className={cx("flex min-w-0 flex-col gap-0.5 px-5 py-3", i % 2 === 0 && "border-r border-[#EEF1F5]", i < facts.length - 2 && "border-b border-[#EEF1F5]")}>
                <dt className="v3-over !text-[10px]">{k}</dt>
                <dd className="t-label-m truncate text-[#081A30]">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* B. Activity overview: one frame, cells split by hairlines; the accent rule names the category */}
      <section aria-labelledby="overview" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3"><h2 id="overview" className="v3-over">Activity overview</h2><Link href="/growth-tracker" className="v3-link">Growth Tracker<Icon name="arrow-right" size={14} /></Link></div>
        <ul className="v3-grid grid-cols-2 sm:grid-cols-4 max-sm:[&>li:last-child:nth-child(odd)]:col-span-2 sm:[&>li:last-child:nth-child(4n+3)]:col-span-2 sm:[&>li:last-child:nth-child(4n+2)]:col-span-3" role="list">
          {kpis.map((k) => (
            <li key={k.label} data-kpi={k.label}>
              <Link href={k.href} className="v3-stat" data-hue={k.hue}>
                <span className="t-caption text-[#667085]">{k.label}</span>
                <span className="v3-num text-[26px] leading-8 lg:text-[30px] lg:leading-9">{k.money ? inr(k.value) : <KpiNumber value={k.value} />}</span>
                <span className="t-caption truncate text-[#667085]">{k.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* F. Needs your attention */}
          <section aria-labelledby="next-steps" className="v3-panel overflow-hidden">
            <div className="v3-head">
              <h2 id="next-steps" className="v3-h2 flex-1 !text-[17px]">Needs your attention</h2>
              {steps.length > 0 && <span className="v3-count" data-hot data-hue={steps.some((s) => s.tone) ? "gold" : "sapphire"}>{steps.length}</span>}
            </div>
            {steps.length ? (
              <ul className="divide-y divide-[#EEF1F5]" role="list">
                {steps.map((s) => (
                  <li key={s.title}>
                    <Link href={s.href} className="v3-row" data-hue={HUE_OF[s.icon] ?? "sapphire"}>
                      <span className="v3-ico"><Icon name={s.icon} size={17} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-[#081A30]">{s.title}</span><span className="t-body-s truncate text-[#667085]">{s.sub}</span></span>
                      <span className="v3-btn v3-btn-line !hidden !min-h-8 !px-3 !text-[13px] sm:!inline-flex">{s.cta}</span>
                      <Icon name="chevron-right" size={18} className="text-[#98A2B3] sm:hidden" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-3 px-5 py-4 t-body-s text-[#667085]"><Icon name="check-circle" size={18} className="text-status-success" />Nothing needs your attention right now.</p>
            )}
          </section>

          {/* C. Quick actions as steps you can start */}
          <section aria-labelledby="quick" className="flex flex-col gap-3">
            <h2 id="quick" className="v3-over">Start something</h2>
            <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3" role="list">
              {actions.map((a) => (
                <li key={a.label}>
                  <Link href={a.href} className="v3-node h-full" data-hue={a.hue}>
                    <span className="v3-ico sm"><Icon name={a.icon} size={16} /></span>
                    <span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">{a.kind}</span><span className="v3-node-t">{a.label}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Biz Connect Exchange — requirements and partnerships */}
          <section aria-labelledby="exchange" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="exchange" className="v3-over">Biz Connect exchange</h2>
              <span className="flex gap-4"><Link href="/requirements" className="v3-link">Requirements</Link><Link href="/partnerships" className="v3-link">Partnerships</Link></span>
            </div>
            <ul className="v3-grid grid-cols-2 sm:grid-cols-5" role="list">
              {exchange.map(([label, n, href, hue]) => (
                <li key={label} className="max-sm:last:col-span-2">
                  <Link href={href} className="v3-stat justify-between" data-hue={hue}>
                    <span className="t-caption text-[#667085]">{label}</span>
                    <span className="v3-num text-[24px] leading-8"><KpiNumber value={n} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* E. Upcoming */}
          <section aria-labelledby="schedule" className="v3-panel overflow-hidden">
            <div className="v3-head"><h2 id="schedule" className="v3-h2 flex-1 !text-[17px]">Upcoming</h2><Link href="/meetings?tab=calendar" className="v3-link">Calendar<Icon name="arrow-right" size={14} /></Link></div>
            {schedule.length ? (
              <ul className="divide-y divide-[#EEF1F5]" role="list">
                {schedule.map((s) => (
                  <li key={s.key}>
                    <Link href={s.href} className="v3-row !items-start" data-hue={s.kind === "Event" ? "teal" : "violet"}>
                      <span className="flex w-11 shrink-0 flex-col items-center rounded-[10px] border border-[var(--h-bd)] bg-[var(--h-bg)] py-1 leading-none text-[var(--h-ink)]">
                        <span className="text-[10px] font-medium uppercase tracking-wide">{s.at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                        <span className="text-[17px] font-semibold leading-6">{s.at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-label-m truncate text-[#081A30]">{s.title}</span>
                        <span className="t-caption truncate text-[#667085]">{when(s.at)} · {s.sub}</span>
                      </span>
                      <span className="v3-tag">{s.kind}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-4 t-body-s text-[#667085]">No meetings or chapter events scheduled. <Link href="/meetings" className="v3-link">Request a 1:1</Link></p>}
          </section>

          {/* Digital Passport — the one brand-dark surface on the screen */}
          <section aria-labelledby="passport" className="mc-finish flex flex-col gap-4 rounded-[16px] p-5 text-text-on-inverse">
            <div className="flex items-center gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] border border-signature-gold/60 text-signature-gold"><Icon name="qr-code" size={20} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span id="passport" className="text-[17px] font-medium leading-6">Digital Business Passport</span>
                <span className="t-caption text-text-on-inverse-muted">{pState ?? "Not set up yet"} · link, QR and PDF</span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/passport" className="v3-btn v3-btn-gold !min-h-10">{passport ? "Open Passport" : "Set up Passport"}<Icon name="arrow-right" size={16} /></Link>
              {passport?.status === "live" && pActive && <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share link" />}
            </div>
          </section>

          {/* D. Recent activity */}
          <section aria-labelledby="activity" className="v3-panel overflow-hidden">
            <div className="v3-head"><h2 id="activity" className="v3-h2 flex-1 !text-[17px]">Recent activity</h2>{unread ? <span className="v3-tag" data-hue="gold"><i />{unread} new</span> : null}<Link href="/notifications" className="v3-link">All</Link></div>
            {activity.length ? (
              <ol className="flex flex-col px-5 py-3" role="list">
                {activity.map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < activity.length - 1 && <span className="absolute bottom-0 left-[3.5px] top-3 w-px bg-[#E3E8EF]" aria-hidden />}
                    <span className={cx("relative mt-1.5 size-2 shrink-0 rounded-full", a.unread ? "bg-signature-gold" : "bg-[#D0D7E2]")} aria-hidden />
                    <span className="flex min-w-0 flex-col"><span className={cx("t-body-s text-[#081A30]", a.unread && "font-medium")}>{a.text}</span><span className="t-caption text-[#667085]">{ago(a.at)}</span></span>
                  </li>
                ))}
              </ol>
            ) : <p className="px-5 py-4 t-body-s text-[#667085]">Nothing yet. Updates about your registration and membership appear here.</p>}
          </section>
        </div>
      </div>
    </main>
  );
}
