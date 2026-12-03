"use client";
// Request verification of one registration: proof document + consent. Collapsed until the member opens it.
import { useActionState, useState } from "react";
import { Button } from "@/design/ui";
import { requestVerification, type VReqState } from "./actions";

export function RequestForm({ businessId, kind, reg, cta }: { businessId: string; kind: string; reg: string; cta: string }) {
  const [open, setOpen] = useState(false);
  const [st, act, pending] = useActionState(requestVerification.bind(null, businessId, kind), null as VReqState);
  if (st?.done) return <p role="status" className="t-body-s text-status-success">{st.done}</p>;
  if (!open) return <Button type="button" variant="secondary" className="!min-h-10 !px-3" onClick={() => setOpen(true)}>{cta}</Button>;
  const id = `vf-${businessId}-${kind}`;
  return (
    <form action={act} className="flex w-full flex-col gap-3 rounded-ds-md border border-border-default bg-bg-subtle p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="t-label-m text-text-primary">{reg} certificate or registration document</label>
        <input id={id} name="file" type="file" accept="application/pdf,image/jpeg,image/png" required className="t-body-s text-text-primary file:mr-3 file:min-h-10 file:rounded-ds-md file:border file:border-border-strong file:bg-bg-surface file:px-3" />
        <span className="t-caption text-text-secondary">PDF, JPG or PNG, up to 5 MB. It must show the full number and the business name.</span>
      </div>
      <label className="t-body-s flex items-start gap-2 text-text-primary">
        <input type="checkbox" name="consent" className="mt-1 size-4" />
        <span>I allow authorised BECCI officers to view this document to verify the {reg}. It is never shown on my Passport.</span>
      </label>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} className="!min-h-10">{pending ? "Sending…" : "Send for verification"}</Button>
        <Button type="button" variant="secondary" className="!min-h-10" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
