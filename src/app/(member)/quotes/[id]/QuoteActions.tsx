"use client";
// Actions on one quotation: edit and send a draft; share (phone share sheet with the PDF, or WhatsApp), email, download
// and print a sent one; record the customer's answer; turn it into a draft invoice.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, ButtonLink, FieldShell, TextField, btnClass, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { convertQuoteAction, deleteDraftAction, emailInvoiceAction, issueAction, setQuoteStatusAction } from "../../invoices/actions";

type V = { id: string; status: string; number: string | null; total: number; totalText: string; validUntil: string; buyerEmail: string; buyerName: string; business: string;
  emailedAt: string | null; emailCount: number; convertedId: string | null };

export function QuoteActions({ v, gaps }: { v: V; gaps: string[] }) {
  const router = useRouter();
  const [dlg, setDlg] = useState<null | "send" | "delete" | "email" | "convert" | "declined">(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [to, setTo] = useState(v.buyerEmail);
  const [msg, setMsg] = useState("");
  const [sharing, setSharing] = useState(false);
  const [pending, start] = useTransition();
  const draft = v.status === "draft";
  const open = (d: typeof dlg) => { setError(null); setDlg(d); };
  const pdf = `/quotes/${v.id}/pdf`;
  const file = `${(v.number ?? "quotation").replace(/[^A-Za-z0-9-]+/g, "-")}.pdf`;
  const text = `Dear ${v.buyerName || "Sir/Madam"}, please find our quotation ${v.number ?? ""} for ${v.totalText}, valid until ${v.validUntil}. Regards, ${v.business}`;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { setError(("error" in r && r.error) || "Something went wrong. Try again."); return; }
    setDlg(null); after();
  });
  const print = () => {
    const h = document.documentElement;
    h.classList.add("inv-printing");
    const done = () => { h.classList.remove("inv-printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1000);
  };
  // Phone share sheet with the PDF attached (WhatsApp, Gmail, etc.). Browsers without file sharing get the download instead.
  const share = async () => {
    setSharing(true);
    try {
      const blob = await (await fetch(pdf)).blob();
      const f = new File([blob], file, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: `Quotation ${v.number}`, text }); return; }
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file });
      a.click(); URL.revokeObjectURL(a.href);
      setToast("PDF downloaded. Attach it in WhatsApp or email.");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setToast("Could not share. Use Download PDF instead.");
    } finally { setSharing(false); }
  };

  return (
    <div className="flex flex-col gap-3 print:hidden" data-quote-actions>
      {draft && gaps.length > 0 && <Alert tone="warning" title="Add your business details to send this quotation">Still needed: {gaps.join(", ")}. <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link></Alert>}
      {!draft && v.emailedAt && (
        <p className="t-body-s text-text-secondary">Emailed {v.emailCount} time{v.emailCount === 1 ? "" : "s"}, last on {new Date(v.emailedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.</p>
      )}
      {draft ? (
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/quotes/${v.id}/edit`} iconLeft="pencil">Edit draft</ButtonLink>
          <Button type="button" variant="secondary" disabled={gaps.length > 0} onClick={() => open("send")}>Send quotation</Button>
          <a href={`${pdf}?download=1`} className={btnClass("secondary")} download><span className="inline-flex items-center gap-2">Download PDF</span></a>
          <Button type="button" variant="ghost" iconLeft="trash" onClick={() => open("delete")}>Delete draft</Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button type="button" iconLeft="share" disabled={sharing} onClick={share}>{sharing ? "Preparing…" : "Share PDF"}</Button>
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={btnClass("secondary")}><span className="inline-flex items-center gap-2">WhatsApp message</span></a>
            <Button type="button" variant="secondary" iconLeft="mail" onClick={() => open("email")}>Email</Button>
            <a href={`${pdf}?download=1`} className={btnClass("secondary")} download><span className="inline-flex items-center gap-2">Download PDF</span></a>
            <Button type="button" variant="secondary" onClick={print}>Print</Button>
          </div>
          <section aria-labelledby="q-answer" className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4">
            <h2 id="q-answer" className="t-label-m text-text-primary">Customer&apos;s answer</h2>
            {v.convertedId ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="t-body-s text-text-secondary">An invoice has been made from this quotation.</p>
                <ButtonLink href={`/invoices/${v.convertedId}`} variant="secondary" iconLeft="arrow-right">Open invoice</ButtonLink>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" iconLeft="file-text" onClick={() => open("convert")}>Make invoice</Button>
                {v.status !== "accepted" && <Button type="button" variant="secondary" iconLeft="check-circle" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, "accepted"), () => { setToast("Marked as accepted"); router.refresh(); })}>Mark accepted</Button>}
                {v.status !== "declined" && <Button type="button" variant="ghost" onClick={() => open("declined")}>Mark declined</Button>}
                {(v.status === "accepted" || v.status === "declined") && <Button type="button" variant="ghost" iconLeft="refresh" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, ""), () => { setToast("Marked as waiting"); router.refresh(); })}>Undo answer</Button>}
              </div>
            )}
            {error && !dlg && <Alert tone="error" title={error} />}
          </section>
        </>
      )}

      <Dialog open={dlg === "send"} onClose={() => setDlg(null)} title="Send this quotation?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep as draft</Button><Button type="button" disabled={pending} onClick={() => run(() => issueAction(v.id), () => router.replace(`/quotes/${v.id}?issued=1`))}>{pending ? "Saving…" : `Send for ${v.totalText}`}</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        It gets the next quotation number and can no longer be changed. Then share it on WhatsApp, email it or download the PDF.
      </Dialog>

      <Dialog open={dlg === "delete"} tone="destructive" onClose={() => setDlg(null)} title="Delete this draft?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Keep draft</Button><Button type="button" variant="danger" disabled={pending} onClick={() => run(() => deleteDraftAction(v.id), () => router.replace("/quotes?deleted=1"))}>Delete draft</Button></>}>
        The draft and its items are removed. This cannot be undone.
      </Dialog>

      <Dialog open={dlg === "convert"} onClose={() => setDlg(null)} title="Make an invoice from this quotation?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => start(async () => {
          const r = await convertQuoteAction(v.id);
          if (!r.ok) { setError(r.error); return; }
          router.push(`/invoices/${r.id}/edit?saved=1`);
        })}>{pending ? "Making…" : "Make invoice"}</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        A draft invoice opens with the same customer, items and prices, dated today. Check it, then issue it. The quotation is marked accepted.
      </Dialog>

      <Dialog open={dlg === "declined"} onClose={() => setDlg(null)} title="Mark as declined?"
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, "declined"), () => { setToast("Marked as declined"); router.refresh(); })}>Mark declined</Button></>}>
        {error && <Alert tone="error" title={error} className="mb-3" />}
        Use this when the customer said no. You can undo it later.
      </Dialog>

      <Dialog open={dlg === "email"} onClose={() => setDlg(null)} title={`Email ${v.number}`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDlg(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={() => run(() => emailInvoiceAction(v.id, to, msg), () => { setToast(`Quotation emailed to ${to}`); router.refresh(); })}>{pending ? "Sending…" : "Send quotation"}</Button></>}>
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error" title={error} />}
          <p>The quotation PDF is attached. Replies go to the email in your business details.</p>
          <TextField id="qm-to" name="" label="Customer email" type="email" value={to} onChange={(e) => setTo(e.target.value)} />
          <FieldShell id="qm-msg" label="Message" required={false}>
            <textarea id="qm-msg" rows={3} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} className={inputClass()} placeholder={`Dear ${v.buyerName || "customer"}, please find our quotation attached.`} />
          </FieldShell>
        </div>
      </Dialog>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
