import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { istDate } from "@/lib/growth-policy";
import { EDITABLE, type OutStatus } from "@/lib/impact";
import { Alert, MemberPage } from "@/design/ui";
import { OutcomeForm } from "../../OutcomeForm";
import { formSources } from "../../form-data";

export const metadata: Metadata = { title: "Edit outcome" };

export default async function EditOutcome({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ docerr?: string }> }) {
  const me = await requireMember();
  const o = await db.businessOutcome.findUnique({ where: { id: (await params).id } });
  if (!o || o.memberId !== me.id) notFound();
  const docerr = (await searchParams).docerr;
  if (!EDITABLE.includes(o.status as OutStatus)) return <MemberPage crumb="Outcome" back={`/impact/${o.id}`} title="Edit outcome"><Alert tone="info" title="Not editable">Only drafts and outcomes BECCI asked you to clarify can be edited.</Alert></MemberPage>;
  const [link, docs, sources] = await Promise.all([db.outcomeLink.findFirst({ where: { outcomeId: o.id, kind: o.source } }), db.growthDocument.count({ where: { scope: "outcome", scopeId: o.id } }), formSources(me.id)]);
  const init = { id: o.id, type: o.type, title: o.title, details: o.details, outcomeDate: o.outcomeDate, value: o.value ? String(o.value) : "", jobs: o.jobs ? String(o.jobs) : "", customers: o.customers ? String(o.customers) : "", counterparty: o.counterparty, source: o.source, sourceRef: link?.ref ?? "", evidenceNote: o.evidenceNote };
  return (
    <MemberPage crumb="Outcome" back={`/impact/${o.id}`} title="Edit outcome" lead={o.ref}>
      <div className="flex max-w-[760px] flex-col gap-6">
        {docerr && <div data-docerr><Alert tone="warning" title="Saved as a draft, but the evidence file was not attached">{docerr.slice(0, 200)}</Alert></div>}
        {o.status === "info_required" && o.reviewNote && <Alert tone="warning" title="BECCI asks for a clarification">{o.reviewNote}</Alert>}
        <OutcomeForm init={init} sources={sources} today={istDate()} docCount={docs} />
      </div>
    </MemberPage>
  );
}
