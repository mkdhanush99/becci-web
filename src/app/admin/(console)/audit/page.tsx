// Figma U6 · Audit log — Desktop 1440 (24:479)
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { level } from "@/lib/admin-roles";
import { ACTION_GROUPS, auditActors, auditRows } from "@/lib/audit-view";
import { AdminHeader } from "@/design/admin-shell";
import { EmptyState, btnClass, cx } from "@/design/ui";

export const metadata = { title: "Audit log" };

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("audit", "see");
  const sp = await searchParams;
  const f = { range: sp.range ?? "7d", actor: sp.actor ?? "", action: sp.action ?? "", member: sp.member ?? "" };
  const own = level(a.adminRole, "audit") === "own";
  const [rows, actors] = await Promise.all([auditRows(a, f), own ? Promise.resolve([]) : auditActors()]);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const pill = (name: string, value: string, opts: [string, string][], any: string) => (
    <label className={cx("t-label-m flex h-10 items-center rounded-full border px-4", value && value !== "all" ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary")}>
      <select name={name} defaultValue={value} aria-label={any} className="appearance-none bg-transparent outline-none">{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
  return (
    <>
      <AdminHeader title="Audit log" lead={`Immutable record of administrative and sensitive actions.${own ? " Your role sees only your own entries." : " Filter by actor, action, member and date."}`}
        actions={!own && <a href={`/admin/audit/export?${qs}`} className={btnClass("secondary")}>Export (audited)</a>} />
      <form className="flex flex-wrap items-center gap-3" action="/admin/audit">
        {pill("range", f.range, [["7d", "Last 7 days"], ["30d", "Last 30 days"], ["90d", "Last 90 days"], ["all", "All time"]], "Date range")}
        {!own && pill("actor", f.actor, [["", "Actor: any"], ...actors.map((x) => [x.id, `Actor: ${x.name}`] as [string, string])], "Actor")}
        {pill("action", f.action, [["", "Action: any"], ...Object.entries(ACTION_GROUPS).map(([k, v]) => [k, `Action: ${v.label}`] as [string, string])], "Action")}
        <input name="member" defaultValue={f.member} placeholder="Member: any (ID or name)" aria-label="Member" className="t-label-m h-10 w-[220px] rounded-full border border-border-default bg-bg-surface px-4 outline-none focus:border-border-focus" />
        <button className={btnClass("primary", "!min-h-10")}>Apply</button>
        <Link href="/admin/audit" className="t-label-m text-text-accent">Clear all</Link>
      </form>
      {!rows.length ? <EmptyState icon="history" title="No entries">Nothing matches these filters.</EmptyState> : (
        <div className="mt-5 overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface">
          <table className="t-body-m w-full min-w-[900px]">
            <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Time", "Actor", "Action", "Target", "Reason / change"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="border-t border-border-subtle align-top">
                <td className="whitespace-nowrap px-4 py-3">{r.at.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}</td>
                <td className="px-4 py-3">{r.actor}</td><td className="px-4 py-3">{r.action}</td>
                <td className="max-w-[260px] break-words px-4 py-3">{r.target}</td><td className="max-w-[320px] break-words px-4 py-3">{r.reason}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <p className="t-caption mt-3 text-text-secondary">Entries cannot be edited or deleted from the interface. Showing up to 300 entries.</p>
    </>
  );
}
