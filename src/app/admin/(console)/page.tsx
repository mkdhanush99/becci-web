// Figma U1 · Admin dashboard — Desktop 1440 (23:27). Counts are live from the database; no illustrative numbers.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAnyAdmin } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { adminMembers } from "@/lib/admin-data";
import { moderationCount } from "@/lib/moderation";
import { ROLES } from "@/lib/bdp";
import { AdminHeader } from "@/design/admin-shell";
import { Alert, Icon, cx } from "@/design/ui";

export const metadata = { title: "Operations" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ state?: string; denied?: string }> }) {
  const a = await requireAnyAdmin();
  const { state = "", denied } = await searchParams;
  const [rows, totalStarted, biz, modQ, dupes, recovery, docQ] = await Promise.all([
    adminMembers(),
    db.member.count({ where: { role: "member" } }),
    db.business.findMany({ where: { archivedAt: null }, select: { primary: true } }),
    moderationCount(),
    db.adminNote.count({ where: { kind: "duplicate", open: true } }),
    db.recoveryRequest.count({ where: { status: "OPEN" } }),
    db.document.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] }, memberId: { not: null } } }),
  ]);
  const states = [...new Set(rows.map((r) => r.state).filter(Boolean))].sort();
  const scoped = state ? rows.filter((r) => r.state === state) : rows;
  const byRole = ROLES.map((r) => ({ label: r.title.split(" / ")[0], n: scoped.filter((x) => x.primaryRole === r.title.split(" / ")[0]).length }));
  const unset = scoped.filter((x) => !ROLES.some((r) => r.title.split(" / ")[0] === x.primaryRole)).length;
  const dist = [...byRole, { label: "Not chosen yet", n: unset }];
  const max = Math.max(1, ...dist.map((d) => d.n));
  const primary = biz.filter((b) => b.primary).length;
  const stats: [string, string, string][] = [
    ["Registrations", `${totalStarted} / ${rows.length}`, "Total / mobile confirmed"],
    ["Profiles ≥ 80% complete", String(rows.filter((r) => r.completion >= 80).length), `of ${rows.length} registered members`],
    ["Business profiles", String(biz.length), `${primary} primary + ${biz.length - primary} additional`],
    ["Moderation queue", String(modQ), "Awaiting review"],
    ["Suspended accounts", String(rows.filter((r) => r.account === "Suspended").length), "Active suspensions"],
  ];
  const attention: { title: string; sub: string; href: string; n: number; show: boolean }[] = [
    { title: "Moderation", sub: "Reported content and new public items", href: "/admin/moderation", n: modQ, show: canSee(a.adminRole, "moderation") },
    { title: "Duplicate flags", sub: "Possible duplicate registrations", href: "/admin/members?flag=duplicate", n: dupes, show: canSee(a.adminRole, "members.view") },
    { title: "Recovery requests", sub: "Members who lost access to mobile", href: "/admin/requests", n: recovery, show: canSee(a.adminRole, "operations") },
    { title: "Verification queue", sub: "Uploaded documents awaiting review", href: "/admin/applications?status=UNDER_VERIFICATION", n: docQ, show: canSee(a.adminRole, "operations") },
  ];
  return (
    <>
      {denied && <Alert tone="warning" title="Your role does not include that area." className="mb-6">Ask a Super admin if you need access. The attempt was not recorded as an action.</Alert>}
      <AdminHeader title="Operations" lead="Counts are live from the system. No illustrative numbers." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(([l, v, s]) => (
          <div key={l} className="flex flex-col gap-3 rounded-ds-md border border-border-default bg-bg-surface p-5">
            <p className="t-label-m text-text-primary">{l}</p>
            <p className="t-h1 text-text-primary" data-testid={`stat-${l}`}>{v}</p>
            <p className="t-caption text-text-secondary">{s}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_420px]">
        <section className="rounded-ds-md border border-border-default bg-bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-h3 text-text-primary">Distribution by profession and state</h2>
            <form className="flex items-center gap-2">
              <label htmlFor="state" className="t-caption text-text-secondary">State</label>
              <select id="state" name="state" defaultValue={state} className="t-body-s h-9 rounded-ds-md border border-border-strong bg-bg-surface px-2">
                <option value="">All states</option>{states.map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className="t-label-s h-9 rounded-ds-md border border-border-strong px-3">Apply</button>
            </form>
          </div>
          <ul className="mt-4 flex flex-col gap-2">
            {dist.map((d) => (
              <li key={d.label} className="grid grid-cols-[140px_1fr_40px] items-center gap-4">
                <span className="t-body-m text-text-primary">{d.label}</span>
                <span className="h-2 rounded-full bg-bg-muted"><span className="block h-2 rounded-full bg-action-primary" style={{ width: `${(d.n / max) * 100}%` }} /></span>
                <span className="t-body-s text-right text-text-secondary">{d.n}</span>
              </li>
            ))}
          </ul>
          <p className="t-caption mt-4 text-text-secondary">Primary role chosen by each registered member{state ? ` in ${state}` : ""}. Bars render from live counts.</p>
        </section>
        <section className="h-fit overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          <h2 className="t-h3 border-b border-border-subtle px-5 py-4 text-text-primary">Needs attention</h2>
          <ul>
            {attention.filter((x) => x.show).map((x) => (
              <li key={x.title} className="border-b border-border-subtle last:border-0">
                <Link href={x.href} className="flex items-center gap-3 px-5 py-3 hover:bg-bg-subtle">
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m text-text-primary">{x.title}</span><span className="t-caption text-text-secondary">{x.sub}</span></span>
                  <span className={cx("t-label-s rounded-full px-2 py-0.5", x.n ? "bg-status-warning-bg text-status-warning" : "bg-bg-muted text-text-secondary")}>{x.n}</span>
                  <Icon name="chevron-right" size={18} className="text-text-secondary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
