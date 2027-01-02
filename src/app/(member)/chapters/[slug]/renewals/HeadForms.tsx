"use client";
import { useActionState } from "react";
import { Button } from "@/design/ui";
import { CHANNELS, RESPONSES } from "@/lib/outreach";
import { CHARGE_METHODS } from "@/lib/chapter-head-shared";
import { chargeAction, reminderAction, voidChargeAction, type HState } from "./actions";

const field = "t-body-s min-h-10 rounded-ds-md border border-border-strong bg-bg-surface px-2";
const Msg = ({ st }: { st: HState }) => st?.error ? <p role="alert" className="t-body-s text-status-error">{st.error}</p> : st?.done ? <p role="status" className="t-body-s text-status-success">{st.done}</p> : null;

export function ReminderForm({ slug, memberId }: { slug: string; memberId: string }) {
  const [st, act, p] = useActionState<HState, FormData>(reminderAction, null);
  return (
    <form action={act} className="flex flex-wrap items-center gap-2" data-reminder-form={memberId}>
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="memberId" value={memberId} />
      <select name="channel" aria-label="How" className={field}>{(["call", "whatsapp", "sms", "visit"] as const).map((k) => <option key={k} value={k}>{CHANNELS[k]}</option>)}</select>
      <select name="response" aria-label="Response" className={field}>{(["interested", "not_now", "not_interested", "no_answer", "paid"] as const).map((k) => <option key={k} value={k}>{RESPONSES[k]}</option>)}</select>
      <input name="note" maxLength={500} placeholder="Note" aria-label="Note" className={field + " w-40"} />
      <Button type="submit" variant="secondary" disabled={p}>Record reminder</Button>
      <Msg st={st} />
    </form>
  );
}

export function ChargeForm({ slug, members, month }: { slug: string; members: { id: string; name: string }[]; month: string }) {
  const [st, act, p] = useActionState<HState, FormData>(chargeAction, null);
  const f = "t-body-m min-h-11 w-full rounded-ds-md border border-border-strong bg-bg-surface px-3";
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-2" data-charge-form>
      <input type="hidden" name="slug" value={slug} />
      <label className="flex flex-col gap-1"><span className="t-label-m">Member</span><select name="memberId" className={f} required>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label className="flex flex-col gap-1"><span className="t-label-m">Month covered</span><input type="month" name="month" defaultValue={month} className={f} required /></label>
      <label className="flex flex-col gap-1"><span className="t-label-m">Amount (₹)</span><input name="amount" inputMode="numeric" className={f} required /></label>
      <label className="flex flex-col gap-1"><span className="t-label-m">Paid by</span><select name="method" className={f}>{Object.entries(CHARGE_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1"><span className="t-label-m">UTR / reference</span><input name="reference" maxLength={80} className={f} /></label>
      <label className="flex flex-col gap-1"><span className="t-label-m">Note</span><input name="note" maxLength={300} className={f} /></label>
      <div className="flex flex-col gap-2 sm:col-span-2"><Button type="submit" disabled={p || !members.length} className="w-fit">Record collection</Button><Msg st={st} /></div>
    </form>
  );
}

export function VoidForm({ slug, id }: { slug: string; id: string }) {
  const [st, act, p] = useActionState<HState, FormData>(voidChargeAction, null);
  return (
    <form action={act} className="flex items-center gap-2">
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={id} />
      <input name="reason" required minLength={5} placeholder="Reason to void" aria-label="Reason to void" className={field + " w-36"} />
      <button type="submit" disabled={p} className="t-label-s text-status-error underline">Void</button>
      <Msg st={st} />
    </form>
  );
}
