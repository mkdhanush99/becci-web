// Scheme analytics (admin): engagement, funnel and confirmed applications for government schemes.
// Server-aggregated from recorded events and confirmed applications only. No member contact data is shown here.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { RANGES, TABLE_COLUMNS, isSortKey, schemeAnalytics, sortRows } from "@/lib/scheme-analytics";
import { SCHEME_CATEGORIES } from "@/lib/scheme-category";
import { STAGES, STAGE_LABEL } from "@/lib/scheme-tracking";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { btnClass, EmptyState, cx } from "@/design/ui";
import { BarList, Delta, LineChart } from "@/design/charts";
import { qs, readParams, type SP } from "./params";
import { DateInput } from "@/design/DateInput";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scheme analytics" };
const PAGE = 20;
const n = (v: number) => v.toLocaleString("en-IN");
const p = (v: number | null) => (v === null ? "—" : `${v}%`);
const fmtDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function SchemeAnalyticsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin("operations", "see");
  const sp = await searchParams;
  const { range, filters } = readParams(sp);
  const [a, chapters, memberIds] = await Promise.all([
    schemeAnalytics(range, filters),
    db.chapter.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.schemeEvent.findMany({ distinct: ["memberId"], select: { memberId: true }, take: 500 }),
  ]);
  const members = await db.member.findMany({ where: { id: { in: memberIds.map((m) => m.memberId) } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const k = a.kpis, prevLabel = "previous period of the same length";
  const sort = isSortKey(sp.sort) ? sp.sort : "views", dir = sp.dir === "asc" ? "asc" : "desc";
  const rows = sortRows(a.schemes, sort, dir, sp.q ?? "");
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const anyData = k.uniqueMembers > 0 || k.submitted > 0;
  const top = [...a.schemes].filter((r) => r.views > 0).sort((x, y) => y.views - x.views).slice(0, 8);
  const topApply = [...a.schemes].filter((r) => r.applyClicks > 0).sort((x, y) => y.applyClicks - x.applyClicks).slice(0, 8);
  const filtered = !!(filters.schemeId || filters.category || filters.memberId || filters.chapterId || filters.stage);

  return (
    <>
      <AdminHeader title="Scheme analytics"
        lead={`How members engage with government schemes · ${fmtDay(range.fromDay)} to ${fmtDay(range.toDay)} (Indian time). Apply clicks and redirects are not applications: submissions and outcomes count only when a member or an admin confirmed them.`}
        actions={<div className="flex flex-wrap gap-2">
          <Link href="/admin/schemes/applications" className={btnClass("secondary")}>Application board</Link>
          <a href={`/admin/analytics/schemes/export${qs(sp)}${qs(sp) ? "&" : "?"}fmt=csv`} className={btnClass("secondary")} download>CSV</a>
          <a href={`/admin/analytics/schemes/export${qs(sp)}${qs(sp) ? "&" : "?"}fmt=xls`} className={btnClass("secondary")} download>Excel</a>
        </div>} />
      <div className="mb-5"><QueueTabs items={[{ label: "Platform", href: "/admin/analytics", active: false }, { label: "Schemes", href: "/admin/analytics/schemes", active: true }]} /></div>

      {/* Filters: one row, plain GET form so every view has a shareable URL */}
      <form method="get" className="mb-6 grid gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8" data-filters>
        <Sel name="r" label="Period" value={range.key} options={Object.entries(RANGES).map(([v, l]) => [v, l])} />
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">From</span><DateInput name="from" defaultValue={range.fromDay} className="field t-body-s h-10 rounded-ds-sm border border-border-strong bg-bg-surface px-2" /></label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">To</span><DateInput name="to" defaultValue={range.toDay} className="field t-body-s h-10 rounded-ds-sm border border-border-strong bg-bg-surface px-2" /></label>
        <Sel name="scheme" label="Scheme" value={sp.scheme ?? ""} options={[["", "All schemes"], ...a.schemeOptions.map((s) => [String(s.id), s.name] as [string, string])]} />
        <Sel name="category" label="Category" value={sp.category ?? ""} options={[["", "All categories"], ...SCHEME_CATEGORIES.map((c) => [c, c] as [string, string])]} />
        <Sel name="member" label="Member" value={sp.member ?? ""} options={[["", "All members"], ...members.map((m) => [m.id, m.name] as [string, string])]} />
        <Sel name="chapter" label="Chapter" value={sp.chapter ?? ""} options={[["", "All chapters"], ...chapters.map((c) => [String(c.id), c.name] as [string, string])]} />
        <Sel name="status" label="Application status" value={sp.status ?? ""} options={[["", "Any status"], ...STAGES.map((s) => [s, STAGE_LABEL[s]] as [string, string])]} />
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4 xl:col-span-8">
          <button className={btnClass("primary")}>Apply filters</button>
          {(filtered || range.key !== "30d") && <Link href="/admin/analytics/schemes" className={btnClass("ghost")}>Reset</Link>}
          <p className="t-caption ml-auto text-text-tertiary">Custom dates apply when Period is “Custom”.</p>
        </div>
      </form>

      {/* KPI hierarchy: four headline numbers, then the supporting rates */}
      <section aria-label="Key figures" className="mb-6 grid gap-px overflow-hidden rounded-ds-lg border border-border-default bg-border-default sm:grid-cols-2 xl:grid-cols-4" data-kpis>
        {([["Views", k.views, a.prev.views, "Card impressions and detail opens"], ["Unique members", k.uniqueMembers, a.prev.uniqueMembers, "Members with any scheme activity"],
          ["Apply clicks", k.applyClicks, a.prev.applyClicks, `${n(k.redirects)} redirected to the official site`], ["Confirmed applications", k.submitted, a.prev.submitted, `${n(k.submittedByMember)} by members · ${n(k.submittedByAdmin)} by admins`]] as [string, number, number, string][]).map(([label, v, pv, sub]) => (
          <div key={label} className="flex flex-col gap-1 bg-bg-surface p-5" data-kpi={label}>
            <span className="t-label-m text-text-secondary">{label}</span>
            <span className="t-h1 tabular-nums text-text-primary">{n(v)}</span>
            <span className="t-caption text-text-tertiary">{sub}</span>
            <Delta now={v} prev={pv} label={prevLabel} />
          </div>
        ))}
      </section>
      <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:grid-cols-4 xl:grid-cols-8" data-rates>
        {([["Engagement rate", p(k.engagementRate)], ["Application conversion", p(k.conversionRate)], ["Eligibility checks", n(k.eligibility)], ["Bookmarks", n(k.bookmarks)],
          ["Redirects", n(k.redirects)], ["Apply → redirect", p(k.redirectRate)], ["Approvals", n(k.approved)], ["Rejections", n(k.rejected)]] as [string, string][]).map(([l, v]) => (
          <div key={l} className="flex flex-col"><dt className="t-caption text-text-secondary">{l}</dt><dd className="t-h4 tabular-nums text-text-primary" data-rate={l}>{v}</dd></div>
        ))}
      </dl>

      {!anyData ? (
        <EmptyState icon="dashboard" title="No scheme activity in this period">{filtered ? "Nothing matches these filters. Try a longer period or reset the filters." : "Activity appears here once members view, save or apply to schemes in the member portal."}</EmptyState>
      ) : <>
        <section aria-labelledby="trend" className="mb-8 grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <h2 id="trend" className="sr-only">Engagement over time and funnel</h2>
          <LineChart title={a.trend.step === 7 ? "Engagement per week" : "Engagement per day"} labels={a.trend.labels}
            series={[{ name: "Engaged members", values: a.trend.engaged }, { name: "Apply clicks", values: a.trend.applyClicks }]}
            note="Engaged = opened details, checked eligibility, saved, shared, revisited or clicked Apply. Members counted once per day." />
          <figure className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Scheme funnel">
            <figcaption><p className="t-label-m text-text-secondary">Funnel</p><p className="t-caption text-text-tertiary">Each member counted once per scheme. Confirmed stages count confirmations made in this period.</p></figcaption>
            <BarList items={a.kpis.funnel} total={a.kpis.funnel[0].value || undefined} />
          </figure>
        </section>

        <section aria-labelledby="perf" className="mb-8 grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          <h2 id="perf" className="sr-only">Performance breakdowns</h2>
          <Panel title="Top schemes by views" note="Views in this period">{top.length ? <BarList items={top.map((r) => ({ label: r.name, value: r.views }))} showShare={false} /> : <Muted>No views yet.</Muted>}</Panel>
          <Panel title="Top schemes by apply clicks" note="Clicks on Apply, not applications">{topApply.length ? <BarList items={topApply.map((r) => ({ label: r.name, value: r.applyClicks }))} showShare={false} /> : <Muted>No apply clicks yet.</Muted>}</Panel>
          <Panel title="Category performance" note="Views by scheme category">{a.categories.some((c) => c.views) ? <BarList items={a.categories.filter((c) => c.views).map((c) => ({ label: `${c.label} · ${n(c.applyClicks)} apply clicks · ${n(c.submitted)} confirmed`, value: c.views }))} /> : <Muted>No views yet.</Muted>}</Panel>
          <Panel title="Member engagement distribution" note="Members by number of scheme actions in this period">{k.uniqueMembers ? <BarList items={a.distribution} /> : <Muted>No members yet.</Muted>}</Panel>
          <Panel title="Drop-off" note="Share lost between consecutive funnel steps">
            <ul className="flex flex-col gap-3" data-dropoff>{a.dropoff.map((d) => (
              <li key={d.label} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3"><span className="t-body-s text-text-primary">{d.label}</span><span className="t-label-m tabular-nums text-text-primary">{d.rate === null ? "—" : `${d.rate}%`}<span className="t-caption ml-1.5 font-normal text-text-tertiary">{n(d.lost)} of {n(d.from)}</span></span></div>
                <div className="h-2 rounded-full bg-bg-muted" aria-hidden>{(d.rate ?? 0) > 0 && <div className="h-2 rounded-full" style={{ width: `max(4px, ${d.rate}%)`, background: "#B8893A" }} />}</div>
              </li>))}</ul>
          </Panel>
          <Panel title="Applications by stage" note="Current stage of every application in scope (all time)">
            <BarList items={a.stageCounts.map((s) => ({ label: STAGE_LABEL[s.stage], value: s.count }))} />
          </Panel>
        </section>
      </>}

      <section aria-labelledby="table" className="mb-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 id="table" className="t-h3 text-text-primary">Scheme performance</h2>
          <form method="get" className="flex items-end gap-2" role="search">
            {Object.entries(sp).filter(([key]) => !["q", "page"].includes(key)).map(([key, v]) => v ? <input key={key} type="hidden" name={key} value={v} /> : null)}
            <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Search schemes</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Name or category" className="field t-body-s h-10 w-64 rounded-ds-sm border border-border-strong bg-bg-surface px-3" /></label>
            <button className={btnClass("secondary")}>Search</button>
          </form>
        </div>
        {rows.length ? (
          <Table min={1240} head={TABLE_COLUMNS.map((c) => (
            <Link key={c.key} href={`/admin/analytics/schemes${qs(sp, { sort: c.key, dir: sort === c.key && dir === "desc" ? "asc" : "desc", page: "" })}`} className="inline-flex items-center gap-1 hover:text-text-primary" aria-sort={sort === c.key ? (dir === "asc" ? "ascending" : "descending") : undefined}>
              {c.label}{sort === c.key && <span aria-hidden>{dir === "asc" ? "↑" : "↓"}</span>}
            </Link>))}>
            {pageRows.map((r) => (
              <tr key={r.id} className={TR} data-scheme-row={r.id}>
                <td className={cx(TD, "max-w-[280px]")}><Link href={`/admin/analytics/schemes${qs(sp, { scheme: String(r.id), page: "" })}`} className="t-label-m text-text-accent hover:underline">{r.name}</Link>{r.status !== "published" && <span className="t-caption ml-2 text-text-tertiary">({r.status})</span>}</td>
                <td className={cx(TD, "t-body-s text-text-secondary")}>{r.category}</td>
                {(["views", "members", "eligibility", "bookmarks", "applyClicks", "redirects", "submitted", "approved"] as const).map((key) => <td key={key} className={TD} data-col={key}>{n(r[key])}</td>)}
                <td className={TD}>{p(r.engagementRate)}</td>
                <td className={TD}>{p(r.conversionRate)}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon="search" title="No schemes match">Clear the search to see every scheme.</EmptyState>}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-3 flex items-center justify-between gap-3">
            <p className="t-caption text-text-secondary">{(page - 1) * PAGE + 1}–{Math.min(rows.length, page * PAGE)} of {rows.length} schemes</p>
            <div className="flex gap-2">
              {page > 1 && <Link href={`/admin/analytics/schemes${qs(sp, { page: String(page - 1) })}`} className={btnClass("secondary")}>Previous</Link>}
              {page < pages && <Link href={`/admin/analytics/schemes${qs(sp, { page: String(page + 1) })}`} className={btnClass("secondary")}>Next</Link>}
            </div>
          </nav>
        )}
        <p className="t-caption mt-3 text-text-tertiary">Engagement rate = engaged members ÷ members who viewed. Application conversion = confirmed applications ÷ members who viewed. Events are kept for a limited period and no IP address or browser details are stored.</p>
      </section>
    </>
  );
}

function Sel({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1"><span className="t-caption text-text-secondary">{label}</span>
      <select name={name} defaultValue={value} className="field t-body-s h-10 min-w-0 rounded-ds-sm border border-border-strong bg-bg-surface px-2">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
}
function Panel({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart={title}>
      <figcaption><p className="t-label-m text-text-secondary">{title}</p><p className="t-caption text-text-tertiary">{note}</p></figcaption>
      {children}
    </figure>
  );
}
const Muted = ({ children }: { children: React.ReactNode }) => <p className="t-body-s text-text-secondary">{children}</p>;
