// Figma U1 · Admin dashboard — Desktop 1440 (23:27). Counts are live from the database; no illustrative numbers.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAnyAdmin } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { adminMembers } from "@/lib/admin-data";
import { describeScope, memberWhere } from "@/lib/jurisdiction";
import { scopedMemberIds } from "@/lib/jurisdiction-server";
import { moderationCount } from "@/lib/moderation";
import { ROLES } from "@/lib/bdp";
import { DUE_DAYS, today } from "@/lib/membership";
import { AdminHeader } from "@/design/admin-shell";
import { Alert, Icon, KpiRow, btnClass, cx } from "@/design/ui";

export const metadata = { title: "Operations" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ state?: string; denied?: string }> }) {
  const a = await requireAnyAdmin();
  const { state = "", denied } = await searchParams;
  const t0 = today(), dueBy = new Date(t0.getTime() + DUE_DAYS * 864e5);
  // State and district administrators: every count below is limited to their jurisdiction.
  const national = a.scope.national, mw = memberWhere(a.scope), ids = await scopedMemberIds(a.scope);
  const own = ids ? { memberId: { in: ids } } : {};
  const [rows, totalStarted, biz, modQ, dupes, recovery, docQ, renewalsDue, expired] = await Promise.all([
    adminMembers(a.scope),
    db.member.count({ where: { role: "member", ...mw } }),
    db.business.findMany({ where: { archivedAt: null, ...own }, select: { primary: true } }),
    national ? moderationCount() : Promise.resolve(0),
    db.adminNote.count({ where: { kind: "duplicate", open: true, ...own } }),
    national ? db.recoveryRequest.count({ where: { status: "OPEN" } }) : Promise.resolve(0),
    db.document.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] }, memberId: ids ? { in: ids } : { not: null } } }),
    db.member.count({ where: { role: "member", status: "ACTIVE", validUntil: { gte: t0, lte: dueBy }, ...mw } }),
    db.member.count({ where: { role: "member", status: "EXPIRED", ...mw } }),
  ]);
  const states = [...new Set(rows.map((r) => r.state).filter(Boolean))].sort();
  const scoped = state ? rows.filter((r) => r.state === state) : rows;
  const byRole = ROLES.map((r) => ({ label: r.title.split(" / ")[0], n: scoped.filter((x) => x.primaryRole === r.title.split(" / ")[0]).length }));
  const unset = scoped.filter((x) => !ROLES.some((r) => r.title.split(" / ")[0] === x.primaryRole)).length;
  const dist = [...byRole, { label: "Not chosen yet", n: unset }];
  const max = Math.max(1, ...dist.map((d) => d.n));
  const primary = biz.filter((b) => b.primary).length;
  const shownDist = dist.filter((d) => d.n > 0).sort((x, y) => y.n - x.n);
  const emptyRoles = dist.filter((d) => d.n === 0 && d.label !== "Not chosen yet").map((d) => d.label);
  const canMembers = canSee(a.adminRole, "members.view");
  const attention: { title: string; sub: string; href: string; n: number; show: boolean }[] = [
    { title: "Moderation", sub: "Reported content and new public items", href: "/admin/moderation", n: modQ, show: canSee(a.adminRole, "moderation") },
    { title: "Duplicate flags", sub: "Possible duplicate registrations", href: "/admin/members?flag=duplicate", n: dupes, show: canSee(a.adminRole, "members.view") },
    { title: "Recovery requests", sub: "Members who lost access to mobile", href: "/admin/requests", n: recovery, show: national && canSee(a.adminRole, "operations") },
    { title: "Renewals due", sub: `Active memberships ending in the next ${DUE_DAYS} days`, href: "/admin/members?status=due", n: renewalsDue, show: canSee(a.adminRole, "members.view") },
    { title: "Expired memberships", sub: "Term ended; renew from the member's Membership tab", href: "/admin/members?status=expired", n: expired, show: canSee(a.adminRole, "members.view") },
    { title: "Verification queue", sub: "Uploaded documents awaiting review", href: "/admin/applications?status=UNDER_VERIFICATION", n: docQ, show: canSee(a.adminRole, "operations") },
  ];
  return (
    <>
      {denied && <Alert tone="warning" title="Your role does not include that area." className="mb-6">Ask a Super admin if you need access. The attempt was not recorded as an action.</Alert>}
      <AdminHeader title="Operations" lead={national ? "Counts are live from the system. No illustrative numbers." : `Your jurisdiction: ${describeScope(a.scope)}. Every count is limited to it.`} />
      <KpiRow items={[
        { label: "Mobile-confirmed registrations", value: rows.length, note: `${totalStarted} started in total`, href: canMembers ? "/admin/members" : undefined },
        { label: "Profiles 80% complete or more", value: rows.filter((r) => r.completion >= 80).length, note: `of ${rows.length} registered` },
        { label: "Business profiles", value: biz.length, note: `${primary} primary, ${biz.length - primary} additional` },
        ...(national ? [{ label: "Moderation queue", value: modQ, href: canSee(a.adminRole, "moderation") ? "/admin/moderation" : undefined }] : []),
        { label: "Suspended accounts", value: rows.filter((r) => r.account === "Suspended").length, href: canMembers ? "/admin/members?status=suspended" : undefined },
      ]} />
      <div className="mt-8 grid gap-8 lg:grid-cols-[420px_1fr]">
        <section className="h-fit overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          <h2 className="t-h3 border-b border-border-subtle px-5 py-4 text-text-primary">Needs attention</h2>
          <ul>
            {attention.filter((x) => x.show).map((x) => (
              <li key={x.title} className="border-b border-border-subtle last:border-0">
                <Link href={x.href} className="flex items-center gap-3 px-5 py-3 hover:bg-bg-subtle">
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m text-text-primary">{x.title}</span><span className="t-caption text-text-secondary">{x.sub}</span></span>
                  <span className={cx("t-label-s rounded-full px-2 py-0.5 tabular-nums", x.n ? "bg-status-warning-bg text-status-warning" : "bg-bg-muted text-text-secondary")}>{x.n}</span>
                  <Icon name="chevron-right" size={18} className="text-text-secondary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-h3 text-text-primary">Members by primary role</h2>
            <form className="flex items-center gap-2">
              <label htmlFor="state" className="t-caption text-text-secondary">State</label>
              <select id="state" name="state" defaultValue={state} className="t-body-s h-10 rounded-ds-md border border-border-strong bg-bg-surface px-2">
                <option value="">All states</option>{states.map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className={btnClass("secondary", "!min-h-10 !px-4")}>Apply</button>
            </form>
          </div>
          {shownDist.length ? (
            <ul className="mt-4 flex flex-col divide-y divide-border-subtle border-y border-border-subtle">
              {shownDist.map((d) => (
                <li key={d.label} className="grid grid-cols-[160px_1fr_48px] items-center gap-4 py-2.5">
                  <span className="t-body-m text-text-primary">{d.label}</span>
                  <span aria-hidden className="h-1.5 rounded-full bg-bg-muted"><span className="block h-1.5 rounded-full bg-action-primary" style={{ width: `${(d.n / max) * 100}%` }} /></span>
                  <span className="t-body-s text-right tabular-nums text-text-secondary">{d.n}</span>
                </li>
              ))}
            </ul>
          ) : <p className="t-body-s mt-4 text-text-secondary">No registered members{state ? ` in ${state}` : ""} yet.</p>}
          <p className="t-caption mt-3 text-text-secondary">{scoped.length} member{scoped.length === 1 ? "" : "s"}{state ? ` in ${state}` : ""}.{emptyRoles.length ? ` No members yet: ${emptyRoles.join(", ")}.` : ""}</p>
        </section>
      </div>
    </>
  );
}
