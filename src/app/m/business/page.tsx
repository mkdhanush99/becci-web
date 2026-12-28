// Mobile Business tab. The full Business experience is the next phase; this screen links the real tools that exist.
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, FilePlus2 } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { canInvoice } from "@/lib/invoices";
import { TopBar } from "@/mobile/TopBar";
import { inrPaise, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business" };

export default async function MobileBusiness() {
  const m = await requireMember();
  const invoicing = canInvoice(m);
  const [sh, unpaid, drafts] = await Promise.all([
    shell(m),
    invoicing ? db.invoice.aggregate({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null }, _sum: { total: true }, _count: true }).catch(() => null) : null,
    invoicing ? db.invoice.count({ where: { memberId: m.id, status: "draft" } }).catch(() => 0) : 0,
  ]);
  const rows = [
    ...(invoicing ? [["/invoices", "Invoices", unpaid?._count ? `${unpaid._count} unpaid` : ""], ["/quotes", "Quotations", ""], ["/invoices/customers", "Customers", ""], ["/invoices/settings", "Invoice settings", drafts ? `${drafts} drafts` : ""]] : []),
    ["/businesses", "My businesses", ""], ["/marketplace", "Marketplace", ""],
  ];
  return (
    <>
      <TopBar title="Business" {...sh} />
      <section className="gutter pt-2">
        <h1 className="serif text-[30px] leading-[36px]">Business</h1>
        {invoicing ? (
          <div className="stage mt-5 rounded-[24px] p-6" data-business-hero>
            <p className="text-[14px] text-[#AAB8C8]">Waiting to be paid</p>
            {(unpaid?._sum.total ?? 0) > 0 ? <p className="serif num mt-1 text-[32px] leading-[40px]">{inrPaise(unpaid?._sum.total ?? 0)}</p> : <p className="mt-1 text-[20px] font-semibold leading-7">Nothing outstanding</p>}
            <Link href="/m/business/invoice/new" className="mx-btn mx-btn-gold press mt-5 w-full"><FilePlus2 size={20} aria-hidden />Create invoice</Link>
          </div>
        ) : <p className="mt-3 text-[16px] text-[#4A5568]">Invoicing opens once your membership is active.</p>}
        <ul className="group mt-6">
          {rows.map(([href, label, note]) => <li key={href}><Link href={href} className="row press"><span className="flex-1 font-medium">{label}</span>{note && <span className="text-[14px] text-[#4A5568]">{note}</span>}<ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link></li>)}
        </ul>
        <p className="mt-4 text-[13px] text-[#5E6878]">The new Business screens are the next phase; these open the current tools.</p>
      </section>
    </>
  );
}
