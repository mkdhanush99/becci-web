"use client";
import { useActionState, useState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { reviewOutcome, type RState } from "../actions";

export function ReviewForm({ id, moves, claimed }: { id: string; moves: [string, string][]; claimed: { value: number; jobs: number } }) {
  const [st, act, pending] = useActionState(reviewOutcome, null as RState);
  const [to, setTo] = useState(st?.values?.to ?? moves[0][0]);
  return (
    <form action={act} className="flex flex-col gap-3" data-review key={JSON.stringify(st?.values ?? {})}>
      <input type="hidden" name="id" value={id} />
      {st?.error && <Alert tone="error" title="Not done">{st.error}</Alert>}
      <fieldset className="flex flex-col gap-2"><legend className="t-label-m mb-1">Decision</legend>
        {moves.map(([k, l]) => <label key={k} className="t-body-m flex items-center gap-3"><input type="radio" name="to" value={k} checked={to === k} onChange={() => setTo(k)} className="size-5" data-move={k} />{l}</label>)}
      </fieldset>
      {to === "verified" && (
        <div className="grid grid-cols-2 gap-3">
          <label className="t-label-m flex flex-col gap-1.5" htmlFor="verifiedValue">Verified value (₹)<input id="verifiedValue" name="verifiedValue" inputMode="numeric" defaultValue={st?.values?.verifiedValue ?? String(claimed.value)} className={inputClass(false)} /></label>
          <label className="t-label-m flex flex-col gap-1.5" htmlFor="verifiedJobs">Verified jobs<input id="verifiedJobs" name="verifiedJobs" inputMode="numeric" defaultValue={st?.values?.verifiedJobs ?? String(claimed.jobs)} className={inputClass(false)} /></label>
          <p className="t-caption col-span-2 text-text-secondary">Confirm only what the evidence shows. It can be lower than the claim, never higher.</p>
        </div>
      )}
      <label className="t-label-m flex flex-col gap-1.5" htmlFor="rev-note">{to === "verified" ? "Evidence checked" : "Note to the member"}<span className="t-caption font-normal text-text-secondary">{to === "under_review" ? "Optional." : "Required. The member sees it."}</span>
        <textarea id="rev-note" name="note" defaultValue={st?.values?.note} maxLength={1000} className={inputClass(false) + " min-h-24"} /></label>
      <div><Button disabled={pending}>Record decision</Button></div>
    </form>
  );
}
