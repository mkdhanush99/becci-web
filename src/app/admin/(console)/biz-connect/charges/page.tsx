// Biz Connect event charges (admin): chapter-wise monthly collections recorded by Chapter Heads (policy §11).
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { EmptyState } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event charges" };

export default async function Charges({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAdmin("operations", "see");
  const raw = (await searchParams).month;
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const g = await db.eventCharge.groupBy({ by: ["chapterId"], where: { month, voidedAt: null }, _sum: { amount: true }, _count: true });
  const voided = await db.eventCharge.count({ where: { month, voidedAt: { not: null } } });
  const ch = new Map((await db.chapter.findMany({ where: { id: { in: g.map((x) => x.chapterId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  const total = g.reduce((a, x) => a + (x._sum.amount ?? 0), 0);
  return (
    <>
      <AdminHeader title="Event charges" lead="Weekly networking event charges collected monthly by Chapter Heads, chapter by chapter. Receipts are never deleted; voided receipts are excluded from totals." />
      <form className="mb-4 flex items-center gap-2"><label htmlFor="m" className="t-label-m">Month</label><input id="m" type="month" name="month" defaultValue={month} className="t-body-s min-h-10 rounded-ds-md border border-border-strong px-2" /><button className="t-label-m rounded-ds-md border border-border-default px-3 py-2">Show</button><Link href="/admin/biz-connect" className="t-label-m ml-auto text-text-accent">Back to Biz Connect</Link></form>
      {g.length ? (
        <Table head={["Chapter", "Receipts", "Collected"]} min={480}>
          {g.map((x) => <tr key={x.chapterId} className={TR}><td className={TD}>{ch.get(x.chapterId) ?? `Chapter ${x.chapterId}`}</td><td className={TD + " tabular-nums"}>{x._count}</td><td className={TD + " tabular-nums"}>₹{(x._sum.amount ?? 0).toLocaleString("en-IN")}</td></tr>)}
          <tr className={TR}><td className={TD + " font-semibold"}>Total</td><td className={TD} /><td className={TD + " font-semibold tabular-nums"} data-charges-total>₹{total.toLocaleString("en-IN")}</td></tr>
        </Table>
      ) : <EmptyState icon="file-text" title={`Nothing recorded for ${month}`}>Chapter Heads record collections on their chapter&apos;s Renewals page.</EmptyState>}
      {voided > 0 && <p className="t-caption mt-3 text-text-secondary">{voided} voided receipt{voided === 1 ? "" : "s"} this month.</p>}
    </>
  );
}
