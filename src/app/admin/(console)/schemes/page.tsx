// Admin schemes — U-series list pattern (design audit F10/F16). Queries unchanged.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { day } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, FilterSelect, TD, TR, Table } from "@/design/admin-list";
import { ButtonLink, EmptyState, StatusPill } from "@/design/ui";

export const metadata = { title: "Government schemes" };

export default async function AdminSchemes({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireAdmin("operations", "see");
  const { q = "", status = "" } = await searchParams;
  const list = await db.scheme.findMany({ where: { ...(status ? { status } : {}), ...(q ? { name: { contains: q } } : {}) }, orderBy: { updatedAt: "desc" } });
  const stale = (d: Date) => Date.now() - d.getTime() > 180 * 86400_000;
  const staleCount = list.filter((s) => stale(s.verifiedAt)).length;
  return (
    <>
      <AdminHeader title="Government schemes" lead={`${list.length} scheme${list.length === 1 ? "" : "s"}${staleCount ? ` · ${staleCount} not verified in the last 180 days` : ""}.`}
        actions={<div className="flex flex-wrap gap-2"><ButtonLink href="/admin/schemes/applications" variant="secondary">Applications board</ButtonLink><ButtonLink href="/admin/analytics/schemes" variant="secondary">Scheme analytics</ButtonLink><ButtonLink href="/admin/schemes/new" iconLeft="plus">Add scheme</ButtonLink></div>} />
      <FilterBar action="/admin/schemes">
        <FilterSearch value={q} placeholder="Search scheme name" />
        <FilterSelect name="status" value={status} label="Status" options={[["draft", "draft"], ["published", "published"]]} />
      </FilterBar>
      {!list.length ? <div className="mt-5"><EmptyState icon="file-text" title="No schemes">Nothing matches these filters.</EmptyState></div> : (
        <Table className="mt-5" min={820} head={["Scheme", "Level", "Type", "Status", "Last verified"]}>
          {list.map((s) => (
            <tr key={s.id} className={TR}>
              <td className={TD}><Link href={`/admin/schemes/${s.id}`} className="font-medium text-text-accent hover:underline">{s.name}</Link><p className="t-caption text-text-secondary">{s.ministry}</p></td>
              <td className={TD}>{s.level}{s.state && ` · ${s.state}`}</td>
              <td className={TD}>{s.fundingType}</td>
              <td className={TD}><StatusPill tone={s.status === "published" ? "success" : "neutral"}>{s.status === "published" ? "Published" : "Draft"}</StatusPill></td>
              <td className={`${TD} whitespace-nowrap`}>{day(s.verifiedAt)}{stale(s.verifiedAt) && <StatusPill tone="warning" className="ml-2">Re-check</StatusPill>}</td>
            </tr>))}
        </Table>
      )}
    </>
  );
}
