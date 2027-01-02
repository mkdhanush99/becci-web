// Business Reports (/invoices/reports): track quotations and invoices. Read-only totals from the member's own records.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { receivedByInvoice } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { db } from "@/lib/db";
import { financialYear, istDate, rupees } from "@/lib/gst";
import { ButtonLink, EmptyState } from "@/design/ui";
import { InvoicesFrame, NoAccess } from "../parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Reports" };

const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const sp = await searchParams;
  const docs = await db.invoice.findMany({
    where: { memberId: m.id, status: "issued", cancelledAt: null, kind: { in: ["invoice", "quote", "credit"] } },
    select: { id: true, kind: true, total: true, invoiceDate: true, dueDate: true, paidAt: true, quoteStatus: true, convertedId: true, originalId: true },
  });
  const current = financialYear(new Date());
  const years = [...new Set([current, ...docs.map((d) => financialYear(d.invoiceDate))])].sort().reverse();
  const fy = years.includes(sp.fy ?? "") ? sp.fy! : current;
  const inFy = docs.filter((d) => financialYear(d.invoiceDate) === fy);
  const today = istDate(new Date());

  const quotes = inFy.filter((d) => d.kind === "quote");
  const invoices = inFy.filter((d) => d.kind === "invoice");
  const credits = docs.filter((d) => d.kind === "credit");
  const creditBy = new Map<string, number>();
  for (const c of credits) if (c.originalId) creditBy.set(c.originalId, (creditBy.get(c.originalId) ?? 0) + c.total);
  const got = await receivedByInvoice(invoices.map((i) => i.id));
  const balance = (i: (typeof invoices)[number]) => (i.paidAt ? 0 : Math.max(0, i.total - (creditBy.get(i.id) ?? 0) - (got.get(i.id) ?? 0)));
  const sum = (a: { total: number }[]) => a.reduce((s, x) => s + x.total, 0);

  const won = quotes.filter((q) => q.quoteStatus === "accepted" || q.convertedId);
  const declined = quotes.filter((q) => q.quoteStatus === "declined" && !q.convertedId);
  const open = quotes.filter((q) => !q.quoteStatus && !q.convertedId && istDate(q.dueDate) >= today);
  const expired = quotes.filter((q) => !q.quoteStatus && !q.convertedId && istDate(q.dueDate) < today);
  const decided = won.length + declined.length;
  const unpaid = invoices.filter((i) => balance(i) > 0);
  const overdue = unpaid.filter((i) => istDate(i.dueDate) < today);
  const billed = sum(invoices) - invoices.reduce((s, i) => s + (creditBy.get(i.id) ?? 0), 0);
  const outstanding = unpaid.reduce((s, i) => s + balance(i), 0);

  const monthIdx = (d: Date) => (Number(istDate(d).slice(5, 7)) + 8) % 12; // Apr = 0
  const byMonth = MONTHS.map((label, i) => {
    const q = quotes.filter((d) => monthIdx(d.invoiceDate) === i);
    const v = invoices.filter((d) => monthIdx(d.invoiceDate) === i);
    return { label, qn: q.length, qv: sum(q), vn: v.length, vv: sum(v) };
  });

  const Card = ({ k, v, sub, id }: { k: string; v: string; sub: string; id: string }) => (
    <div className="rounded-ds-lg border border-border-default bg-bg-surface p-4" data-report={id}>
      <p className="t-label-m text-text-secondary">{k}</p>
      <p className="t-h2 font-serif4 tabular-nums text-text-primary">{v}</p>
      <p className="t-caption text-text-tertiary">{sub}</p>
    </div>
  );

  return (
    <InvoicesFrame title="Business Reports" lead="Track quotations and invoices." active="reports"
      actions={years.length > 1 ? (
        <form action="/invoices/reports" className="flex items-center gap-2">
          <label htmlFor="fy" className="t-label-m text-text-secondary">Financial year</label>
          <select id="fy" name="fy" defaultValue={fy} className="t-body-m h-10 rounded-ds-md border border-border-default bg-bg-surface px-3">
            {years.map((y) => <option key={y} value={y}>FY {y}</option>)}
          </select>
          <button type="submit" className="t-label-m h-10 rounded-ds-md border border-border-default px-3">Show</button>
        </form>
      ) : undefined}>
      {quotes.length + invoices.length === 0 ? (
        <EmptyState icon="file-text" title={`No quotations or invoices in FY ${fy}`}
          action={<ButtonLink href="/quotes/new" iconLeft="plus">New quotation</ButtonLink>}>Totals appear here once you send a quotation or issue an invoice.</EmptyState>
      ) : (
        <>
          <section aria-labelledby="r-q" className="flex flex-col gap-3">
            <h2 id="r-q" className="t-h3 text-text-primary">Quotations · FY {fy}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card id="q-sent" k="Sent" v={rupees(sum(quotes))} sub={`${quotes.length} quotation${quotes.length === 1 ? "" : "s"}`} />
              <Card id="q-open" k="Waiting for an answer" v={rupees(sum(open))} sub={`${open.length} open · ${expired.length} expired`} />
              <Card id="q-won" k="Won" v={rupees(sum(won))} sub={`${won.length} accepted or invoiced`} />
              <Card id="q-rate" k="Win rate" v={decided ? `${Math.round((won.length / decided) * 100)}%` : "–"} sub={`${declined.length} declined`} />
            </div>
          </section>

          <section aria-labelledby="r-i" className="flex flex-col gap-3">
            <h2 id="r-i" className="t-h3 text-text-primary">Invoices · FY {fy}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card id="i-billed" k="Billed" v={rupees(billed)} sub={`${invoices.length} invoice${invoices.length === 1 ? "" : "s"}, after credit notes`} />
              <Card id="i-received" k="Received" v={rupees(Math.max(0, billed - outstanding))} sub={`${invoices.length - unpaid.length} fully paid`} />
              <Card id="i-due" k="Outstanding" v={rupees(outstanding)} sub={`${unpaid.length} unpaid`} />
              <Card id="i-overdue" k="Overdue" v={rupees(overdue.reduce((s, i) => s + balance(i), 0))} sub={`${overdue.length} past due date`} />
            </div>
          </section>

          <section aria-labelledby="r-m" className="flex flex-col gap-3">
            <h2 id="r-m" className="t-h3 text-text-primary">Month by month</h2>
            <div className="overflow-x-auto rounded-ds-lg border border-border-default">
              <table className="w-full min-w-[520px] text-left" data-report-months>
                <thead className="bg-bg-subtle">
                  <tr className="t-label-m text-text-secondary">
                    <th scope="col" className="px-4 py-2.5">Month</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Quotations</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Quoted value</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Invoices</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Invoiced value</th>
                  </tr>
                </thead>
                <tbody className="t-body-m divide-y divide-border-default">
                  {byMonth.map((r) => (
                    <tr key={r.label} className={r.qn + r.vn ? "text-text-primary" : "text-text-tertiary"}>
                      <th scope="row" className="px-4 py-2.5 font-normal">{r.label}</th>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.qn}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.qn ? rupees(r.qv) : "–"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.vn}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.vn ? rupees(r.vv) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-caption text-text-tertiary">Drafts and cancelled documents are not counted. Amounts include GST.</p>
          </section>
        </>
      )}
    </InvoicesFrame>
  );
}
