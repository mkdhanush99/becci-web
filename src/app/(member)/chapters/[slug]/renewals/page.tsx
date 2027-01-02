// Chapter Head tools: Biz Connect renewals to follow up and the monthly event-charge collection statement.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { chapterBizMembers, headOf, statement } from "@/lib/chapter-head";
import { CHARGE_METHODS } from "@/lib/chapter-head-shared";
import { BIZ_STATUS } from "@/lib/bizconnect";
import { CHANNELS, RESPONSES } from "@/lib/outreach";
import { MemberPage, StatusPill } from "@/design/ui";
import { ChargeForm, ReminderForm, VoidForm } from "./HeadForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chapter renewals and collections" };
const d2 = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);

export default async function Renewals({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ month?: string }> }) {
  const me = await requireMember();
  const { slug } = await params;
  const c = await headOf(me.id, slug);
  if (!c) notFound();
  const raw = (await searchParams).month;
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : thisMonth();
  const [members, st] = await Promise.all([chapterBizMembers(c.id), statement(c.id, month)]);
  const now = Date.now();
  const left = (d: Date | null) => (d ? Math.round((d.getTime() - now) / 864e5) : null);
  const total = st.rows.filter((r) => !r.voidedAt).reduce((a, r) => a + r.amount, 0);
  return (
    <MemberPage crumb={c.name} back={`/chapters/${c.slug}`} title="Renewals and collections" lead="Remind Biz Connect members before their membership ends, and record the weekly event charges you collect each month. Annual fees are paid only through the official BECCI payment link.">
      <section aria-labelledby="ren-h" className="flex flex-col gap-3" data-chapter-renewals>
        <h2 id="ren-h" className="t-h3">Biz Connect members</h2>
        {members.length ? (
          <ul className="flex flex-col divide-y divide-border-default rounded-ds-lg border border-border-default">
            {members.map((m) => {
              const l = left(m.validUntil);
              return (
                <li key={m.id} className="flex flex-col gap-2 px-4 py-3" data-renewal-row={m.memberId}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-label-m text-text-primary">{m.name}</span>
                    <span className="t-body-s text-text-secondary">{m.businessName} · {m.businessCategory}</span>
                    <StatusPill tone={m.status === "expired" ? "error" : l !== null && l <= 30 ? "warning" : "success"}>{m.status === "active" && m.validUntil ? `${l! < 0 ? "Ended" : `${l} days left`} · ${d2(m.validUntil)}` : BIZ_STATUS[m.status]}</StatusPill>
                  </div>
                  {m.lastReminder && <p className="t-caption text-text-tertiary">Last reminder: {CHANNELS[m.lastReminder.channel as keyof typeof CHANNELS] ?? m.lastReminder.channel} · {RESPONSES[m.lastReminder.response as keyof typeof RESPONSES] ?? m.lastReminder.response} · {d2(m.lastReminder.createdAt)}</p>}
                  {(m.status === "expired" || (l !== null && l <= 30)) && <ReminderForm slug={c.slug} memberId={m.memberId} />}
                </li>
              );
            })}
          </ul>
        ) : <p className="t-body-s text-text-secondary">No Biz Connect members in this chapter yet.</p>}
      </section>

      <section aria-labelledby="chg-h" className="flex flex-col gap-4" data-chapter-charges>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="chg-h" className="t-h3">Event charges · {month}</h2>
          <form className="flex items-center gap-2"><label htmlFor="m" className="t-label-m">Month</label><input id="m" type="month" name="month" defaultValue={month} className="t-body-s min-h-10 rounded-ds-md border border-border-strong px-2" /><button className="t-label-m rounded-ds-md border border-border-default px-3 py-2">Show</button></form>
        </div>
        <ChargeForm slug={c.slug} month={month} members={members.filter((m) => ["active", "expired"].includes(m.status)).map((m) => ({ id: m.memberId, name: m.name }))} />
        {st.rows.length ? (
          <div className="overflow-x-auto rounded-ds-lg border border-border-default">
            <table className="t-body-s w-full min-w-[640px]">
              <thead className="bg-bg-subtle text-left text-text-secondary"><tr>{["Receipt", "Member", "Amount", "Paid by", "Recorded", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-border-default">
                {st.rows.map((r) => (
                  <tr key={r.id} className={r.voidedAt ? "text-text-tertiary line-through" : ""}>
                    <td className="px-3 py-2">{r.receiptNo}</td><td className="px-3 py-2">{r.name}</td><td className="px-3 py-2 tabular-nums">₹{r.amount.toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2">{CHARGE_METHODS[r.method as keyof typeof CHARGE_METHODS] ?? r.method}{r.reference ? ` · ${r.reference}` : ""}</td><td className="px-3 py-2">{d2(r.createdAt)} · {r.by}</td>
                    <td className="px-3 py-2">{!r.voidedAt && <VoidForm slug={c.slug} id={r.id} />}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="t-label-m"><td className="px-3 py-2" colSpan={2}>Total for {month}</td><td className="px-3 py-2 tabular-nums" data-month-total>₹{total.toLocaleString("en-IN")}</td><td colSpan={3} /></tr></tfoot>
            </table>
          </div>
        ) : <p className="t-body-s text-text-secondary">Nothing recorded for {month}.</p>}
        {st.months.length > 0 && (
          <div className="flex flex-col gap-2"><h3 className="t-label-m">Monthly statements</h3>
            <ul className="flex flex-wrap gap-2">{st.months.map((m) => <li key={m.month}><a href={`?month=${m.month}`} className="t-body-s rounded-ds-md border border-border-default px-3 py-1.5">{m.month} · ₹{m.total.toLocaleString("en-IN")} · {m.count}</a></li>)}</ul>
          </div>
        )}
      </section>
    </MemberPage>
  );
}
