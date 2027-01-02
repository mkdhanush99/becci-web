import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { ACT_DENIED, istDate, mayAct } from "@/lib/growth-policy";
import { Alert, MemberPage } from "@/design/ui";
import { OutcomeForm } from "../OutcomeForm";
import { formSources } from "../form-data";

export const metadata: Metadata = { title: "Record an outcome" };

export default async function NewOutcome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMember();
  if (!mayAct(me)) return <MemberPage crumb="Impact Ledger" back="/impact" title="Record an outcome"><Alert tone="info" title="Active membership needed">{ACT_DENIED}</Alert></MemberPage>;
  const sp = await searchParams;
  const sources = await formSources(me.id);
  // Pre-select a transaction passed from a consortium, referral, enquiry or Exchange response, if it is eligible.
  const pre = (["consortium", "referral", "enquiry", "opportunity"] as const).map((k) => sources.find((s) => s.kind === k && s.ref === sp[k])).find(Boolean);
  return (
    <MemberPage crumb="Impact Ledger" back="/impact" title="Record a business outcome" lead="Record what BECCI helped you achieve. Submit it with evidence and BECCI verifies it.">
      <div className="max-w-[760px]"><OutcomeForm today={istDate()} docCount={0} sources={sources} init={pre ? { source: pre.kind, sourceRef: pre.ref, type: pre.kind === "consortium" ? "supply" : "" } : {}} /></div>
    </MemberPage>
  );
}
