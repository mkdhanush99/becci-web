"use client";
// Actions on one invoice for the phone. Every change goes through the website's server actions; a success
// message appears only after the server says ok. Balance, received and credited are the server's figures.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import { Ban, Check, CheckCircle2, Download, FilePen, FileMinus2, Mail, Plus, Send, Share2, Trash2, FileText, ChevronDown } from "lucide-react";
import { Sheet } from "@/mobile/Sheet";
import { Toast } from "@/mobile/Toast";
import { istDate } from "@/lib/gst";
import { cancelAction, decidePaymentAction, deleteDraftAction, emailInvoiceAction, issueAction, payLinkAction, recordPaymentAction, setPaidAction } from "@/app/(member)/invoices/actions";

type P = { id: string; amount: number; paidOn: string; method: string; reference: string; payerName: string; source: string; status: string };
type V = {
  id: string; kind: "invoice" | "credit"; status: string; number: string | null; total: number; invoiceDate: string; dueDate: string; buyerEmail: string; buyerName: string;
  paidAt: string | null; paidNote: string; emailedAt: string | null; emailCount: number; cancelled: { at: string; reason: string } | null;
  credited: number; received: number; balance: number; payLink: string | null; upiId: string; creditBlocked: string | null; activeCredits: number;
  original: { id: string; number: string } | null; fromQuote: { id: string; number: string | null } | null;
  credits: { id: string; number: string; date: string; total: number; cancelled: boolean }[];
};
const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const METHOD: Record<string, string> = { upi: "UPI", bank: "Bank transfer", cash: "Cash", cheque: "Cheque", other: "Other" };
const PILL: Record<string, [string, string]> = { draft: ["mx-pill-muted", "Draft"], unpaid: ["mx-pill-info", "Unpaid"], partial: ["mx-pill-info", "Part paid"], overdue: ["mx-pill-warn", "Overdue"], paid: ["mx-pill-ok", "Paid"], credit: ["mx-pill-muted", "Credit note"], cancelled: ["mx-pill-err", "Cancelled"] };
type Dlg = null | "issue" | "delete" | "email" | "paid" | "unpaid" | "cancel" | "record" | { remove: P };

function F({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="mx-field"><span>{label}</span>{children}{hint && <span className="text-[13px] text-[#5E6878]">{hint}</span>}</label>;
}

export function InvoiceActionsM({ v, payments, gaps, issuedNow, children }: { v: V; payments: P[]; gaps: string[]; issuedNow: boolean; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [error, setError] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const [toast, setToast] = useState<string | null>(issuedNow ? `${v.kind === "credit" ? "Credit note" : "Invoice"} ${v.number} issued` : null);
  const clear = useCallback(() => setToast(null), []);
  const [link, setLink] = useState(v.payLink);
  const [to, setTo] = useState(v.buyerEmail);
  const [msg, setMsg] = useState("");
  const [why, setWhy] = useState("");
  const [paid, setPaid] = useState({ date: istDate(new Date()), method: "upi", note: "" });
  const [rec, setRec] = useState({ amount: "", date: istDate(new Date()), method: "upi", reference: "" });
  const draft = v.status === "draft";
  const cn = v.kind === "credit";
  const doc = cn ? "credit note" : "invoice";
  const open = !draft && !cn && !v.cancelled && v.balance > 0;
  const reported = payments.filter((p) => p.status === "pending");
  const received = payments.filter((p) => p.status === "confirmed");
  const status = v.cancelled ? "cancelled" : v.status === "unpaid" && v.received > 0 && v.balance > 0 ? "partial" : v.status;
  const [tone, label] = PILL[status] ?? PILL.draft;
  const show = (d: Dlg) => { setError(null); setDlg(d); };

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string | (() => void)) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) { setError(r.error || "Something went wrong. Try again."); return; }
    setDlg(null);
    if (typeof done === "string") { setToast(done); router.refresh(); } else done();
  });

  // Ask for payment: private link to the customer's pay page, through the phone's share sheet when it has one.
  const askForPayment = () => start(async () => {
    setError(null);
    let url = link;
    if (!url) { const r = await payLinkAction(v.id); if (!r.ok) { setError(r.error); return; } url = r.url; setLink(url); }
    const text = `Invoice ${v.number}: ${money(v.balance)} due. Pay by UPI or bank transfer here:`;
    try {
      if (navigator.share) { await navigator.share({ title: `Invoice ${v.number}`, text, url }); return; }
      await navigator.clipboard.writeText(url); setToast("Payment link copied");
    } catch (e) { if ((e as Error)?.name !== "AbortError") setToast("Payment link ready below"); }
  });

  return (
    <>
      <div className="gutter">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`mx-pill ${tone}`} data-invoice-status={status}>{label}</span>
        </div>
        {v.fromQuote && <p className="mt-1 text-[14px] text-[#5E6878]">From quotation <Link prefetch={false} href={`/m/business/quotes/${v.fromQuote.id}`} className="font-semibold text-[#174A78]">{v.fromQuote.number}</Link></p>}
        {v.original && <p className="mt-1 text-[14px] text-[#5E6878]">Against invoice <Link prefetch={false} href={`/m/business/invoices/${v.original.id}`} className="font-semibold text-[#174A78]">{v.original.number}</Link></p>}

        {/* Money, as the server computed it. */}
        {!draft && !cn && (
          <section className="mx-card mt-4 px-4 py-4" aria-label="Payment summary" data-balance={v.balance}>
            {!v.cancelled && v.balance <= 0 && !cn ? (
              <div className="flex items-center gap-3" data-settled>
                <span className={`grid size-12 shrink-0 place-items-center rounded-full bg-[#E3F1EA] text-[#1F6B4A] ${justPaid ? "check-pop" : ""}`} aria-hidden><Check size={26} strokeWidth={2.5} /></span>
                <span className="flex flex-col">
                  <span className="text-[17px] font-semibold text-[#1F6B4A]">Paid in full</span>
                  <span className="serif num text-[28px] leading-9 text-[#0A2352]">{money(v.received || v.total)}</span>
                </span>
              </div>
            ) : (
              <>
                <p className="text-[14px] text-[#4A5568]">{v.cancelled ? "Cancelled" : "Balance due"}</p>
                <p className="serif num mt-0.5 text-[32px] leading-10 text-[#0A2352]">{v.cancelled ? money(v.total) : money(v.balance)}</p>
              </>
            )}
            <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[#E6ECF2] pt-3 text-[13px]">
              <div><dt className="text-[#5E6878]">Total</dt><dd className="num text-[15px] font-semibold">{money(v.total)}</dd></div>
              <div><dt className="text-[#5E6878]">Received</dt><dd className="num text-[15px] font-semibold">{money(v.received)}</dd></div>
              <div><dt className="text-[#5E6878]">{v.credited ? "Credited" : "Due"}</dt><dd className="num text-[15px] font-semibold">{v.credited ? money(v.credited) : nice(v.dueDate)}</dd></div>
            </dl>
            {v.paidAt && <p className="mt-3 text-[14px] text-[#1F6B4A]">Paid on {nice(v.paidAt)}{v.paidNote ? ` · ${v.paidNote}` : ""}</p>}
          </section>
        )}
        {draft && gaps.length > 0 && (
          <p className="note note-warn mt-4">Add your business details before issuing. Still needed: <b>{gaps.join(", ")}</b>. <Link prefetch={false} href="/invoices/settings" className="font-semibold underline">Business details</Link></p>
        )}
        {v.cancelled && <p className="note note-warn mt-4">Cancelled on {nice(v.cancelled.at)}. {v.cancelled.reason}. The number stays used.</p>}
        {error && !dlg && <p className="note note-err mt-4" role="alert">{error}</p>}

        {/* Customer says they paid: confirm only against your own bank or UPI app. */}
        {reported.length > 0 && (
          <section className="mt-4" aria-label="Payments reported by your customer" data-reported>
            <p className="note note-warn">{reported.length === 1 ? "Your customer says they have paid." : `${reported.length} payments reported by your customer.`} Check your bank or UPI app for the reference before you confirm.</p>
            <ul className="group mt-3">
              {reported.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <p className="num font-semibold">{money(p.amount)} by {METHOD[p.method] ?? p.method} on {nice(p.paidOn)}</p>
                  <p className="break-all text-[14px] text-[#4A5568]">Ref {p.reference}{p.payerName ? ` · ${p.payerName}` : ""}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" className="mx-btn mx-btn-primary mx-btn-sm press" disabled={pending} onClick={() => run(() => decidePaymentAction(v.id, p.id, "confirm"), "Payment confirmed")}>Received</button>
                    <button type="button" className="mx-btn mx-btn-ghost mx-btn-sm press" disabled={pending} onClick={() => run(() => decidePaymentAction(v.id, p.id, "reject"), "Marked not received")}>Not received</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* The next action, then the rest. */}
        <div className="mt-4 flex flex-col gap-3" data-invoice-actions>
          {draft ? (
            <>
              <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={gaps.length > 0 || pending} onClick={() => show("issue")}><Send size={20} aria-hidden />Issue for {money(v.total)}</button>
              <Link prefetch={false} href={`/invoices/${v.id}/edit`} className="mx-btn mx-btn-ghost press w-full"><FilePen size={20} aria-hidden />Edit draft</Link>
            </>
          ) : open ? (
            <>
              <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending} onClick={askForPayment} data-ask-payment><Share2 size={20} aria-hidden />Ask for payment</button>
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className="mx-btn mx-btn-ghost press" onClick={() => { setRec({ amount: (v.balance / 100).toFixed(2), date: istDate(new Date()), method: "upi", reference: "" }); show("record"); }}><Plus size={20} aria-hidden />Part payment</button>
                <button type="button" className="mx-btn mx-btn-ghost press" onClick={() => show("paid")} data-mark-paid><CheckCircle2 size={20} aria-hidden />Fully paid</button>
              </div>
            </>
          ) : null}
          {link && open && (
            <p className="text-[14px] leading-5 text-[#4A5568]">Payment link: <a href={link} target="_blank" rel="noopener" className="break-all font-semibold text-[#174A78]" data-paylink>{link}</a>. {v.upiId ? `Money goes straight to ${v.upiId}; BECCI never receives it.` : "Add a UPI ID in Business details to show a scan-to-pay QR."}</p>
          )}
          {!draft && (
            <div className="grid grid-cols-2 gap-3">
              <a href={`/invoices/${v.id}/pdf?download=1`} download className="mx-btn mx-btn-soft press"><Download size={20} aria-hidden />PDF</a>
              {!v.cancelled && <button type="button" className="mx-btn mx-btn-soft press" onClick={() => show("email")}><Mail size={20} aria-hidden />Email</button>}
            </div>
          )}
        </div>
        {!draft && !cn && !v.cancelled && v.emailedAt && <p className="mt-2 text-[13px] text-[#5E6878]">Emailed {v.emailCount} time{v.emailCount === 1 ? "" : "s"}.</p>}
      </div>

      <details className="fold gutter mt-6" open={draft} data-doc-fold>
        <summary className="press"><FileText size={20} className="text-[#174A78]" aria-hidden />View the full {cn ? "credit note" : "invoice"}<ChevronDown size={20} className="chev" aria-hidden /></summary>
        <div className="-mt-px">{children}</div>
      </details>

      {received.length > 0 && (
        <section className="gutter mt-8" aria-labelledby="rcv-h">
          <div className="sec-h"><h2 id="rcv-h">Payments received</h2></div>
          <ul className="group mt-3">
            {received.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3" data-payment={p.amount}>
                <span className="flex min-w-0 flex-1 flex-col"><span className="num font-semibold">{money(p.amount)}</span>
                  <span className="text-[14px] text-[#4A5568]">{METHOD[p.method] ?? p.method} · {nice(p.paidOn)}{p.reference ? ` · ${p.reference}` : ""}</span></span>
                {!v.cancelled && <button type="button" className="mx-btn mx-btn-ghost mx-btn-sm press" onClick={() => show({ remove: p })}>Remove</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.credits.length > 0 && (
        <section className="gutter mt-8" aria-labelledby="cn-h">
          <div className="sec-h"><h2 id="cn-h">Credit notes</h2></div>
          <ul className="group mt-3">
            {v.credits.map((c) => (
              <li key={c.id}><Link prefetch={false} href={`/m/business/invoices/${c.id}`} className="row press">
                <span className="flex min-w-0 flex-1 flex-col"><span className="font-semibold">{c.number}</span><span className="text-[14px] text-[#4A5568]">{nice(c.date)}{c.cancelled ? " · Cancelled" : ""}</span></span>
                <span className={`num font-semibold ${c.cancelled ? "text-[#5E6878] line-through" : ""}`}>−{money(c.total)}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      {/* Rarely used, kept apart from the main actions. */}
      <section className="gutter mt-8" aria-label="More">
        <ul className="group">
          {v.paidAt && !cn && !v.cancelled && <li><button type="button" className="row press w-full text-left" onClick={() => show("unpaid")}><Check size={20} className="text-[#5E6878]" aria-hidden /><span className="flex-1">Mark as unpaid</span></button></li>}
          {!draft && !cn && !v.cancelled && !v.creditBlocked && <li><Link prefetch={false} href={`/invoices/${v.id}/credit-note`} className="row press"><FileMinus2 size={20} className="text-[#5E6878]" aria-hidden /><span className="flex-1">Issue a credit note</span><span className="text-[13px] text-[#5E6878]">Full page</span></Link></li>}
          {!draft && !v.cancelled && <li><button type="button" className="row press w-full text-left text-[#A23B2A]" onClick={() => { setWhy(""); show("cancel"); }}><Ban size={20} aria-hidden /><span className="flex-1">Cancel {doc}</span></button></li>}
          {draft && <li><button type="button" className="row press w-full text-left text-[#A23B2A]" onClick={() => show("delete")}><Trash2 size={20} aria-hidden /><span className="flex-1">Delete draft</span></button></li>}
        </ul>
      </section>

      <Sheet open={dlg === "issue"} onClose={() => setDlg(null)} title="Issue this invoice?">
        <p className="text-[16px] leading-6 text-[#4A5568]">It gets the next invoice number for this financial year and can no longer be changed.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-primary press mt-5 w-full" disabled={pending} onClick={() => run(() => issueAction(v.id), () => router.replace(`/m/business/invoices/${v.id}?issued=1`))}>{pending ? "Issuing…" : `Issue for ${money(v.total)}`}</button>
      </Sheet>

      <Sheet open={dlg === "delete"} onClose={() => setDlg(null)} title="Delete this draft?">
        <p className="text-[16px] leading-6 text-[#4A5568]">The draft and its items are removed. This cannot be undone.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-danger press mt-5 w-full" disabled={pending} onClick={() => run(() => deleteDraftAction(v.id), () => router.replace("/m/business/invoices"))}>Delete draft</button>
      </Sheet>

      <Sheet open={dlg === "paid"} onClose={() => setDlg(null)} title="Mark as fully paid">
        <div className="flex flex-col gap-4">
          <F label="Payment received on"><input className="input" type="date" min={v.invoiceDate} max={istDate(new Date())} value={paid.date} onChange={(e) => setPaid({ ...paid, date: e.target.value })} /></F>
          <F label="Paid by"><select className="input" value={paid.method} onChange={(e) => setPaid({ ...paid, method: e.target.value })}>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>
          <F label="Reference (optional)" hint="UPI reference, cheque number or bank transfer ID."><input className="input" maxLength={200} value={paid.note} onChange={(e) => setPaid({ ...paid, note: e.target.value })} /></F>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending} onClick={() => run(() => setPaidAction(v.id, true, paid.date, paid.note, paid.method), () => { setJustPaid(true); setToast("Marked as paid"); router.refresh(); })} data-confirm-paid>Mark as paid</button>
        </div>
      </Sheet>

      <Sheet open={dlg === "record"} onClose={() => setDlg(null)} title="Record a part payment">
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-[#4A5568]">Balance due: <span className="num font-semibold text-[#121826]">{money(v.balance)}</span></p>
          <F label="Amount received (₹)"><input className="input num" inputMode="decimal" value={rec.amount} onChange={(e) => setRec({ ...rec, amount: e.target.value })} /></F>
          <F label="Received on"><input className="input" type="date" min={v.invoiceDate} max={istDate(new Date())} value={rec.date} onChange={(e) => setRec({ ...rec, date: e.target.value })} /></F>
          <F label="Paid by"><select className="input" value={rec.method} onChange={(e) => setRec({ ...rec, method: e.target.value })}>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>
          <F label="Reference (optional)" hint="UPI or bank reference (UTR), or cheque number."><input className="input" maxLength={40} value={rec.reference} onChange={(e) => setRec({ ...rec, reference: e.target.value })} /></F>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending} onClick={() => run(() => recordPaymentAction(v.id, rec), "Payment recorded")}>{pending ? "Saving…" : "Record payment"}</button>
        </div>
      </Sheet>

      <Sheet open={dlg === "unpaid"} onClose={() => setDlg(null)} title="Mark as unpaid?">
        <p className="text-[16px] leading-6 text-[#4A5568]">All payments recorded on this invoice are removed and the full balance is due again.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-primary press mt-5 w-full" disabled={pending} onClick={() => run(() => setPaidAction(v.id, false, "", ""), "Marked as unpaid")}>Mark as unpaid</button>
      </Sheet>

      <Sheet open={dlg === "email"} onClose={() => setDlg(null)} title={`Email ${v.number ?? doc}`}>
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-[#4A5568]">The PDF is attached. Replies go to the email in your business details.</p>
          <F label="Customer email"><input className="input" type="email" inputMode="email" autoComplete="email" value={to} onChange={(e) => setTo(e.target.value)} /></F>
          <F label="Message (optional)"><textarea className="input" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Dear ${v.buyerName || "customer"}, please find our ${doc} attached.`} /></F>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending || !to} onClick={() => run(() => emailInvoiceAction(v.id, to, msg), `Emailed to ${to}`)}>{pending ? "Sending…" : `Send ${doc}`}</button>
        </div>
      </Sheet>

      <Sheet open={dlg === "cancel"} onClose={() => setDlg(null)} title={`Cancel ${v.number ?? doc}?`}>
        <div className="flex flex-col gap-4">
          <p className="text-[16px] leading-6 text-[#4A5568]">{cn ? "The credit is reversed and the invoice balance goes back up. The number stays used." : "Cancel only if the supply did not happen or the invoice was raised by mistake. The number stays used. If goods came back or you gave a discount, issue a credit note instead."}</p>
          <F label="Reason for cancelling"><textarea className="input" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example: order cancelled before delivery" /></F>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-danger press w-full" disabled={pending} onClick={() => run(() => cancelAction(v.id, why), `${cn ? "Credit note" : "Invoice"} cancelled`)}>Cancel {doc}</button>
        </div>
      </Sheet>

      <Sheet open={!!dlg && typeof dlg === "object"} onClose={() => setDlg(null)} title="Remove this payment?">
        <p className="text-[16px] leading-6 text-[#4A5568]">{dlg && typeof dlg === "object" ? `${money(dlg.remove.amount)} received on ${nice(dlg.remove.paidOn)} is removed and added back to the balance due.` : ""}</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-danger press mt-5 w-full" disabled={pending} onClick={() => dlg && typeof dlg === "object" && run(() => decidePaymentAction(v.id, dlg.remove.id, "remove"), "Payment removed")}>Remove payment</button>
      </Sheet>

      <Toast message={toast} onDone={clear} />
    </>
  );
}
