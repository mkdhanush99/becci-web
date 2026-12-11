"use client";
// Record or edit a business outcome. Saved outcomes are self-reported until BECCI verifies them.
import { useActionState, useState } from "react";
import { ValueButton } from "@/design/ConfirmSubmit";
import { Alert, FieldShell, SelectField, TextField, TrustNote, inputClass } from "@/design/ui";
import { OUT_SOURCES, OUT_TYPES } from "@/lib/impact";
import { saveOutcome, type OState } from "./actions";

type Src = { kind: string; ref: string; label: string };

export function OutcomeForm({ init, sources, today, docCount }: { init: Record<string, string>; sources: Src[]; today: string; docCount: number }) {
  const [st, act, pending] = useActionState(saveOutcome, null as OState);
  const v = { ...init, ...(st?.values ?? {}) };
  const f = st?.fields ?? {};
  const [source, setSource] = useState(v.source || "direct");
  const list = sources.filter((s) => s.kind === source);
  return (
    <form action={act} key={JSON.stringify(st?.values ?? {})} className="flex flex-col gap-6" noValidate data-outcome-form>
      <input type="hidden" name="id" value={v.id ?? ""} />
      {st?.error && <Alert tone="error" title="Not saved">{st.error}</Alert>}
      <SelectField id="type" label="Type of outcome" placeholder="Choose" options={Object.entries(OUT_TYPES).map(([value, label]) => ({ value, label }))} defaultValue={v.type} error={f.type} />
      <TextField id="title" label="Title" defaultValue={v.title} error={f.title} maxLength={140} hint="For example: Supply order from a hotel chain in Warangal" />
      <FieldShell id="source" label="Where did it come from?" error={f.source}>
        <select id="source" name="source" value={source} onChange={(e) => setSource(e.target.value)} className={inputClass(!!f.source)}>
          {Object.entries(OUT_SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </FieldShell>
      {source !== "direct" && (
        <FieldShell id="sourceRef" label="Linked transaction" error={f.sourceRef} hint="Only transactions you took part in are listed: won referrals, answered enquiries, shortlisted Exchange responses, formed or completed consortiums.">
          {list.length ? (
            <select id="sourceRef" name="sourceRef" defaultValue={v.sourceRef} className={inputClass(!!f.sourceRef)}>
              <option value="">Choose</option>
              {list.map((s) => <option key={s.ref} value={s.ref}>{s.label}</option>)}
            </select>
          ) : <p className="t-body-s text-text-secondary" data-no-sources>You have no eligible {OUT_SOURCES[source as keyof typeof OUT_SOURCES].toLowerCase()} transactions yet.</p>}
        </FieldShell>
      )}
      <FieldShell id="details" label="What happened" error={f.details} hint="The order, contract or partnership, and how BECCI was involved. No phone numbers or email addresses.">
        <textarea id="details" name="details" defaultValue={v.details} maxLength={3000} className={inputClass(!!f.details) + " min-h-28"} />
      </FieldShell>
      <div className="grid gap-5 md:grid-cols-2">
        <TextField id="outcomeDate" label="Date of the outcome" type="date" max={today} defaultValue={v.outcomeDate} error={f.outcomeDate} />
        <TextField id="counterparty" label="Other business involved" required={false} defaultValue={v.counterparty} error={f.counterparty} maxLength={140} />
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        <TextField id="value" label="Business value (₹)" required={false} inputMode="numeric" defaultValue={v.value} error={f.value} hint="Whole rupees" />
        <TextField id="jobs" label="Jobs created" required={false} inputMode="numeric" defaultValue={v.jobs} error={f.jobs} />
        <TextField id="customers" label="New customers" required={false} inputMode="numeric" defaultValue={v.customers} error={f.customers} />
      </div>
      <FieldShell id="docs" label="Evidence" required={false} error={f.docs} hint={`Invoice, purchase order or agreement. PDF, JPG or PNG, up to 5 MB each. Only you and BECCI reviewers can open them.${docCount ? ` ${docCount} already attached.` : ""}`}>
        <input id="docs" name="docs" type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="t-body-s" />
      </FieldShell>
      <FieldShell id="evidenceNote" label="Evidence BECCI can check" required={false} error={f.evidenceNote} hint="If you cannot attach a document, describe what BECCI can check (for example: invoice number and date).">
        <textarea id="evidenceNote" name="evidenceNote" defaultValue={v.evidenceNote} maxLength={1000} className={inputClass(!!f.evidenceNote) + " min-h-20"} />
      </FieldShell>
      <TrustNote>Saved outcomes are self-reported. Only outcomes BECCI verifies count towards verified totals, at the figures BECCI confirms. Each referral, enquiry, opportunity or consortium can be counted once per type of outcome.</TrustNote>
      <div className="flex flex-wrap gap-3">
        <ValueButton name="intent" value="submit" disabled={pending}>Submit for verification</ValueButton>
        <ValueButton name="intent" value="draft" variant="secondary" disabled={pending}>Save as draft</ValueButton>
      </div>
    </form>
  );
}
