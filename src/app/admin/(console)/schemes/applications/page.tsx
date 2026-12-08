// Scheme application board (admin). One card per member and scheme, in its current stage. Behaviour stages come
// from recorded events; "Application submitted" and later only from a member or admin confirmation (source shown).
// Status changes need membership operations (act) and a reason; every change is in the audit trail.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { schemeCategory, SCHEME_CATEGORIES, isSchemeCategory } from "@/lib/scheme-category";
import { STAGES, STAGE_LABEL } from "@/lib/scheme-stages";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs } from "@/design/admin-list";
import { btnClass, cx } from "@/design/ui";
import { when } from "@/lib/format";
import { MoveForm } from "./MoveForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scheme applications" };
const PER_COLUMN = 50;
const SOURCE = (s: string) => (s === "admin" ? "admin" : s === "member" ? "member" : "");

export default async function SchemeApplicationsBoard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("operations", "see");
  const sp = await searchParams;
  const canMove = canAct(a.adminRole, "operations");
  const schemes = await db.scheme.findMany({ select: { id: true, name: true, fundingType: true }, orderBy: { name: "asc" } });
  const schemeId = sp.scheme && /^\d{1,9}$/.test(sp.scheme) ? Number(sp.scheme) : null;
  const category = isSchemeCategory(sp.category) ? sp.category : null;
  const chapterId = sp.chapter && /^\d{1,9}$/.test(sp.chapter) ? Number(sp.chapter) : null;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const ids = schemes.filter((s) => (!schemeId || s.id === schemeId) && (!category || schemeCategory(s.fundingType) === category)).map((s) => s.id);
  let memberScope: string[] | null = null;
  if (chapterId) memberScope = (await db.chapterMember.findMany({ where: { chapterId, status: "active" }, select: { memberId: true } })).map((m) => m.memberId);
  if (q) {
    const found = (await db.member.findMany({ where: { name: { contains: q } }, select: { id: true }, take: 500 })).map((m) => m.id);
    memberScope = memberScope ? memberScope.filter((x) => found.includes(x)) : found;
  }
  const where = { schemeId: { in: ids }, ...(memberScope ? { memberId: { in: memberScope } } : {}) };
  const [counts, chapters] = await Promise.all([
    db.schemeApplication.groupBy({ by: ["stage"], where, _count: true }),
    db.chapter.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const cols = await Promise.all(STAGES.map((st) => db.schemeApplication.findMany({ where: { ...where, stage: st }, orderBy: { updatedAt: "desc" }, take: PER_COLUMN })));
  const memberIds = [...new Set(cols.flat().map((c) => c.memberId))];
  const names = Object.fromEntries((await db.member.findMany({ where: { id: { in: memberIds } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const schemeName = Object.fromEntries(schemes.map((s) => [s.id, s.name]));
  const count = (st: string) => counts.find((c) => c.stage === st)?._count ?? 0;
  const total = counts.reduce((x, c) => x + c._count, 0);

  return (
    <>
      <AdminHeader title="Scheme applications" lead={`${total.toLocaleString("en-IN")} member–scheme journeys. Apply clicks and redirects are behaviour only; nobody is moved to “Application submitted” without a member or admin confirmation.`}
        actions={<Link href="/admin/analytics/schemes" className={btnClass("secondary")}>Scheme analytics</Link>} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4" data-filters>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Member name</span><input name="q" defaultValue={q} className="field t-body-s h-10 w-56 rounded-ds-sm border border-border-strong bg-bg-surface px-3" /></label>
        <label className="flex min-w-0 flex-col gap-1"><span className="t-caption text-text-secondary">Scheme</span>
          <select name="scheme" defaultValue={sp.scheme ?? ""} className="field t-body-s h-10 max-w-[280px] rounded-ds-sm border border-border-strong bg-bg-surface px-2"><option value="">All schemes</option>{schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Category</span>
          <select name="category" defaultValue={sp.category ?? ""} className="field t-body-s h-10 rounded-ds-sm border border-border-strong bg-bg-surface px-2"><option value="">All categories</option>{SCHEME_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Chapter</span>
          <select name="chapter" defaultValue={sp.chapter ?? ""} className="field t-body-s h-10 rounded-ds-sm border border-border-strong bg-bg-surface px-2"><option value="">All chapters</option>{chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <button className={btnClass("primary")}>Filter</button>
        {(q || schemeId || category || chapterId) && <Link href="/admin/schemes/applications" className={btnClass("ghost")}>Reset</Link>}
      </form>
      <div className="mb-4"><QueueTabs items={[{ label: "Schemes", href: "/admin/schemes", active: false }, { label: "Applications", href: "/admin/schemes/applications", active: true, count: total }]} /></div>

      <div className="-mx-4 overflow-x-auto px-4 pb-4 lg:-mx-0 lg:px-0" data-kanban>
        <div className="grid auto-cols-[236px] grid-flow-col gap-3">
          {STAGES.map((st, i) => (
            <section key={st} aria-labelledby={`col-${st}`} className={cx("flex min-h-[200px] flex-col gap-2 rounded-ds-lg border p-3", i >= 4 ? "border-signature-gold/40 bg-[#FBF8F1]" : "border-border-default bg-bg-subtle")} data-column={st}>
              <header className="flex items-baseline justify-between gap-2 px-1">
                <h2 id={`col-${st}`} className="t-label-m text-text-primary">{STAGE_LABEL[st]}</h2>
                <span className="t-label-m tabular-nums text-text-secondary" data-count={count(st)}>{count(st)}</span>
              </header>
              {i === 4 && <p className="t-caption px-1 text-text-tertiary">Confirmed by a member or admin</p>}
              {cols[i].map((c) => (
                <article key={c.id} className="rounded-ds-md border border-border-default bg-bg-surface p-3 shadow-[0_1px_0_rgba(8,26,48,0.04)]" data-card={c.id}>
                  <Link href={`/admin/members/${c.memberId}?tab=schemes`} className="t-label-m block truncate text-text-primary hover:text-text-accent hover:underline">{names[c.memberId] ?? "Member"}</Link>
                  <p className="t-caption line-clamp-2 text-text-secondary">{schemeName[c.schemeId] ?? `Scheme ${c.schemeId}`}</p>
                  <p className="t-caption mt-1 text-text-tertiary">
                    {when(c.updatedAt)}
                    {i >= 4 && SOURCE(c.stage === "approved" || c.stage === "rejected" ? c.outcomeSource : c.submittedSource) && ` · by ${SOURCE(c.stage === "approved" || c.stage === "rejected" ? c.outcomeSource : c.submittedSource)}`}
                    {c.reference && ` · ref ${c.reference}`}
                  </p>
                  {canMove && <MoveForm id={c.id} stage={c.stage} stages={STAGES} />}
                </article>
              ))}
              {count(st) > PER_COLUMN && <p className="t-caption px-1 text-text-tertiary">Showing the latest {PER_COLUMN} of {count(st)}. Filter to narrow down.</p>}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
