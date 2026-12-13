// On-screen and printable GST invoice (same content and order as the PDF). No client code.
import { accentGold, accentHex, amountInWords, creditReasonLabel, fromMilli, rateLabel, rupees, stateLabel, stateName } from "@/lib/gst";
import type { InvoiceView } from "@/lib/invoices";

const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const pct = (v: number) => `${(v / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
const place = (a: { address: string; city: string; stateCode: string; pincode: string }) => [a.address, [a.city, stateName(a.stateCode), a.pincode].filter(Boolean).join(", ")].filter(Boolean).join(", ");

export function InvoiceSheet({ v, logoUrl, qrPng }: { v: InvoiceView; logoUrl?: string | null; qrPng?: string | null }) {
  const accent = accentHex(v.seller.accent);
  const gold = accentGold(v.seller.accent);
  const t = v.totals, inter = t.interState, cn = v.kind === "credit";
  const gst = v.gst;
  const qt = v.kind === "quote";
  const title = qt ? (v.status === "draft" ? "DRAFT QUOTATION" : "QUOTATION") : cn ? "CREDIT NOTE" : v.status === "draft" ? (gst ? "DRAFT INVOICE" : "DRAFT BILL") : gst ? "TAX INVOICE" : "BILL";
  const facts: [string, string][] = qt
    ? [["Quotation no.", v.number ?? "Not sent yet"], ["Date", date(v.invoiceDate)], ["Valid until", date(v.dueDate)],
      ...(gst && v.placeOfSupply ? [["Place of supply", stateLabel(v.placeOfSupply)]] as [string, string][] : [])]
    : cn
    ? [["Credit note no.", v.number ?? ""], ["Date", date(v.invoiceDate)], ["Against invoice", v.original?.number ?? "—"], ["Invoice date", v.original ? date(v.original.date) : "—"],
      ...(gst ? [["Place of supply", stateLabel(v.placeOfSupply) || "—"] as [string, string]] : []), ["Reason", creditReasonLabel(v.reason)]]
    : [[gst ? "Invoice no." : "Bill no.", v.number ?? "Not issued yet"], ["Date", date(v.invoiceDate)], ["Due date", date(v.dueDate)],
      ...(gst ? [["Place of supply", stateLabel(v.placeOfSupply) || "—"], ["Reverse charge", v.reverseCharge ? "Yes" : "No"]] as [string, string][] : [])];
  const bank = ([["Bank", v.seller.bankName], ["Account no.", v.seller.bankAccount], ["IFSC", v.seller.bankIfsc], ["UPI", v.seller.upiId]] as [string, string][]).filter(([, x]) => x && v.kind === "invoice");
  return (
    <article className="invoice-sheet relative overflow-hidden rounded-ds-lg border border-border-default bg-white text-[13px] leading-[1.45] text-[#121826] shadow-sm print:rounded-none print:border-0 print:shadow-none" style={{ ["--inv" as string]: accent }} data-invoice-sheet>
      <div className="h-1.5" style={{ background: accent }} />
      {gold && <div className="h-0.5" style={{ background: gold }} />}
      {(v.status === "draft" || v.cancelled) && <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="rotate-[-30deg] select-none text-[96px] font-bold tracking-widest text-[#DC3333]/[0.08] sm:text-[120px]">{v.cancelled ? "CANCELLED" : "DRAFT"}</span></div>}
      {v.cancelled && <p className="border-b border-[#F3C9C9] bg-[#FDECEC] px-5 py-2 text-[12px] text-[#9B1C1C] sm:px-8" data-cancelled>Cancelled on {date(v.cancelled.at)} · {v.cancelled.reason}</p>}
      <div className="flex flex-col gap-6 p-5 sm:p-8">
        <header className="flex flex-col gap-5 sm:flex-row sm:justify-between">
          <div className="flex min-w-0 gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl && <img src={logoUrl} alt="" className="h-14 max-w-[120px] shrink-0 object-contain" />}
            <div className="min-w-0">
              <p className="font-serif4 text-[19px] font-semibold leading-tight">{v.seller.name || "Your business name"}</p>
              <p className="mt-1 text-[#4A5568]">{place(v.seller)}</p>
              {v.seller.gstin && <p className="font-semibold">GSTIN {v.seller.gstin}</p>}
              <p className="text-[12px] text-[#4A5568]">{[v.seller.phone, v.seller.email].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="text-[19px] font-bold tracking-wide" style={{ color: accent }}>{title}</p>
            <p className="text-[11px] text-[#5E6878]">{qt ? `Price offer · not an invoice${gst ? "" : " · no GST charged"}` : !gst ? (v.status === "draft" ? "Draft until issued" : "Seller not registered under GST · no GST charged") : v.status === "draft" ? "Not a tax invoice until issued" : cn ? "Issued under section 34 of the CGST Act · Original for recipient" : "Original for recipient"}</p>
            <dl className="mt-2 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 sm:justify-end">
              {facts.map(([k, x]) => (
                <div key={k} className="contents"><dt className="text-[#5E6878]">{k}</dt><dd className="font-semibold" data-fact={k}>{x}</dd></div>
              ))}
            </dl>
          </div>
        </header>

        {gold && <hr className="-mt-2 border-0 border-t" style={{ borderColor: gold }} />}
        <section className="rounded-ds-md border-l-[3px] bg-[#F6F7F9] px-4 py-3" style={{ borderColor: gold ?? accent }}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">{qt ? "Quotation for" : "Bill to"}</p>
          <p className="mt-1 text-[15px] font-semibold" data-buyer>{v.buyer.name || "Customer"}</p>
          {place(v.buyer) && <p className="text-[#4A5568]">{place(v.buyer)}</p>}
          {v.buyer.gstin && <p className="font-semibold">GSTIN {v.buyer.gstin}</p>}
          {v.buyer.stateCode && <p className="text-[#4A5568]">State: {stateLabel(v.buyer.stateCode)}</p>}
        </section>

        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 print:overflow-visible">
          <table className="w-full min-w-[640px] border-collapse tabular-nums">
            <thead><tr className="text-left text-[11px] text-white" style={{ background: accent }}>
              {(gst ? ["#", "Description", cn ? "Qty returned" : "Qty", "Rate", "Discount", cn ? "Credited value" : "Taxable value", "GST", "Amount"] : ["#", "Description", cn ? "Qty returned" : "Qty", "Rate", "Discount", "Amount"]).map((h, i) => <th key={h} className={`px-2 py-2 font-semibold ${i > 1 ? "text-right" : ""}`}>{h}</th>)}
            </tr></thead>
            <tbody>
              {v.items.map((it, i) => (
                <tr key={i} className="border-b border-[#D9E2EC] align-top" data-line={i}>
                  <td className="px-2 py-2 text-[#4A5568]">{i + 1}</td>
                  <td className="px-2 py-2"><span className="whitespace-pre-wrap">{it.description || "—"}</span>{gst && <span className="block text-[11px] text-[#5E6878]">{it.kind === "service" ? "SAC" : "HSN"} {it.hsn || "—"}</span>}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right">{cn ? (it.creditQtyMilli ? `${fromMilli(it.creditQtyMilli)} ${it.unit}` : "—") : `${fromMilli(it.qtyMilli)} ${it.unit}`}</td>
                  <td className="px-2 py-2 text-right">{cn ? "—" : rupees(it.rate)}</td>
                  <td className="px-2 py-2 text-right">{it.discount ? rupees(it.discount) : "—"}{it.discount > 0 && it.discountType === "pct" && <span className="block text-[11px] text-[#5E6878]">{pct(it.discountVal)}</span>}</td>
                  {gst && <td className="px-2 py-2 text-right">{rupees(it.taxable)}</td>}
                  {gst && <td className="px-2 py-2 text-right">{rateLabel(it.gstRate)}<span className="block text-[11px] text-[#5E6878]">{inter ? `IGST ${rupees(it.igst)}` : `CGST ${rupees(it.cgst)} + SGST ${rupees(it.sgst)}`}</span></td>}
                  <td className="px-2 py-2 text-right font-semibold">{rupees(it.amount)}</td>
                </tr>
              ))}
              {!v.items.length && <tr><td colSpan={gst ? 8 : 6} className="px-2 py-4 text-[#5E6878]">No items yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col-reverse gap-6 sm:flex-row sm:justify-between">
          <div className="flex min-w-0 flex-col gap-4">
            {gst && <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Tax summary</p>
              <table className="mt-1 tabular-nums text-[12px]">
                <thead><tr className="text-[#4A5568]"><th className="pr-4 text-left font-semibold">Rate</th><th className="pr-4 text-right font-semibold">Taxable</th>{inter ? <th className="text-right font-semibold">IGST</th> : <><th className="pr-4 text-right font-semibold">CGST</th><th className="text-right font-semibold">SGST</th></>}</tr></thead>
                <tbody>{t.byRate.map((r) => (
                  <tr key={r.rate}><td className="pr-4">{inter ? rateLabel(r.rate) : `${rateLabel(r.rate)} (${pct(r.rate / 2)} + ${pct(r.rate / 2)})`}</td><td className="pr-4 text-right">{rupees(r.taxable)}</td>{inter ? <td className="text-right">{rupees(r.igst)}</td> : <><td className="pr-4 text-right">{rupees(r.cgst)}</td><td className="text-right">{rupees(r.sgst)}</td></>}</tr>
                ))}</tbody>
              </table>
            </div>}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Amount in words</p>
              <p className="font-serif4 italic" data-words>{amountInWords(t.total)}</p>
            </div>
          </div>
          <dl className="w-full shrink-0 tabular-nums sm:w-[260px]" data-totals>
            {([["Subtotal", rupees(t.subtotal)], ...(t.discount ? [["Discount", `− ${rupees(t.discount)}`]] : []), ...(gst ? [["Taxable value", rupees(t.taxable)]] : []),
              ...(!gst ? [] : inter ? [["IGST", rupees(t.igst)]] : [["CGST", rupees(t.cgst)], ["SGST", rupees(t.sgst)]]),
              ...(t.roundOff ? [["Round off", `${t.roundOff > 0 ? "+" : "−"} ${rupees(Math.abs(t.roundOff))}`]] : [])] as [string, string][]).map(([k, x]) => (
              <div key={k} className="flex justify-between py-0.5" data-total-row={k}><dt className="text-[#4A5568]">{k}</dt><dd>{x}</dd></div>
            ))}
            <div className="mt-1 flex justify-between rounded-ds-sm px-2 py-2 text-[15px] font-bold text-white" style={{ background: accent, boxShadow: gold ? `inset 3px 0 0 ${gold}` : undefined }} data-grand-total={t.total}><dt>{cn ? "Total credit" : "Total"}</dt><dd>{rupees(t.total)}</dd></div>
            {!cn && (v.credited > 0 || v.received > 0) && <>
              {v.credited > 0 && <div className="flex justify-between pt-2 text-[#4A5568]" data-total-row="Credit notes"><dt>Less credit notes</dt><dd>− {rupees(v.credited)}</dd></div>}
              {v.received > 0 && <div className="flex justify-between pt-0.5 text-[#4A5568]" data-total-row="Received"><dt>Received</dt><dd>− {rupees(v.received)}</dd></div>}
              <div className="flex justify-between font-semibold" data-balance={v.balance}><dt>Balance due</dt><dd>{rupees(v.balance)}</dd></div>
            </>}
          </dl>
        </div>

        {qrPng && v.upi && !cn && (
          <div className="flex flex-col gap-4 rounded-ds-md border border-[#D9E2EC] p-4 sm:flex-row sm:items-center" data-pay-qr>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrPng} width={128} height={128} className="h-32 w-32 shrink-0 bg-white [image-rendering:pixelated]" alt={`UPI QR code to pay ${rupees(v.balance)} to ${v.seller.upiId}`} data-qr />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Scan to pay with any UPI app</p>
              <p className="text-[16px] font-bold">{rupees(v.balance)} to {v.seller.upiId}</p>
              <p className="text-[#4A5568]">Paid directly to {v.seller.name}.</p>
              {v.payLink && <p className="mt-1 break-all text-[12px]">Pay online: <span style={{ color: accent }}>{v.payLink}</span></p>}
            </div>
          </div>
        )}

        {(bank.length > 0 || v.notes || v.terms) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {bank.length > 0 && <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Payment details</p>{bank.map(([k, x]) => <p key={k}>{k}: {x}</p>)}</div>}
            {v.notes && <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Notes</p><p className="whitespace-pre-wrap">{v.notes}</p></div>}
            {v.terms && <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5E6878]">Terms and conditions</p><p className="whitespace-pre-wrap text-[12px] text-[#4A5568]">{v.terms}</p></div>}
          </div>
        )}

        <div className="flex items-end justify-between gap-4 pt-4">
          <p className="text-[11px] text-[#5E6878]">{qt ? (v.status === "draft" ? "Draft — not sent yet." : `Prices valid until ${date(v.dueDate)}. This quotation is not an invoice.`) : v.status === "draft" ? (gst ? "Draft — not valid for GST until issued." : "Draft — not valid until issued.") : `This is a computer-generated ${cn ? "credit note" : gst ? "invoice" : "bill"}.`}</p>
          <div className="text-right"><p className="font-semibold">For {v.seller.name}</p><div className="mt-9 border-t border-[#D9E2EC] pt-1 text-[11px] text-[#5E6878]">Authorised signatory</div></div>
        </div>
      </div>
    </article>
  );
}
