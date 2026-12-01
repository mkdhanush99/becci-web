import Link from "next/link";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { TICKET_STATUS } from "@/lib/tickets";

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const where = status === "open" ? { status: { in: ["pending", "in_progress"] } } : status ? { status } : {};
  const tickets = await db.ticket.findMany({ where, orderBy: [{ priority: "desc" }, { createdAt: "asc" }] });
  const who = await people(tickets.map((t) => t.memberId));
  const replied = await db.ticket.findMany({ where: { firstReplyAt: { not: null } }, select: { createdAt: true, firstReplyAt: true }, take: 200, orderBy: { createdAt: "desc" } });
  const avgH = replied.length ? replied.reduce((a, t) => a + (t.firstReplyAt!.getTime() - t.createdAt.getTime()), 0) / replied.length / 3600_000 : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h1 className="text-2xl">Support tickets</h1><p className="text-sm text-slate">Avg first response: {replied.length ? `${avgH.toFixed(1)} h` : "—"}</p></div>
      <div className="mt-4 flex flex-wrap gap-2">{[["open", "Open"], ...Object.entries(TICKET_STATUS), ["", "All"]].map(([k, l]) => <Link key={k} href={`/admin/support?status=${k}`} className={`pill text-sm ${status === k ? "bg-navy text-white" : ""}`}>{l}</Link>)}</div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[40rem] text-sm"><thead className="bg-tint text-left text-slate"><tr><th className="p-3">Ticket</th><th className="p-3">Member</th><th className="p-3">Priority</th><th className="p-3">Status</th><th className="p-3">Waiting</th></tr></thead>
          <tbody>{tickets.map((t) => (
            <tr key={t.id} className="border-t border-mist hover:bg-bone">
              <td className="p-3"><Link href={`/admin/support/${t.id}`} className="font-semibold text-bluetext">#{t.id} {t.subject}</Link><div className="text-xs text-slate">{t.category}</div></td>
              <td className="p-3">{who[t.memberId]?.name}</td><td className="p-3">{t.priority}</td><td className="p-3">{TICKET_STATUS[t.status]}</td>
              <td className="p-3">{Math.round((Date.now() - t.createdAt.getTime()) / 3600_000)} h</td>
            </tr>))}
            {!tickets.length && <tr><td colSpan={5} className="p-6 text-center text-slate">No tickets.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
