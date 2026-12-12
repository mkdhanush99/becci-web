// BECCI Engine workspace: what the portal holds, how syncs went, member reports, curation weights, hide/restore.
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { addDays, getWeights } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { WEIGHT_LABELS, type Weights } from "@/lib/engine/curate";
import { engineBase } from "@/lib/engine/client";
import { istDate } from "@/lib/growth-policy";
import { when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, FilterSelect, Pager, QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, StatusPill, btnClass } from "@/design/ui";
import { closeReport, saveWeights, setHidden } from "./actions";
import { SyncButton } from "./SyncButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BECCI Engine" };

const VIEWS = [["overview", "Overview"], ["records", "Records"], ["reports", "Member reports"], ["sync", "Sync log"], ["weights", "Curation weights"]] as const;
type View = (typeof VIEWS)[number][0];
const KINDS: [string, string][] = [["tender", "Tenders"], ["opportunity", "Business opportunities"], ["scheme", "Schemes"]];
const RUN_TONE: Record<string, "success" | "warning" | "error" | "info"> = { ok: "success", partial: "warning", failed: "error", running: "info" };
const PER = 50;

export default async function EngineAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("masterdata", "see");
  const edit = canAct(a.adminRole, "masterdata");
  const sp = await searchParams;
  const view: View = VIEWS.find(([k]) => k === sp.view)?.[0] ?? "overview";
  const openReports = await db.engineReport.count({ where: { status: "open" } });
  const tabs = <QueueTabs items={VIEWS.map(([k, l]) => ({ label: l, href: k === "overview" ? "/admin/engine" : `/admin/engine?view=${k}`, active: view === k, count: k === "reports" ? openReports : undefined }))} />;
  const header = <AdminHeader title="BECCI Engine" lead={<>Tenders, opportunities and schemes imported from <span className="font-mono text-[13px]">{engineBase().replace(/^https?:\/\//, "")}</span>. Members see them under Opportunities &amp; Schemes.</>} actions={edit ? <SyncButton /> : undefined} sub={tabs} />;

  if (view === "overview") {
    const today = istDate(), week = addDays(today, 7), since = new Date(Date.now() - 7 * 86_400_000);
    const closed = { OR: [{ status: { in: ["closed", "expired", "cancelled"] } }, { AND: [{ deadline: { not: "" } }, { deadline: { lt: today } }] }] };
    const rows = await Promise.all(KINDS.map(async ([k, label]) => {
      const w = { kind: k, hidden: false };
      const [total, expired, closing, fresh, missing, hidden] = await Promise.all([
        db.engineRecord.count({ where: w }), db.engineRecord.count({ where: { ...w, ...closed } }),
        db.engineRecord.count({ where: { ...w, status: { notIn: ["closed", "expired", "cancelled"] }, deadline: { gte: today, lte: week } } }),
        db.engineRecord.count({ where: { ...w, firstSeenAt: { gte: since } } }), db.engineRecord.count({ where: { ...w, missingSince: { not: null } } }),
        db.engineRecord.count({ where: { kind: k, hidden: true } }),
      ]);
      return { k, label, total, active: total - expired, expired, closing, fresh, missing, hidden };
    }));
    const [lastRuns, dupes, assets, assetErr, placeholders, versions] = await Promise.all([
      Promise.all(["tenders", "opportunities", "schemes"].map((f) => db.engineSyncRun.findFirst({ where: { feed: f }, orderBy: { id: "desc" } }))),
      db.engineRecord.groupBy({ by: ["refNo"], where: { refNo: { not: "" } }, _count: true, having: { refNo: { _count: { gt: 1 } } }, orderBy: { refNo: "asc" }, take: 20 }),
      db.engineAsset.count({ where: { file: { not: "" } } }), db.engineAsset.count({ where: { error: { not: "" } } }), db.engineAsset.count({ where: { placeholder: true } }),
      db.engineRecordVersion.count(),
    ]);
    const dupRecords = dupes.length ? await db.engineRecord.findMany({ where: { refNo: { in: dupes.map((d) => d.refNo) } }, select: { id: true, refNo: true, title: true, department: true, authority: true, source: true } }) : [];
    return (
      <>
        {header}
        <Table min={860} head={["Type", "Total", "Active", "Closing in 7 days", "Closed or expired", "New this week", "Missing from source", "Hidden"]} label="Record counts">
          {rows.map((r) => (
            <tr key={r.k} className={TR} data-count={r.k}>
              <td className={`${TD} font-medium`}><Link href={`/admin/engine?view=records&kind=${r.k}`} className="text-text-accent hover:underline">{r.label}</Link></td>
              {[r.total, r.active, r.closing, r.expired, r.fresh, r.missing, r.hidden].map((n, i) => <td key={i} className={TD}>{n.toLocaleString("en-IN")}</td>)}
            </tr>
          ))}
        </Table>
        <h2 className="t-label-m mb-2 mt-8 text-text-primary">Latest sync per feed</h2>
        <Table min={760} head={["Feed", "Status", "Finished", "Fetched", "New", "Updated", "Unchanged", "Missing", "Failed"]} label="Latest syncs">
          {lastRuns.map((r, i) => r ? (
            <tr key={r.id} className={TR}><td className={TD}>{r.feed}</td><td className={TD}><StatusPill tone={RUN_TONE[r.status] ?? "neutral"}>{r.status}</StatusPill>{r.error && <p className="t-caption mt-1 text-status-error">{r.error}</p>}</td>
              <td className={TD}>{r.finishedAt ? when(r.finishedAt) : "Running"}</td>{[r.fetched, r.created, r.updated, r.unchanged, r.missing, r.failed].map((n, j) => <td key={j} className={TD}>{n}</td>)}</tr>
          ) : <tr key={i} className={TR}><td className={TD}>{["tenders", "opportunities", "schemes"][i]}</td><td className={TD} colSpan={8}>Never synced</td></tr>)}
        </Table>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="t-label-m mb-2 text-text-primary">Scheme assets</h2>
            <p className="t-body-s text-text-secondary">{assets} files stored (logos, banners, guideline PDFs), each checked against the Engine&apos;s SHA-256. {placeholders} are generated placeholder logos (not shown to members). {assetErr ? <span className="text-status-error">{assetErr} failed to download and will be retried.</span> : "No download failures."} {versions} record versions kept.</p>
          </section>
          <section>
            <h2 className="t-label-m mb-2 text-text-primary">Possible duplicates (same reference number)</h2>
            {dupRecords.length ? (
              <ul className="t-body-s divide-y divide-border-subtle border-y border-border-default">{dupRecords.map((d) => <li key={d.id} className="py-2"><span className="font-mono text-[12px]">{d.refNo}</span> · {displayTitle(d.title, d.department, d.authority)} <span className="text-text-secondary">({d.source})</span></li>)}</ul>
            ) : <p className="t-body-s text-text-secondary">None found.</p>}
          </section>
        </div>
      </>
    );
  }

  if (view === "records") {
    const q = (sp.q ?? "").trim().slice(0, 80), kind = KINDS.some(([k]) => k === sp.kind) ? sp.kind! : "", state = sp.state === "hidden" || sp.state === "missing" ? sp.state : "";
    const page = Math.max(1, Number(sp.page) || 1);
    const where = { ...(kind && { kind }), ...(q && { OR: [{ search: { contains: q.toLowerCase() } }, { id: q }, { refNo: { contains: q } }] }), ...(state === "hidden" && { hidden: true }), ...(state === "missing" && { missingSince: { not: null } }) };
    const [n, list] = await Promise.all([db.engineRecord.count({ where }), db.engineRecord.findMany({ where, orderBy: { lastSyncedAt: "desc" }, skip: (page - 1) * PER, take: PER })]);
    return (
      <>
        {header}
        <FilterBar action="/admin/engine" hidden={{ view: "records" }} clear="/admin/engine?view=records">
          <FilterSearch value={q} placeholder="Title, reference or Engine id" />
          <FilterSelect name="kind" value={kind} label="Type" options={KINDS} />
          <FilterSelect name="state" value={state} label="State" options={[["hidden", "Hidden"], ["missing", "Missing from source"]]} />
        </FilterBar>
        {!list.length ? <div className="mt-5"><EmptyState icon="database" title="No records">Nothing matches these filters.</EmptyState></div> : (
          <>
            <Table className="mt-5" min={940} head={["Record", "Type", "Deadline", "Version", "Last synced", edit ? "Visibility" : "Status"]}>
              {list.map((r) => (
                <tr key={r.id} className={TR} data-admin-record={r.id}>
                  <td className={TD}><Link href={`/discover/${r.id}`} className="font-medium text-text-accent hover:underline">{displayTitle(r.title, r.department, r.authority)}</Link><p className="t-caption text-text-secondary">{[r.refNo, r.source].filter(Boolean).join(" · ")}</p>{r.missingSince && <StatusPill tone="warning" className="mt-1">Missing since {when(r.missingSince)}</StatusPill>}</td>
                  <td className={TD}>{r.kind}</td><td className={TD}>{r.deadline || "—"}</td><td className={TD}>v{r.version}</td><td className={TD}>{when(r.lastSyncedAt)}</td>
                  <td className={TD}>
                    {r.hidden ? <StatusPill tone="neutral">Hidden</StatusPill> : <StatusPill tone="success">Shown</StatusPill>}
                    {r.hidden && r.hiddenNote && <p className="t-caption mt-1 text-text-secondary">{r.hiddenNote}</p>}
                    {edit && (
                      <form action={setHidden} className="mt-2 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="hide" value={r.hidden ? "0" : "1"} />
                        {!r.hidden && <input name="note" required minLength={3} maxLength={300} placeholder="Reason" aria-label="Reason for hiding" className="t-body-s h-9 w-36 rounded-ds-sm border border-border-strong px-2" />}
                        <button className={btnClass("secondary", "!min-h-9 !px-3")}>{r.hidden ? "Restore" : "Hide"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
            <Pager page={page} pages={Math.ceil(n / PER)} per={PER} total={n} href={(p) => `/admin/engine?${new URLSearchParams({ view: "records", ...(q && { q }), ...(kind && { kind }), ...(state && { state }), page: String(p) })}`} />
          </>
        )}
      </>
    );
  }

  if (view === "reports") {
    const status = sp.status === "closed" ? "closed" : "open";
    const list = await db.engineReport.findMany({ where: status === "open" ? { status: "open" } : { status: { not: "open" } }, orderBy: { createdAt: "desc" }, take: 100 });
    const recs = await db.engineRecord.findMany({ where: { id: { in: list.map((r) => r.recordId) } }, select: { id: true, title: true, department: true, authority: true } });
    const by = new Map(recs.map((r) => [r.id, r]));
    const who = await db.member.findMany({ where: { id: { in: list.map((r) => r.memberId) } }, select: { id: true, name: true } });
    const name = new Map(who.map((m) => [m.id, m.name]));
    return (
      <>
        {header}
        <QueueTabs items={[{ label: "Open", href: "/admin/engine?view=reports", active: status === "open" }, { label: "Closed", href: "/admin/engine?view=reports&status=closed", active: status === "closed" }]} />
        {!list.length ? <div className="mt-5"><EmptyState icon="flag" title={status === "open" ? "No open reports" : "No closed reports"}>Members report wrong deadlines, broken links or closed tenders from each record page.</EmptyState></div> : (
          <Table className="mt-5" min={900} head={["Record", "Report", "From", "Received", status === "open" && edit ? "Action" : "Outcome"]}>
            {list.map((r) => { const rec = by.get(r.recordId); return (
              <tr key={r.id} className={TR} data-report={r.id}>
                <td className={TD}>{rec ? <Link href={`/discover/${r.recordId}`} className="text-text-accent hover:underline">{displayTitle(rec.title, rec.department, rec.authority)}</Link> : r.recordId}</td>
                <td className={`${TD} whitespace-pre-line`}>{r.message}</td><td className={TD}>{name.get(r.memberId) ?? "Member"}</td><td className={TD}>{when(r.createdAt)}</td>
                <td className={TD}>{r.status === "open" && edit ? (
                  <form action={closeReport} className="flex flex-col gap-2"><input type="hidden" name="id" value={r.id} />
                    <input name="note" maxLength={500} placeholder="Note (optional)" aria-label="Note" className="t-body-s h-9 rounded-ds-sm border border-border-strong px-2" />
                    <span className="flex gap-2"><button name="status" value="resolved" className={btnClass("secondary", "!min-h-9 !px-3")}>Resolved</button><button name="status" value="dismissed" className={btnClass("ghost", "!min-h-9 !px-3")}>Dismiss</button></span>
                  </form>) : <><StatusPill tone={r.status === "resolved" ? "success" : "neutral"}>{r.status}</StatusPill>{r.note && <p className="t-caption mt-1 text-text-secondary">{r.note}</p>}</>}</td>
              </tr>); })}
          </Table>
        )}
      </>
    );
  }

  if (view === "sync") {
    const runs = await db.engineSyncRun.findMany({ orderBy: { id: "desc" }, take: 60 });
    return (
      <>
        {header}
        {!runs.length ? <EmptyState icon="refresh" title="No syncs yet">The first sync runs from the scheduled job or the Sync now button.</EmptyState> : (
          <Table min={1000} head={["Started", "Feed", "Trigger", "Status", "Fetched", "New", "Updated", "Unchanged", "Missing", "Failed", "Assets"]}>
            {runs.map((r) => {
              let failures: { id: string; error: string }[] = []; try { failures = JSON.parse(r.log); } catch {}
              return (
                <tr key={r.id} className={TR} data-run={r.id}>
                  <td className={TD}>{when(r.startedAt)}</td><td className={TD}>{r.feed}</td><td className={TD}>{r.trigger.startsWith("admin:") ? "Admin" : r.trigger}</td>
                  <td className={TD}><StatusPill tone={RUN_TONE[r.status] ?? "neutral"}>{r.status}</StatusPill>{r.error && <p className="t-caption mt-1 text-status-error">{r.error}</p>}
                    {failures.length > 0 && <details className="t-caption mt-1"><summary className="cursor-pointer text-text-accent">{failures.length} failed record{failures.length === 1 ? "" : "s"}</summary><ul className="mt-1 space-y-0.5">{failures.slice(0, 20).map((f) => <li key={f.id}><span className="font-mono">{f.id}</span>: {f.error}</li>)}</ul></details>}</td>
                  {[r.fetched, r.created, r.updated, r.unchanged, r.missing, r.failed, r.assets].map((n, j) => <td key={j} className={TD}>{n}</td>)}
                </tr>
              );
            })}
          </Table>
        )}
      </>
    );
  }

  const w = await getWeights();
  const total = Object.values(w).reduce((x, y) => x + y, 0);
  return (
    <>
      {header}
      <form action={saveWeights} className="flex max-w-[560px] flex-col gap-4" data-weights>
        <p className="t-body-m text-text-secondary">How much each factor counts when recommending records to members. The total does not have to be 100; scores are scaled. Community is never a ranking factor: community-specific schemes are matched only for members who agreed to scheme matching.</p>
        {(Object.keys(WEIGHT_LABELS) as (keyof Weights)[]).map((k) => (
          <label key={k} className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-4">
            <span className="t-body-m text-text-primary">{WEIGHT_LABELS[k]}</span>
            <input type="number" name={k} min={0} max={100} defaultValue={w[k]} disabled={!edit} className="t-body-m h-11 rounded-ds-md border border-border-strong px-3 tabular-nums" />
          </label>
        ))}
        <p className="t-body-s text-text-secondary">Current total: {total}</p>
        {edit && <div className="flex gap-3"><button className={btnClass("primary")}>Save weights</button><button name="useDefaults" value="1" className={btnClass("secondary")}>Reset to defaults</button></div>}
      </form>
    </>
  );
}
