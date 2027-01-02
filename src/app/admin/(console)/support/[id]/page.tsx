import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { people } from "@/lib/people";
import { TICKET_STATUS } from "@/lib/tickets";
import TicketThread from "@/components/TicketThread";
import { staffUpdate } from "../actions";
import { when } from "@/lib/format";
import { formatMemberNo } from "@/lib/member-no";

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("operations", "see"); // the same capability as the ticket queue
  const id = Number((await params).id);
  const t = await db.ticket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!t) notFound();
  const who = await people([t.memberId]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Link href="/admin/support" className="text-sm text-bluetext">← Tickets</Link>
        <h1 className="text-2xl">#{t.id} {t.subject}</h1>
        <p className="text-sm text-slate">{who[t.memberId]?.name} ({formatMemberNo(who[t.memberId]?.memberNo)}) · {t.category} · opened {when(t.createdAt)}</p>
        <TicketThread messages={t.messages} />
      </div>
      <form action={staffUpdate.bind(null, t.id)} className="card space-y-3 self-start">
        <h2 className="text-lg">Respond</h2>
        <textarea name="body" rows={5} placeholder="Reply to member (optional)" className="field" />
        <label className="lbl" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={t.status} className="field">{Object.entries(TICKET_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="lbl" htmlFor="priority">Priority</label>
        <select id="priority" name="priority" defaultValue={t.priority} className="field"><option>low</option><option>normal</option><option>high</option></select>
        <button className="btn w-full">Update</button>
        <p className="text-xs text-slate">Uncertain or eligibility-related questions: escalate to the research team. Never promise approval.</p>
      </form>
    </div>
  );
}
