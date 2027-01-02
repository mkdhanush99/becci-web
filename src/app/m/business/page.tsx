// Mobile Business tab: money owed, the invoice and quotation history, tools and the member's businesses.
// Every figure comes from the website's own invoice logic (listInvoices / listQuotes / displayStatus); nothing is recalculated here.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { BarChart3, Building2, ChevronRight, FilePlus2, FileText, Plus, Settings2, Store, UsersRound } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { canInvoice, listInvoices, listQuotes } from "@/lib/invoices";
import { getOff } from "@/lib/visibility-server";
import { invoicingOpen } from "@/lib/invoicing-access";
import { listBusinesses } from "@/lib/business-server";
import { bizCompletion } from "@/lib/business";
import { TopBar } from "@/mobile/TopBar";
import { inrPaise, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business" };
export const viewport: Viewport = { themeColor: "#0A2352" };

const STATUS: Record<string, [string, string]> = {
  draft: ["mx-pill-muted", "Draft"], unpaid: ["mx-pill-info", "Unpaid"], partial: ["mx-pill-info", "Part paid"], overdue: ["mx-pill-warn", "Overdue"],
  paid: ["mx-pill-ok", "Paid"], credit: ["mx-pill-muted", "Credit note"], cancelled: ["mx-pill-err", "Cancelled"],
  sent: ["mx-pill-info", "Sent"], accepted: ["mx-pill-ok", "Accepted"], declined: ["mx-pill-err", "Declined"], expired: ["mx-pill-warn", "Expired"], invoiced: ["mx-pill-muted", "Invoiced"],
};
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const money = (p: number) => (p < 0 ? `−${inrPaise(-p)}` : inrPaise(p));

export default async function MobileBusiness({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const m = await requireMember();
  const invoicing = await invoicingOpen(m), quoting = await invoicingOpen(m, "/quotes");
  const byLevel = !invoicing && canInvoice(m) && !(await getOff()).has("/invoices"); // closed by membership level, not by status or a switch
  const tab = (await searchParams).tab === "quotes" && quoting ? "quotes" : "invoices";
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile business", e instanceof Error ? e.message : e); return fb; });
  const [sh, inv, quo, bizs] = await Promise.all([
    shell(m),
    invoicing ? safe(listInvoices(m, {}), null) : null,
    quoting ? safe(listQuotes(m, {}), null) : null,
    safe(listBusinesses(m.id), []),
  ]);
  const rows = (tab === "quotes" ? quo?.rows : inv?.rows)?.slice(0, 3) ?? [];
  const failed = invoicing && (tab === "quotes" ? !quo : !inv);
  const live = bizs.filter((b) => !b.archivedAt);
  const tools = [
    ...(quoting ? [{ href: "/quotes/new", label: "New quotation", Icon: FileText, well: "well-gold" }] : []),
    { href: "/invoices/customers", label: "Customers", Icon: UsersRound, well: "well-blue" },
    { href: "/invoices/reports", label: "GST reports", Icon: BarChart3, well: "well-sand" },
    { href: "/invoices/settings", label: "Invoice settings", Icon: Settings2, well: "well-sand" },
  ];

  return (
    <>
      <TopBar title="Business" tone="dark" {...sh} />

      <section className="band" aria-labelledby="biz-h" data-business-hero>
        <p className="over text-[#C6A15B]">Invoices and quotations</p>
        <h1 id="biz-h" className="serif mt-1 text-[32px] leading-[38px]">Business</h1>
        {invoicing ? (
          <>
            <dl className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[16px] bg-[#12305E] px-4 py-3" data-outstanding>
                <dt className="text-[14px] text-[#AAB8C8]">Waiting to be paid</dt>
                <dd className="mt-1 text-[20px] font-semibold leading-7">{!inv ? "—" : inv.summary.outstanding > 0 ? <span className="num">{inrPaise(inv.summary.outstanding)}</span> : "Nothing"}</dd>
                <dd className="text-[13px] text-[#AAB8C8]">{!inv ? "Could not load" : inv.summary.unpaidCount ? `${inv.summary.unpaidCount} unpaid` : "All settled"}</dd>
              </div>
              <div className="rounded-[16px] bg-[#12305E] px-4 py-3" data-overdue>
                <dt className="text-[14px] text-[#AAB8C8]">Overdue</dt>
                <dd className="mt-1 text-[20px] font-semibold leading-7">{!inv ? "—" : inv.summary.overdue ? <span className="num">{inv.summary.overdue}</span> : "None"}</dd>
                <dd className="text-[13px] text-[#AAB8C8]">{!inv ? "Could not load" : inv.summary.overdue ? "Past the due date" : "Nothing late"}</dd>
              </div>
            </dl>
            <Link prefetch={false} href="/m/business/invoice/new" className="mx-btn mx-btn-gold press mt-4 w-full" data-primary-action><FilePlus2 size={20} aria-hidden />Create invoice</Link>
          </>
        ) : (
          <div data-invoicing-locked>
            <p className="mt-3 max-w-[34ch] text-[16px] leading-6 text-[#C9D4E0]">{byLevel ? "Invoices and quotations are part of a paid membership." : canInvoice(m) ? "Invoices are not available right now. Your saved records are kept." : "Invoices and quotations open once your membership is active."}</p>
            {byLevel && <Link prefetch={false} href="/upgrade" className="mx-btn mx-btn-gold press mt-4 w-full">See membership plans</Link>}
          </div>
        )}
      </section>

      <div className="rise-sheet stagger">
        {invoicing && (
          <nav aria-label="Business tools" className="gutter">
            <ul className="grid grid-cols-2 gap-3">
              {tools.map(({ href, label, Icon, well }) => (
                <li key={label}><Link prefetch={false} href={href} className="mx-card press flex min-h-[64px] items-center gap-3 px-3 py-3 text-[15px] font-semibold leading-5">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-[12px] ${well}`}><Icon size={20} strokeWidth={1.9} aria-hidden /></span>{label}
                </Link></li>
              ))}
            </ul>
          </nav>
        )}

        {invoicing && (
          <section className="gutter mt-8" aria-labelledby="recent-h" data-business-recent>
            <div className="sec-h"><h2 id="recent-h">Recent</h2><Link prefetch={false} href={tab === "quotes" ? "/m/business/quotes" : "/m/business/invoices"} className="sec-link">See all<ChevronRight size={18} aria-hidden /></Link></div>
            <nav className="seg mt-3" aria-label="Document type">
              {([["invoices", "Invoices"], ...(quoting ? [["quotes", "Quotations"]] : [])] as ["invoices" | "quotes", string][]).map(([k, label]) => (
                <Link prefetch={false} key={k} href={k === "invoices" ? "/m/business" : "/m/business?tab=quotes"} aria-current={tab === k ? "page" : undefined} className="press" scroll={false}><span>{label}</span></Link>
              ))}
            </nav>
            {failed ? (
              <p className="mx-card mt-3 px-4 py-4 text-[15px] text-[#4A5568]">Could not load your {tab === "quotes" ? "quotations" : "invoices"}. Please try again in a moment.</p>
            ) : rows.length === 0 ? (
              <div className="mx-card mt-3 flex flex-col items-start gap-3 px-4 py-5" data-business-empty>
                <p className="text-[16px] font-semibold">{tab === "quotes" ? "No quotations yet" : "No invoices yet"}</p>
                <p className="text-[15px] leading-[22px] text-[#4A5568]">{tab === "quotes" ? "Send a price to a customer before the work starts. You can turn it into an invoice later." : "Use Create invoice above. It takes four steps and is numbered when you issue it."}</p>
                {tab === "quotes" && <Link prefetch={false} href="/quotes/new" className="mx-btn mx-btn-soft press"><Plus size={18} aria-hidden />New quotation</Link>}
              </div>
            ) : (
              <ul className="group mt-3" data-business-list={tab}>
                {rows.map((r) => {
                  const [tone, label] = STATUS[r.status] ?? STATUS.draft;
                  return (
                    <li key={r.id}>
                      <Link prefetch={false} href={`/m/business/${tab === "quotes" ? "quotes" : "invoices"}/${r.id}`} className="press flex items-start gap-3 px-4 py-3.5">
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
            {tab === "invoices" && inv && inv.summary.paidThisYear > 0 && (
              <p className="mt-3 text-[14px] text-[#4A5568]">Paid in FY {inv.summary.fy}: <span className="num font-semibold text-[#121826]">{inrPaise(inv.summary.paidThisYear)}</span></p>
            )}
            {tab === "quotes" && quo && quo.summary.openCount > 0 && (
              <p className="mt-3 text-[14px] text-[#4A5568]">{quo.summary.openCount} open, worth <span className="num font-semibold text-[#121826]">{inrPaise(quo.summary.open)}</span></p>
            )}
          </section>
        )}

        <section className="gutter mt-8" aria-labelledby="mine-h" data-business-profiles>
          <div className="sec-h"><h2 id="mine-h">Your businesses</h2><Link prefetch={false} href="/businesses" className="sec-link">Manage<ChevronRight size={18} aria-hidden /></Link></div>
          {live.length === 0 ? (
            <Link prefetch={false} href="/businesses" className="mx-card press mt-3 flex items-center gap-3 px-4 py-4">
              <span className="tile-icon well-blue"><Building2 size={22} aria-hidden /></span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="font-semibold">Add your business</span><span className="text-[14px] leading-5 text-[#4A5568]">Members and buyers find you by what you sell.</span></span>
              <ChevronRight size={20} className="text-[#5E6878]" aria-hidden />
            </Link>
          ) : (
            <ul className="group mt-3">
              {live.map((b) => {
                const pct = bizCompletion(b.name, b.d).pct;
                return (
                  <li key={b.id}><Link prefetch={false} href={`/businesses/${b.id}/identity`} className="row press">
                    <span className="tile-icon well-sand"><Building2 size={22} aria-hidden /></span>
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-semibold">{b.name}</span>
                      <span className="text-[14px] text-[#4A5568]">{pct >= 100 ? "Profile complete" : `Profile ${pct}% complete`}{b.primary ? " · Primary" : ""}</span></span>
                    <ChevronRight size={20} className="text-[#5E6878]" aria-hidden />
                  </Link></li>
                );
              })}
            </ul>
          )}
          <Link prefetch={false} href="/marketplace" className="mx-card press mt-3 flex items-center gap-3 px-4 py-4">
            <span className="tile-icon well-gold"><Store size={22} aria-hidden /></span>
            <span className="flex min-w-0 flex-1 flex-col"><span className="font-semibold">Marketplace</span><span className="text-[14px] leading-5 text-[#4A5568]">Products and services listed by members.</span></span>
            <ChevronRight size={20} className="text-[#5E6878]" aria-hidden />
          </Link>
        </section>
      </div>
    </>
  );
}
