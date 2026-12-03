"use client";
// Officer decision on a verification request, and the optional register lookup.
import { useActionState, useState } from "react";
import { Button, inputClass } from "@/design/ui";
import { decideAction, registerCheckAction, type CState, type DState } from "./review-actions";

const CHOICES: Record<string, [string, string]> = {
  approve: ["Approve", "The document shows this exact number and the business name. The badge goes on the Passport."],
  reupload: ["Ask for a new document", "The document is unclear, cropped or for a different number."],
  reject: ["Reject", "The number cannot be verified. The registration stays self-declared."],
};

export function DecisionForm({ id, approved }: { id: string; approved: boolean }) {
  const [st, act, pending] = useActionState(decideAction.bind(null, id), null as DState);
  const [d, setD] = useState(approved ? "revoke" : "");
  return (
    <form action={act} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5">
      <h2 className="t-h3 text-text-primary">{approved ? "Withdraw the badge" : "Decision"}</h2>
      {/* The decision is sent from state: React 19 resets the form after an error, which would clear a checked radio. */}
      <input type="hidden" name="decision" value={d} />
      {approved ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Decision</legend>
          {Object.entries(CHOICES).map(([k, [l, help]]) => (
            <label key={k} className="flex cursor-pointer items-start gap-3 rounded-ds-md border border-border-default p-3 has-[:checked]:border-action-primary has-[:checked]:bg-bg-accent-soft">
              <input type="radio" name="choice" value={k} checked={d === k} onChange={() => setD(k)} className="mt-1 size-4" />
              <span><span className="t-label-m block text-text-primary">{l}</span><span className="t-caption text-text-secondary">{help}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {d === "approve" && (
        <label className="t-body-s flex items-start gap-2 text-text-primary"><input type="checkbox" name="compared" className="mt-1 size-4" />I compared the document with the number and the business name.</label>
      )}
      {d && d !== "approve" && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="note" className="t-label-m text-text-primary">Reason for the member</label>
          <textarea id="note" name="note" rows={3} maxLength={500} defaultValue={st?.note} className={inputClass(!!st?.error)} placeholder={d === "reupload" ? "The certificate is cut off at the bottom. Upload the full page." : ""} />
        </div>
      )}
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      <Button type="submit" disabled={pending || !d} className="w-fit">{pending ? "Saving…" : approved ? "Withdraw badge" : "Save decision"}</Button>
    </form>
  );
}

export function RegisterCheck({ id }: { id: string }) {
  const [st, act, pending] = useActionState(registerCheckAction.bind(null, id) as unknown as (s: CState) => Promise<CState>, null as CState);
  return (
    <form action={act} className="flex flex-col gap-2">
      <Button type="submit" variant="secondary" disabled={pending} className="w-fit">{pending ? "Looking up…" : "Look up in the government register"}</Button>
      <span className="t-caption text-text-secondary">Uses IDSpay: billed per lookup, cached for 30 days.</span>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
    </form>
  );
}
