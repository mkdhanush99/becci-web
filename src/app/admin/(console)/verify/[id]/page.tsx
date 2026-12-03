// One verification request: the document (opened through an audited route), the number as submitted and as it is on
// the business now, the optional register lookup, earlier requests, and the decision.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { REGISTER_CHECK, V_STATUS, V_TONE, label, reviewView, type VStatus } from "@/lib/verification";
import { day, when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { Alert, Icon, StatusPill } from "@/design/ui";
import { DecisionForm, RegisterCheck } from "../ReviewForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verification request" };
const DONE: Record<string, string> = { approve: "Approved. The badge is on the member's Passport and they were emailed.", reupload: "The member was asked for a new document.", reject: "Rejected. The member was emailed the reason.", revoke: "Badge withdrawn. The member was emailed the reason." };

export default async function VerifyRequest({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("operations", "see");
  const act = canAct(a.adminRole, "operations");
  const v = await reviewView((await params).id);
  const done = (await searchParams).done;
  const back = <Link href="/admin/verify" className="t-label-m mb-3 flex min-h-11 w-fit items-center gap-1 text-text-secondary hover:text-text-primary"><Icon name="arrow-left" size={18} />Verification centre</Link>;
  if (!v) return <>{back}<AdminHeader title="Request not found" /></>;
  const { r } = v;
  const status = r.status as VStatus;
  let check: { title: string; status: string; active: boolean; at: string } | null = null;
  try { check = r.check ? JSON.parse(r.check) : null; } catch { /* ignore */ }
  const isPdf = v.doc?.file.endsWith(".pdf");
  const src = `/api/verification/${r.id}/doc`;

  return (
    <>
      {back}
      <AdminHeader title={`${label(r.kind)} · ${v.b?.name ?? "Business"}`} lead={`${r.ref} · sent ${when(r.createdAt)}`}
        sub={<div className="mt-2"><StatusPill tone={V_TONE[status]}>{V_STATUS[status]}</StatusPill></div>} />
      {done && DONE[done] && <Alert tone="success" title="Saved" className="mb-6">{DONE[done]}</Alert>}
      {r.note && status !== "submitted" && <Alert tone={status === "approved" ? "success" : "warning"} title="Reason given to the member" className="mb-6">{r.note}</Alert>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label="Document" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-text-primary">Document</h2><a href={src} target="_blank" rel="noreferrer" className="t-label-m text-text-accent hover:underline">Open in a new tab</a></div>
          {v.doc ? (isPdf
            ? <iframe src={src} title="Verification document" className="h-[70vh] w-full rounded-ds-lg border border-border-default bg-bg-surface" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={src} alt="Verification document" className="w-full rounded-ds-lg border border-border-default bg-bg-surface" />)
            : <Alert tone="error" title="Document missing" />}
          <p className="t-caption mt-2 text-text-secondary">Opening the document is recorded in the audit log.</p>
        </section>
        <aside className="flex flex-col gap-6">
          <dl className="t-body-m grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <dt className="text-text-secondary">Member</dt><dd>{v.m ? <Link href={`/admin/members/${v.m.id}`} className="text-text-accent hover:underline">{v.m.name}</Link> : "—"}</dd>
            <dt className="text-text-secondary">Business</dt><dd className="break-words">{v.b?.name ?? "—"}{v.b?.constitution ? <span className="text-text-secondary"> · {v.b.constitution}</span> : null}{v.b?.archived ? " (archived)" : ""}</dd>
            <dt className="text-text-secondary">Submitted</dt><dd className="break-all font-mono">{v.submitted || "—"}</dd>
            <dt className="text-text-secondary">On record now</dt><dd className="break-all font-mono">{v.current ?? "removed"} {v.matches ? <StatusPill tone="success">Same</StatusPill> : <StatusPill tone="error">Changed</StatusPill>}</dd>
            {v.verified && <><dt className="text-text-secondary">Badge</dt><dd>{label(r.kind)} verified · {day(v.verified.at)}</dd></>}
          </dl>
          {REGISTER_CHECK[r.kind as keyof typeof REGISTER_CHECK] && (
            <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <h2 className="t-h3 text-text-primary">Government register</h2>
              {check ? <p className="t-body-s text-text-primary">{check.title} · {check.status} <StatusPill tone={check.active ? "success" : "warning"}>{check.active ? "Active" : "Not active"}</StatusPill><span className="t-caption block text-text-secondary">Looked up {when(check.at)}</span></p> : <p className="t-body-s text-text-secondary">Optional. Compare the name and status with the document.</p>}
              {act && status === "submitted" && <RegisterCheck id={r.id} />}
            </div>
          )}
          {act && (status === "submitted" || status === "approved") && <DecisionForm id={r.id} approved={status === "approved"} />}
          {v.history.length > 0 && (
            <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <h2 className="t-h3 mb-2 text-text-primary">Earlier requests</h2>
              <ul className="t-body-s flex flex-col gap-2">{v.history.map((h) => <li key={h.id}><Link href={`/admin/verify/${h.id}`} className="text-text-accent hover:underline">{h.ref}</Link> · {V_STATUS[h.status as VStatus]} · {day(h.reviewedAt ?? h.createdAt)}{h.note && <span className="block text-text-secondary">{h.note}</span>}</li>)}</ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
