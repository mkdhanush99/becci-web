// My Profile & Membership: one route, three tabs (?tab=membership|profile|account), each with its own URL.
// Membership = identity, status, registration, validity, payments, card. Profile = personal details, photo,
// profession, businesses, digital presence, completion. Account & privacy = the same rows as /settings.
// Every action sits next to the section it changes. Only the signed-in member's own records are read.
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Avatar, GroupList, Icon, Progress, StatusPill, cx } from "@/design/ui";
import { Facts, PageHead, Section, textLink, type Tab } from "@/design/page-head";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberView } from "@/lib/member-view";
import { PURPOSES, membershipState } from "@/lib/membership";
import { primaryBusiness } from "@/lib/business-server";
import { bizCompletion } from "@/lib/business";
import { passportUrl } from "@/lib/passport";
import { ProfilePhoto } from "@/design/PhotoCropper";
import { ShareButton } from "@/design/ShareButton";
import { avatarUrl } from "@/lib/avatar";
import { SETTINGS_DONE, accountGroups } from "../settings/groups";
import { kycStatus } from "@/lib/kyc";
import { VerifiedTick } from "@/design/VerifiedTick";
import { KycKybCard } from "@/app/kyc/KycKybCard";
import { formatMemberNo } from "@/lib/member-no";
import { getOff } from "@/lib/visibility-server";

/** Term dates are stored as the UTC midnight of the IST day; "local" is a real timestamp shown in IST. */
const termDay = (d: Date, kind: "term" | "local" = "term") => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: kind === "term" ? "UTC" : "Asia/Kolkata" });
const docName = (k: string) => ({ aadhaar: "Aadhaar", community_certificate: "Community certificate", pan: "PAN card" } as Record<string, string>)[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, " ");
const VIS: Record<string, string> = { public: "Public", members: "Members only", request: "On request", masked: "Masked", approval: "On approval", private: "Only you" };

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Profile & Membership" };

type TabKey = "membership" | "profile" | "account";
const TABS: Tab[] = [
  { key: "membership", label: "Membership", href: "/profile", icon: "id-card" },
  { key: "profile", label: "Profile", href: "/profile?tab=profile", icon: "user" },
  { key: "account", label: "Account & privacy", href: "/profile?tab=account", icon: "lock" },
];
const DESC: Record<TabKey, string> = {
  membership: "Your BECCI membership status, registration, validity and the payments recorded by the Secretariat.",
  profile: "The details members and visitors see, your businesses and how complete your profile is.",
  account: "Sign-in details, devices, privacy, communication preferences and your data.",
};

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string; done?: string; dl?: string; kyc?: string }> }) {
  const me = await requireMember();
  const q = await searchParams;
  const tab: TabKey = q.tab === "profile" || q.tab === "account" ? q.tab : "membership";

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-profile-tab={tab}>
      <PageHead crumbs={[{ label: "Account" }, { label: "My Profile & Membership" }]} title="My Profile & Membership" description={DESC[tab]} tabs={TABS} active={tab} />
      {tab === "membership" && <MembershipTab id={me.id} dl={q.dl} kycDone={q.kyc === "1"} />}
      {tab === "profile" && <ProfileTab me={me} />}
      {tab === "account" && <AccountTab me={me} done={SETTINGS_DONE[q.done ?? ""]} />}
    </main>
  );
}

async function MembershipTab({ id, dl, kycDone }: { id: string; dl?: string; kycDone?: boolean }) {
  const [m, docs, payments, waiver, bizs] = await Promise.all([
    db.member.findUnique({ where: { id }, include: { community: true, category: true } }),
    // Registration documents only; business logos, gallery and catalogue photos belong to the business pages.
    db.document.findMany({ where: { memberId: id, kind: { notIn: ["profile_photo", "business_logo", "business_document", "gallery_photo", "catalogue_photo"] } }, select: { id: true, kind: true, label: true, status: true }, orderBy: { createdAt: "desc" } }),
    db.payment.findMany({ where: { memberId: id }, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], take: 20 }),
    db.feeWaiver.findUnique({ where: { memberId: id } }),
    db.business.findMany({ where: { memberId: id, archivedAt: null }, select: { data: true } }),
  ]);
  if (!m) return null;
  const kyc = kycStatus(m.data, bizs.map((b) => b.data));
  const view = memberView(m, null, await getOff());
  const ms = membershipState(m);
  const memberNo = formatMemberNo(m.memberNo);
  const features = m.category?.features ? m.category.features.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const registeredOn = m.submittedAt ?? m.createdAt;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-8">
        {/* Member identity */}
        <div className="flex items-center gap-4" data-member-identity>
          <Avatar name={m.name} src={avatarUrl(m.id, m.data)} size="m" className="!size-14 !text-[18px]" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex items-center gap-1.5 text-[19px] font-semibold leading-6 text-text-primary">{m.name}{kyc.kyc && <VerifiedTick size={20} />}</p>
            <p className="t-body-s flex flex-wrap items-center gap-x-2 gap-y-1 text-text-secondary">
              <StatusPill tone={view.membership.tone}>{view.membership.label}</StatusPill>
              <span className="font-mono text-[13px]">{memberNo ?? view.registrationId}</span>
            </p>
          </div>
        </div>

        <KycKybCard name={m.name} back="/profile" status={kyc} dl={dl} justVerified={kycDone} />

        <Section id="ms-h" title="Membership" description="Category, validity and benefits"
          action={ms.active && ms.memberNo ? <Link href="/certificate" className={textLink}><Icon name="award" size={16} />Membership certificate</Link> : undefined}>
          {ms.due && <Alert tone="warning" title={`Renewal due in ${ms.daysLeft} day${ms.daysLeft === 1 ? "" : "s"}`}><Link href="/upgrade" className="font-medium text-text-accent hover:underline">Renew online</Link> in a minute — or go lifetime and never renew again.</Alert>}
          {ms.lapsed && <Alert tone="warning" title="Your membership has expired"><Link href="/upgrade" className="font-medium text-text-accent hover:underline">Renew online</Link> to restore your benefits and Passport.</Alert>}
          {m.status === "APPROVED" && <Alert tone="info" title="Your application is approved"><Link href="/upgrade" className="font-medium text-text-accent hover:underline">Choose your plan and pay</Link> to activate your membership.</Alert>}
          {ms.active && !ms.lifetime && !ms.due && m.category?.term !== "lifetime" && <p className="t-body-s text-text-secondary" data-upsell="profile">Tired of renewals? <Link href="/upgrade" className="font-medium text-text-accent hover:underline">Go lifetime</Link> with one payment.</p>}
          <Facts rows={[
            { k: "Status", v: <StatusPill tone={view.membership.tone}>{view.membership.label}</StatusPill> },
            { k: "Category", v: m.category ? `${m.category.name}${m.category.fee ? ` · ₹${m.category.fee.toLocaleString("en-IN")}${m.category.term === "lifetime" ? " once · lifetime" : " a year"}` : " · no fee"}` : ms.active ? <>Not assigned yet — the Secretariat will add it. <Link href="/support" className="text-text-accent hover:underline">Ask Support</Link></> : "Assigned after approval" },
            ...(ms.memberSince ? [{ k: "Member since", v: termDay(ms.memberSince, "local") }] : []),
            { k: "Valid until", testId: "valid-until", v: ms.lifetime ? "Lifetime — no renewal needed" : ms.validUntil ? `${termDay(ms.validUntil)}${ms.active && ms.daysLeft !== null ? ` · ${ms.daysLeft} day${ms.daysLeft === 1 ? "" : "s"} left` : ""}` : ms.active ? "Not recorded yet" : "—" },
            ...(features.length ? [{ k: "Benefits", v: <span className="flex flex-wrap gap-1.5">{features.map((f) => <StatusPill key={f} tone="neutral">{f}</StatusPill>)}</span> }] : []),
          ]} />
        </Section>

        <Section id="reg-h" title="Registration details" description="Recorded when you registered with BECCI"
          action={<Link href="/verification" className={textLink}>Verification status<Icon name="arrow-right" size={14} /></Link>}>
          <Facts rows={[
            { k: "Registration ID", v: <span className="font-mono">{view.registrationId || "Not issued yet"}</span> },
            { k: "Member No.", v: memberNo ? <span className="font-mono">{memberNo}</span> : <span className="text-text-secondary">{ms.active ? "Not issued yet — the Secretariat will add it" : "Issued by BECCI after approval"}</span> },
            { k: "Registered on", v: termDay(registeredOn, "local") },
            { k: "Community", v: m.community ? `${m.community.name} (${m.community.state})` : "Not specified" },
          ]} />
          <div className="flex flex-col gap-2">
            <h3 className="t-label-m text-text-primary">Documents submitted ({docs.length})</h3>
            {docs.length === 0 ? <p className="t-body-s text-text-secondary">No documents uploaded yet.</p> : (
              <ul className="divide-y divide-border-subtle rounded-[14px] border border-border-default" role="list">
                {docs.slice(0, 6).map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="t-body-s flex min-w-0 items-center gap-2.5 text-text-primary"><Icon name="file-text" size={16} className="shrink-0 text-text-tertiary" /><span className="truncate">{d.label || docName(d.kind)}</span></span>
                    <StatusPill tone={d.status === "VERIFIED" ? "success" : d.status === "REJECTED" ? "error" : "warning"}>{d.status === "VERIFIED" ? "Verified" : d.status === "REJECTED" ? "Rejected" : "In review"}</StatusPill>
                  </li>
                ))}
              </ul>
            )}
            {docs.length > 6 && <Link href="/verification" className={textLink}>All {docs.length} documents<Icon name="arrow-right" size={14} /></Link>}
          </div>
        </Section>

        <Section id="pay-h" title="Payment history" description="Payments received by the BECCI Secretariat, each with a receipt">
          {payments.length === 0 ? (
            <p className="t-body-s rounded-[14px] border border-dashed border-border-default px-4 py-5 text-text-secondary">No payments recorded yet. When the Secretariat records a payment it appears here with a downloadable receipt.</p>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-border-default">
              <table className="w-full text-left">
                <thead className="bg-bg-subtle max-sm:hidden"><tr className="t-caption text-text-secondary"><th className="px-4 py-2.5 font-medium">Date</th><th className="px-4 py-2.5 font-medium">Purpose</th><th className="px-4 py-2.5 text-right font-medium">Amount</th><th className="px-4 py-2.5 text-right font-medium">Receipt</th></tr></thead>
                <tbody className="divide-y divide-border-subtle">
                  {payments.map((p) => (
                    <tr key={p.id} className={cx("t-body-s max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:px-4 max-sm:py-3", p.voidedAt ? "text-text-tertiary" : "text-text-primary")}>
                      <td className="whitespace-nowrap sm:px-4 sm:py-3">{termDay(p.paidOn)}</td>
                      <td className="sm:px-4 sm:py-3 max-sm:order-first max-sm:w-full max-sm:font-medium"><span className={p.voidedAt ? "line-through" : ""}>{PURPOSES[p.purpose as keyof typeof PURPOSES] ?? p.purpose}</span>{p.voidedAt && <span className="ml-2"><StatusPill tone="error">Void</StatusPill></span>}</td>
                      <td className={cx("whitespace-nowrap font-medium tabular-nums sm:px-4 sm:py-3 sm:text-right", p.voidedAt && "line-through")}>₹{p.amount.toLocaleString("en-IN")}</td>
                      <td className="sm:px-4 sm:py-3 sm:text-right max-sm:ml-auto"><a href={`/api/membership/receipt/${p.id}`} className="t-label-m text-text-accent hover:underline">{p.receiptNo}</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {waiver && (
            <p className="t-body-s mt-3 rounded-[14px] border border-border-default px-4 py-3 text-text-primary" data-member-waiver>
              <StatusPill tone="info">Waived</StatusPill> <span className="ml-2">Joining fee ₹{waiver.originalFee.toLocaleString("en-IN")} · waived ₹{waiver.waived.toLocaleString("en-IN")} · payable ₹{waiver.payable.toLocaleString("en-IN")}</span>
              <span className="t-caption block text-text-secondary">{waiver.source === "policy" ? "Under BECCI's initial fee waiver." : "Waived by the BECCI Secretariat."} A waiver is not a payment, so it has no receipt.</span>
            </p>
          )}
        </Section>
      </div>

      {/* Membership card: a still preview of the real card; the full card (flip, print, share) opens on its own page. */}
      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24 lg:self-start" aria-labelledby="card-h">
        <div className="flex items-center justify-between gap-3">
          <h2 id="card-h" className="text-[17px] font-semibold leading-6 text-text-primary">Membership card</h2>
          <Link href="/profile/card" className={textLink}>Open membership card<Icon name="arrow-right" size={14} /></Link>
        </div>
        <div className={cx("relative flex aspect-[85.6/54] flex-col justify-between overflow-hidden rounded-[16px] p-5 text-text-on-inverse", ms.active ? "bg-[linear-gradient(135deg,#10365C,#081A30)]" : "bg-[linear-gradient(135deg,#3A4A5E,#1F2B3A)]")} aria-hidden data-card-preview>
          <div className="flex items-start justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/becci-logo-white.svg" alt="" width={98} height={24} className="h-[18px] w-auto" />
            <span className={cx("text-[10px] font-semibold uppercase tracking-[0.22em]", ms.active ? "text-signature-gold" : "text-text-on-inverse-muted")}>{ms.active ? "Member" : "Applicant"}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className={cx("h-[2px] w-10", ms.active ? "bg-signature-gold" : "bg-white/40")} />
            <p className="text-[19px] font-semibold leading-tight">{m.name}</p>
            <p className="font-mono text-[12px] text-text-on-inverse-muted">{ms.active && memberNo ? memberNo : view.registrationId || "Registration in progress"}</p>
          </div>
        </div>
        <p className="t-caption text-text-secondary">{ms.active ? "Flip it, print it at ID-card size or share your Passport from the card page." : "Your card shows your membership number once BECCI approves your membership."}</p>
      </aside>
    </div>
  );
}

async function ProfileTab({ me }: { me: Awaited<ReturnType<typeof requireMember>> }) {
  const [m, businesses, pb, passport, cv] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, include: { community: true } }),
    db.business.findMany({ where: { memberId: me.id, archivedAt: null }, select: { id: true, name: true, primary: true, visibility: true }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] }),
    primaryBusiness(me.id),
    db.passport.findUnique({ where: { memberId: me.id }, select: { slug: true, status: true } }),
    db.communityVerification.findFirst({ where: { memberId: me.id }, orderBy: { createdAt: "desc" }, select: { status: true, note: true } }),
  ]);
  if (!m) return null;
  const reg = (() => { try { return JSON.parse(m.data || "{}").reg ?? {}; } catch { return {}; } })() as Record<string, string>;
  const address = [reg.address1, reg.address2, reg.city, reg.district, reg.state, reg.pincode].filter(Boolean).join(", ");
  const kyb = kycStatus(m.data, (await db.business.findMany({ where: { memberId: me.id }, select: { data: true } })).map((b) => b.data));
  const CV: Record<string, [string, "neutral" | "info" | "warning" | "success" | "error"]> = { pending: ["Submitted", "info"], under_review: ["Under review", "info"], info_required: ["More information needed", "warning"], verified: ["Verified", "success"], rejected: ["Not verified", "error"], withdrawn: ["Withdrawn", "neutral"] };
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null, await getOff());
  const todo = v.sections.filter((s) => !s.done && !s.notCounted && s.href).slice(0, 4);
  const presence = v.sections.find((s) => s.key === "presence");
  const live = passport?.status === "live";

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-8">
        <Section id="pi-h" title="Personal information" description="Your name and contact details, and who can see them"
          action={<Link href="/settings/privacy" className={textLink}><Icon name="eye" size={16} />Who can see this</Link>}>
          <div className="flex flex-col gap-5">
            <div><ProfilePhoto name={m.name} initialUrl={avatarUrl(m.id, m.data)} /></div>
            <div className="min-w-0">
              <Facts rows={[
                { k: "Full name", v: <span className="font-medium">{m.name}</span> },
                { k: "Mobile", v: <>{m.mobile} <span className="t-caption text-text-tertiary">· {VIS[m.mobileVis] ?? m.mobileVis}</span></>, action: <Link href="/settings/mobile" className={textLink}>Change</Link> },
                { k: "Email", v: m.email ? <>{m.email} <span className="t-caption text-text-tertiary">· {VIS[m.emailVis] ?? m.emailVis}</span></> : <span className="text-text-secondary">Not added</span>, action: <Link href="/settings/email" className={textLink}>{m.email ? "Change" : "Add"}</Link> },
              ]} />
            </div>
          </div>
        </Section>

        <Section id="addr-h" title="Address" description="Private: seen only by you and BECCI officers, never on your Passport"
          action={<Link href="/app" className={textLink}><Icon name="pencil" size={16} />Update</Link>}>
          <Facts rows={[
            { k: "Address", v: address || <span className="text-text-secondary">Not added</span> },
            { k: "State and district", v: [m.district, m.state].filter(Boolean).join(", ") || <span className="text-text-secondary">Not added</span> },
          ]} />
        </Section>

        <Section id="cv-h" title="Community verification" description="Private: never shown publicly, on your Passport or in the member directory"
          action={<Link href="/verification" className={textLink}><Icon name="shield" size={16} />{cv ? "View" : "Verify"}</Link>}>
          <Facts rows={[
            { k: "Community declared", v: m.community ? `${m.community.name} (${m.community.state})` : <span className="text-text-secondary">Not specified</span> },
            { k: "Verification", v: cv ? <span className="flex flex-col gap-1"><StatusPill tone={CV[cv.status]?.[1] ?? "neutral"} className="w-fit">{CV[cv.status]?.[0] ?? cv.status}</StatusPill>{cv.note && <span className="t-caption text-text-secondary">{cv.note}</span>}</span> : <span className="text-text-secondary">No certificate submitted</span> },
          ]} />
        </Section>

        <Section id="msme-h" title="MSME and business verification" description="Udyam or business registration checked by BECCI"
          action={<Link href="/verification" className={textLink}><Icon name="check-circle" size={16} />{kyb.kyb ? "View" : "Verify"}</Link>}>
          <Facts rows={[
            { k: "Identity", v: kyb.kyc ? <StatusPill tone="success">Verified</StatusPill> : <span className="text-text-secondary">Not verified</span> },
            { k: "Business", v: kyb.kyb ? <span className="flex flex-col gap-1"><StatusPill tone="success" className="w-fit">Verified{kyb.kybVia === "udyam" ? " · Udyam" : ""}</StatusPill>{kyb.kybNumber && <span className="t-caption text-text-secondary">{kyb.kybNumber}</span>}</span> : <span className="text-text-secondary">Not verified</span> },
          ]} />
        </Section>

        <Section id="prof-h" title="Profession" description="Your roles in BECCI and how far each profile is filled in"
          action={<Link href="/onboarding/profession" className={textLink}><Icon name="pencil" size={16} />Edit profile</Link>}>
          {v.roleProgress.length === 0 ? (
            <p className="t-body-s rounded-[14px] border border-dashed border-border-default px-4 py-5 text-text-secondary">You haven’t chosen your roles yet. <Link href="/onboarding/profession" className="font-medium text-text-accent hover:underline">Choose your roles</Link> so members can find you for the right work.</p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-[14px] border border-border-default" role="list">
              {v.roleProgress.map((r) => (
                <li key={r.role} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-label-m flex items-center gap-2 text-text-primary">{r.title}{r.primary && <StatusPill tone="info">Primary</StatusPill>}</span>
                    <span className="t-caption text-text-secondary">{r.nextStep ? `Next: ${r.nextStep}` : "Complete"}</span>
                  </span>
                  <span className="t-label-s w-12 text-right tabular-nums text-text-secondary">{r.pct}%</span>
                  {r.nextHref && <Link href={r.nextHref} className={textLink}>{r.pct === 0 && !r.primary ? "Add later" : "Continue"}</Link>}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="biz-h" title={`Business details${businesses.length ? ` (${businesses.length})` : ""}`} description="Businesses listed under your name"
          action={<Link href={businesses.length ? "/businesses" : "/businesses/new"} className={textLink}><Icon name={businesses.length ? "building" : "plus"} size={16} />{businesses.length ? "Manage business" : "Add a business"}</Link>}>
          {businesses.length === 0 ? <p className="t-body-s rounded-[14px] border border-dashed border-border-default px-4 py-5 text-text-secondary">No businesses added yet. Add one so members can send you enquiries and referrals.</p> : (
            <ul className="divide-y divide-border-subtle rounded-[14px] border border-border-default" role="list">
              {businesses.map((b) => (
                <li key={b.id}>
                  <Link href={`/businesses/${b.id}`} className="ds-motion flex items-center gap-3 px-4 py-3 hover:bg-bg-subtle">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-ds-md bg-bg-subtle text-text-secondary"><Icon name="building" size={17} /></span>
                    <span className="t-label-m min-w-0 flex-1 truncate text-text-primary">{b.name}</span>
                    {b.primary && <StatusPill tone="info">Primary</StatusPill>}
                    <StatusPill tone="neutral">{VIS[b.visibility] ?? b.visibility}</StatusPill>
                    <Icon name="chevron-right" size={16} className="text-text-tertiary" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="dp-h" title="Digital presence" description="Your website and social links, and your BECCI Digital Business Passport"
          action={<Link href="/presence" className={textLink}><Icon name="globe" size={16} />Manage links</Link>}>
          <Facts rows={[
            { k: "Website and social links", v: presence?.done ? "Added and visible" : <span className="text-text-secondary">None visible yet</span>, action: presence?.done ? undefined : <Link href="/presence" className={textLink}>Add links</Link> },
            { k: "Digital Business Passport", v: passport ? <StatusPill tone={live ? "success" : "neutral"}>{live ? "Live" : "Hidden"}</StatusPill> : <span className="text-text-secondary">Not set up yet</span>,
              action: live && passport ? <ShareButton title={`${m.name} · BECCI Digital Passport`} url={passportUrl(passport.slug)} label="Share Passport" variant="ghost" /> : <Link href="/passport" className={textLink}>{passport ? "Open Passport" : "Set up Passport"}</Link> },
          ]} />
        </Section>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 max-lg:order-first lg:sticky lg:top-24 lg:self-start" aria-labelledby="pc-h">
        <div className="flex items-center justify-between gap-3">
          <h2 id="pc-h" className="text-[17px] font-semibold leading-6 text-text-primary">Profile completion</h2>
          <Link href="/profile/completion" className={textLink}>Full breakdown<Icon name="arrow-right" size={14} /></Link>
        </div>
        <div className="flex flex-col gap-4 rounded-[16px] border border-border-default p-5">
          <p className="flex items-baseline gap-2"><span className="text-[34px] font-semibold leading-none tracking-[-0.02em] text-text-primary tabular-nums">{v.completion}%</span><span className="t-body-s text-text-secondary">of the sections that apply to you</span></p>
          <Progress label="Profile completion" value={v.completion} />
          {todo.length > 0 ? (
            <div className="flex flex-col gap-1 border-t border-border-subtle pt-3">
              <p className="t-caption text-text-secondary">Still to add</p>
              <ul className="-mx-2 flex flex-col" role="list">
                {todo.map((s) => (
                  <li key={s.key}><Link href={s.href!} className="t-body-s ds-motion flex min-h-10 items-center gap-2 rounded-ds-md px-2 text-text-primary hover:bg-bg-subtle"><Icon name="plus" size={15} className="text-text-tertiary" /><span className="flex-1">{s.title}</span><Icon name="chevron-right" size={15} className="text-text-tertiary" /></Link></li>
                ))}
              </ul>
            </div>
          ) : <p className="t-body-s flex items-center gap-2 border-t border-border-subtle pt-3 text-text-secondary"><Icon name="check-circle" size={16} className="text-status-success" />Every section that applies to you is filled in.</p>}
        </div>
      </aside>
    </div>
  );
}

async function AccountTab({ me, done }: { me: Awaited<ReturnType<typeof requireMember>>; done?: string }) {
  return (
    <div className="flex max-w-[760px] flex-col gap-4">
      {done && <Alert tone="success" title="Saved">{done}</Alert>}
      <GroupList groups={await accountGroups(me)} />
    </div>
  );
}
