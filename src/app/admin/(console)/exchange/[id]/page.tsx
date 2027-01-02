// One opportunity for moderators: full details, documents, responses (metadata), reports, history and decisions.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { day, when } from "@/lib/format";
import { istDate } from "@/lib/growth-policy";
import { growthDocs } from "@/lib/growth-server";
import { MOD_LABEL, MOD_MOVES, OPP_CATEGORIES, OPP_STATUS, OPP_TONE, SOURCE_LABEL, effectiveStatus, type OppStatus } from "@/lib/exchange-opportunity";
import { AdminHeader } from "@/design/admin-shell";
import { Facts } from "@/design/page-head";
import { Alert, StatusPill } from "@/design/ui";
import { CloseReport, ModerateForm, OfficialForm } from "./AdminForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Opportunity" };

export default async function AdminOpportunity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("moderation", "see");
  const o = await db.opportunity.findUnique({ where: { id: (await params).id } });
  if (!o) notFound();
  const done = (await searchParams).done;
  const [docs, responses, events, report] = await Promise.all([
    growthDocs("opportunity", o.id),
    db.opportunityResponse.findMany({ where: { opportunityId: o.id }, orderBy: { createdAt: "asc" } }),
    db.opportunityEvent.findMany({ where: { opportunityId: o.id }, orderBy: { at: "desc" } }),
    db.moderationCase.findFirst({ where: { itemKind: "opportunity", itemRef: o.id, source: "reported", status: "open" } }),
  ]);
  const ids = [o.ownerId, ...responses.map((r) => r.memberId), ...events.map((e) => e.actorId)];
  const names = new Map((await db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, memberNo: true } })).map((m) => [m.id, m.name]));
  const s = effectiveStatus(o, istDate());
  const act = canAct(a.adminRole, "moderation");
  const moves = (MOD_MOVES[o.status as OppStatus] ?? []).map((k) => [k, k === "published" && o.status === "suspended" ? "Reinstate" : MOD_LABEL[k] ?? k] as [string, string]);
  return (
    <>
      <p className="mb-2"><Link href="/admin/exchange" className="t-label-m text-text-accent hover:underline">← Opportunity Exchange</Link></p>
      <AdminHeader title={o.title} lead={`${o.ref} · ${OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category} · ${SOURCE_LABEL(o)}`} actions={<StatusPill tone={OPP_TONE[s]}>{OPP_STATUS[s]}</StatusPill>} />
      {done === "report_closed" && <div className="mb-6" data-decision-done><Alert tone="success" title="Report closed">The member report is closed and recorded in the audit log.</Alert></div>}
      {done && done in OPP_STATUS && <div className="mb-6" data-decision-done><Alert tone="success" title="Decision recorded">{OPP_STATUS[done as OppStatus]}. The owner has been notified.</Alert></div>}
      {report && <Alert tone="error" title="Reported by members" className="mb-6"><span className="whitespace-pre-line">{report.reason}</span>{act && <div className="mt-3"><CloseReport id={o.id} kind="opportunity" /></div>}</Alert>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section><h2 className="t-h4 mb-2">Description</h2><p className="t-body-m whitespace-pre-line">{o.description || "—"}</p>{o.eligibility && <><h3 className="t-label-m mt-4">Eligibility</h3><p className="t-body-m whitespace-pre-line">{o.eligibility}</p></>}</section>
          <Facts rows={[
            { k: "Owner", v: <Link href={`/admin/members/${o.ownerId}`} className="text-text-accent hover:underline">{names.get(o.ownerId) ?? "Member"}</Link> },
            { k: "Business", v: o.organisation || "—" }, { k: "Industry", v: o.industry || "—" }, { k: "Capability", v: o.capability || "—" },
            { k: "Location", v: [o.location, o.district, o.state].filter(Boolean).join(", ") || "—" }, { k: "Estimate", v: o.estimate || "—" },
            { k: "Closes", v: o.closesOn ? day(o.closesOn) : "—" }, { k: "Visibility", v: o.visibility === "active" ? "Active members only" : "All members" },
            { k: "Source", v: o.source === "external" ? <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-text-accent hover:underline">{o.sourceUrl}</a> : "Member's own" },
            { k: "Documents", v: docs.length ? <ul>{docs.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="text-text-accent hover:underline">{d.label}</a>{!d.consentAt && " (not shared with members)"}</li>)}</ul> : "None" },
          ]} />
          <section><h2 className="t-h4 mb-2">Responses ({responses.length})</h2>
            {responses.length ? <ul className="t-body-s flex flex-col gap-2">{responses.map((r) => <li key={r.id} className="rounded-ds-md border border-border-default p-3"><span className="t-label-m">{names.get(r.memberId) ?? "Member"}</span> · {r.kind} · {r.status} · {when(r.createdAt)}<p className="mt-1 whitespace-pre-line text-text-secondary">{r.message}</p></li>)}</ul> : <p className="t-body-s text-text-secondary">No responses.</p>}
          </section>
          <section><h2 className="t-h4 mb-2">History</h2>
            <ol className="t-body-s flex flex-col gap-2" data-admin-history>{events.map((e) => <li key={e.id}><span className="t-label-m">{e.to && e.to !== e.from ? OPP_STATUS[e.to as OppStatus] ?? e.to : e.note}</span> · {names.get(e.actorId) ?? (e.actorId === "system" ? "System" : "—")} · {when(e.at)}{e.to !== e.from && e.note && <span className="block text-text-secondary">{e.note}</span>}</li>)}</ol>
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          {act ? (<>
            {moves.length > 0 ? <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5"><h2 className="t-h4 mb-3">Moderation</h2><ModerateForm id={o.id} moves={moves} /></div>
              : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">No moderation decision is open for this status.</p>}
            <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5"><h2 className="t-h4 mb-3">Official verification</h2><OfficialForm id={o.id} verified={o.officialVerified} note={o.verifiedNote} /></div>
          </>) : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">You can view this opportunity. Decisions need the Moderate content permission.</p>}
        </aside>
      </div>
    </>
  );
}
