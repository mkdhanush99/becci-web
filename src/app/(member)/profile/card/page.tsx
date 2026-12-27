// BECCI membership card (reached from My Profile & Membership). Server-side: the signed-in member's own record
// only. An active membership shows its membership number; any other status is shown as it is, never as a
// membership. No contact details, DOB, community or documents reach the card.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrationId } from "@/lib/bdp";
import { STATUS } from "@/lib/org";
import { membershipLabel } from "@/lib/member-view";
import { passportQrSvg, passportUrl } from "@/lib/passport";
import { day } from "@/lib/format";
import { avatarUrl } from "@/lib/avatar";
import { Icon } from "@/design/ui";
import { MembershipCard, type CardData } from "./MembershipCard";
import { formatMemberNo } from "@/lib/member-no";
import { kycStatus } from "@/lib/kyc";
import { daysLeft } from "@/lib/membership";
import { isLifetime } from "@/lib/plans";
import { cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

type Row = { icon: IconName; title: string; value: string; state: "done" | "todo" | "wait" | "none"; href: string; cta: string };
const TONE = { done: "bg-status-success-bg text-status-success", todo: "bg-status-warning-bg text-status-warning", wait: "bg-status-info-bg text-status-info", none: "bg-bg-muted text-text-secondary" } as const;
const WORD = { done: "Done", todo: "To do", wait: "In progress", none: "Not yet" } as const;

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Membership card · BECCI Digital Passport" };

export default async function MembershipCardPage() {
  const me = await requireMember();
  const [m, passport, cert, bizs] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, select: { name: true, status: true, memberNo: true, tempNo: true, submittedAt: true, createdAt: true, data: true, validUntil: true, category: { select: { name: true, term: true } } } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { slug: true, status: true } }),
    db.membershipCertificate.findUnique({ where: { current: me.id }, select: { status: true } }).catch(() => null),
    db.business.findMany({ where: { memberId: me.id }, select: { data: true } }).catch(() => []),
  ]);
  if (!m) return null;
  const reg = (() => { try { return JSON.parse(m.data || "{}").reg ?? {}; } catch { return {}; } })();
  const active = m.status === "ACTIVE";
  const status = membershipLabel(m.status);
  const at = m.submittedAt ?? m.createdAt;
  // Only a live Passport of an active member goes on the card; the QR encodes only its public link.
  const pUrl = active && passport?.status === "live" ? passportUrl(passport.slug) : null;
  const d: CardData = {
    active,
    name: m.name,
    photo: avatarUrl(me.id, m.data),
    memberNo: active ? formatMemberNo(m.memberNo) : null,
    registrationId: registrationId(m.tempNo, reg.state ?? "", at) || "Not issued yet",
    category: active ? m.category?.name ?? null : null,
    statusLabel: active ? "Active" : status.label,
    statusMsg: active && !m.memberNo
      ? "Your membership is active. BECCI has not issued your membership number yet; your registration ID is shown until it does."
      : STATUS[m.status]?.msg ?? "Your registration is not complete yet.",
    registeredSince: at.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
    asOf: day(new Date()),
    validUntil: active && m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null,
    passport: pUrl ? { url: pUrl, qrSvg: await passportQrSvg(pUrl) } : null,
  };
  // Membership record, straight from the backend: nothing shows as done unless the record says so.
  const k = kycStatus(m.data, bizs.map((b) => b.data));
  const left = active ? daysLeft(m.validUntil) : null;
  const plan: Row = active
    ? { icon: "award", title: "Plan", value: m.validUntil ? `${d.category ?? "Membership"} · ${left !== null && left >= 0 ? `${left} day${left === 1 ? "" : "s"} left` : "expired"}` : isLifetime(m.category) ? `${d.category ?? "Membership"} · lifetime` : `${d.category ?? "Membership"} · no end date recorded`, state: left !== null && left <= 30 ? "todo" : "done", href: "/upgrade", cta: left !== null && left <= 30 ? "Renew" : "Plans" }
    : m.status === "APPROVED" ? { icon: "award", title: "Plan", value: "Approved · choose a plan and pay", state: "todo", href: "/upgrade", cta: "Choose" }
    : { icon: "award", title: "Plan", value: status.label, state: "wait", href: "/apply", cta: "Open" };
  const rows: Row[] = [
    plan,
    { icon: "shield", title: "Identity (KYC)", value: k.kyc ? "Verified with DigiLocker" : "Not verified yet", state: k.kyc ? "done" : "todo", href: "/verification", cta: k.kyc ? "View" : "Verify" },
    { icon: "building", title: "Business (KYB)", value: k.kyb ? `Verified${k.kybVia === "udyam" ? " with Udyam" : ""}` : "Not verified yet", state: k.kyb ? "done" : "todo", href: "/verification", cta: k.kyb ? "View" : "Verify" },
    { icon: "file-text", title: "Certificate", value: cert?.status === "ISSUED" ? "Issued" : active ? "Waiting for payment confirmation" : "Issued to active members", state: cert?.status === "ISSUED" ? "done" : active ? "wait" : "none", href: "/certificate", cta: cert?.status === "ISSUED" ? "Open" : "Details" },
    { icon: "qr-code", title: "Passport QR", value: d.passport ? "On the back of your card" : passport ? "Shown once your Passport is live" : "Set up your Passport first", state: d.passport ? "done" : "none", href: "/passport", cta: d.passport ? "Share" : "Set up" },
  ];
  return (
    <main className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 pt-4 sm:px-6 lg:px-8 lg:pt-6">
      <Link href="/profile" className="t-label-s flex min-h-11 w-fit items-center gap-1 text-text-tertiary hover:text-text-accent lg:hidden"><Icon name="chevron-left" size={16} />My Profile &amp; Membership</Link>
      <MembershipCard d={d} />
      <section aria-labelledby="mrec" className="mx-auto flex w-full max-w-[1320px] flex-col gap-3" data-membership-record>
        <div className="flex flex-col gap-0.5"><h2 id="mrec" className="t-h3 text-text-primary">Your membership record</h2><p className="t-body-s text-text-secondary">As recorded by BECCI on {d.asOf}.</p></div>
        <ul role="list" className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {rows.map((r, i) => (
            <li key={r.title}>
              <Link href={r.href} className="app-enter app-press app-lift flex min-h-[76px] items-center gap-3 rounded-[18px] border border-border-subtle bg-bg-surface px-4 py-3" style={{ ["--i" as string]: i }} data-mrow={r.title} data-mstate={r.state}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-ds-lg bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={r.icon} size={22} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2"><span className="t-body-m-strong text-text-primary">{r.title}</span><span className={cx("t-label-s rounded-full px-2 py-0.5", TONE[r.state])}>{WORD[r.state]}</span></span>
                  <span className="t-body-s text-text-secondary">{r.value}</span>
                </span>
                <span className="t-label-m inline-flex shrink-0 items-center gap-1 text-text-accent">{r.cta}<Icon name="chevron-right" size={16} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
