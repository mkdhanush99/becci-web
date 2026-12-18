// Private payment page for one invoice, opened by the customer from the link the business shared.
// The money goes straight to the business's own UPI ID or bank account. BECCI never receives or holds it.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Alert, Logo, StatusPill, btnClass } from "@/design/ui";
import { istDate, rupees } from "@/lib/gst";
import { payView } from "@/lib/invoices";
import { CopyUpi, ReportForm } from "./ReportForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pay invoice", robots: { index: false, follow: false }, referrer: "no-referrer" };

const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await payView(token);
  if (!v) notFound();
  // PNG, not SVG: some phone browsers and share previews draw the stroked QR SVG blank.
  const qr = v.upi ? await QRCode.toDataURL(v.upi, { margin: 2, width: 512, errorCorrectionLevel: "M", color: { dark: "#121826", light: "#ffffff" } }) : null;
  const bank = ([["Bank", v.bank.name], ["Account no.", v.bank.account], ["IFSC", v.bank.ifsc]] as [string, string][]).filter(([, x]) => x);
  const canPay = v.state === "open";

  return (
    <main className="min-h-dvh bg-bg-subtle px-4 py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
        <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:p-6" data-pay-page={v.state}>
          <div className="flex flex-col gap-1">
            <p className="t-overline text-text-tertiary">Invoice from</p>
            <h1 className="t-h2 text-text-primary" data-business>{v.business}</h1>
            {v.gstin && <p className="t-body-s text-text-secondary">GSTIN {v.gstin}</p>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 t-body-m">
            <dt className="text-text-secondary">Invoice</dt><dd className="font-semibold text-text-primary" data-pay-number>{v.number}</dd>
            {v.customer && <><dt className="text-text-secondary">Billed to</dt><dd className="text-text-primary">{v.customer}</dd></>}
            <dt className="text-text-secondary">Invoice date</dt><dd className="text-text-primary">{nice(v.invoiceDate)}</dd>
            <dt className="text-text-secondary">Due date</dt><dd className="text-text-primary">{nice(v.dueDate)}{v.overdue && <StatusPill tone="warning" className="ml-2">Overdue</StatusPill>}</dd>
            <dt className="text-text-secondary">Invoice total</dt><dd className="tabular-nums text-text-primary">{rupees(v.total)}</dd>
            {v.credits > 0 && <><dt className="text-text-secondary">Credit notes</dt><dd className="tabular-nums text-text-primary">− {rupees(v.credits)}</dd></>}
            {v.received > 0 && <><dt className="text-text-secondary">Already received</dt><dd className="tabular-nums text-text-primary">− {rupees(v.received)}</dd></>}
          </dl>

          {v.state === "cancelled" && <Alert tone="warning" title="This invoice has been cancelled">Nothing is due on it. Contact {v.business} if you have questions.</Alert>}
          {v.state === "paid" && <Alert tone="success" title="Paid in full">{v.business} has recorded this invoice as paid. Thank you.</Alert>}

          {canPay && (
            <>
              <div className="flex items-baseline justify-between gap-3 rounded-ds-md bg-bg-accent-soft px-4 py-3">
                <span className="t-label-m text-text-secondary">Amount due</span>
                <span className="t-h2 tabular-nums text-text-primary" data-pay-due={v.due}>{rupees(v.due)}</span>
              </div>
              {v.pending.length > 0 && (
                <Alert tone="info" title="Payment reported">
                  {v.pending.map((p) => `${rupees(p.amount)} (ref ${p.reference})`).join(", ")} {v.pending.length === 1 ? "is" : "are"} waiting for {v.business} to confirm. Do not pay again for the same amount.
                </Alert>
              )}
              {qr && v.upi && (
                <div className="flex flex-col items-center gap-3 rounded-ds-md border border-border-default p-4 sm:flex-row sm:items-center" data-pay-upi>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} width={176} height={176} className="h-44 w-44 shrink-0 bg-white [image-rendering:pixelated]" alt={`UPI QR code to pay ${rupees(v.due)} to ${v.upiId}`} data-qr />
                  <div className="flex min-w-0 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
                    <p className="t-label-m text-text-primary">Scan with any UPI app</p>
                    <p className="t-body-s text-text-secondary">Google Pay, PhonePe, Paytm, BHIM or your bank&apos;s app. The amount is filled in for you.</p>
                    <a href={v.upi} className={btnClass("primary")} data-upi-link>Pay {rupees(v.due)} with a UPI app</a>
                    <p className="t-body-s break-all text-text-secondary">UPI ID <span className="font-semibold text-text-primary" data-upi-id>{v.upiId}</span> <CopyUpi id={v.upiId} /></p>
                  </div>
                </div>
              )}
              {bank.length > 0 && (
                <div className="rounded-ds-md border border-border-default p-4" data-pay-bank>
                  <p className="t-label-m text-text-primary">Or pay by bank transfer</p>
                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 t-body-s">{bank.map(([k, x]) => <div key={k} className="contents"><dt className="text-text-secondary">{k}</dt><dd className="break-all font-semibold text-text-primary">{x}</dd></div>)}</dl>
                  <p className="mt-1 t-body-s text-text-secondary">Mention {v.number} in the transfer remarks.</p>
                </div>
              )}
              {!qr && !bank.length && <p className="t-body-m text-text-secondary">Contact {v.business} for payment details.</p>}
            </>
          )}
          <a href={`/pay/${token}/pdf?download=1`} className="t-label-m self-start text-text-accent underline" download>Download invoice PDF</a>
        </section>

        {canPay && (
          <section aria-labelledby="paid-h" className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:p-6">
            <h2 id="paid-h" className="t-h3 text-text-primary">Already paid?</h2>
            <p className="t-body-s text-text-secondary">Tell {v.business} the transaction reference so they can match your payment quickly.</p>
            <ReportForm token={token} due={(v.due / 100).toFixed(2)} today={istDate(new Date())} min={v.invoiceDate} business={v.business} />
          </section>
        )}

        <p className="t-body-s px-1 text-text-tertiary" data-direct-note>
          Payments go directly to {v.business}. BECCI does not receive, hold or refund this money. For questions about this invoice, contact {v.business}.
        </p>
        <div className="flex items-center gap-2 px-1 text-text-tertiary"><span className="t-body-s">Invoice sent with the BECCI member portal</span><Logo className="h-4 w-[66px]" /></div>
      </div>
    </main>
  );
}
