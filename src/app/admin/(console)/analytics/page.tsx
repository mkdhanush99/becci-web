// Analytics (admin): growth, engagement, business, events and chapters over a period, compared with the period before.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { analytics, isPeriod, PERIODS, type Period } from "@/lib/analytics";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { btnClass, EmptyState, StatusPill } from "@/design/ui";
import { BarList, TrendChart } from "@/design/charts";
import { journeyFunnel } from "@/lib/journey-funnel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export default async function AdminAnalytics({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin("operations", "see");
  const sp = (await searchParams).p;
  const p: Period = isPeriod(sp) ? sp : "30d";
  const a = await analytics(p);
  const labels = a.buckets.map((b) => b.label);
  const prevLabel = `previous ${PERIODS[p].label.replace(/^Last /, "")}`;
  const s = Object.fromEntries(a.series.map((x) => [x.key, x]));
  const chart = (k: string) => <TrendChart key={k} title={s[k].title} note={s[k].note} unit={s[k].unit} labels={labels} values={s[k].values} prev={s[k].prev} prevLabel={prevLabel} />;
  const f = a.funnel;
  const jf = await journeyFunnel().catch(() => null);

  return (
    <>
      <AdminHeader title="Analytics" lead={`How BECCI is growing and being used · ${day(a.from)} to ${day(a.to)} (Indian time). Counts only — no message text, contact details or community data.`}
        actions={<a href={`/admin/analytics/export?p=${p}`} className={btnClass("secondary")} download>Download CSV</a>} />
      <div className="mb-3"><QueueTabs items={[{ label: "Platform", href: "/admin/analytics", active: true }, { label: "Schemes", href: "/admin/analytics/schemes", active: false }]} /></div>
      <div className="mb-6"><QueueTabs items={(Object.keys(PERIODS) as Period[]).map((k) => ({ label: PERIODS[k].label, href: `/admin/analytics?p=${k}`, active: k === p }))} /></div>

      <section aria-labelledby="growth" className="mb-10">
        <h2 id="growth" className="t-h3 mb-3 text-text-primary">Membership growth</h2>
        <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {chart("applications")}
          {chart("approved")}
          <div className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Application funnel">
            <div><p className="t-label-m text-text-secondary">Application funnel</p><p className="t-caption text-text-tertiary">Applications started in this period and how far they have got</p></div>
            {f[0].value ? <BarList items={f} total={f[0].value} /> : <p className="t-body-s text-text-secondary">No applications started in this period.</p>}
            {f[0].value > 0 && <p className="t-caption text-text-secondary">{f[1].value ? `${Math.round((f[2].value / f[1].value) * 100)}% of submitted applications approved so far.` : "None submitted yet."}</p>}
          </div>
        </div>
      </section>

      <section aria-labelledby="journey" className="mb-10" data-journey-funnel>
        <h2 id="journey" className="t-h3 mb-1 text-text-primary">Member journey, all time</h2>
        <p className="t-body-s mb-3 text-text-secondary">Distinct members who reached each stage. A started payment is not a payment: only confirmed payments and waivers count as paid.</p>
        <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
          {jf ? <BarList items={jf.map((x) => ({ label: x.label, value: x.value }))} total={jf[0].value || 1} /> : <p className="t-body-s text-text-secondary">Couldn&rsquo;t load the funnel. Refresh to try again.</p>}
        </div>
      </section>

      <section aria-labelledby="engagement" className="mb-10">
        <h2 id="engagement" className="t-h3 mb-3 text-text-primary">Engagement</h2>
        <div className="grid items-start gap-4 lg:grid-cols-2">{["signins", "messages", "oneToOnes", "chapterJoins"].map(chart)}</div>
      </section>

      <section aria-labelledby="business" className="mb-10">
        <h2 id="business" className="t-h3 mb-3 text-text-primary">Business between members</h2>
        <div className="grid items-start gap-4 lg:grid-cols-2">{["referrals", "wonValue"].map(chart)}</div>
      </section>

      <section aria-labelledby="events" className="mb-10">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="events" className="t-h3 text-text-primary">Events</h2>
          <p className="t-body-s text-text-secondary">{a.events.held} held · {a.events.attended} of {a.events.registered} registered attended{a.events.rate !== null ? ` (${a.events.rate}%)` : ""}</p>
        </div>
        {a.events.rows.length ? (
          <Table head={["Event", "Chapter", "Date", "Registered", "Attended", "Attendance"]} min={720}>
            {a.events.rows.map((e) => (
              <tr key={e.id} className={TR}>
                <td className={TD}><Link href={`/admin/meetings/${e.id}`} className="t-label-m text-text-accent hover:underline">{e.title}</Link></td>
                <td className={TD}>{e.chapter || <span className="text-text-tertiary">BECCI-wide</span>}</td>
                <td className={TD + " whitespace-nowrap"}>{day(e.date)}</td>
                <td className={TD + " tabular-nums"}>{e.going}</td>
                <td className={TD + " tabular-nums"}>{e.phase === "ended" ? e.attended : "—"}</td>
                <td className={TD}>{e.phase === "cancelled" ? <StatusPill tone="error">Cancelled</StatusPill> : e.phase !== "ended" ? <StatusPill tone="info">Upcoming</StatusPill> : e.rate === null ? "—" : `${e.rate}%`}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon="calendar" title="No events in this period" />}
      </section>

      <section aria-labelledby="chapters" className="mb-10">
        <h2 id="chapters" className="t-h3 mb-3 text-text-primary">Chapters</h2>
        {a.chapters.length ? (
          <Table head={["Chapter", "Members", "Joined this period", "Waiting", "Meetings held", "Attendance", "Announcements"]} min={820}>
            {a.chapters.map((c) => (
              <tr key={c.id} className={TR} data-chapter-row={c.name}>
                <td className={TD}><Link href={`/admin/chapters/${c.id}`} className="t-label-m text-text-accent hover:underline">{c.name}</Link>{c.status === "forming" && <span className="ml-2"><StatusPill tone="warning">Forming</StatusPill></span>}</td>
                <td className={TD + " tabular-nums"}>{c.members}</td>
                <td className={TD + " tabular-nums"}>{c.joined}</td>
                <td className={TD + " tabular-nums"}>{c.pending || "—"}</td>
                <td className={TD + " tabular-nums"}>{c.meetings}</td>
                <td className={TD + " tabular-nums"}>{c.attendance === null ? "—" : `${c.attendance}%`}</td>
                <td className={TD + " tabular-nums"}>{c.posts}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon="map-pin" title="No chapters yet" />}
      </section>

      <section aria-labelledby="where" className="mb-4">
        <h2 id="where" className="t-h3 mb-1 text-text-primary">Who our members are</h2>
        <p className="t-body-s mb-3 text-text-secondary">{a.members.live} active members today. Districts with fewer than 3 members are grouped so no one can be identified.</p>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Members by district"><p className="t-label-m mb-4 text-text-secondary">By district</p>{a.members.live ? <BarList items={a.members.districts} /> : <p className="t-body-s">No active members yet.</p>}</div>
          <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart="Members by type"><p className="t-label-m mb-4 text-text-secondary">By membership type</p>{a.members.live ? <BarList items={a.members.types} /> : <p className="t-body-s">No active members yet.</p>}</div>
        </div>
      </section>
    </>
  );
}
