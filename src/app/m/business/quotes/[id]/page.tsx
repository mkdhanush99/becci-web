// Mobile quotation: status, the customer's answer, share, then the document. Same data and actions as /quotes/[id].
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { canInvoice, getInvoice, getProfile, profileGaps } from "@/lib/invoices";
import { DocPaper } from "@/mobile/DocPaper";
import { QuoteActionsM } from "./QuoteActionsM";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quotation" };
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function MobileQuote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const m = await requireMember();
  if (!canInvoice(m)) redirect("/m/business");
  const v = await getInvoice(m, (await params).id);
  if (!v) notFound();
  if (v.kind !== "quote") redirect(`/m/business/invoices/${v.id}`);
  const gaps = v.status === "draft" ? profileGaps(await getProfile(m)) : [];
  const sp = await searchParams;
  return (
    <div className="pb-6" data-flow>
      <header className="topbar">
        <Link href="/m/business/quotes" className="iconbtn press -ml-3" aria-label="All quotations"><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{v.number ?? "Draft quotation"}</span>
      </header>
      <QuoteActionsM issuedNow={sp.issued === "1"} gaps={gaps}
        v={{ id: v.id, status: v.status, number: v.number, total: v.totals.total, totalText: money(v.totals.total), validUntil: nice(v.dueDate), buyerEmail: v.buyer.email,
          buyerName: v.buyer.name, business: v.seller.name, emailedAt: v.emailedAt, emailCount: v.emailCount, convertedTo: v.convertedTo }}>
        <DocPaper v={v} />
      </QuoteActionsM>
    </div>
  );
}
