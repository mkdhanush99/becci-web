import type { Metadata } from "next";
import { Alert, ButtonLink, Card, PageHeader, Progress, StatusPill } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberView } from "@/lib/member-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Profile & Membership" };

export default async function ProfilePage() {
  const sessionMember = await requireMember();
  const [m, businesses, docs, logs] = await Promise.all([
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
    db.auditLog.findMany({
      where: {
        OR: [{ actorId: sessionMember.id }, { target: { contains: sessionMember.id } }],
        action: { startsWith: "status:" },
      },
      orderBy: { at: "desc" },
      take: 10,
    }),
  ]);

  if (!m) return null;

  const primaryBiz = businesses.find((b) => b.primary) ?? businesses[0] ?? null;
  const view = memberView(
    m,
    primaryBiz ? { id: primaryBiz.id, name: primaryBiz.name, pct: 50, core: true } : null,
  );
  const tierFeatures = m.category?.features
    ? m.category.features.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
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

        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="t-h4 text-text-primary">Membership Tier & Dues</h2>
            <StatusPill tone={m.category ? "info" : "neutral"}>
              {m.category ? m.category.name : "No category selected"}
            </StatusPill>
          </div>
          {m.category ? (
            <>
              <p className="t-body-s text-text-secondary">
                Annual membership fee: <strong className="text-text-primary">₹{m.category.fee.toLocaleString("en-IN")}</strong>
              </p>
              {tierFeatures.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tierFeatures.map((f) => (
                    <StatusPill key={f} tone="neutral">{f}</StatusPill>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="t-body-s text-text-secondary">
              Your membership tier will be assigned once your application is approved and a category is selected.
            </p>
          )}
          <Alert tone="info" title="Payment & Dues History">
            Online payment gateway integration is pending. Secretariat-recorded membership status updates and fee schedules appear below.
          </Alert>
          {logs.length === 0 ? (
            <p className="t-caption text-text-tertiary">No recorded status or fee events yet.</p>
          ) : (
            <ul className="divide-y divide-border-default text-sm">
              {logs.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="text-text-primary">{l.action.replace("status:", "Status → ")}</span>
                  <span className="t-caption text-text-secondary">{new Date(l.at).toLocaleDateString("en-IN")}</span>
                </li>
              ))}
            </ul>
          )}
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
