import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { TICKET_STATUS } from "@/lib/tickets";
import TicketThread from "@/components/TicketThread";
import { memberReply } from "../actions";

export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const m = await requireMember();
  const id = Number((await params).id);
  const t = await db.ticket.findFirst({ where: { id, memberId: m.id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!t) notFound();
  return (
    <div className="space-y-4">
      <Link href="/app/support" className="text-sm text-bluetext">← All requests</Link>
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl">#{t.id} {t.subject}</h1><span className="pill">{TICKET_STATUS[t.status]}</span></div>
      <p className="text-sm text-slate">{t.category}</p>
      <TicketThread messages={t.messages} />
      {t.status !== "closed" && <form action={memberReply.bind(null, t.id)} className="card space-y-3"><textarea name="body" required rows={3} placeholder="Reply" className="field" /><button className="btn">Send</button></form>}
    </div>
  );
}
