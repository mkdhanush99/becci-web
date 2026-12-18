import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { EDITABLE } from "@/lib/exchange-opportunity";
import { growthDocs } from "@/lib/growth-server";
import { Alert, MemberPage } from "@/design/ui";
import { OpportunityForm } from "../../OpportunityForm";
import { formOptions } from "../../form-data";

export const metadata: Metadata = { title: "Edit opportunity" };

export default async function EditOpportunity({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const o = await db.opportunity.findUnique({ where: { id: (await params).id } });
  if (!o || o.ownerId !== me.id) notFound();
  if (!EDITABLE.includes(o.status as never)) return <MemberPage crumb="Opportunity" back={`/exchange/${o.id}`} title="Edit opportunity"><Alert tone="info" title="Not editable">Only drafts and opportunities waiting for your clarification can be edited.</Alert></MemberPage>;
  const docs = await growthDocs("opportunity", o.id);
  const init = Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return (
    <MemberPage crumb="Opportunity" back={`/exchange/${o.id}`} title="Edit opportunity" lead={o.ref}>
      <div className="flex max-w-[760px] flex-col gap-6">
        {o.status === "info_required" && <Alert tone="warning" title="BECCI asks for a clarification">{o.statusNote}</Alert>}
        <OpportunityForm init={init} docs={docs.map((d) => d.label)} {...formOptions()} />
      </div>
    </MemberPage>
  );
}
