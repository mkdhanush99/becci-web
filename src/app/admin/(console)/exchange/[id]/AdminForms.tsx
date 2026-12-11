"use client";
// Moderation forms for one opportunity.
import { useActionState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { closeReport, moderate, setOfficial, type AState } from "../actions";

function Msg({ st }: { st: AState }) {
  return st?.error ? <Alert tone="error" title="Not done">{st.error}</Alert> : st?.done ? <Alert tone="success" title="Done">{st.done}</Alert> : null;
}

export function ModerateForm({ id, moves }: { id: string; moves: [string, string][] }) {
  const [st, act, pending] = useActionState(moderate, null as AState);
  return (
    <form action={act} className="flex flex-col gap-3" data-moderate key={JSON.stringify(st?.values ?? {})}>
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      <fieldset className="flex flex-col gap-2"><legend className="t-label-m mb-1">Decision</legend>
        {moves.map(([k, l], i) => <label key={k} className="t-body-m flex items-center gap-3"><input type="radio" name="to" value={k} defaultChecked={st?.values ? st.values.to === k : i === 0} className="size-5" data-move={k} />{l}</label>)}
      </fieldset>
      <label className="t-label-m flex flex-col gap-1.5" htmlFor="mod-note">Note to the owner<span className="t-caption font-normal text-text-secondary">Required to ask for a clarification, reject, suspend or reinstate.</span>
        <textarea id="mod-note" name="note" defaultValue={st?.values?.note} maxLength={1000} className={inputClass(false) + " min-h-24"} /></label>
      <div><Button disabled={pending}>Record decision</Button></div>
    </form>
  );
}

export function OfficialForm({ id, verified, note }: { id: string; verified: boolean; note: string }) {
  const [st, act] = useActionState(setOfficial, null as AState);
  return (
    <form action={act} className="flex flex-col gap-3" data-official key={JSON.stringify(st ?? {})}>
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      <label className="t-body-m flex items-center gap-3"><input type="checkbox" name="verified" defaultChecked={st?.values ? st.values.verified === "on" : verified} className="size-5" />Officially verified by BECCI</label>
      <label className="t-label-m flex flex-col gap-1.5" htmlFor="ver-note">How it was verified<input id="ver-note" name="note" defaultValue={st?.values?.note ?? note} maxLength={500} className={inputClass(false)} /></label>
      <div><Button variant="secondary">Save</Button></div>
    </form>
  );
}

export function CloseReport({ id, kind }: { id: string; kind: "opportunity" | "consortium" }) {
  const [st, act] = useActionState(closeReport, null as AState);
  return (
    <form action={act} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} />
      <Msg st={st} />
      <input name="note" maxLength={500} placeholder="Outcome of the review (optional)" aria-label="Outcome of the review" className={inputClass(false)} />
      <div><Button variant="secondary">Close report</Button></div>
    </form>
  );
}
