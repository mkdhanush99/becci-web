import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { mayAct, ACT_DENIED } from "@/lib/growth-policy";
import { primaryBusiness } from "@/lib/business-server";
import { Alert, MemberPage } from "@/design/ui";
import { OpportunityForm } from "../OpportunityForm";
import { formOptions } from "../form-data";

export const metadata: Metadata = { title: "Publish an opportunity" };

export default async function NewOpportunity() {
  const me = await requireMember();
  if (!mayAct(me)) return <MemberPage crumb="Opportunity Exchange" back="/exchange" title="Publish an opportunity"><Alert tone="info" title="Active membership needed">{ACT_DENIED}</Alert></MemberPage>;
  const biz = await primaryBusiness(me.id);
  return (
    <MemberPage crumb="Opportunity Exchange" back="/exchange" title="Publish an opportunity" lead="Describe a real opportunity. BECCI reviews it before members can see it.">
      <div className="max-w-[760px]"><OpportunityForm init={{ organisation: biz?.name ?? "" }} docs={[]} {...formOptions()} /></div>
    </MemberPage>
  );
}
