// Mobile invoice creation: a guided four-step flow with a live paper preview (MOBILE-DESIGN.md §12).
// Same data and server actions as the website editor; nothing is saved until the member continues to review.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { canInvoice } from "@/lib/invoices";
import { fromIstDate, istDate } from "@/lib/gst";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { editorData } from "@/app/(member)/invoices/editor-data";
import Link from "next/link";
import { Building2, ChevronRight, X } from "lucide-react";
import { InvoiceFlow } from "./InvoiceFlow";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New invoice" };

export default async function MobileNewInvoice() {
  const m = await requireMember();
  if (!canInvoice(m) || linkOff("/invoices", await getOff())) redirect("/m/business");
  const { profile, seller, customers } = await editorData(m);
  // Check business details before the member starts, not at the moment of issuing.
  if (seller.gaps.length) {
    return (
      <div className="flex min-h-dvh flex-col px-5 pb-[calc(24px+env(safe-area-inset-bottom))]" data-flow data-invoice-gate>
        <div className="flex h-14 items-center pt-[env(safe-area-inset-top)]"><Link prefetch={false} href="/m/business" className="iconbtn press -ml-3" aria-label="Close"><X size={24} strokeWidth={1.75} aria-hidden /></Link></div>
        <span className="tile-icon mt-4 bg-[#E6EDF5]"><Building2 size={24} className="text-[#174A78]" aria-hidden /></span>
        <h1 className="serif mt-4 text-[28px] leading-[34px]">First, your business details</h1>
        <p className="mt-2 text-[16px] leading-6 text-[#4A5568]">Every invoice prints these. Add them once and they are used on all your invoices and quotations.</p>
        <ul className="group mt-6" aria-label="Still needed">
          {seller.gaps.map((g) => <li key={g} className="row"><span className="size-2 shrink-0 rounded-full bg-[#C6A15B]" aria-hidden /><span className="flex-1">{g}</span></li>)}
        </ul>
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <Link prefetch={false} href="/invoices/settings" className="mx-btn mx-btn-primary press w-full">Add business details<ChevronRight size={20} aria-hidden /></Link>
          <Link prefetch={false} href="/m/business" className="mx-btn mx-btn-ghost press w-full">Not now</Link>
        </div>
      </div>
    );
  }
  const today = istDate(new Date());
  return (
    <InvoiceFlow today={today} due={istDate(new Date(fromIstDate(today).getTime() + profile.dueDays * 864e5))} terms={profile.terms}
      seller={{ name: profile.businessName, gstin: profile.gstin, stateCode: profile.stateCode, gst: seller.gst, gaps: seller.gaps }} customers={customers} />
  );
}
