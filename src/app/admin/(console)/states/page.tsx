// State comparison dashboard (admin). Live aggregate counts by state, or by district within one state, with filters,
// charts, a comparison table and CSV downloads. Limited to the viewer's jurisdiction; no sensitive breakdowns.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { describeScope } from "@/lib/jurisdiction";
import { METRICS, readFilters, stateReport } from "@/lib/state-report";
import { ROLES, roleTitle } from "@/lib/bdp";
import { AdminHeader } from "@/design/admin-shell";
import { FilterSelect, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, btnClass } from "@/design/ui";
import { BarList, LineChart } from "@/design/charts";
import { DateInput } from "@/design/DateInput";

export const dynamic = "force-dynamic";
export const metadata = { title: "State dashboard" };

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");

export default async function StateDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const r = await stateReport(a.scope, readFilters(await searchParams));
  const f = r.filters;
  const qs = (patch: Record<string, string>) => new URLSearchParams(Object.entries({ ...f, ...patch }).filter(([, v]) => v) as [string, string][]).toString();
  const rows = r.byDistrict ?? r.byState;
  const unit = f.state ? "District" : "State";
  const t = r.total;
  const dateInput = "t-body-m h-11 rounded-ds-md border border-border-strong bg-bg-surface px-3 outline-none focus:border-2 focus:border-border-focus";

  return (
    <>
      <AdminHeader title={f.state ? `State dashboard · ${f.state}` : "State dashboard"}
        lead={`Registrations from ${f.from} to ${f.to}, compared ${f.state ? "by district" : "by state"}. Live counts; no estimates.${a.scope.national ? "" : ` Your jurisdiction: ${describeScope(a.scope)}.`}`}
        actions={<div className="flex flex-wrap gap-2" data-downloads>
          <a href={`/admin/states/export?kind=${f.state ? "districts" : "states"}&${qs({})}`} className={btnClass("secondary")} download>Download {unit.toLowerCase()} table (CSV)</a>
          <a href={`/admin/states/export?kind=monthly&${qs({})}`} className={btnClass("secondary")} download>Download monthly (CSV)</a>
        </div>} />

      <form key={qs({})} action="/admin/states" className="mb-6 flex flex-wrap items-end gap-3" data-state-filters>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">From</span><DateInput name="from" defaultValue={f.from} className={dateInput} /></label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">To</span><DateInput name="to" defaultValue={f.to} className={dateInput} /></label>
        <FilterSelect name="state" value={f.state} label="State" anyLabel={a.scope.national ? "State: all" : "State: all in jurisdiction"} options={r.states.map((s) => [s, s])} />
        {f.state && <FilterSelect name="district" value={f.district} label="District" anyLabel="District: all" options={r.districts.map((d) => [d, d])} />}
        <FilterSelect name="category" value={f.category} label="Category" anyLabel="Category: all" options={r.categories.map((c) => [String(c.id), c.name])} />
        <FilterSelect name="role" value={f.role} label="Role" anyLabel="Role: all" options={ROLES.map((x) => [x.key, roleTitle(x.key)])} />
        <button className={btnClass("primary", "!min-h-11")}>Apply</button>
        <Link href="/admin/states" className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">Clear all</Link>
      </form>

      {!t.registrations ? (
        <EmptyState icon="dashboard" title="No registrations match">No member registered in this period with these filters. Widen the dates or clear a filter.</EmptyState>
      ) : <>
        <KpiRow key={qs({})} className="mb-8" items={[
          { label: "Registrations", value: t.registrations, note: `${rows.length} ${unit.toLowerCase()}${rows.length === 1 ? "" : "s"}` },
          { label: "Applications submitted", value: t.submitted, note: `${pct(t.submitted, t.registrations)} of registrations` },
          { label: "Active members", value: t.active, note: `${pct(t.active, t.registrations)} of registrations` },
          { label: "Pending review", value: t.pending },
          { label: "Women", value: t.women, note: `${pct(t.women, t.registrations)} (self-declared)` },
        ]} />

        <div className="mb-8 grid items-start gap-4 lg:grid-cols-2">
          <figure className="flex min-w-0 flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart={`Registrations by ${unit.toLowerCase()}`}>
            <figcaption className="t-label-m text-text-secondary">Registrations by {unit.toLowerCase()}</figcaption>
            <BarList items={rows.slice(0, 12).map((x) => ({ label: x.key, value: x.registrations }))} total={t.registrations} />
            {rows.length > 12 && <p className="t-caption text-text-tertiary">Top 12 shown; the table below lists all {rows.length}.</p>}
          </figure>
          <LineChart title="Registrations per month" note={r.trend.length > 3 ? `Top three ${unit.toLowerCase()}s; the rest are combined as Other.` : undefined} labels={r.months} series={r.trend} />
          <figure className="flex min-w-0 flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Membership status">
            <figcaption className="t-label-m text-text-secondary">Membership status</figcaption>
            <BarList items={r.status} total={t.registrations} />
          </figure>
          <figure className="flex min-w-0 flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Primary role">
            <figcaption className="t-label-m text-text-secondary">Primary role</figcaption>
            <BarList items={r.roles} total={t.registrations} />
          </figure>
        </div>

        <h2 className="t-h3 mb-3 text-text-primary">{unit} comparison</h2>
        <Table head={[unit, ...METRICS.map((m) => <span key={m.key} title={m.help}>{m.label}</span>), "Share"]} min={1180}>
          {[...rows, t].map((x) => (
            <tr key={x.key} className={x === t ? "border-t-2 border-border-strong font-semibold" : TR} data-row={x.key}>
              <td className={TD}>{x === t ? "Total" : !f.state && x.key !== "Not recorded" ? <Link href={`/admin/states?${qs({ state: x.key, district: "" })}`} className="text-text-accent hover:underline">{x.key}</Link> : x.key}</td>
              {METRICS.map((m) => <td key={m.key} className={TD}>{x[m.key].toLocaleString("en-IN")}</td>)}
              <td className={TD}>{pct(x.registrations, t.registrations)}</td>
            </tr>
          ))}
        </Table>
        <p className="t-caption mt-3 text-text-secondary">Counts use each member&apos;s communication address. Gender and MSME are self-declared; MSME is not verified. Community certificate counts never show which community. {f.state ? <Link href={`/admin/states?${qs({ state: "", district: "" })}`} className="text-text-accent hover:underline">Back to all states</Link> : "Choose a state to compare its districts."}</p>
      </>}
    </>
  );
}
