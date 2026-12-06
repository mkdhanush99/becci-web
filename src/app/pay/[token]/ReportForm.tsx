"use client";
import { useActionState, useState } from "react";
import { Alert, Button, SelectField, TextField } from "@/design/ui";
import { reportPaymentAction, type ReportState } from "./actions";

export function CopyUpi({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="t-label-m rounded-ds-sm px-2 py-1 text-text-accent underline" onClick={async () => { try { await navigator.clipboard.writeText(id); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* user can select the text */ } }}>
      {done ? "Copied" : "Copy UPI ID"}
    </button>
  );
}

export function ReportForm({ token, due, today, min, business }: { token: string; due: string; today: string; min: string; business: string }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(reportPaymentAction.bind(null, token), {});
  const e = state.errors ?? {};
  const v = state.values;
  if (state.ok) return <Alert tone="success" title="Thank you. We have told the business.">{business} will check their account and confirm your payment. You do not need to do anything else.</Alert>;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate data-report-form>
      {e.form && <Alert tone="error" title={e.form} />}
      <div key={state.at} className="grid gap-4 sm:grid-cols-2">
        <TextField id="r-amount" name="amount" label="Amount paid (₹)" inputMode="decimal" defaultValue={v?.amount ?? due} error={e.amount} />
        <TextField id="r-date" name="date" label="Date paid" type="date" min={min} max={today} defaultValue={v?.date ?? today} error={e.date} />
        <SelectField id="r-method" name="method" label="Paid by" defaultValue={v?.method ?? "upi"} options={[{ value: "upi", label: "UPI" }, { value: "bank", label: "Bank transfer (NEFT/IMPS/RTGS)" }]} />
        <TextField id="r-ref" name="reference" label="Transaction reference (UTR)" maxLength={30} autoComplete="off" defaultValue={v?.reference} error={e.reference} hint="Shown in your UPI app or bank statement, usually 12 digits." />
        <TextField id="r-name" name="name" label="Your name" required={false} maxLength={80} autoComplete="name" defaultValue={v?.name} className="sm:col-span-2" />
      </div>
      <div><Button type="submit" disabled={pending}>{pending ? "Sending…" : "I have paid"}</Button></div>
    </form>
  );
}
