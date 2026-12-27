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
const WORD = { done: "Done", todo: "To do", wait: "In progress", none: "Not yet" } as const;

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Membership card · BECCI Digital Passport" };

export default async function MembershipCardPage() {
  const me = await requireMember();
  const [m, passport, cert, bizs] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, select: { name: true, status: true, memberNo: true, tempNo: true, submittedAt: true, createdAt: true, data: true, validUntil: true, validFrom: true, category: { select: { name: true, term: true } } } }),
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
  const lifetime = active && !m.validUntil && isLifetime(m.category);
  const renewSoon = left !== null && left <= 30;
  const termDays = m.validUntil && m.validFrom ? Math.max(1, (m.validUntil.getTime() - m.validFrom.getTime()) / 864e5) : 365;
  const termPct = left === null ? 0 : Math.max(0, Math.min(100, Math.round((left / termDays) * 100)));
  const rows: Row[] = [
    { icon: "shield", title: "Identity (KYC)", value: k.kyc ? "Verified with DigiLocker" : "Not verified yet", state: k.kyc ? "done" : "todo", href: "/verification", cta: k.kyc ? "View" : "Verify" },
    { icon: "building", title: "Business (KYB)", value: k.kyb ? `Verified${k.kybVia === "udyam" ? " with Udyam" : ""}` : "Not verified yet", state: k.kyb ? "done" : "todo", href: "/verification", cta: k.kyb ? "View" : "Verify" },
    { icon: "file-text", title: "Certificate", value: cert?.status === "ISSUED" ? "Issued" : active ? "Waiting for payment confirmation" : "Issued to active members", state: cert?.status === "ISSUED" ? "done" : active ? "wait" : "none", href: "/certificate", cta: cert?.status === "ISSUED" ? "Open" : "Details" },
    { icon: "qr-code", title: "Passport QR", value: d.passport ? "On the back of your card" : passport ? "Shown once your Passport is live" : "Set up your Passport first", state: d.passport ? "done" : "none", href: "/passport", cta: d.passport ? "Share" : "Set up" },
  ];
  return (
    <main className="flex w-full min-w-0 flex-col gap-4 px-4 pb-14 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <MembershipCard d={d}>
        {/* Standing: status, plan and how much of the term is left, straight from the record. */}
        <section aria-labelledby="mstand" className="flex flex-col gap-4 rounded-[16px] border border-border-subtle bg-bg-surface p-5" data-membership-standing>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="mstand" className="t-label-m text-text-secondary">Status</h2>
              <p className="flex items-center gap-2 text-[22px] font-semibold leading-7 text-text-primary"><span aria-hidden className={cx("size-2.5 rounded-full", active ? "bg-status-success" : "bg-status-warning")} />{active ? "Active" : status.label}</p>
            </div>
            {active && !lifetime && <Link href="/upgrade" className="t-label-m inline-flex min-h-11 items-center rounded-full border border-border-default px-4 text-text-primary">{renewSoon ? "Renew" : "Plans"}</Link>}
          </div>
          {active ? (
            lifetime ? <p className="t-body-m text-text-secondary">{d.category ?? "Membership"} · Lifetime membership, no renewal needed.</p>
            : m.validUntil ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3"><span className="t-body-m text-text-primary">{d.category ?? "Membership"}</span><span className={cx("t-label-m tabular-nums", renewSoon ? "text-status-warning" : "text-text-secondary")}>{left !== null && left >= 0 ? `${left} day${left === 1 ? "" : "s"} left` : "Expired"}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-bg-muted" role="progressbar" aria-label="Membership term remaining" aria-valuemin={0} aria-valuemax={100} aria-valuenow={termPct}><div className={cx("h-full rounded-full", renewSoon ? "bg-status-warning" : "bg-action-primary")} style={{ width: `${termPct}%` }} /></div>
                <p className="t-body-s text-text-secondary">Valid until {d.validUntil}</p>
              </div>
            ) : <p className="t-body-s text-text-secondary">No end date is recorded yet. The Secretariat records renewals.</p>
          ) : <p className="t-body-m text-text-secondary">{d.statusMsg}</p>}
          <dl className="grid grid-cols-2 gap-3 border-t border-border-subtle pt-4">
            <div className="flex min-w-0 flex-col"><dt className="t-caption text-text-secondary">Membership no.</dt><dd className="t-label-m tabular-nums text-text-primary">{d.memberNo ?? "Issued on approval"}</dd></div>
            <div className="flex min-w-0 flex-col"><dt className="t-caption text-text-secondary">Registration ID</dt><dd className="t-label-m break-all tabular-nums text-text-primary">{d.registrationId}</dd></div>
          </dl>
        </section>

        <section aria-labelledby="mrec" className="flex flex-col gap-3" data-membership-record>
          <div className="flex flex-col gap-0.5"><h2 id="mrec" className="text-[20px] font-semibold leading-[26px] text-text-primary">Your membership record</h2><p className="t-body-s text-text-secondary">As recorded by BECCI on {d.asOf}.</p></div>
          <ul role="list" className="flex flex-col overflow-hidden rounded-[16px] border border-border-subtle bg-bg-surface">
            {rows.map((r, i) => (
              <li key={r.title} className={cx(i > 0 && "border-t border-border-subtle")}>
                <Link href={r.href} className="app-press flex min-h-[72px] items-center gap-3 px-4 py-3" data-mrow={r.title} data-mstate={r.state}>
                  <span className={cx("flex size-6 shrink-0 items-center justify-center rounded-full", r.state === "done" ? "bg-status-success text-white" : r.state === "todo" ? "border-2 border-status-warning" : "border-2 border-border-default")} aria-hidden>{r.state === "done" && <Icon name="check" size={14} />}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-body-m-strong text-text-primary">{r.title}<span className="sr-only">: {WORD[r.state]}</span></span>
                    <span className={cx("t-body-s", r.state === "todo" ? "text-status-warning" : "text-text-secondary")}>{r.value}</span>
                  </span>
                  <span className="t-label-m inline-flex shrink-0 items-center gap-0.5 text-text-accent">{r.cta}<Icon name="chevron-right" size={16} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </MembershipCard>
    </main>
  );
}
