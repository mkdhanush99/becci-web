"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, ButtonLink, FieldShell, SelectField, TextField, btnClass, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { istDate, rupees } from "@/lib/gst";
import { cancelAction, deleteDraftAction, emailInvoiceAction, issueAction, setPaidAction } from "../actions";

type V = { id: string; status: string; number: string | null; total: number; invoiceDate: string; buyerEmail: string; buyerName: string; paidAt: string | null; paidNote: string; emailedAt: string | null; emailCount: number;
  kind: "invoice" | "credit"; cancelled: boolean; activeCredits: number; creditBlocked: string | null; balance: number };
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function InvoiceActions({ v, gaps }: { v: V; gaps: string[] }) {
  const router = useRouter();
  const [dlg, setDlg] = useState<null | "issue" | "delete" | "email" | "paid" | "unpaid" | "cancel">(null);
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [to, setTo] = useState(v.buyerEmail);
  const [msg, setMsg] = useState("");
  const [paidOn, setPaidOn] = useState(istDate(new Date()));
  const [paidNote, setPaidNote] = useState("");
  const [paidHow, setPaidHow] = useState("upi");
  const [pending, start] = useTransition();
  const draft = v.status === "draft";
  const cn = v.kind === "credit";
  const doc = cn ? "credit note" : "invoice";
  const open = (d: typeof dlg) => { setError(null); setDlg(d); };

  const print = () => {
    const h = document.documentElement;
    h.classList.add("inv-printing");
    const done = () => { h.classList.remove("inv-printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1000);
  };
  const run = (fn: () => Promise<{ ok: boolean; error?: string } | { ok: true; number?: string }>, after: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { setError(("error" in r && r.error) || "Something went wrong. Try again."); return; }
    setDlg(null); after();
  });

  return (
    <div className="flex flex-col gap-3 print:hidden">
      {draft && gaps.length > 0 && <Alert tone="warning" title="Add your business details to issue this invoice">Still needed: {gaps.join(", ")}. <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link></Alert>}
      {!draft && !v.cancelled && (
        <p className="t-body-s text-text-secondary" data-paid-line>
          {cn ? "" : v.paidAt ? `Paid on ${nice(v.paidAt)}${v.paidNote ? ` · ${v.paidNote}` : ""}.` : v.activeCredits && !v.balance ? "Fully credited." : `Not fully paid yet · balance due ${rupees(v.balance)}.`}
          {v.emailedAt && ` Emailed ${v.emailCount} time${v.emailCount === 1 ? "" : "s"}, last on ${new Date(v.emailedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {draft ? (
          <>
            <ButtonLink href={`/invoices/${v.id}/edit`} iconLeft="pencil">Edit draft</ButtonLink>
            <Button type="button" variant="secondary" disabled={gaps.length > 0} onClick={() => open("issue")}>Issue invoice</Button>
          </>
        ) : cn || v.cancelled ? null : v.paidAt
          ? <Button type="button" variant="secondary" onClick={() => open("unpaid")}>Mark as unpaid</Button>
          : <Button type="button" iconLeft="check-circle" onClick={() => open("paid")}>Mark as paid</Button>}
        {!draft && !v.cancelled && <Button type="button" variant="secondary" iconLeft="mail" onClick={() => open("email")}>Email to customer</Button>}
        <a href={`/invoices/${v.id}/pdf?download=1`} className={btnClass("secondary")} download><span className="inline-flex items-center gap-2">Download PDF</span></a>
        <Button type="button" variant="secondary" onClick={print}>Print</Button>
        {!draft && !cn && !v.cancelled && !v.creditBlocked && <ButtonLink href={`/invoices/${v.id}/credit-note`} variant="secondary">Issue credit note</ButtonLink>}
        {!draft && !v.cancelled && <Button type="button" variant="ghost" onClick={() => { setWhy(""); open("cancel"); }}>Cancel {doc}</Button>}
        {draft && <Button type="button" variant="ghost" iconLeft="trash" onClick={() => open("delete")}>Delete draft</Button>}
      </div>

      <Dialog open={dlg === "cancel"} tone="destructive" onClose={() => setDlg(null)} title={`Cancel ${v.number}?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep {doc}</Button><Button type="button" variant="danger" disabled={pending} onClick={() => run(() => cancelAction(v.id, why), () => { setToast(`${cn ? "Credit note" : "Invoice"} cancelled`); router.refresh(); })}>Cancel {doc}</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error" title={error} />}
          <p>{cn
            ? "The credit is reversed and the invoice balance goes back up. The number stays used."
            : "Cancel only if the supply did not happen or the invoice was raised by mistake. The number stays used and is not reused. If the customer returned goods or got a discount, issue a credit note instead."}</p>
          <FieldShell id="cancel-why" label="Reason for cancelling" error={null}>
            <textarea id="cancel-why" rows={2} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} className={inputClass()} placeholder="For example: order cancelled before delivery" />
          </FieldShell>
        </div>
      </Dialog>

      <Dialog open={dlg === "issue"} onClose={() => setDlg(null)} title="Issue this invoice?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep as draft</Button><Button type="button" disabled={pending} onClick={() => run(() => issueAction(v.id), () => router.replace(`/invoices/${v.id}?issued=1`))}>{pending ? "Issuing…" : `Issue for ${rupees(v.total)}`}</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        It gets the next invoice number for this financial year and can no longer be changed.
      </Dialog>

      <Dialog open={dlg === "delete"} tone="destructive" onClose={() => setDlg(null)} title="Delete this draft?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep draft</Button><Button type="button" variant="danger" disabled={pending} onClick={() => run(() => deleteDraftAction(v.id), () => router.replace("/invoices?deleted=1"))}>Delete draft</Button></>}>
        The draft and its items are removed. This cannot be undone.
      </Dialog>

      <Dialog open={dlg === "email"} onClose={() => setDlg(null)} title={`Email ${v.number}`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => emailInvoiceAction(v.id, to, msg), () => { setToast(`${cn ? "Credit note" : "Invoice"} emailed to ${to}`); router.refresh(); })}>{pending ? "Sending…" : `Send ${doc}`}</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error" title={error} />}
          <p>The {doc} PDF is attached. Replies go to the email in your business details.</p>
          <TextField id="em-to" name="" label="Customer email" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
          <FieldShell id="em-msg" label="Message" required={false}>
            <textarea id="em-msg" rows={3} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} className={inputClass()} placeholder={`Dear ${v.buyerName || "customer"}, please find our invoice attached.`} />
          </FieldShell>
        </div>
      </Dialog>

      <Dialog open={dlg === "paid"} onClose={() => setDlg(null)} title={`Mark ${v.number} as paid`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => setPaidAction(v.id, true, paidOn, paidNote, paidHow), () => { setToast("Marked as paid"); router.refresh(); })}>Mark as paid</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error" title={error} />}
          <TextField id="paid-on" name="" label="Payment received on" type="date" min={v.invoiceDate} max={istDate(new Date())} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <SelectField id="paid-how" name="" label="Paid by" value={paidHow} onChange={(e) => setPaidHow(e.target.value)} options={[{ value: "upi", label: "UPI" }, { value: "bank", label: "Bank transfer (NEFT/IMPS/RTGS)" }, { value: "cash", label: "Cash" }, { value: "cheque", label: "Cheque" }, { value: "other", label: "Other" }]} />
          <TextField id="paid-note" name="" label="Reference" required={false} maxLength={200} value={paidNote} onChange={(e) => setPaidNote(e.target.value)} hint="For example: UPI reference, cheque number or bank transfer ID." />
        </div>
      </Dialog>

      <Dialog open={dlg === "unpaid"} onClose={() => setDlg(null)} title={`Mark ${v.number} as unpaid?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => setPaidAction(v.id, false, "", ""), () => { setToast("Marked as unpaid"); router.refresh(); })}>Mark as unpaid</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        All payments recorded on this invoice are removed and the full balance is due again.
      </Dialog>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
