"use client";
// Actions on one quotation for the phone, through the website's server actions. "Make invoice" creates a draft
// invoice on the server and opens it; nothing is issued without the member's own confirmation.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import { Check, Download, FilePen, FileText, Mail, RotateCcw, Send, Share2, Trash2, X, ChevronDown } from "lucide-react";
import { Sheet } from "@/mobile/Sheet";
import { Toast } from "@/mobile/Toast";
import { convertQuoteAction, deleteDraftAction, emailInvoiceAction, issueAction, setQuoteStatusAction } from "@/app/(member)/invoices/actions";

type V = { id: string; status: string; number: string | null; total: number; totalText: string; validUntil: string; buyerEmail: string; buyerName: string; business: string;
  emailedAt: string | null; emailCount: number; convertedTo: { id: string; number: string | null } | null };
const PILL: Record<string, [string, string]> = { draft: ["mx-pill-muted", "Draft"], sent: ["mx-pill-info", "Sent"], accepted: ["mx-pill-ok", "Accepted"], declined: ["mx-pill-err", "Declined"], expired: ["mx-pill-warn", "Expired"], invoiced: ["mx-pill-muted", "Invoiced"], cancelled: ["mx-pill-err", "Cancelled"] };

export function QuoteActionsM({ v, gaps, issuedNow, children }: { v: V; gaps: string[]; issuedNow: boolean; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dlg, setDlg] = useState<null | "send" | "delete" | "email" | "convert" | "declined">(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(issuedNow ? `Quotation ${v.number} is ready to share` : null);
  const clear = useCallback(() => setToast(null), []);
  const [to, setTo] = useState(v.buyerEmail);
  const [msg, setMsg] = useState("");
  const draft = v.status === "draft";
  const [tone, label] = PILL[v.status] ?? PILL.draft;
  const pdf = `/quotes/${v.id}/pdf`;
  const file = `${(v.number ?? "quotation").replace(/[^A-Za-z0-9-]+/g, "-")}.pdf`;
  const text = `Dear ${v.buyerName || "Sir/Madam"}, please find our quotation ${v.number ?? ""} for ${v.totalText}, valid until ${v.validUntil}. Regards, ${v.business}`;
  const show = (d: typeof dlg) => { setError(null); setDlg(d); };
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string | (() => void)) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) { setError(r.error || "Something went wrong. Try again."); return; }
    setDlg(null);
    if (typeof done === "string") { setToast(done); router.refresh(); } else done();
  });
  // Share the PDF itself through the phone's share sheet; fall back to downloading it.
  const share = () => start(async () => {
    try {
      const blob = await (await fetch(pdf)).blob();
      const f = new File([blob], file, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: `Quotation ${v.number}`, text }); return; }
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file });
      a.click(); URL.revokeObjectURL(a.href);
      setToast("PDF downloaded. Attach it in WhatsApp or email.");
    } catch (e) { if ((e as Error)?.name !== "AbortError") setToast("Could not share. Use PDF instead."); }
  });

  return (
    <>
      <div className="gutter">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`mx-pill ${tone}`} data-quote-status={v.status}>{label}</span>
        </div>
        {!draft && <p className="mt-1 text-[14px] text-[#5E6878]">Valid until {v.validUntil}{v.emailedAt ? ` · emailed ${v.emailCount} time${v.emailCount === 1 ? "" : "s"}` : ""}</p>}
        {draft && gaps.length > 0 && <p className="note note-warn mt-4">Add your business details before sending. Still needed: <b>{gaps.join(", ")}</b>. <Link prefetch={false} href="/invoices/settings" className="font-semibold underline">Business details</Link></p>}
        {error && !dlg && <p className="note note-err mt-4" role="alert">{error}</p>}

        <div className="mt-4 flex flex-col gap-3" data-quote-actions>
          {draft ? (
            <>
              <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={gaps.length > 0 || pending} onClick={() => show("send")}><Send size={20} aria-hidden />Send for {v.totalText}</button>
              <Link prefetch={false} href={`/quotes/${v.id}/edit`} className="mx-btn mx-btn-ghost press w-full"><FilePen size={20} aria-hidden />Edit draft</Link>
            </>
          ) : (
            <>
              {v.convertedTo ? (
                <Link prefetch={false} href={`/m/business/invoices/${v.convertedTo.id}`} className="mx-btn mx-btn-primary press w-full"><FileText size={20} aria-hidden />Open invoice {v.convertedTo.number ?? "(draft)"}</Link>
              ) : (
                <button type="button" className="mx-btn mx-btn-primary press w-full" onClick={() => show("convert")} data-make-invoice><FileText size={20} aria-hidden />Make invoice</button>
              )}
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className="mx-btn mx-btn-soft press" disabled={pending} onClick={share}><Share2 size={20} aria-hidden />Share PDF</button>
                <button type="button" className="mx-btn mx-btn-soft press" onClick={() => show("email")}><Mail size={20} aria-hidden />Email</button>
              </div>
            </>
          )}
        </div>

        {!draft && !v.convertedTo && (
          <section className="mt-6" aria-labelledby="ans-h">
            <h2 id="ans-h" className="text-[17px] font-semibold">Customer&apos;s answer</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {v.status !== "accepted" && <button type="button" className="mx-btn mx-btn-ghost press" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, "accepted"), "Marked as accepted")}><Check size={20} aria-hidden />Accepted</button>}
              {v.status !== "declined" && <button type="button" className="mx-btn mx-btn-ghost press" onClick={() => show("declined")}><X size={20} aria-hidden />Declined</button>}
              {(v.status === "accepted" || v.status === "declined") && <button type="button" className="mx-btn mx-btn-ghost press" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, ""), "Marked as waiting")}><RotateCcw size={20} aria-hidden />Undo</button>}
            </div>
          </section>
        )}
      </div>

      <details className="fold gutter mt-6" open={draft} data-doc-fold>
        <summary className="press"><FileText size={20} className="text-[#174A78]" aria-hidden />View the full {"quotation"}<ChevronDown size={20} className="chev" aria-hidden /></summary>
        <div className="-mt-px">{children}</div>
      </details>

      <section className="gutter mt-8" aria-label="More">
        <ul className="group">
          <li><a href={`${pdf}?download=1`} download className="row press"><Download size={20} className="text-[#5E6878]" aria-hidden /><span className="flex-1">Download PDF</span></a></li>
          {draft && <li><button type="button" className="row press w-full text-left text-[#A23B2A]" onClick={() => show("delete")}><Trash2 size={20} aria-hidden /><span className="flex-1">Delete draft</span></button></li>}
        </ul>
      </section>

      <Sheet open={dlg === "send"} onClose={() => setDlg(null)} title="Send this quotation?">
        <p className="text-[16px] leading-6 text-[#4A5568]">It gets a quotation number and can no longer be edited. You can then share or email it.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-primary press mt-5 w-full" disabled={pending} onClick={() => run(() => issueAction(v.id), () => router.replace(`/m/business/quotes/${v.id}?issued=1`))}>{pending ? "Saving…" : `Send for ${v.totalText}`}</button>
      </Sheet>
      <Sheet open={dlg === "convert"} onClose={() => setDlg(null)} title="Make an invoice from this?">
        <p className="text-[16px] leading-6 text-[#4A5568]">A draft invoice is created with the same customer and items. Check it, then issue it yourself.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-primary press mt-5 w-full" disabled={pending} onClick={() => start(async () => {
          setError(null);
          const r = await convertQuoteAction(v.id);
          if (!r.ok) { setError(r.error); return; }
          router.push(`/m/business/invoices/${r.id}`);
        })}>{pending ? "Creating…" : "Create draft invoice"}</button>
      </Sheet>
      <Sheet open={dlg === "declined"} onClose={() => setDlg(null)} title="Mark as declined?">
        <p className="text-[16px] leading-6 text-[#4A5568]">You can undo this if the customer changes their mind.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-primary press mt-5 w-full" disabled={pending} onClick={() => run(() => setQuoteStatusAction(v.id, "declined"), "Marked as declined")}>Mark declined</button>
      </Sheet>
      <Sheet open={dlg === "delete"} onClose={() => setDlg(null)} title="Delete this draft?">
        <p className="text-[16px] leading-6 text-[#4A5568]">The draft and its items are removed. This cannot be undone.</p>
        {error && <p className="note note-err mt-4" role="alert">{error}</p>}
        <button type="button" className="mx-btn mx-btn-danger press mt-5 w-full" disabled={pending} onClick={() => run(() => deleteDraftAction(v.id), () => router.replace("/m/business/quotes"))}>Delete draft</button>
      </Sheet>
      <Sheet open={dlg === "email"} onClose={() => setDlg(null)} title={`Email ${v.number ?? "quotation"}`}>
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-[#4A5568]">The PDF is attached. Replies go to the email in your business details.</p>
          <label className="mx-field"><span>Customer email</span><input className="input" type="email" inputMode="email" autoComplete="email" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="mx-field"><span>Message (optional)</span><textarea className="input" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={text} /></label>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending || !to} onClick={() => run(() => emailInvoiceAction(v.id, to, msg), `Emailed to ${to}`)}>{pending ? "Sending…" : "Send quotation"}</button>
        </div>
      </Sheet>
      <Toast message={toast} onDone={clear} />
    </>
  );
}
