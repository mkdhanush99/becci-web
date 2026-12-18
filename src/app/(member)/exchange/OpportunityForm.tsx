"use client";
// Publish / edit an opportunity. Save as draft (title only) or submit for BECCI review (every field checked on the server).
import { useActionState, useState } from "react";
import { ValueButton } from "@/design/ConfirmSubmit";
import { Alert, FieldShell, SelectField, TextField, TrustNote, inputClass } from "@/design/ui";
import { saveOpportunity, type FState } from "./actions";

type Opt = { value: string; label: string };
export type OppInit = Record<string, string>;

export function OpportunityForm({ init, categories, states, industries, districts, docs }: {
  init: OppInit; categories: Opt[]; states: string[]; industries: string[]; districts: Record<string, string[]>; docs: string[];
}) {
  const [st, act, pending] = useActionState(saveOpportunity, null as FState);
  const v = { ...init, ...(st?.values ?? {}) };
  const f = st?.fields ?? {};
  const [state, setState] = useState(v.state ?? "");
  const [source, setSource] = useState(v.source || "member");
  const ta = (err?: string) => inputClass(!!err) + " min-h-32";
  return (
    <form action={act} key={JSON.stringify(st?.values ?? {})} className="flex flex-col gap-8" noValidate data-opp-form>
      <input type="hidden" name="id" value={v.id ?? ""} />
      {st?.error && <Alert tone="error" title="Not saved">{st.error}</Alert>}

      <fieldset className="flex flex-col gap-5">
        <legend className="t-h4 mb-4 text-text-primary">The opportunity</legend>
        <TextField id="title" label="Opportunity title" defaultValue={v.title} error={f.title} maxLength={140} hint="For example: Distributors wanted for packaged spices in Warangal district" />
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField id="category" label="Category" options={categories} placeholder="Choose" defaultValue={v.category} error={f.category} />
          <SelectField id="industry" label="Industry" options={industries} placeholder="Choose" defaultValue={v.industry} error={f.industry} />
        </div>
        <FieldShell id="description" label="Description" error={f.description} hint="What is offered or needed, the scale and the terms you can share. No phone numbers or email addresses.">
          <textarea id="description" name="description" defaultValue={v.description} maxLength={4000} aria-invalid={!!f.description || undefined} className={ta(f.description)} />
        </FieldShell>
        <TextField id="capability" label="Required capability" defaultValue={v.capability} error={f.capability} maxLength={300} hint="For example: FSSAI-licensed warehouse, 2 delivery vehicles" />
        <div className="grid gap-5 md:grid-cols-2">
          <TextField id="estimate" label="Estimated quantity or value" required={false} defaultValue={v.estimate} maxLength={140} hint="Optional. For example: 5 tonnes a month" />
          <TextField id="closesOn" label="Closing date" type="date" defaultValue={v.closesOn} error={f.closesOn} />
        </div>
        <FieldShell id="eligibility" label="Eligibility requirements" required={false} error={f.eligibility}>
          <textarea id="eligibility" name="eligibility" defaultValue={v.eligibility} maxLength={1500} className={ta()} />
        </FieldShell>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-h4 mb-4 text-text-primary">Business and location</legend>
        <TextField id="organisation" label="Business or organisation" defaultValue={v.organisation} error={f.organisation} maxLength={140} />
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField id="state" label="State" options={states} placeholder="Choose" value={state} onChange={(e) => setState(e.target.value)} error={f.state} />
          <TextField id="district" label="District" required={false} defaultValue={v.district} list="opp-districts" maxLength={60} />
          <datalist id="opp-districts">{(districts[state] ?? []).map((d) => <option key={d} value={d} />)}</datalist>
        </div>
        <TextField id="location" label="Town or area" required={false} defaultValue={v.location} maxLength={140} hint="Area only. Do not give a street address." />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-h4 mb-4 text-text-primary">Source, visibility and contact</legend>
        <FieldShell id="source" label="Where does this opportunity come from?" error={f.source}>
          <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="source">
            {[["member", "My own business need or offer"], ["external", "An outside source, such as a published tender"]].map(([k, l]) => (
              <label key={k} className="t-body-m flex items-center gap-3"><input type="radio" name="source" value={k} checked={source === k} onChange={() => setSource(k)} className="size-5" />{l}</label>
            ))}
          </div>
        </FieldShell>
        {source === "external" && <TextField id="sourceUrl" label="Link to the original source" type="url" defaultValue={v.sourceUrl} error={f.sourceUrl} placeholder="https://" />}
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField id="visibility" label="Who can see it" options={[{ value: "members", label: "All BECCI members" }, { value: "active", label: "Active members only" }]} defaultValue={v.visibility || "members"} error={f.visibility} />
          <SelectField id="contactPref" label="How members contact you" options={[{ value: "platform", label: "Responses on BECCI only" }, { value: "message", label: "Responses and BECCI messages" }]} defaultValue={v.contactPref || "platform"} error={f.contactPref} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="t-h4 mb-4 text-text-primary">Supporting documents</legend>
        {docs.length > 0 && <ul className="t-body-s list-disc pl-5 text-text-secondary">{docs.map((d) => <li key={d}>{d}</li>)}</ul>}
        <FieldShell id="docs" label="Attach documents" required={false} hint="Optional. Up to 3 files in total, PDF, JPG or PNG, 5 MB each.">
          <input id="docs" name="docs" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="t-body-s" />
        </FieldShell>
        <label className="t-body-s flex items-start gap-3"><input type="checkbox" name="docConsent" className="mt-0.5 size-5" />I agree that members who can see this opportunity may open the attached documents.</label>
      </fieldset>

      <TrustNote>BECCI reviews each opportunity before publishing it. Publication is not an endorsement or guarantee by BECCI.</TrustNote>
      <div className="flex flex-wrap gap-3">
        <ValueButton name="intent" value="submit" disabled={pending}>{pending ? "Saving…" : "Submit for review"}</ValueButton>
        <ValueButton name="intent" value="draft" variant="secondary" disabled={pending}>Save as draft</ValueButton>
      </div>
    </form>
  );
}
