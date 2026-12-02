// Admin support queue — U-series list pattern (design audit F10/F16). Queries unchanged.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { people } from "@/lib/people";
import { TICKET_STATUS } from "@/lib/tickets";
import { ago } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, StatusPill, type Tone } from "@/design/ui";

export const metadata = { title: "Support tickets" };
const TONE: Record<string, Tone> = { pending: "warning", in_progress: "info", resolved: "success", closed: "neutral" };

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("operations", "see");
  const { status = "open" } = await searchParams;
  const where = status === "open" ? { status: { in: ["pending", "in_progress"] } } : status ? { status } : {};
  const tickets = await db.ticket.findMany({ where, orderBy: [{ priority: "desc" }, { createdAt: "asc" }] });
  const who = await people(tickets.map((t) => t.memberId));
  const replied = await db.ticket.findMany({ where: { firstReplyAt: { not: null } }, select: { createdAt: true, firstReplyAt: true }, take: 200, orderBy: { createdAt: "desc" } });
  const avgH = replied.length ? replied.reduce((a, t) => a + (t.firstReplyAt!.getTime() - t.createdAt.getTime()), 0) / replied.length / 3600_000 : 0;
  const tabs: [string, string][] = [["open", "Open"], ...Object.entries(TICKET_STATUS), ["", "All"]];
  return (
    <>
      <AdminHeader title="Support tickets" lead={`Oldest first within priority. Average first response: ${replied.length ? `${avgH.toFixed(1)} h` : "no replies yet"}.`} />
      <QueueTabs items={tabs.map(([k, l]) => ({ label: l, href: `/admin/support?status=${k}`, active: status === k }))} />
      {!tickets.length ? <div className="mt-5"><EmptyState icon="message" title="No tickets">Nothing in this queue.</EmptyState></div> : (
        <Table className="mt-5" min={760} head={["Ticket", "Member", "Priority", "Status", "Waiting"]}>
          {tickets.map((t) => (
            <tr key={t.id} className={TR}>
              <td className={TD}><Link href={`/admin/support/${t.id}`} className="font-medium text-text-accent hover:underline">#{t.id} {t.subject}</Link><p className="t-caption text-text-secondary">{t.category}</p></td>
              <td className={TD}>{who[t.memberId]?.name ?? "Member"}</td>
              <td className={`${TD} capitalize`}>{t.priority}</td>
              <td className={TD}><StatusPill tone={TONE[t.status] ?? "neutral"}>{TICKET_STATUS[t.status] ?? t.status}</StatusPill></td>
              <td className={`${TD} whitespace-nowrap`}>{ago(t.createdAt)}</td>
            </tr>))}
        </Table>
      )}
    </>
  );
}
