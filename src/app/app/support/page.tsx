import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { TICKET_CATEGORIES, TICKET_STATUS } from "@/lib/tickets";
import { createTicket } from "./actions";

export default async function Support() {
  const m = await requireMember();
  if (!can(m, "support")) notFound();
  const tickets = await db.ticket.findMany({ where: { memberId: m.id }, orderBy: { updatedAt: "desc" } });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section className="card">
        <h1 className="text-2xl">Member Support Centre</h1>
        <ul className="mt-4 divide-y divide-mist">
          {tickets.map((t) => (
            <li key={t.id}><Link href={`/app/support/${t.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-bluetext">
              <span><span className="font-semibold">#{t.id} {t.subject}</span><br /><span className="text-xs text-slate">{t.category} · updated {t.updatedAt.toLocaleDateString("en-IN")}</span></span>
              <span className="pill shrink-0">{TICKET_STATUS[t.status]}</span></Link></li>))}
          {!tickets.length && <li className="py-6 text-center text-slate">No tickets yet. Ask us anything about schemes, finance, registration or membership.</li>}
        </ul>
      </section>
      <form action={createTicket} className="card space-y-3 self-start">
        <h2 className="text-lg">New request</h2>
        <select name="category" className="field" aria-label="Topic">{TICKET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input name="subject" required maxLength={150} placeholder="Subject" className="field" />
        <textarea name="body" required rows={5} placeholder="Describe your question" className="field" />
        <button className="btn w-full">Submit</button>
        <p className="text-xs text-slate">Never share government portal passwords or OTPs with anyone, including BECCI.</p>
      </form>
    </div>
  );
}
