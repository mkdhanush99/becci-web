// One outcome for reviewers: claim, linked transaction, evidence, parties, history and the verification decision.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { assertMemberInScope } from "@/lib/jurisdiction-server";
import { day, when } from "@/lib/format";
import { inr } from "@/lib/growth-policy";
import { growthDocs } from "@/lib/growth-server";
import { OUT_SOURCES, OUT_STATUS, OUT_TONE, OUT_TYPES, REVIEW_LABEL, REVIEW_MOVES, reviewConflict, type OutStatus } from "@/lib/impact";
import { AdminHeader } from "@/design/admin-shell";
import { Facts } from "@/design/page-head";
import { Alert, StatusPill } from "@/design/ui";
import { ReviewForm } from "./ReviewForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Outcome" };

export default async function AdminOutcome({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const o = await db.businessOutcome.findUnique({ where: { id: (await params).id } });
  if (!o) notFound();
  await assertMemberInScope(a, o.memberId, "outcome");
  const done = (await searchParams).done;
  const parties: string[] = JSON.parse(o.parties || "[]");
  const [links, docs, events] = await Promise.all([db.outcomeLink.findMany({ where: { outcomeId: o.id } }), growthDocs("outcome", o.id), db.outcomeEvent.findMany({ where: { outcomeId: o.id }, orderBy: { at: "desc" } })]);
  const names = new Map((await db.member.findMany({ where: { id: { in: [o.memberId, ...parties, ...events.map((e) => e.actorId)] } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const s = o.status as OutStatus;
  const conflict = reviewConflict(a.id, o);
  const moves = (REVIEW_MOVES[s] ?? []).map((k) => [k, REVIEW_LABEL[k] ?? k] as [string, string]);
  return (
    <>
      <p className="mb-2"><Link href="/admin/business-impact?view=queue" className="t-label-m text-text-accent hover:underline">← Business impact</Link></p>
      <AdminHeader title={o.title} lead={`${o.ref} · ${OUT_TYPES[o.type as keyof typeof OUT_TYPES]} · ${OUT_SOURCES[o.source as keyof typeof OUT_SOURCES]}`} actions={<StatusPill tone={OUT_TONE[s]}>{OUT_STATUS[s]}</StatusPill>} />
      {done && done in OUT_STATUS && <div className="mb-6" data-decision-done><Alert tone="success" title="Decision recorded">{OUT_STATUS[done as OutStatus]}. The member has been notified.</Alert></div>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section><h2 className="t-h4 mb-2">What happened</h2><p className="t-body-m whitespace-pre-line">{o.details || "—"}</p></section>
          <Facts rows={[
            { k: "Member", v: <Link href={`/admin/members/${o.memberId}`} className="text-text-accent hover:underline">{names.get(o.memberId) ?? "Member"}</Link> },
            { k: "Date", v: o.outcomeDate ? day(new Date(o.outcomeDate)) : "—" },
            { k: "Linked transaction", v: links.length ? links.map((l) => <span key={l.id} className="block">{l.label}</span>) : "None (member's own business)" },
            { k: "Other members involved", v: parties.length ? parties.map((p) => names.get(p) ?? "Member").join(", ") : "—" },
            { k: "Other business", v: o.counterparty || "—" },
            { k: "Claimed value", v: inr(o.value) }, { k: "Claimed jobs", v: String(o.jobs) }, { k: "Claimed new customers", v: String(o.customers) },
            ...(s === "verified" ? [{ k: "Verified", v: `${inr(o.verifiedValue)} · ${o.verifiedJobs} jobs` }] : []),
            { k: "Location and sector", v: [o.district, o.state, o.industry].filter(Boolean).join(" · ") || "—" },
            { k: "Evidence described", v: o.evidenceNote || "—" },
            { k: "Evidence files", v: docs.length ? <ul>{docs.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="text-text-accent hover:underline">{d.label}</a></li>)}</ul> : "None" },
          ]} />
          <section><h2 className="t-h4 mb-2">History</h2>
            <ol className="t-body-s flex flex-col gap-2" data-admin-history>{events.map((e) => <li key={e.id}><span className="t-label-m">{e.to !== e.from ? OUT_STATUS[e.to as OutStatus] ?? e.to : e.note}</span> · {names.get(e.actorId) ?? "—"} · {when(e.at)}{e.to !== e.from && e.note && <span className="block text-text-secondary">{e.note}</span>}</li>)}</ol>
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          {!canAct(a.adminRole, "operations") ? <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">You can view this outcome. Decisions need the Membership operations permission.</p>
            : conflict ? <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary" data-conflict>You are involved in this outcome, so another reviewer must decide it.</p>
            : moves.length ? <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5"><h2 className="t-h4 mb-3">Verification</h2><ReviewForm id={o.id} moves={moves} claimed={{ value: o.value, jobs: o.jobs }} /></div>
            : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">No decision is open for this status.</p>}
        </aside>
      </div>
    </>
  );
}
