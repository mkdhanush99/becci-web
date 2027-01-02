// Mobile invoice history. Same query and summary as /invoices.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { listInvoices, STATUS_TABS } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { DocList } from "@/mobile/DocList";
import { inrPaise } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoices" };

export default async function MobileInvoices({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) redirect("/m/business");
  const sp = await searchParams;
  const status = STATUS_TABS.some(([k]) => k === sp.status) ? sp.status! : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const { rows, summary, pageInfo } = await listInvoices(m, { q, status, page: Number(sp.page) || 1 });
  return (
    <DocList pageInfo={pageInfo} kind="invoices" rows={rows} tabs={STATUS_TABS} status={status} q={q} base="/m/business/invoices" newHref="/m/business/invoice/new"
      summary={summary.outstanding > 0
        ? <><span className="num font-semibold text-white">{inrPaise(summary.outstanding)}</span> waiting from {summary.unpaidCount} invoice{summary.unpaidCount === 1 ? "" : "s"}{summary.overdue ? `, ${summary.overdue} overdue` : ""}</>
        : "Nothing waiting to be paid"} />
  );
}
