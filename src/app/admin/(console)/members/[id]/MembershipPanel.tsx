"use client";
// Admin member record · Membership tab: record a payment (optionally renewing), renew, correct the term, void a
// payment record. Forms keep what was typed when the server returns an error (React 19 resets uncontrolled forms).
import { useActionState, useEffect, useState } from "react";
import { Alert, Button, StatusPill, cx, inputClass } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { activateAction, correctTermAction, recordPaymentAction, renewAction, voidPaymentAction, type MState } from "./membership-actions";
import { DateInput } from "@/design/DateInput";

export type PaymentRow = { id: string; receiptNo: string; amount: number; method: string; reference: string; purpose: string; paidOn: string; period: string | null; voided: string | null };

const field = "t-body-m min-h-11 w-full rounded-ds-md border border-border-strong bg-bg-surface px-3 text-text-primary outline-none focus:border-2 focus:border-border-focus";

function Done({ st }: { st: MState }) {
  if (st?.error) return <p role="alert" className="t-body-s text-status-error">{st.error}</p>;
  if (st?.done) return <p role="status" className="t-body-s text-status-success">{st.done}</p>;
  return null;
}

export function MembershipPanel({ memberId, canRenew, canPay, canActivate, categories, quotes = {}, waiver = null, today, defaultFrom, defaultUntil, payments, methods, purposes }: {
  memberId: string; canRenew: boolean; canPay: boolean; canActivate: boolean; categories: { id: number; name: string; fee: number }[]; today: string;
  quotes?: Record<number, { originalFee: number; waived: number; payable: number; eligible: boolean; why: string }>;
  waiver?: { originalFee: number; waived: number; payable: number; source: string; policyVersion: number | null; reason: string } | null; defaultFrom: string; defaultUntil: string;
  payments: PaymentRow[]; methods: Record<string, string>; purposes: Record<string, string>;
}) {
  const [pay, payAct, payPending] = useActionState(recordPaymentAction, null);
  const [ren, renAct, renPending] = useActionState(renewAction, null);
  const [cor, corAct, corPending] = useActionState(correctTermAction, null);
  const [act, actAct, actPending] = useActionState(activateAction, null);
  const [voidFor, setVoidFor] = useState<PaymentRow | null>(null);
  const v = pay?.values ?? {};
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="pay-h" className="flex flex-col gap-4">
        <h2 id="pay-h" className="t-h3 text-text-primary">Payments</h2>
        {payments.length ? (
          <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface">
            <table className="t-body-s w-full min-w-[720px] tabular-nums">
              <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Receipt", "Received", "Amount", "Method", "For", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>{payments.map((p) => (
                <tr key={p.id} className={cx("border-t border-border-subtle align-top", p.voided && "text-text-tertiary")}>
                  <td className="px-4 py-3"><a href={`/api/membership/receipt/${p.id}`} className="font-medium text-text-accent hover:underline">{p.receiptNo}</a>{p.voided && <><br /><StatusPill tone="error">Void</StatusPill> <span className="t-caption">{p.voided}</span></>}</td>
                  <td className="px-4 py-3">{p.paidOn}</td>
                  <td className={cx("px-4 py-3", p.voided && "line-through")}>₹{p.amount.toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3">{methods[p.method] ?? p.method}{p.reference && <span className="t-caption block text-text-secondary">{p.reference}</span>}</td>
                  <td className="px-4 py-3">{purposes[p.purpose] ?? p.purpose}{p.period && <span className="t-caption block text-text-secondary">{p.period}</span>}</td>
                  <td className="px-4 py-3 text-right">{canPay && !p.voided && <button type="button" onClick={() => setVoidFor(p)} className="t-label-m min-h-10 text-status-error hover:underline">Void…</button>}</td>
                </tr>))}</tbody>
            </table>
          </div>
        ) : <p className="t-body-s text-text-secondary">No payments recorded.</p>}

        {canPay && (
          <form action={payAct} className="flex flex-col gap-4 rounded-ds-md border border-border-default bg-bg-surface p-5">
            <h3 className="t-h4 text-text-primary">Record a payment received</h3>
            <input type="hidden" name="memberId" value={memberId} />
            <div key={JSON.stringify(v)} className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-3">
              <label className="flex flex-col gap-1.5"><span className="t-label-m">Amount (₹)</span><input name="amount" inputMode="numeric" required defaultValue={v.amount} className={field} /></label>
              <label className="flex flex-col gap-1.5"><span className="t-label-m">Method</span>
                <select name="method" required defaultValue={v.method ?? ""} className={field}><option value="" disabled>Choose</option>{Object.entries(methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="flex flex-col gap-1.5"><span className="t-label-m">Received on</span><DateInput name="paidOn" required max={today} defaultValue={v.paidOn ?? today} className={field} /></label>
              <label className="flex flex-col gap-1.5"><span className="t-label-m">For</span>
                <select name="purpose" required defaultValue={v.purpose ?? "renewal"} className={field}>{Object.entries(purposes).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="flex flex-col gap-1.5 md:col-span-2"><span className="t-label-m">UTR, transaction or cheque number</span><input name="reference" defaultValue={v.reference} className={field} /></label>
              <label className="flex flex-col gap-1.5 md:col-span-3"><span className="t-label-m">Note (optional, shown on the receipt)</span><input name="note" defaultValue={v.note} maxLength={300} className={field} /></label>
            </div>
            {canRenew && <label className="t-body-m flex items-center gap-3"><input type="checkbox" name="renew" defaultChecked={v.renew === "1"} className="size-5 accent-[var(--color-action-primary)]" />Renew the membership with this payment (next term starts after the current one)</label>}
            </div>
            <Done st={pay} />
            <div><Button disabled={payPending}>{payPending ? "Recording…" : "Record payment"}</Button></div>
          </form>
        )}
      </section>

      <aside className="flex flex-col gap-6">
        {waiver && (
          <div className="t-body-s rounded-ds-md border border-border-default bg-bg-surface p-4" data-recorded-waiver>
            <p className="t-label-m text-text-primary">Joining fee waived</p>
            <p className="text-text-secondary">Fee ₹{waiver.originalFee.toLocaleString("en-IN")} · waived ₹{waiver.waived.toLocaleString("en-IN")} · payable ₹{waiver.payable.toLocaleString("en-IN")} · {waiver.source === "policy" ? `policy v${waiver.policyVersion}` : `case by case: ${waiver.reason}`}</p>
          </div>
        )}
        {canActivate && (
          <form action={actAct} className="flex flex-col gap-3 rounded-ds-md border-2 border-action-primary bg-bg-surface p-5">
            <h3 className="t-h4 text-text-primary">Activate membership</h3>
            <p className="t-body-s text-text-secondary">Issues the membership number and starts the first term. For a category with a fee, record the joining payment first. The certificate is issued once the payment (or an approved waiver) is confirmed.</p>
            <input type="hidden" name="memberId" value={memberId} />
            <div key={JSON.stringify(act?.values ?? {})} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5"><span className="t-label-m">Category</span>
              <select name="categoryId" required defaultValue={act?.values?.categoryId ?? ""} className={field}><option value="" disabled>Choose</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.fee ? ` · ₹${c.fee.toLocaleString("en-IN")}` : " · no fee"}</option>)}</select></label>
            {categories.some((c) => c.fee > 0) && (
              <ul className="t-caption flex flex-col gap-1 rounded-ds-md bg-bg-subtle p-3 text-text-secondary" data-activation-quotes>
                {categories.filter((c) => c.fee > 0).map((c) => { const q = quotes[c.id]; return (
                  <li key={c.id} data-quote={c.id}>{c.name}: fee ₹{c.fee.toLocaleString("en-IN")}{q?.eligible ? <> · waived ₹{q.waived.toLocaleString("en-IN")} · <span className="font-medium text-text-primary">payable ₹{q.payable.toLocaleString("en-IN")}</span></> : " · no waiver"}{q && <span className="block">{q.why}</span>}</li>); })}
              </ul>
            )}
            <label className="flex flex-col gap-1.5"><span className="t-label-m">Fee waiver reason (only if no joining payment)</span><input name="waiver" defaultValue={act?.values?.waiver} className={field} /></label>
            </div>
            <Done st={act} />
            <div><Button disabled={actPending}>Activate membership</Button></div>
          </form>
        )}
        {canRenew && (
          <form action={renAct} className="flex flex-col gap-3 rounded-ds-md border border-border-default bg-bg-surface p-5">
            <h3 className="t-h4 text-text-primary">Renew without a payment</h3>
            <p className="t-body-s text-text-secondary">For a free category, or a fee waived by the committee. The reason goes to the audit log.</p>
            <input type="hidden" name="memberId" value={memberId} />
            <label className="flex flex-col gap-1.5"><span className="t-label-m">Reason</span><input name="reason" defaultValue={ren?.values?.reason} key={ren?.values?.reason} className={field} /></label>
            <Done st={ren} />
            <div><Button variant="secondary" disabled={renPending}>Renew membership</Button></div>
          </form>
        )}
        {canPay && (
          <form action={corAct} className="flex flex-col gap-3 rounded-ds-md border border-border-default bg-bg-surface p-5">
            <h3 className="t-h4 text-text-primary">Correct the term</h3>
            <p className="t-body-s text-text-secondary">For a member moved from paper records, or a date entered wrongly.</p>
            <input type="hidden" name="memberId" value={memberId} />
            <div key={JSON.stringify(cor?.values ?? {})} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5"><span className="t-label-m">Valid from</span><DateInput name="from" required defaultValue={cor?.values?.from ?? defaultFrom} className={field} /></label>
              <label className="flex flex-col gap-1.5"><span className="t-label-m">Valid until</span><DateInput name="until" required defaultValue={cor?.values?.until ?? defaultUntil} className={field} /></label>
            </div>
            <label className="flex flex-col gap-1.5"><span className="t-label-m">Reason</span><input name="reason" required defaultValue={cor?.values?.reason} className={field} /></label>
            </div>
            <Done st={cor} />
            <div><Button variant="secondary" disabled={corPending}>Save term</Button></div>
          </form>
        )}
        {!canPay && <Alert tone="info" title="View only">Your role can see membership records but not change them.</Alert>}
      </aside>

      {voidFor && <VoidDialog p={voidFor} onClose={() => setVoidFor(null)} />}
    </div>
  );
}

function VoidDialog({ p, onClose }: { p: PaymentRow; onClose: () => void }) {
  const [st, act, pending] = useActionState(voidPaymentAction, null);
  useEffect(() => { if (st?.done) onClose(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open onClose={onClose} title={`Void ${p.receiptNo}?`} tone="destructive">
      <form action={act} className="flex flex-col gap-3">
        <input type="hidden" name="paymentId" value={p.id} />
        <p>The record stays, marked void, with your reason. It no longer counts as received. A term renewed with it is not changed: correct the term separately if needed.</p>
        <label htmlFor="void-reason" className="t-label-m text-text-primary">Reason</label>
        <textarea id="void-reason" name="reason" rows={2} required className={cx(inputClass(!!st?.error), "min-h-0")} />
        {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={pending}>Void record</Button>
        </div>
      </form>
    </Dialog>
  );
}
