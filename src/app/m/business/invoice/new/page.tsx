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
import { InvoiceFlow } from "./InvoiceFlow";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New invoice" };

export default async function MobileNewInvoice() {
  const m = await requireMember();
  if (!canInvoice(m) || linkOff("/invoices", await getOff())) redirect("/m/business");
  const { profile, seller, customers } = await editorData(m);
  const today = istDate(new Date());
  return (
    <InvoiceFlow today={today} due={istDate(new Date(fromIstDate(today).getTime() + profile.dueDays * 864e5))} terms={profile.terms}
      seller={{ name: profile.businessName, gstin: profile.gstin, stateCode: profile.stateCode, gst: seller.gst, gaps: seller.gaps }} customers={customers} />
  );
}
