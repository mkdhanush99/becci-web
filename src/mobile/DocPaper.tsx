// An issued or draft invoice, credit note or quotation rendered for a phone from the server's InvoiceView.
// Figures are the stored ones (getInvoice); nothing is recalculated. The PDF remains the legal document.
import type { InvoiceView } from "@/lib/invoices";
import { rateLabel, stateName } from "@/lib/gst";

const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nice = (d: string) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const qty = (milli: number) => (milli / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3 });

export function DocPaper({ v }: { v: InvoiceView & { kind?: string } }) {
  const gst = !!v.seller.gstin;
  const t = v.totals;
  const kind = v.kind === "quote" ? "Quotation" : v.kind === "credit" ? "Credit note" : gst ? "Tax invoice" : "Invoice";
  return (
    <article className="paper px-4 py-4 text-[14px] leading-5" data-paper aria-label={`${kind} ${v.number ?? "draft"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{v.seller.name || "Your business"}</p>
          {v.seller.gstin && <p className="text-[13px] text-[#5E6878]">GSTIN {v.seller.gstin}</p>}
          {v.seller.city && <p className="text-[13px] text-[#5E6878]">{[v.seller.city, stateName(v.seller.stateCode)].filter(Boolean).join(", ")}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="over text-[#0A2352]">{kind}</p>
          <p className="num text-[13px] text-[#5E6878]">{v.number ?? "Number on issue"}</p>
        </div>
      </div>
      <div className="mt-3 flex justify-between gap-3 border-t border-[#E6ECF2] pt-3">
        <div className="min-w-0">
          <p className="text-[13px] text-[#5E6878]">{v.kind === "quote" ? "For" : "Bill to"}</p>
          <p className="font-semibold">{v.buyer.name || "Customer"}</p>
          {v.buyer.gstin && <p className="text-[13px] text-[#5E6878]">GSTIN {v.buyer.gstin}</p>}
          {v.buyer.stateCode && <p className="text-[13px] text-[#5E6878]">{stateName(v.buyer.stateCode)}</p>}
        </div>
        <div className="shrink-0 text-right text-[13px] text-[#5E6878]">
          <p>{nice(v.invoiceDate)}</p>
          <p>{v.kind === "quote" ? "Valid until" : "Due"} {nice(v.dueDate)}</p>
        </div>
      </div>
      <ul className="mt-3 border-t border-[#E6ECF2] pt-2">
        {v.items.map((it, i) => (
          <li key={i} className="flex justify-between gap-3 py-1.5">
            <span className="min-w-0">
              <span className="block font-medium">{it.description}</span>
              <span className="num text-[13px] text-[#5E6878]">{qty(it.qtyMilli)} {it.unit} × {money(it.rate)}{gst ? ` · GST ${rateLabel(it.gstRate)}` : ""}{it.hsn ? ` · ${it.hsn}` : ""}</span>
            </span>
            <span className="num shrink-0 font-medium">{money(it.amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-2 border-t border-[#E6ECF2] pt-2 text-[#4A5568]">
        {t.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd className="num">−{money(t.discount)}</dd></div>}
        {gst && <div className="flex justify-between"><dt>Taxable value</dt><dd className="num">{money(t.taxable)}</dd></div>}
        {gst && (t.interState
          ? <div className="flex justify-between"><dt>IGST</dt><dd className="num">{money(t.igst)}</dd></div>
          : <><div className="flex justify-between"><dt>CGST</dt><dd className="num">{money(t.cgst)}</dd></div><div className="flex justify-between"><dt>SGST</dt><dd className="num">{money(t.sgst)}</dd></div></>)}
        {t.roundOff !== 0 && <div className="flex justify-between"><dt>Round off</dt><dd className="num">{money(t.roundOff)}</dd></div>}
        <div className="mt-1 flex items-baseline justify-between text-[#121826]"><dt className="font-semibold">Total</dt><dd className="serif num text-[22px] leading-7" data-paper-total>{money(t.total)}</dd></div>
      </dl>
      {v.placeOfSupply && gst && <p className="mt-2 text-[13px] text-[#5E6878]">Place of supply: {stateName(v.placeOfSupply)}{v.reverseCharge ? " · Reverse charge applies" : ""}</p>}
    </article>
  );
}
