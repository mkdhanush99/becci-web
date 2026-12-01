// Figma U4 · Master data — versioned list editor — Desktop 1440 (24:185)
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { MASTER_LISTS } from "@/lib/master-data";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { ButtonLink, StatusPill, btnClass, cx } from "@/design/ui";

export const metadata = { title: "Master data" };

export default async function MasterData({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  const a = await requireAdmin("masterdata", "see");
  const { list } = await searchParams;
  const cur = MASTER_LISTS.find((l) => l.key === list) ?? MASTER_LISTS.find((l) => l.key === "roles")!;
  const rows = await cur.rows();
  const hasCode = rows.some((r) => r.code), hasDetail = rows.some((r) => r.detail);
  return (
    <LargeScreenOnly>
      <AdminHeader title="Master data" lead="Configurable and audited lists used across registration and profiles."
        actions={<a href={`/admin/master-data/export?list=${cur.key}`} className={btnClass("secondary")}>Export</a>} />
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Lists" className="h-fit overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          {MASTER_LISTS.map((l) => (
            <Link key={l.key} href={`/admin/master-data?list=${l.key}`} aria-current={l.key === cur.key ? "page" : undefined}
              className={cx("t-body-m block border-b border-border-subtle px-4 py-2.5 last:border-0", l.key === cur.key ? "bg-bg-accent-soft text-text-accent" : "text-text-primary hover:bg-bg-subtle")}>{l.title}</Link>
          ))}
        </nav>
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="t-h2 text-text-primary">{cur.title}</h2>
            {cur.editable ? <StatusPill tone="success">Live — edits apply immediately</StatusPill> : <StatusPill tone="info">Published with the release · read-only</StatusPill>}
            <span className="t-caption text-text-secondary">{rows.length} values</span>
          </div>
          <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface">
            <table className="t-body-m w-full min-w-[640px]">
              <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr><th className="px-4 py-3 font-medium">Value</th>{hasCode && <th className="px-4 py-3 font-medium">Code</th>}{hasDetail && <th className="px-4 py-3 font-medium">Detail</th>}<th className="px-4 py-3 font-medium">Status</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i} className="border-t border-border-subtle"><td className="px-4 py-2.5">{r.value}</td>{hasCode && <td className="px-4 py-2.5">{r.code}</td>}{hasDetail && <td className="px-4 py-2.5 text-text-secondary">{r.detail}</td>}<td className="px-4 py-2.5"><StatusPill tone={r.enabled ? "success" : "neutral"}>{r.enabled ? "Enabled" : "Disabled"}</StatusPill></td></tr>))}</tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <p className="t-caption max-w-[560px] text-text-secondary">{cur.note} {cur.editable ? "Every change is recorded in the audit log." : "Changing this list needs the versioned draft/publish store (pending BECCI decision Q6); until then changes ship in a release."}</p>
            {cur.editable && canAct(a.adminRole, "masterdata") && <ButtonLink href={cur.editHref!}>Edit {cur.title.toLowerCase()}</ButtonLink>}
          </div>
        </section>
      </div>
    </LargeScreenOnly>
  );
}
