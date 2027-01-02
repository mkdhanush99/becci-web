// Mobile quotation history. Same query and summary as /quotes.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { listQuotes, QUOTE_TABS } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { DocList } from "@/mobile/DocList";
import { inrPaise } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quotations" };

export default async function MobileQuotes({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m, "/quotes"))) redirect("/m/business");
  const sp = await searchParams;
  const status = QUOTE_TABS.some(([k]) => k === sp.status) ? sp.status! : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const { rows, summary, pageInfo } = await listQuotes(m, { q, status, page: Number(sp.page) || 1 });
  return (
    <DocList pageInfo={pageInfo} kind="quotes" rows={rows} tabs={QUOTE_TABS} status={status} q={q} base="/m/business/quotes" newHref="/quotes/new"
      summary={summary.openCount > 0 ? <><span className="num font-semibold text-white">{summary.openCount}</span> open, worth <span className="num font-semibold text-white">{inrPaise(summary.open)}</span></> : "No open quotations"} />
  );
}
