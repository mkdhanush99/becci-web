"use client";
// Getting paid: the private payment link (UPI QR + "I've paid" form for the customer), payments received,
// and payments the customer reported, for the member to confirm against their own bank or UPI app.
// The money always goes straight to the member. BECCI never receives or holds it.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, SelectField, StatusPill, TextField } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { istDate, rupees } from "@/lib/gst";
import { decidePaymentAction, payLinkAction, recordPaymentAction } from "../actions";

type V = { id: string; number: string; total: number; credited: number; received: number; balance: number; invoiceDate: string; cancelled: boolean; payLink: string | null; upiId: string; buyerName: string };
type P = { id: string; amount: number; paidOn: string; method: string; reference: string; payerName: string; source: string; status: string };
const METHOD: Record<string, string> = { upi: "UPI", bank: "Bank transfer", cash: "Cash", cheque: "Cheque", other: "Other" };
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function PaymentsPanel({ v, payments }: { v: V; payments: P[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dlg, setDlg] = useState<null | "record" | { remove: P }>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [link, setLink] = useState(v.payLink);
  const [f, setF] = useState({ amount: "", date: istDate(new Date()), method: "upi", reference: "" });
  const reported = payments.filter((p) => p.status === "pending");
  const done = payments.filter((p) => p.status === "confirmed");
  const rejected = payments.filter((p) => p.status === "rejected");
  const open = !v.cancelled && v.balance > 0;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) { setError(r.error || "Something went wrong. Try again."); return; }
    setDlg(null); setToast(ok); router.refresh();
  });
  const getLink = () => start(async () => {
    setError(null);
    const r = await payLinkAction(v.id);
    if (!r.ok) { setError(r.error); return; }
    setLink(r.url);
    try { await navigator.clipboard.writeText(r.url); setToast("Payment link copied"); } catch { setToast("Payment link ready"); }
  });
  const copy = async () => { if (!link) return; try { await navigator.clipboard.writeText(link); setToast("Payment link copied"); } catch { setToast("Select the link and copy it"); } };
  const share = link ? `https://wa.me/?text=${encodeURIComponent(`Invoice ${v.number} from us: ${rupees(v.balance)} due. Pay by UPI or bank transfer here: ${link}`)}` : null;

  return (
    <section aria-labelledby="pay-h" className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4 print:hidden sm:p-5" data-payments>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pay-h" className="t-h3 text-text-primary">Payments</h2>
        <p className="t-body-s tabular-nums text-text-secondary" data-pay-summary>
          Received {rupees(v.received)}{v.credited > 0 ? ` · credited ${rupees(v.credited)}` : ""} · <span className="font-semibold text-text-primary">balance due {rupees(v.balance)}</span>
        </p>
      </div>
      {error && !dlg && <Alert tone="error" title={error} />}

      {reported.length > 0 && (
        <div className="flex flex-col gap-2" data-reported>
          <Alert tone="warning" title={`${reported.length === 1 ? "Your customer says they have paid" : `${reported.length} payments reported by your customer`}`}>
            Check your bank or UPI app for the reference below before you confirm. Confirm only money you have actually received.
          </Alert>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-ds-md border border-border-default" role="list">
            {reported.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-3" data-report={p.reference}>
                <div className="min-w-0 flex-1">
                  <p className="t-label-m tabular-nums text-text-primary">{rupees(p.amount)} by {METHOD[p.method] ?? p.method} on {nice(p.paidOn)}</p>
                  <p className="t-body-s break-all text-text-secondary">Ref {p.reference}{p.payerName ? ` · ${p.payerName}` : ""}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" disabled={pending} onClick={() => run(() => decidePaymentAction(v.id, p.id, "confirm"), "Payment confirmed")}>Confirm received</Button>
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => decidePaymentAction(v.id, p.id, "reject"), "Report rejected")}>Not received</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {open && (
        <div className="flex flex-col gap-2 rounded-ds-md bg-bg-subtle p-3" data-paylink-box>
          <p className="t-label-m text-text-primary">Get paid directly</p>
          <p className="t-body-s text-text-secondary">
            {v.upiId
              ? <>Share this private link. Your customer can scan a UPI QR for {rupees(v.balance)} or pay by bank transfer, then tell you the reference. The money goes straight to {v.upiId}. BECCI never receives it.</>
              : <>Share this private link so your customer can see the balance and your bank details and tell you when they have paid. Add a UPI ID in Business details to show a scan-to-pay QR.</>}
          </p>
          {link ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input readOnly value={link} aria-label="Payment link" onFocus={(e) => e.currentTarget.select()} className="t-body-s min-w-0 flex-1 rounded-ds-sm border border-border-default bg-bg-surface px-3 py-2 text-text-primary" data-paylink />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={copy}>Copy link</Button>
                <a href={link} target="_blank" rel="noopener" className="t-label-m inline-flex items-center rounded-ds-sm px-3 py-2 text-text-accent underline">Open</a>
                {share && <a href={share} target="_blank" rel="noopener noreferrer" className="t-label-m inline-flex items-center rounded-ds-sm px-3 py-2 text-text-accent underline">Share on WhatsApp</a>}
              </div>
            </div>
          ) : (
            <div><Button type="button" variant="secondary" disabled={pending} onClick={getLink}>Create payment link</Button></div>
          )}
        </div>
      )}

      {done.length > 0 && (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-ds-md border border-border-default" role="list" aria-label="Payments received">
          {done.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5" data-payment={p.amount}>
              <StatusPill tone="success">Received</StatusPill>
              <span className="t-label-m tabular-nums text-text-primary">{rupees(p.amount)}</span>
              <span className="t-body-s text-text-secondary">{METHOD[p.method] ?? p.method} · {nice(p.paidOn)}{p.reference ? ` · ${p.reference}` : ""}{p.source === "customer" ? " · reported by customer" : ""}</span>
              {!v.cancelled && <button type="button" className="t-body-s ml-auto text-text-secondary underline hover:text-text-primary" onClick={() => { setError(null); setDlg({ remove: p }); }}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
      {rejected.length > 0 && <p className="t-body-s text-text-tertiary">{rejected.length} report{rejected.length === 1 ? "" : "s"} marked not received.</p>}

      {open && <div><Button type="button" variant="secondary" iconLeft="plus" onClick={() => { setError(null); setF({ amount: (v.balance / 100).toFixed(2), date: istDate(new Date()), method: "upi", reference: "" }); setDlg("record"); }}>Record a payment</Button></div>}

      <Dialog open={dlg === "record"} onClose={() => setDlg(null)} title={`Record a payment on ${v.number}`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => recordPaymentAction(v.id, f), "Payment recorded")}>{pending ? "Saving…" : "Record payment"}</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error" title={error} />}
          <p className="t-body-s text-text-secondary">For part payments, cash, cheques or transfers you received yourself. Balance due: {rupees(v.balance)}.</p>
          <TextField id="rp-amt" name="" label="Amount received (₹)" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <TextField id="rp-date" name="" label="Received on" type="date" min={v.invoiceDate} max={istDate(new Date())} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <SelectField id="rp-how" name="" label="Paid by" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} options={Object.entries(METHOD).map(([value, label]) => ({ value, label }))} />
          <TextField id="rp-ref" name="" label="Reference" required={false} maxLength={40} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} hint="UPI or bank reference (UTR), or cheque number." />
        </div>
      </Dialog>

      <Dialog open={!!dlg && typeof dlg === "object"} tone="destructive" onClose={() => setDlg(null)} title="Remove this payment?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep</Button><Button type="button" variant="danger" disabled={pending} onClick={() => dlg && typeof dlg === "object" && run(() => decidePaymentAction(v.id, dlg.remove.id, "remove"), "Payment removed")}>Remove payment</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        {dlg && typeof dlg === "object" ? `${rupees(dlg.remove.amount)} received on ${nice(dlg.remove.paidOn)} is removed and added back to the balance due.` : null}
      </Dialog>
      <Toast message={toast} onDone={() => setToast(null)} />
    </section>
  );
}
