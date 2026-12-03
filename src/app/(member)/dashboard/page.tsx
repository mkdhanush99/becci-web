// Figma 12 · T1 Member dashboard — returning (22:2 / 22:728) and new registrant first-run (22:819).
// Real data only: no invented enquiries, metrics or Passport state.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ago, greeting, memberView, recentActivity } from "@/lib/member-view";
import { primaryBusiness } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion } from "@/lib/business";
import { parsePartnerReq } from "@/lib/exchange";
import { ButtonLink, Card, Icon, Progress, StatusPill, cx } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";
import { ReadinessRing } from "@/design/ReadinessRing";
import { TiltCard } from "@/design/TiltCard";
import { KpiNumber } from "@/design/KpiNumber";
import type { IconName } from "@/design/icon-data";

export const metadata: Metadata = { title: "Home" };

type Step = { icon: IconName; title: string; sub: string; href?: string; cta: string };

export default async function Dashboard() {
  const m = await requireMember();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null);
  const [activity, myReqCount, respondingReqCount, myPartnerCount, partnerReqPosts] = await Promise.all([
    recentActivity(m.id),
    db.listing.count({ where: { memberId: m.id, kind: { in: ["BUY", "RFQ"] } } }),
    db.listing.count({ where: { memberId: { not: m.id }, kind: { in: ["BUY", "RFQ"] }, replies: { some: { fromId: m.id } } } }),
    db.listing.count({ where: { memberId: m.id, kind: "PARTNERSHIP" } }),
    db.post.findMany({ where: { kind: "PARTNER_REQ" }, select: { body: true }, take: 200 }),
  ]);
  const partnerReqs = partnerReqPosts.map((p) => parsePartnerReq(p.body)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const partnerReceivedCount = partnerReqs.filter((r) => r.toId === m.id).length;
  const partnerSentCount = partnerReqs.filter((r) => r.fromId === m.id).length;
  const passport = await db.passport.findUnique({ where: { memberId: m.id }, select: { slug: true, status: true, audience: true } });
  const unread = activity.filter((a) => a.unread).length;

  const steps: Step[] = [];
  if (!v.roles.length) steps.push({ icon: "briefcase", title: "Tell us what you do", sub: "Choose your roles · 1 min", href: "/onboarding/profession", cta: "Start" });
  if (v.resume) steps.push({ icon: "user", title: `Complete your ${v.resume.title.toLowerCase()} profile`, sub: `Next: ${v.resume.nextStep} · ${v.resume.done} of ${v.resume.total} steps done`, href: v.resume.nextHref!, cta: v.resume.done ? "Continue" : "Start" });
  if (v.hasBusinessRole && !v.business) steps.push({ icon: "building", title: "Add your business", sub: "Name, category and description · 5 min", href: "/businesses/new", cta: "Start" });
  else if (v.business && !v.business.core) steps.push({ icon: "building", title: `Complete ${v.business.name}`, sub: `${v.business.pct}% complete · category, set-up and description`, href: `/businesses/${v.business.id}/identity`, cta: "Continue" });
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(m.status)) steps.unshift({ icon: "alert-circle", title: "BECCI needs more information", sub: m.statusNote || "Update your application and resubmit.", href: "/app", cta: "Review" });
  if (!passport) steps.push({ icon: "lock", title: "Review privacy and share your Passport", sub: "You decide what is public · link, QR and PDF", href: "/passport", cta: "Open" });
  const pActive = !!m.tempNo && !["REJECTED", "CANCELLED", "EXPIRED", "OTP_PENDING", "DRAFT", "HOLD"].includes(m.status);
  const pState = !passport ? null : !pActive ? "Not active" : passport.status === "hidden" ? "Hidden" : passport.audience === "members" ? "BECCI members only" : "Live";
  const pLive = pState === "Live" || pState === "BECCI members only";
  const toLive = steps.length;

  return (
    <main className="flex flex-col gap-6 lg:gap-6 lg:px-12 lg:py-8">
      {/* Status hero — navy, serif headline; registration · membership · verification kept separate */}
      <section className="hero-finish flex flex-row items-start gap-4 px-4 pb-6 pt-8 sm:items-center sm:gap-6 lg:rounded-ds-lg lg:px-10 lg:py-9">
        <div className="ds-stagger flex flex-1 flex-col gap-2.5 [&>*:nth-child(2)]:[--i:1] [&>*:nth-child(3)]:[--i:2] [&>*:nth-child(4)]:[--i:3] [&>*:nth-child(5)]:[--i:4]">
          <p className="t-overline text-text-on-inverse-muted">{v.newRegistrant ? "Welcome" : greeting()}</p>
          <h1 className="t-display-m lg:t-display-l text-text-on-inverse">{v.newRegistrant ? "Let’s build your Passport" : `${v.firstName}, welcome back`}</h1>
          <dl className="mt-2 hidden gap-6 lg:flex">
            <div><dt className="t-overline text-text-on-inverse-muted">Registration</dt><dd className="t-label-m text-text-on-inverse">Completed · {v.registrationId}</dd></div>
            <div><dt className="t-overline text-text-on-inverse-muted">Membership</dt><dd className="t-label-m text-text-on-inverse">{v.membership.label}</dd></div>
            <div><dt className="t-overline text-text-on-inverse-muted">Verification</dt><dd className="t-label-m text-text-on-inverse">Not available yet</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2 lg:hidden">
            <StatusPill tone="success">Registered</StatusPill>
            <StatusPill tone={v.membership.tone}>{v.membership.label === "Pending BECCI approval" ? "Membership pending" : v.membership.label}</StatusPill>
            <StatusPill tone="neutral">Verification: later</StatusPill>
          </div>
          <p className="t-caption text-text-on-inverse-muted lg:hidden">{v.registrationId}</p>
          {!pLive && toLive > 0 && <p className="t-body-s mt-1 text-text-on-inverse-muted">{toLive} {toLive === 1 ? "step" : "steps"} to a live Passport.</p>}
        </div>
        <Link href={pLive ? "/passport" : "/profile/completion"} className="shrink-0 rounded-full sm:self-center" aria-label={pLive ? "Open your live Passport" : `Profile ${v.completion}% complete. See what is missing`}>
          <ReadinessRing value={pLive ? 100 : v.completion} label={pLive ? "Passport shared" : "Profile complete"} live={pLive} size={152} className="max-sm:!size-[84px]" />
        </Link>
      </section>

      <div className="grid gap-4 px-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5 lg:px-0">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          {v.resume && (
            <Card className="flex flex-col gap-3 border-action-primary p-4 lg:hidden">
              <p className="t-h4">Resume where you left off</p>
              <p className="t-body-s text-text-secondary">{v.resume.title} profile · step {v.resume.done + 1} of {v.resume.total} ({v.resume.nextStep?.toLowerCase()})</p>
              <ButtonLink href={v.resume.nextHref!} icon="arrow-right" className="w-full">Continue</ButtonLink>
            </Card>
          )}
          <Card as="section" aria-labelledby="next-steps">
            <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-4 lg:px-5">
              <h2 id="next-steps" className="t-h3 flex-1">{v.newRegistrant ? "Your first steps" : "Next best steps"}</h2>
              <Link href="/profile/completion" className="t-caption text-text-secondary hover:text-text-accent hover:underline">Profile {v.completion}%{v.roles.length ? ` · based on your ${v.roles.length} ${v.roles.length === 1 ? "role" : "roles"}` : ""}</Link>
            </div>
            {v.newRegistrant && <div className="px-4 pt-4 lg:px-5"><Progress label="Profile" value={v.completion} /></div>}
            <ul className="journey ds-stagger py-1 [--rail-x:36px] lg:[--rail-x:40px]">
              {v.roles.length > 0 && v.newRegistrant && (
                <li className="flex items-center gap-4 px-4 py-3 lg:px-5">
                  <span className="relative z-[1] flex size-10 items-center justify-center rounded-full bg-status-success text-text-on-inverse"><Icon name="check" size={18} /></span>
                  <span className="flex flex-1 flex-col"><span className="t-body-m-strong">Choose your roles</span><span className="t-body-s text-text-secondary">Done</span></span>
                </li>
              )}
              {!steps.length && !v.newRegistrant && (
                <li className="flex items-center gap-4 px-4 py-4 lg:px-5">
                  <span className="relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full bg-signature-gold text-bg-inverse"><Icon name="check" size={18} /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong">You’re all set</span><span className="t-body-s text-text-secondary">{pLive ? "Your Passport is live. Share it at your next meeting." : "Every step is done. Open your Passport to share it."}</span></span>
                  <ButtonLink href="/passport" variant="secondary">{pLive ? "Share" : "Open"}</ButtonLink>
                </li>
              )}
              {steps.map((s, i) => (
                <li key={s.title} style={{ ["--i" as string]: i }} className="group flex items-center gap-4 px-4 py-3 lg:px-5">
                  <span className="relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full border border-border-default bg-bg-surface text-text-accent ds-motion group-hover:border-action-primary group-hover:bg-action-primary group-hover:text-text-on-inverse"><Icon name={s.icon} size={18} /><span className="t-label-s absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-signature-gold text-[11px] text-bg-inverse">{i + 1}</span></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong">{s.title}</span><span className="t-body-s text-text-secondary">{s.sub}</span></span>
                  {s.href
                    ? <span className="hidden sm:block"><ButtonLink href={s.href} variant="secondary">{s.cta}</ButtonLink></span>
                    : <StatusPill tone="neutral">Soon</StatusPill>}
                  {s.href && <Link href={s.href} aria-label={s.title} className="sm:hidden"><Icon name="chevron-right" size={20} className="text-text-tertiary" /></Link>}
                </li>
              ))}
            </ul>
          </Card>

          {v.roles.length > 0 && (
            <Card as="section" aria-labelledby="roles" className="px-4 py-4 lg:px-5">
              <div className="mb-2 flex items-center"><h2 id="roles" className="t-h3 flex-1">Your roles and businesses</h2><Link href="/onboarding/profession" className="t-label-m text-text-accent hover:underline">Manage</Link></div>
              <ul className="flex flex-col">
                {v.roleProgress.map((r) => (
                  <li key={r.role} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:gap-6">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body-m-strong">{r.title}{r.primary ? " (primary)" : ""}</span>
                      <span className="t-body-s text-text-secondary">{r.role === "business" ? (r.nextHref ? <Link href={r.nextHref} className="text-text-accent hover:underline">{v.business ? `Continue: ${v.business.name}` : "Add your business"}</Link> : <Link href="/businesses" className="text-text-accent hover:underline">{v.business?.name ?? "My businesses"}</Link>) : r.nextHref ? <Link href={r.nextHref} className="text-text-accent hover:underline">Continue: {r.nextStep}</Link> : "Profile complete"}</span>
                    </span>
                    {(r.role !== "business" || v.business) && <Progress label="Complete" value={r.pct} className="sm:w-[150px]" />}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card as="section" aria-labelledby="exchange" className="px-4 py-4 lg:px-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="exchange" className="t-h3">Biz Connect Exchange</h2>
              <div className="flex gap-3">
                <Link href="/requirements" className="t-label-m text-text-accent hover:underline">Requirements</Link>
                <Link href="/partnerships" className="t-label-m text-text-accent hover:underline">Partnerships</Link>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 [&>a]:flex [&>a]:flex-col [&>a]:justify-between [&>a]:gap-2">
              <Link href="/requirements?tab=mine" className="lift rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                <p className="t-caption text-text-secondary">My Requirements</p>
                <p className="font-serif4 text-[28px] font-semibold leading-9 text-text-primary"><KpiNumber value={myReqCount} /></p>
              </Link>
              <Link href="/requirements?tab=responding" className="lift rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                <p className="t-caption text-text-secondary">Requirements I&apos;m Responding To</p>
                <p className="font-serif4 text-[28px] font-semibold leading-9 text-text-primary"><KpiNumber value={respondingReqCount} /></p>
              </Link>
              <Link href="/partnerships?tab=mine" className="lift rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                <p className="t-caption text-text-secondary">My Collaboration Opportunities</p>
                <p className="font-serif4 text-[28px] font-semibold leading-9 text-text-primary"><KpiNumber value={myPartnerCount} /></p>
              </Link>
              <Link href="/partnerships?tab=received" className="lift rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                <p className="t-caption text-text-secondary">Partnership Requests Received</p>
                <p className="font-serif4 text-[28px] font-semibold leading-9 text-text-primary"><KpiNumber value={partnerReceivedCount} /></p>
              </Link>
              <Link href="/partnerships?tab=sent" className="lift rounded-ds-md border border-border-default bg-bg-surface p-3 hover:bg-bg-subtle">
                <p className="t-caption text-text-secondary">Partnership Requests Sent</p>
                <p className="font-serif4 text-[28px] font-semibold leading-9 text-text-primary"><KpiNumber value={partnerSentCount} /></p>
              </Link>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4 lg:gap-5">
          <section aria-labelledby="passport" className="flex flex-col gap-3">
            <TiltCard className="rounded-ds-lg">
              <Link href="/passport" className={cx("mc-finish relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-ds-lg p-5 text-text-on-inverse", pLive && "live-sheen")}>
                <span className="flex items-start justify-between">
                  <span className="flex flex-col"><span className="t-overline text-signature-gold">BECCI</span><span id="passport" className="font-serif4 text-[22px] font-semibold leading-7">Digital Passport</span></span>
                  <span className="flex size-12 items-center justify-center rounded-full border border-signature-gold/60 text-signature-gold"><Icon name="qr-code" size={22} /></span>
                </span>
                <span className="flex items-end justify-between gap-3">
                  <span className="flex min-w-0 flex-col"><span className="t-body-m-strong truncate">{m.name}</span><span className="t-caption text-text-on-inverse-muted">{pState ?? "Not set up yet"}</span></span>
                  <span className={cx("t-label-s rounded-full px-2.5 py-1", pLive ? "bg-signature-gold text-bg-inverse" : "border border-white/25 text-text-on-inverse-muted")}>{pLive ? "Live" : "Open"}</span>
                </span>
              </Link>
            </TiltCard>
            <p className="t-caption text-text-secondary">Your Passport shows only what you choose. Link, QR code and PDF.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/passport" className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">{passport ? "Open Passport" : "Set up Passport"}</Link>
              {passport?.status === "live" && pActive && (
                <ShareButton title={`${m.name} — BECCI Digital Passport`} text="View my BECCI Digital Passport" url={`/p/${passport.slug}`} label="Share Passport link" />
              )}
            </div>
          </section>
          <Card as="section" aria-labelledby="activity" className="flex flex-col gap-4 p-5">
            <div className="flex items-center"><h2 id="activity" className="t-h3 flex-1">Recent activity</h2>{unread > 0 ? <StatusPill tone="info">{unread} new</StatusPill> : <Link href="/notifications" className="t-label-m text-text-accent hover:underline">All</Link>}</div>
            {activity.length ? (
              <ul className="flex flex-col gap-4">
                {activity.map((a, i) => (
                  <li key={i} className="flex flex-col"><span className={cx("t-body-s", a.unread ? "font-medium text-text-primary" : "text-text-primary")}>{a.text}</span><span className="t-caption text-text-tertiary">{ago(a.at)}</span></li>
                ))}
              </ul>
            ) : <p className="t-body-s text-text-secondary">Nothing yet. Updates about your registration and membership appear here.</p>}
          </Card>
        </div>
      </div>
    </main>
  );
}
