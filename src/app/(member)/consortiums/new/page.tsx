import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ACT_DENIED, mayAct } from "@/lib/growth-policy";
import { NO_COMMITMENT } from "@/lib/consortium";
import { LIVE, canView, effectiveStatus } from "@/lib/exchange-opportunity";
import { Alert, MemberPage } from "@/design/ui";
import { ConsortiumForm } from "../ConsortiumForm";

export const metadata: Metadata = { title: "Propose a consortium" };

export default async function NewConsortium({ searchParams }: { searchParams: Promise<{ opportunity?: string }> }) {
  const me = await requireMember();
  if (!mayAct(me)) return <MemberPage crumb="Consortiums" back="/consortiums" title="Propose a consortium"><Alert tone="info" title="Active membership needed">{ACT_DENIED}</Alert></MemberPage>;
  const oid = (await searchParams).opportunity;
  const o = oid ? await db.opportunity.findUnique({ where: { id: oid } }) : null;
  const responded = !!(o && (await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: o.id, memberId: me.id } } })));
  const opp = o && canView(o, { id: me.id, active: true, responded }) && LIVE.includes(effectiveStatus(o)) ? { id: o.id, title: `${o.ref} · ${o.title}` } : null;
  return (
    <MemberPage crumb="Consortiums" back="/consortiums" title="Propose a consortium" lead="Describe the opportunity and the capabilities you need. You can invite members once it is created.">
      <div className="max-w-[760px]"><ConsortiumForm isNew opportunity={opp} notice={NO_COMMITMENT} init={opp ? { name: "", purpose: "", capabilities: o!.capability, coverage: [o!.district, o!.state].filter(Boolean).join(", ") } : {}} /></div>
    </MemberPage>
  );
}
