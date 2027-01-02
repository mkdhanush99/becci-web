// Figma U6 · Audit log — Desktop 1440 (24:479). Paged on the server, 50 entries per page (design audit F3).
import { requireAdmin } from "@/lib/auth";
import { level } from "@/lib/admin-roles";
import { ACTION_GROUPS, auditActors, auditRows } from "@/lib/audit-view";
import { when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, FilterSelect, Pager, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, btnClass } from "@/design/ui";

export const metadata = { title: "Audit log" };
const PER = 50;

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("audit", "see", { scoped: true });
  const sp = await searchParams;
  const f = { range: sp.range ?? "7d", actor: sp.actor ?? "", action: sp.action ?? "", member: sp.member ?? "" };
  const page = Math.max(1, Math.min(200, Number(sp.page) || 1));
  const own = level(a.adminRole, "audit") === "own";
  // One extra row tells whether a next page exists without counting the whole log.
  const [fetched, actors] = await Promise.all([auditRows(a, f, PER + 1, (page - 1) * PER), own ? Promise.resolve([]) : auditActors()]);
  const rows = fetched.slice(0, PER);
  const more = fetched.length > PER;
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const href = (p: number) => `/admin/audit?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(qs)), page: String(p) })}`;
  return (
    <>
      <AdminHeader title="Audit log" lead={`Immutable record of administrative and sensitive actions.${own ? " Your role sees only your own entries." : " Filter by actor, action, member and date."}`}
        actions={!own && <a href={`/admin/audit/export?${qs}`} className={btnClass("secondary")}>Export (audited)</a>} />
      <FilterBar action="/admin/audit">
        <FilterSelect name="range" value={f.range === "7d" ? "" : f.range} label="Date" anyLabel="Date: last 7 days" options={[["30d", "last 30 days"], ["90d", "last 90 days"], ["all", "all time"]]} />
        {!own && <FilterSelect name="actor" value={f.actor} label="Actor" options={actors.map((x) => [x.id, x.name])} />}
        <FilterSelect name="action" value={f.action} label="Action" options={Object.entries(ACTION_GROUPS).map(([k, v]) => [k, v.label])} />
        <FilterSearch name="member" value={f.member} placeholder="Member ID or name" label="Member" />
      </FilterBar>
      {!rows.length ? <div className="mt-5"><EmptyState icon="history" title="No entries">Nothing matches these filters.</EmptyState></div> : (
        <>
          <Table className="mt-5" min={900} head={["Time", "Actor", "Action", "Target", "Reason or change"]}>
            {rows.map((r) => (
              <tr key={r.id} className={TR}>
                <td className={`${TD} whitespace-nowrap`}>{when(r.at)}</td>
                <td className={TD}>{r.actor}</td><td className={TD}>{r.action}</td>
                <td className={`${TD} max-w-[260px] break-words`}>{r.target}</td><td className={`${TD} max-w-[320px] break-words`}>{r.reason || "—"}</td>
              </tr>))}
          </Table>
          <Pager page={page} hasNext={more} per={PER} href={href} />
        </>
      )}
      <p className="t-caption mt-3 text-text-secondary">Entries cannot be edited or deleted from the interface.</p>
    </>
  );
}
