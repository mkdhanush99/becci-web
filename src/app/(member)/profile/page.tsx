import type { Metadata } from "next";
import { Alert, ButtonLink, Card, Icon, PageHeader, Progress, StatusPill } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberView } from "@/lib/member-view";
import { PURPOSES, membershipState } from "@/lib/membership";
import Link from "next/link";
import { ProfilePhoto } from "@/design/PhotoCropper";
import { avatarUrl } from "@/lib/avatar";

/** Term dates are stored as the UTC midnight of the IST day; "local" is a real timestamp shown in IST. */
const termDay = (d: Date, kind: "term" | "local" = "term") => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: kind === "term" ? "UTC" : "Asia/Kolkata" });

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Profile & Membership" };

export default async function ProfilePage() {
  const sessionMember = await requireMember();
  const [m, businesses, docs, payments] = await Promise.all([
    db.member.findUnique({
      where: { id: sessionMember.id },
      include: { community: true, category: true },
    }),
    db.business.findMany({
      where: { memberId: sessionMember.id, archivedAt: null },
      select: { id: true, name: true, primary: true, visibility: true },
      orderBy: [{ primary: "desc" }, { createdAt: "asc" }],
    }),
    db.document.findMany({
      where: { memberId: sessionMember.id },
      select: { id: true, kind: true, label: true, status: true },
      orderBy: { createdAt: "desc" },
    }),
    db.payment.findMany({ where: { memberId: sessionMember.id }, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], take: 20 }),
  ]);

  if (!m) return null;

  const primaryBiz = businesses.find((b) => b.primary) ?? businesses[0] ?? null;
  const view = memberView(
    m,
    primaryBiz ? { id: primaryBiz.id, name: primaryBiz.name, pct: 50, core: true } : null,
  );
  const ms = membershipState(m);
  const tierFeatures = m.category?.features
    ? m.category.features.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        title="My Profile & Membership"
        lead="Your BECCI identity, profile completion, membership tier, and secretariat-recorded dues."
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/profile/card" iconLeft="id-card">Membership card</ButtonLink>
            <ButtonLink href="/profile/completion" variant="secondary">Profile completion</ButtonLink>
            <ButtonLink href="/settings" variant="secondary">Account & privacy</ButtonLink>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="t-h4 text-text-primary">Member Identity</h2>
            <StatusPill tone={view.membership.tone}>{view.membership.label}</StatusPill>
          </div>
          <ProfilePhoto name={m.name} initialUrl={avatarUrl(m.id, m.data)} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-text-secondary">Full name</dt>
            <dd className="font-medium text-text-primary">{m.name}</dd>
            <dt className="text-text-secondary">Registration ID</dt>
            <dd className="font-mono text-text-primary">{view.registrationId}</dd>
            {m.memberNo && (
              <>
                <dt className="text-text-secondary">Member No.</dt>
                <dd className="font-mono text-text-primary">BECCI-{String(m.memberNo).padStart(6, "0")}</dd>
              </>
            )}
            <dt className="text-text-secondary">Mobile</dt>
            <dd className="text-text-primary">{m.mobile} <span className="t-caption text-text-tertiary">({m.mobileVis})</span></dd>
            <dt className="text-text-secondary">Email</dt>
            <dd className="text-text-primary">{m.email} <span className="t-caption text-text-tertiary">({m.emailVis})</span></dd>
            <dt className="text-text-secondary">Community</dt>
            <dd className="text-text-primary">{m.community ? `${m.community.name} (${m.community.state})` : "Not specified"}</dd>
          </dl>
          <div className="mt-2">
            <Progress label="Profile completion" value={view.completion} />
          </div>
        </Card>

        <Card className="flex flex-col gap-4 p-5" aria-labelledby="ms-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ms-h" className="t-h4 text-text-primary">Membership</h2>
            <StatusPill tone={view.membership.tone}>{view.membership.label}</StatusPill>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-text-secondary">Category</dt>
            <dd className="text-text-primary">{m.category ? `${m.category.name}${m.category.fee ? ` · ₹${m.category.fee.toLocaleString("en-IN")} a year` : " · no fee"}` : "Assigned after approval"}</dd>
            {ms.memberSince && <><dt className="text-text-secondary">Member since</dt><dd className="text-text-primary">{termDay(ms.memberSince, "local")}</dd></>}
            <dt className="text-text-secondary">Valid until</dt>
            <dd className="text-text-primary" data-testid="valid-until">{ms.validUntil ? `${termDay(ms.validUntil)}${ms.active && ms.daysLeft !== null ? ` · ${ms.daysLeft} day${ms.daysLeft === 1 ? "" : "s"} left` : ""}` : ms.active ? "Not recorded yet" : "—"}</dd>
          </dl>
          {ms.due && <Alert tone="warning" title={`Renewal due in ${ms.daysLeft} day${ms.daysLeft === 1 ? "" : "s"}`}>Renewals are recorded by the BECCI Secretariat. <Link href="/support" className="font-medium text-text-accent hover:underline">Contact the Secretariat</Link> to renew; online payment is not available yet.</Alert>}
          {ms.lapsed && <Alert tone="warning" title="Your membership has expired">Contact the Secretariat through <Link href="/support" className="font-medium text-text-accent hover:underline">Support</Link> to renew.</Alert>}
          {tierFeatures.length > 0 && <div className="flex flex-wrap gap-1.5">{tierFeatures.map((f) => <StatusPill key={f} tone="neutral">{f}</StatusPill>)}</div>}
          {ms.active && ms.memberNo && <a href="/api/membership/certificate" className="t-label-m flex min-h-11 w-fit items-center gap-2 text-text-accent hover:underline"><Icon name="download" size={18} />Membership certificate (PDF)</a>}
          <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
            <h3 className="t-label-m text-text-primary">Payments</h3>
            {payments.length === 0 ? <p className="t-caption text-text-tertiary">No payments recorded. Payments received by the Secretariat appear here with a receipt.</p> : (
              <ul className="divide-y divide-border-subtle text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className={p.voidedAt ? "text-text-tertiary line-through" : "text-text-primary"}>₹{p.amount.toLocaleString("en-IN")} · {PURPOSES[p.purpose as keyof typeof PURPOSES] ?? p.purpose} · {termDay(p.paidOn)}</span>
                    <span className="flex items-center gap-3">{p.voidedAt && <StatusPill tone="error">Void</StatusPill>}<a href={`/api/membership/receipt/${p.id}`} className="t-label-m text-text-accent hover:underline">{p.receiptNo}</a></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="t-h4 text-text-primary">Businesses ({businesses.length})</h2>
            <ButtonLink href="/businesses" variant="ghost">Manage</ButtonLink>
          </div>
          {businesses.length === 0 ? (
            <p className="t-body-s text-text-secondary">No businesses added yet.</p>
          ) : (
            <ul className="divide-y divide-border-default text-sm">
              {businesses.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium text-text-primary">{b.name}</span>
                  <div className="flex gap-1.5">
                    {b.primary && <StatusPill tone="info">Primary</StatusPill>}
                    <StatusPill tone="neutral">{b.visibility}</StatusPill>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="t-h4 text-text-primary">Verification Documents ({docs.length})</h2>
            <ButtonLink href="/verification" variant="ghost">View status</ButtonLink>
          </div>
          {docs.length === 0 ? (
            <p className="t-body-s text-text-secondary">No documents uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-border-default text-sm">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="text-text-primary">{d.label || d.kind}</span>
                  <StatusPill tone={d.status === "VERIFIED" ? "success" : d.status === "REJECTED" ? "error" : "warning"}>
                    {d.status}
                  </StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
