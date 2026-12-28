// Invoice or quotation history for the phone: search, status chips, rows. Data from listInvoices / listQuotes.
import Link from "next/link";
import { ChevronLeft, Plus, Search } from "lucide-react";

export const DOC_PILL: Record<string, [string, string]> = {
  draft: ["mx-pill-muted", "Draft"], unpaid: ["mx-pill-info", "Unpaid"], partial: ["mx-pill-info", "Part paid"], overdue: ["mx-pill-warn", "Overdue"],
  paid: ["mx-pill-ok", "Paid"], credit: ["mx-pill-muted", "Credit note"], cancelled: ["mx-pill-err", "Cancelled"],
  sent: ["mx-pill-info", "Sent"], accepted: ["mx-pill-ok", "Accepted"], declined: ["mx-pill-err", "Declined"], expired: ["mx-pill-warn", "Expired"], invoiced: ["mx-pill-muted", "Invoiced"],
};
const money = (p: number) => (p < 0 ? "−" : "") + `₹${(Math.abs(p) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Row = { id: string; number: string | null; status: string; customer: string; invoiceDate: string; total: number };

export function DocList({ kind, rows, tabs, status, q, summary, base, newHref }: {
  kind: "invoices" | "quotes"; rows: Row[]; tabs: readonly (readonly [string, string])[]; status: string; q: string; summary: React.ReactNode; base: string; newHref: string;
}) {
  const href = (st: string) => { const p = new URLSearchParams({ ...(q ? { q } : {}), ...(st !== "all" ? { status: st } : {}) }); const s = p.toString(); return `${base}${s ? `?${s}` : ""}`; };
  const noun = kind === "quotes" ? "quotation" : "invoice";
  return (
    <>
      <header className="topbar">
        <Link href="/m/business" className="iconbtn press -ml-3" aria-label="Business"><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{kind === "quotes" ? "Quotations" : "Invoices"}</span>
        <Link href={newHref} className="iconbtn press -mr-2" aria-label={`New ${noun}`}><Plus size={24} strokeWidth={1.9} aria-hidden /></Link>
      </header>
      <section className="gutter pt-2" aria-labelledby="dl-h">
        <h1 id="dl-h" className="serif text-[30px] leading-[36px]">{kind === "quotes" ? "Quotations" : "Invoices"}</h1>
        <div className="mt-1 text-[15px] text-[#4A5568]">{summary}</div>
        <form action={base} role="search" className="mt-4">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <label className="flex h-14 items-center gap-3 rounded-[16px] bg-white px-4 shadow-[0_0_0_1px_var(--mx-card-edge)]">
            <Search size={22} strokeWidth={1.75} className="shrink-0 text-[#174A78]" aria-hidden />
            <span className="sr-only">Search {kind}</span>
            <input name="q" defaultValue={q} type="search" enterKeyHint="search" placeholder="Customer, number or item" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#5E6878]" />
          </label>
        </form>
      </section>
      <nav aria-label="Status" className="rail mt-3 py-1" data-doc-chips>
        {tabs.map(([k, label]) => <Link key={k} href={href(k)} className="chip press" aria-current={status === k ? "true" : undefined}>{label}</Link>)}
      </nav>
      <section className="gutter mt-4" aria-label={kind === "quotes" ? "Quotations" : "Invoices"}>
        {rows.length === 0 ? (
          <div className="mx-card flex flex-col items-start gap-3 px-4 py-5" data-doc-empty>
            <p className="text-[16px] font-semibold">{q || status !== "all" ? `No ${noun}s match` : `No ${noun}s yet`}</p>
            {(q || status !== "all") ? <Link href={base} className="mx-btn mx-btn-soft mx-btn-sm press">Show all</Link>
              : <Link href={newHref} className="mx-btn mx-btn-soft mx-btn-sm press"><Plus size={18} aria-hidden />New {noun}</Link>}
          </div>
        ) : (
          <ul className="group" data-doc-list={kind}>
            {rows.map((r) => {
              const [tone, label] = DOC_PILL[r.status] ?? DOC_PILL.draft;
              return (
                <li key={r.id}>
                  <Link href={`${base}/${r.id}`} className="press flex items-start gap-3 px-4 py-3.5">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[16px] font-semibold leading-6">{r.customer || "No customer yet"}</span>
                      <span className="text-[14px] text-[#5E6878]">{r.number ?? "Draft"} · {short(r.invoiceDate)}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="num text-[16px] font-semibold leading-6">{money(r.total)}</span>
                      <span className={`mx-pill ${tone}`}>{label}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {rows.length >= 200 && <p className="mt-3 text-[13px] text-[#5E6878]">Showing the latest 200. Search to find older ones.</p>}
      </section>
    </>
  );
}
