"use client";
// Propose or edit a consortium.
import { useActionState } from "react";
import { ValueButton } from "@/design/ConfirmSubmit";
import { Alert, FieldShell, SelectField, TextField, TrustNote, inputClass } from "@/design/ui";
import { saveConsortium, type CState } from "./actions";

export function ConsortiumForm({ init, opportunity, isNew, notice }: { init: Record<string, string>; opportunity: { id: string; title: string } | null; isNew: boolean; notice: string }) {
  const [st, act, pending] = useActionState(saveConsortium, null as CState);
  const v = { ...init, ...(st?.values ?? {}) };
  const f = st?.fields ?? {};
  return (
    <form action={act} key={JSON.stringify(st?.values ?? {})} className="flex flex-col gap-6" noValidate data-con-form>
      <input type="hidden" name="id" value={v.id ?? ""} />
      <input type="hidden" name="opportunityId" value={v.opportunityId ?? opportunity?.id ?? ""} />
      {st?.error && <Alert tone="error" title="Not saved">{st.error}</Alert>}
      {opportunity && <Alert tone="info" title="For an Exchange opportunity">{opportunity.title}</Alert>}
      {f.opportunityId && <Alert tone="error" title="Opportunity">{f.opportunityId}</Alert>}
      <TextField id="name" label="Consortium name" defaultValue={v.name} error={f.name} maxLength={120} hint="For example: Warangal spice distribution alliance" />
      <FieldShell id="purpose" label="Purpose" error={f.purpose} hint="The business you want to pursue together and why it needs more than one company.">
        <textarea id="purpose" name="purpose" defaultValue={v.purpose} maxLength={3000} className={inputClass(!!f.purpose) + " min-h-32"} />
      </FieldShell>
      <FieldShell id="capabilities" label="Required capabilities" error={f.capabilities} hint="One per line, for example: Cold storage, Last-mile delivery, FSSAI licence.">
        <textarea id="capabilities" name="capabilities" defaultValue={v.capabilities} maxLength={1200} className={inputClass(!!f.capabilities) + " min-h-28"} />
      </FieldShell>
      <div className="grid gap-5 md:grid-cols-2">
        <TextField id="coverage" label="Geographic coverage" required={false} defaultValue={v.coverage} maxLength={200} hint="For example: Warangal and Hanumakonda districts" />
        <TextField id="timeline" label="Expected timeline" required={false} defaultValue={v.timeline} maxLength={200} hint="For example: Formed by January, supplies from March" />
      </div>
      <SelectField id="visibility" label="Who can see it" options={[{ value: "open", label: "Active members can find it and ask to join" }, { value: "invite", label: "Only members I invite" }]} defaultValue={v.visibility || "open"} error={f.visibility} />
      <TrustNote>{notice}</TrustNote>
      {isNew && <label className="t-body-s flex items-start gap-3"><input type="checkbox" name="ack" className="mt-0.5 size-5" />I understand this. Participants will make their own agreements.</label>}
      {f.ack && <p className="t-caption text-status-error">{f.ack}</p>}
      <div className="flex flex-wrap gap-3">
        {isNew ? <>
          <ValueButton name="intent" value="open" disabled={pending}>Create and open for participants</ValueButton>
          <ValueButton name="intent" value="draft" variant="secondary" disabled={pending}>Save as draft</ValueButton>
        </> : <ValueButton name="intent" value="save" disabled={pending}>Save changes</ValueButton>}
      </div>
    </form>
  );
}
