"use client";
// Small action forms on the opportunity page. Each posts to a server action that re-checks everything.
import { useActionState, useState } from "react";
import { Alert, Button, FieldShell, TextField, inputClass } from "@/design/ui";
import { ConfirmSubmit, ValueButton } from "@/design/ConfirmSubmit";
import { decideResponse, ownerMove, reportOpportunity, respond, withdrawResponse, type FState } from "../actions";

function Msg({ st }: { st: FState }) {
  if (st?.error) return <Alert tone="error" title="Not done">{st.error}</Alert>;
  if (st?.done) return <Alert tone="success" title="Done">{st.done}</Alert>;
  return null;
}

export function OwnerMoves({ id, canClose, canWithdraw }: { id: string; canClose: boolean; canWithdraw: boolean }) {
  const [st, act] = useActionState(ownerMove, null as FState);
  return (
    <form action={act} className="flex flex-col gap-3" data-owner-moves>
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      <div className="flex flex-wrap gap-3">
        {canClose && <ConfirmSubmit label="Close to new responses" variant="secondary" title="Close this opportunity?" body="Members will no longer be able to respond. Existing responses stay available to you." confirmLabel="Close opportunity" name="to" value="closed" />}
        {canWithdraw && <ConfirmSubmit label="Withdraw" variant="danger" title="Withdraw this opportunity?" body="It is removed from the Exchange and cannot be published again. Members who responded are told." confirmLabel="Withdraw" name="to" value="withdrawn" />}
      </div>
    </form>
  );
}

export function DecideForm({ responseId, status }: { responseId: string; status: string }) {
  const [st, act] = useActionState(decideResponse, null as FState);
  if (st?.done) return <Msg st={st} />;
  return (
    <form action={act} className="flex flex-col gap-2" data-decide={responseId}>
      <input type="hidden" name="responseId" value={responseId} />
      <Msg st={st} />
      <label className="sr-only" htmlFor={`note-${responseId}`}>Note to the member</label>
      <input id={`note-${responseId}`} name="note" maxLength={1000} placeholder="Optional note to the member" className={inputClass(false)} />
      <div className="flex flex-wrap gap-2">
        {status !== "shortlisted" && <ValueButton name="decision" value="shortlisted" variant="secondary" className="!min-h-10">Shortlist</ValueButton>}
        <ValueButton name="decision" value="declined" variant="ghost" className="!min-h-10">Decline</ValueButton>
      </div>
    </form>
  );
}

export function RespondForm({ id, upgrade }: { id: string; upgrade: boolean }) {
  const [st, act, pending] = useActionState(respond, null as FState);
  const [kind, setKind] = useState(st?.values?.kind ?? (upgrade ? "proposal" : "interest"));
  const f = st?.fields ?? {};
  if (st?.done) return <Msg st={st} />;
  return (
    <form action={act} className="flex flex-col gap-4" key={JSON.stringify(st?.values ?? {})} data-respond-form>
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Type of response">
        {!upgrade && <label className="t-body-m flex items-center gap-3"><input type="radio" name="kind" value="interest" checked={kind === "interest"} onChange={() => setKind("interest")} className="size-5" />Express interest (a short note)</label>}
        <label className="t-body-m flex items-center gap-3"><input type="radio" name="kind" value="proposal" checked={kind === "proposal"} onChange={() => setKind("proposal")} className="size-5" />Send a structured proposal</label>
      </div>
      {kind === "proposal" && <TextField id="capability" label="What you can supply or do" defaultValue={st?.values?.capability} error={f.capability} maxLength={300} />}
      <FieldShell id="message" label={kind === "proposal" ? "Your proposal" : "Note to the owner"} error={f.message} hint="No phone numbers or email addresses. The owner replies on BECCI.">
        <textarea id="message" name="message" defaultValue={st?.values?.message} maxLength={2000} className={inputClass(!!f.message) + " min-h-28"} />
      </FieldShell>
      {kind === "proposal" && (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField id="quantity" label="Quantity or capacity" required={false} defaultValue={st?.values?.quantity} maxLength={140} />
          <TextField id="timeline" label="Timeline" required={false} defaultValue={st?.values?.timeline} maxLength={140} />
        </div>
      )}
      <div><Button disabled={pending}>{pending ? "Sending…" : kind === "proposal" ? "Send proposal" : "Send interest"}</Button></div>
    </form>
  );
}

export function WithdrawResponse({ id }: { id: string }) {
  const [st, act] = useActionState(withdrawResponse, null as FState);
  return (
    <form action={act} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      {!st?.done && <div><ConfirmSubmit label="Withdraw my response" variant="ghost" title="Withdraw your response?" body="The owner will no longer see it as active. You can respond again while the opportunity is open." confirmLabel="Withdraw response" /></div>}
    </form>
  );
}

export function ReportForm({ id }: { id: string }) {
  const [st, act] = useActionState(reportOpportunity, null as FState);
  const [open, setOpen] = useState(false);
  if (st?.done) return <Msg st={st} />;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="t-label-m min-h-11 w-fit text-text-secondary underline-offset-2 hover:text-text-primary hover:underline">Report this opportunity</button>;
  return (
    <form action={act} className="flex flex-col gap-3" data-report-form key={JSON.stringify(st?.values ?? {})}>
      <input type="hidden" name="id" value={id} />
      <Msg st={st} />
      <FieldShell id="reason" label="What is wrong?" hint="For example: misleading, asks for payment up front, not a real business.">
        <textarea id="reason" name="reason" defaultValue={st?.values?.reason} maxLength={500} className={inputClass(false) + " min-h-24"} />
      </FieldShell>
      <div className="flex gap-3"><Button variant="secondary">Send report</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}
