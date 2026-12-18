// One community verification request: the declaration, the master-list entry and its source, the certificate
// (opened through an audited route), the history, and the decision.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { assertMemberInScope } from "@/lib/jurisdiction-server";
import { canAct } from "@/lib/admin-roles";
import { CV_STATUS, CV_TONE, NOTE_REQUIRED, OFFICER_MOVES, type CvStatus } from "@/lib/community-verification";
import { day, when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { Alert, Icon, StatusPill } from "@/design/ui";
import { CommunityDecision } from "../DecisionForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Community verification request" };

export default async function CommunityRequest({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const act = canAct(a.adminRole, "operations");
  const id = (await params).id;
  const done = (await searchParams).done;
  const back = <Link href="/admin/community-verify" className="t-label-m mb-3 flex min-h-11 w-fit items-center gap-1 text-text-secondary hover:text-text-primary"><Icon name="arrow-left" size={18} />Community verification</Link>;
  const r = await db.communityVerification.findUnique({ where: { id }, include: { events: { orderBy: { at: "asc" } } } });
  if (!r) return <>{back}<AdminHeader title="Request not found" /></>;
  await assertMemberInScope(a, r.memberId, `community verification ${r.ref}`);
  const [m, c, doc, earlier] = await Promise.all([
    db.member.findUnique({ where: { id: r.memberId }, select: { id: true, name: true } }),
    r.communityId ? db.community.findUnique({ where: { id: r.communityId } }) : null,
    r.docId ? db.document.findUnique({ where: { id: r.docId } }) : null,
    db.communityVerification.findMany({ where: { memberId: r.memberId, id: { not: r.id } }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const ds = c?.datasetId ? await db.communityDataset.findUnique({ where: { id: c.datasetId } }) : null;
  const actors = await db.member.findMany({ where: { id: { in: r.events.map((e) => e.actorId).filter(Boolean) } }, select: { id: true, name: true } });
  const who = new Map(actors.map((x) => [x.id, x.name]));
  const status = r.status as CvStatus;
  const moves = OFFICER_MOVES[status] ?? [];
  const src = `/api/community-verify/${r.id}/doc`;
  const isPdf = doc?.file.endsWith(".pdf");

  return (
    <>
      {back}
      <AdminHeader title={`${r.declared || "Community"} · ${m?.name ?? "Member"}`} lead={`${r.ref} · sent ${when(r.createdAt)}`}
        sub={<div className="mt-2"><StatusPill tone={CV_TONE[status]}>{CV_STATUS[status]}</StatusPill></div>} />
      {done && <Alert tone="success" title="Saved" className="mb-6">Status is now “{CV_STATUS[done as CvStatus] ?? done}”. The member was notified.</Alert>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label="Certificate" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-text-primary">Certificate</h2>{doc && <a href={src} target="_blank" rel="noreferrer" className="t-label-m text-text-accent hover:underline">Open in a new tab</a>}</div>
          {doc ? (isPdf
            ? <iframe src={src} title="Community certificate" className="h-[70vh] w-full rounded-ds-lg border border-border-default bg-bg-surface" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={src} alt="Community certificate" className="w-full rounded-ds-lg border border-border-default bg-bg-surface" />)
            : <Alert tone="error" title="Document missing" />}
          <p className="t-caption mt-2 text-text-secondary">Opening the certificate is recorded in the audit log.</p>
        </section>
        <aside className="flex flex-col gap-6">
          <dl className="t-body-m grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-cv-facts>
            <dt className="text-text-secondary">Member</dt><dd>{m ? <Link href={`/admin/members/${m.id}`} className="text-text-accent hover:underline">{m.name}</Link> : "—"}</dd>
            <dt className="text-text-secondary">Declared</dt><dd className="break-words">{r.declared || "—"} <span className="t-caption block text-text-secondary">Self-declared by the member</span></dd>
            <dt className="text-text-secondary">State</dt><dd>{r.state || "—"}</dd>
            <dt className="text-text-secondary">Master list</dt><dd className="break-words">{c ? <>{[c.centralObc && "Central OBC", c.stateBc && "State BC"].filter(Boolean).join(" · ") || "Listed"}{c.entryNo && <> · entry {c.entryNo}</>}{c.reference && <span className="t-caption block text-text-secondary">{c.reference}</span>}</> : "Not in the master list (typed by the member)"}</dd>
            <dt className="text-text-secondary">List source</dt><dd className="break-words" data-cv-source>{ds ? <>{ds.title}<span className="t-caption block text-text-secondary">{ds.sourceKind === "official" ? "Official government source" : "Secondary source — not yet re-verified against the official list"}{ds.version && ` · ${ds.version}`} · imported {day(ds.importedAt)}</span></> : "—"}</dd>
          </dl>
          {r.note && <Alert tone={status === "verified" ? "success" : "warning"} title="Last note to the member">{r.note}</Alert>}
          {act && moves.length > 0 && <CommunityDecision id={r.id} moves={moves} needNote={NOTE_REQUIRED} />}
          <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 mb-2 text-text-primary">History</h2>
            <ol className="t-body-s flex flex-col gap-2" data-cv-history>{r.events.map((e) => <li key={e.id}><StatusPill tone={CV_TONE[e.status as CvStatus]}>{CV_STATUS[e.status as CvStatus]}</StatusPill> <span className="text-text-secondary">{when(e.at)} · {who.get(e.actorId) ?? "—"}</span>{e.note && <span className="block">{e.note}</span>}</li>)}</ol>
          </div>
          {earlier.length > 0 && (
            <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <h2 className="t-h3 mb-2 text-text-primary">Earlier requests</h2>
              <ul className="t-body-s flex flex-col gap-2">{earlier.map((h) => <li key={h.id}><Link href={`/admin/community-verify/${h.id}`} className="text-text-accent hover:underline">{h.ref}</Link> · {CV_STATUS[h.status as CvStatus]} · {day(h.reviewedAt ?? h.createdAt)}</li>)}</ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
