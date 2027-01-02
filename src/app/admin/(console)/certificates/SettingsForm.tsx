"use client";
// Certificate wording, authorised signatory and issuance policy. Super admin edits; everyone else sees it read-only.
// The signatory appears on the certificate only when a genuine, approved name and designation are entered here.
import { useActionState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { saveCertConfig, type CState } from "./actions";

type Init = { heading: string; declaration: string; recognition: string; validityStatement: string; signatoryName: string; signatoryTitle: string; autoIssueOnline: boolean; issueOnWaiver: boolean; autoEmail: boolean };

export function SettingsForm({ init, edit }: { init: Init; edit: boolean }) {
  const [st, act, pending] = useActionState(saveCertConfig, null as CState);
  const f = "flex flex-col gap-1.5";
  const text = (id: keyof Init, label: string, max: number, hint?: string, rows = 0) => (
    <div className={f}>
      <label htmlFor={`cc-${id}`} className="t-label-m">{label}</label>
      {rows ? <textarea id={`cc-${id}`} name={id} defaultValue={String(init[id])} maxLength={max} rows={rows} disabled={!edit} className={inputClass(false)} />
        : <input id={`cc-${id}`} name={id} defaultValue={String(init[id])} maxLength={max} disabled={!edit} className={inputClass(false)} />}
      {hint && <p className="t-caption text-text-secondary">{hint}</p>}
    </div>
  );
  const flag = (id: keyof Init, label: string, hint: string) => (
    <label className="flex items-start gap-3"><input type="checkbox" name={id} value="1" defaultChecked={Boolean(init[id])} disabled={!edit} className="mt-0.5 size-5" />
      <span className="flex flex-col gap-0.5"><span className="t-body-m text-text-primary">{label}</span><span className="t-caption text-text-secondary">{hint}</span></span></label>
  );
  return (
    <form action={act} className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-cert-settings>
      {!edit && <Alert tone="info" title="Read only">Only a Super admin can change the certificate wording, signatory or policy.</Alert>}
      {st?.error && <Alert tone="error" title="Not saved">{st.error}</Alert>}
      {st?.done && <Alert tone="success" title={st.done} />}
      <fieldset className="flex flex-col gap-4"><legend className="t-h4 mb-2 text-text-primary">Wording</legend>
        {text("heading", "Heading", 60)}
        {text("declaration", "Admission wording", 400, "Printed after the member's name. The organisation's full name and “(BECCI)” are printed on their own line after it.", 3)}
        {text("recognition", "Recognition wording", 300, "Printed after the organisation's name.", 2)}
        {text("validityStatement", "Validity statement", 300, undefined, 2)}
      </fieldset>
      <fieldset className="flex flex-col gap-4"><legend className="t-h4 mb-2 text-text-primary">Authorised signatory</legend>
        <p className="t-body-s text-text-secondary">Enter only a genuine, approved signatory. The certificate prints the name and designation as text above the “Authorised signatory” line — no signature image is drawn. Leave both empty to print only the line and the BECCI seal.</p>
        <div className="grid gap-4 md:grid-cols-2">{text("signatoryName", "Name", 80)}{text("signatoryTitle", "Designation", 80)}</div>
      </fieldset>
      <fieldset className="flex flex-col gap-4"><legend className="t-h4 mb-2 text-text-primary">Issuance policy</legend>
        {flag("autoEmail", "Email the certificate when it is issued", "The PDF is attached and the verification link included. Delivery status is recorded; a failed email can be resent.")}
        {flag("issueOnWaiver", "Issue on an approved full fee waiver", "A waived fee is recorded as a waiver, never as a payment. With this off, a waived membership has no certificate until a payment is recorded.")}
        {flag("autoIssueOnline", "Issue automatically on a Cashfree-verified payment", "Off: an admin confirms each online payment first (recommended). On: a payment Cashfree confirms by server-to-server check issues the certificate without that step.")}
      </fieldset>
      {edit && <div><Button type="submit" loading={pending}>Save settings</Button></div>}
    </form>
  );
}
