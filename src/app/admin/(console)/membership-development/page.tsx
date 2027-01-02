// Membership development (policy §9.4): contacts, payment links and paid conversions per staff member.
import { topReferrers } from "@/lib/member-referral";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Membership development" };

export default async function MembershipDevelopment({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin("operations", "see");
  const days = [7, 30, 90, 365].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const since = new Date(Date.now() - days * 864e5);
  const [contacts, links, paid] = await Promise.all([
    db.memberContact.groupBy({ by: ["staffId"], where: { createdAt: { gte: since } }, _count: true }),
    db.membershipOrder.groupBy({ by: ["createdBy"], where: { createdBy: { not: "" }, payToken: { not: null }, createdAt: { gte: since } }, _count: true }),
    db.membershipOrder.findMany({ where: { createdBy: { not: "" }, status: "PAID", paidAt: { gte: since } }, select: { createdBy: true, amount: true, memberId: true } }),
  ]);
  const staff = [...new Set([...contacts.map((c) => c.staffId), ...links.map((l) => l.createdBy), ...paid.map((p) => p.createdBy)])];
  const people = await db.member.findMany({ where: { id: { in: staff } }, select: { id: true, name: true, role: true } });
  const paidBy = (id: string) => paid.filter((p) => p.createdBy === id);
  const memberStates = new Map((await db.member.findMany({ where: { id: { in: paid.map((p) => p.memberId) } }, select: { id: true, state: true } })).map((m) => [m.id, m.state || "Not given"]));
  const byState = [...paid.reduce((m, p) => m.set(memberStates.get(p.memberId) ?? "Not given", (m.get(memberStates.get(p.memberId) ?? "Not given") ?? 0) + 1), new Map<string, number>())];
  const rows = staff.map((id) => ({ id, name: people.find((p) => p.id === id)?.name ?? "Staff", chapter: people.find((p) => p.id === id)?.role === "member", contacts: contacts.find((c) => c.staffId === id)?._count ?? 0, links: links.find((l) => l.createdBy === id)?._count ?? 0, paid: paidBy(id).length, amount: paidBy(id).reduce((a, p) => a + p.amount, 0) })).sort((a, b) => b.paid - a.paid || b.contacts - a.contacts);
  const inviters = await topReferrers(20);
  return (
    <>
      <AdminHeader title="Membership development" lead="Every call, payment link and paid conversion is tied to the staff member or Chapter Head who handled it." />
      <nav className="mb-4 flex gap-2">{[7, 30, 90, 365].map((d) => <a key={d} href={`?days=${d}`} aria-current={d === days ? "page" : undefined} className={`t-label-m rounded-full border px-3 py-1.5 ${d === days ? "border-action-primary text-text-accent" : "border-border-default text-text-secondary"}`}>Last {d} days</a>)}</nav>
      <KpiRow className="mb-6" items={[{ label: "Contacts", value: rows.reduce((a, r) => a + r.contacts, 0) }, { label: "Payment links sent", value: rows.reduce((a, r) => a + r.links, 0) }, { label: "Paid through links", value: paid.length }, { label: "Collected", value: `₹${paid.reduce((a, p) => a + p.amount, 0).toLocaleString("en-IN")}` }]} />
      {rows.length ? (
        <Table head={["Staff", "Contacts", "Links sent", "Paid", "Collected"]} min={640}>
          {rows.map((r) => <tr key={r.id} className={TR} data-dev-row><td className={TD}>{r.name}{r.chapter ? <span className="t-caption block text-text-secondary">Chapter Head</span> : null}</td><td className={TD + " tabular-nums"}>{r.contacts}</td><td className={TD + " tabular-nums"}>{r.links}</td><td className={TD + " tabular-nums"}>{r.paid}</td><td className={TD + " tabular-nums"}>₹{r.amount.toLocaleString("en-IN")}</td></tr>)}
        </Table>
      ) : <EmptyState icon="users" title="No activity in this period">Contacts and payment links are recorded from each member&apos;s Membership tab.</EmptyState>}
      <section className="mt-8 flex flex-col gap-2" data-top-inviters><h2 className="t-h4">Members who invited the most people</h2>
        {inviters.length ? <ul className="flex flex-wrap gap-2">{inviters.map((r) => <li key={r.id} className="t-body-s rounded-ds-md border border-border-default px-3 py-1.5"><a href={`/admin/members/${r.id}`} className="hover:underline">{r.name}</a> · {r.joined} joined</li>)}</ul>
          : <p className="t-body-s text-text-secondary">No one has joined through a member invite link yet.</p>}
      </section>
      {byState.length > 0 && (
        <section className="mt-8 flex flex-col gap-2"><h2 className="t-h4">Paid conversions by state</h2>
          <ul className="flex flex-wrap gap-2">{byState.map(([s, n]) => <li key={s} className="t-body-s rounded-ds-md border border-border-default px-3 py-1.5">{s} · {n}</li>)}</ul>
        </section>
      )}
    </>
  );
}
