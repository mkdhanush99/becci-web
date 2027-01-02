// One consortium for moderators: details, participants, documents, reports, full history and suspend/reinstate.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { when } from "@/lib/format";
import { growthDocs } from "@/lib/growth-server";
import { CON_STATUS, CON_TONE, MOD_MOVES, PART_STATUS, parseCaps, type ConStatus, type PartStatus } from "@/lib/consortium";
import { AdminHeader } from "@/design/admin-shell";
import { Facts } from "@/design/page-head";
import { Alert, StatusPill } from "@/design/ui";
import { CloseReport } from "../../exchange/[id]/AdminForms";
import { ConModForm } from "./ConModForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consortium" };

export default async function AdminConsortium({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("moderation", "see");
  const c = await db.consortium.findUnique({ where: { id: (await params).id } });
  if (!c) notFound();
  const done = (await searchParams).done;
  const [parts, events, docs, report, opp] = await Promise.all([
    db.consortiumMember.findMany({ where: { consortiumId: c.id }, orderBy: { createdAt: "asc" } }),
    db.consortiumEvent.findMany({ where: { consortiumId: c.id }, orderBy: { at: "desc" } }),
    growthDocs("consortium", c.id),
    db.moderationCase.findFirst({ where: { itemKind: "consortium", itemRef: c.id, source: "reported", status: "open" } }),
    c.opportunityId ? db.opportunity.findUnique({ where: { id: c.opportunityId }, select: { id: true, ref: true, title: true } }) : Promise.resolve(null),
  ]);
  const names = new Map((await db.member.findMany({ where: { id: { in: [c.leadId, ...parts.map((p) => p.memberId), ...events.map((e) => e.actorId)] } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const act = canAct(a.adminRole, "moderation");
  const status = c.status as ConStatus;
  const move = MOD_MOVES[status]?.[0];
  return (
    <>
      <p className="mb-2"><Link href="/admin/consortiums" className="t-label-m text-text-accent hover:underline">← Consortiums</Link></p>
      <AdminHeader title={c.name} lead={`${c.ref} · ${c.visibility === "open" ? "Visible to active members" : "Invitation only"}`} actions={<StatusPill tone={CON_TONE[status]}>{CON_STATUS[status]}</StatusPill>} />
      {done === "report_closed" && <div className="mb-6" data-decision-done><Alert tone="success" title="Report closed">The member report is closed and recorded in the audit log.</Alert></div>}
      {done && done in CON_STATUS && <div className="mb-6" data-decision-done><Alert tone="success" title="Decision recorded">{CON_STATUS[done as ConStatus]}. The lead and participants have been notified.</Alert></div>}
      {report && <Alert tone="error" title="Reported by members" className="mb-6"><span className="whitespace-pre-line">{report.reason}</span>{act && <div className="mt-3"><CloseReport id={c.id} kind="consortium" /></div>}</Alert>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section><h2 className="t-h4 mb-2">Purpose</h2><p className="t-body-m whitespace-pre-line">{c.purpose}</p></section>
          <Facts rows={[
            { k: "Lead", v: <Link href={`/admin/members/${c.leadId}`} className="text-text-accent hover:underline">{names.get(c.leadId) ?? "Member"}</Link> },
            { k: "Capabilities", v: parseCaps(c.capabilities).join(", ") || "—" }, { k: "Coverage", v: c.coverage || "—" }, { k: "Timeline", v: c.timeline || "—" },
            { k: "Exchange opportunity", v: opp ? <Link href={`/admin/exchange/${opp.id}`} className="text-text-accent hover:underline">{opp.ref} · {opp.title}</Link> : "—" },
            { k: "Documents", v: docs.length ? <ul>{docs.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="text-text-accent hover:underline">{d.label}</a>{!d.consentAt && " (not shared)"}</li>)}</ul> : "None" },
          ]} />
          <section><h2 className="t-h4 mb-2">Participants</h2>
            <ul className="t-body-s flex flex-col gap-2" data-admin-parts>{parts.map((p) => <li key={p.id} className="rounded-ds-md border border-border-default p-3"><span className="t-label-m">{names.get(p.memberId) ?? "Member"}</span> · {PART_STATUS[p.status as PartStatus] ?? p.status}{p.role && ` · ${p.role}`}{p.ackAt && <span className="text-text-secondary"> · acknowledged no commitment {when(p.ackAt)}</span>}</li>)}</ul>
          </section>
          <section><h2 className="t-h4 mb-2">History</h2>
            <ol className="t-body-s flex flex-col gap-2" data-admin-history>{events.map((e) => <li key={e.id}><span className="t-label-m">{e.action.startsWith("status:") ? CON_STATUS[e.action.slice(7) as ConStatus] ?? e.action : e.action.charAt(0).toUpperCase() + e.action.slice(1)}</span> · {names.get(e.actorId) ?? "BECCI"} · {when(e.at)}{e.note && <span className="block text-text-secondary">{e.action === "invited" || e.action.includes("request") || e.action === "removed participant" ? names.get(e.note) ?? "" : e.note}</span>}</li>)}</ol>
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          {act ? (move ? <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5"><h2 className="t-h4 mb-3">Moderation</h2><ConModForm id={c.id} to={move} label={move === "suspended" ? "Suspend consortium" : "Reinstate"} /></div>
            : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">No moderation decision is open for this status.</p>)
            : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">You can view this consortium. Decisions need the Moderate content permission.</p>}
        </aside>
      </div>
    </>
  );
}
