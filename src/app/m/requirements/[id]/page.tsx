// One requirement: details, who posted it, responses (all of them only for the poster), respond / manage.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InnerTop } from "@/mobile/InnerTop";
import { requireMember } from "@/lib/auth";
import { ago } from "@/lib/member-view";
import { loadRequirements, REQ_PILL } from "@/mobile/requirements";
import { ReqActions } from "./ReqActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Requirement" };
const day = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : d);

export default async function MobileRequirement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string }> }) {
  const m = await requireMember();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [r] = await loadRequirements(m.id, id);
  if (!r) notFound();
  const posted = (await searchParams).posted === "1";
  const [tone, label] = REQ_PILL[r.reqStatus] ?? REQ_PILL.OPEN;
  const facts = ([["Type", r.mode], ["Quantity", r.quantity], ["Location", r.location], ["Budget", r.budget], ["Needed by", r.expectedDate ? day(r.expectedDate) : ""], ["Sector", r.category]] as const).filter(([, v]) => v);
  return (
    <div className="pb-6">
      <InnerTop back={r.mine ? "/m/requirements?tab=mine" : "/m/requirements"} backLabel="All requirements" title="Requirement" />
      <section className="band band-inner" aria-labelledby="rq1-h">
        <p className="over text-[#C6A15B]">Requirement</p>
        <h1 id="rq1-h" className="serif mt-1 text-[26px] leading-[32px]">{r.title}</h1>
        <p className="mt-1 text-[15px] text-[#AAB8C8]">{r.mine ? "Posted by you" : <>{r.author}{r.business ? ` · ${r.business}` : ""}</>} · {ago(r.at)}</p>
      </section>
      <div className="rise-sheet">
      <article className="gutter" data-requirement={r.id}>
        {posted && <p className="note note-ok mb-4">Posted. Members can now see it and reply.</p>}
        <div className="flex flex-wrap items-center gap-2"><span className={`mx-pill ${tone}`}>{label}</span>{r.listingStatus === "rejected" && <span className="mx-pill mx-pill-err">Removed by admin</span>}</div>
        <p className="mt-4 whitespace-pre-line text-[16px] leading-6">{r.description}</p>
        <dl className="group mt-5">{facts.map(([k, v]) => <div key={k} className="row"><dt className="flex-1 text-[#4A5568]">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
      </article>
      <ReqActions id={r.id} mine={r.mine} open={r.listingStatus === "approved"} status={r.reqStatus}
        replies={r.replies.map((x) => ({ ...x, at: ago(x.at) }))} total={r.responses} />
      </div>
    </div>
  );
}
