import Page from "@/components/Page";
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
export const metadata = { title: "Event Calendar" };
export const dynamic = "force-dynamic";
export default async function Events() {
  const [events, m] = await Promise.all([db.event.findMany({ where: { date: { gte: new Date(Date.now() - 86400_000) } }, orderBy: { date: "asc" } }), getMember()]);
  const member = m?.status === "ACTIVE" || m?.role === "admin";
  return (
    <Page title="Event Calendar">
      {!events.length && <p className="text-slate">No upcoming events yet.</p>}
      <div className="space-y-4">
        {events.map((e) => (
          <article key={e.id} className="card grid gap-4 sm:grid-cols-[8rem_1fr]">
            <div className="font-display text-navy"><div className="text-3xl font-extrabold">{e.date.getDate()}</div><div className="text-sm">{e.date.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</div></div>
            <div>
              <h2 className="text-lg">{e.title} {e.membersOnly && <span className="pill ml-1">Members only</span>}</h2>
              <p className="text-sm text-teal">{e.location}</p>
              {e.membersOnly && !member ? <p className="mt-2 text-sm text-slate">Full details are available to active members.</p> : <>
                <p className="mt-2 text-sm">{e.description}</p>
                {e.link && <a href={e.link} className="btn-ghost mt-3 text-sm" target="_blank" rel="noreferrer">Register ↗</a>}
              </>}
            </div>
          </article>
        ))}
      </div>
    </Page>
  );
}
