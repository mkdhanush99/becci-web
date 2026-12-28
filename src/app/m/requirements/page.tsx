// Mobile Requirements Exchange: what members need, what you posted, what you answered. Same data as /requirements.
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, MessageSquareText, Search } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { ago } from "@/lib/member-view";
import { SECTORS } from "@/lib/org";
import { loadRequirements, REQ_PILL } from "@/mobile/requirements";
import { PostNeed } from "./PostNeed";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Requirements" };
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "B";

export default async function MobileRequirements({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const m = await requireMember();
  const sp = await searchParams;
  const tab = sp.tab === "mine" ? "mine" : sp.tab === "responding" ? "responding" : "browse";
  const q = (sp.q ?? "").trim().slice(0, 60).toLowerCase();
  const all = await loadRequirements(m.id).catch(() => null);
  const rows = (all ?? []).filter((r) =>
    (tab === "mine" ? r.mine : tab === "responding" ? !r.mine && r.replied : r.listingStatus === "approved" && r.reqStatus !== "CLOSED") &&
    (!q || `${r.title} ${r.description} ${r.location} ${r.category}`.toLowerCase().includes(q)));
  const count = { browse: (all ?? []).filter((r) => r.listingStatus === "approved" && r.reqStatus !== "CLOSED").length, mine: (all ?? []).filter((r) => r.mine).length, responding: (all ?? []).filter((r) => !r.mine && r.replied).length };
  const tabHref = (t: string) => `/m/requirements${t === "browse" ? "" : `?tab=${t}`}`;
  return (
    <>
      <header className="topbar">
        <Link href="/m/network" className="iconbtn press -ml-3" aria-label="Biz Connect"><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">Requirements</span>
      </header>
      <section className="gutter pt-2" aria-labelledby="rq-h">
        <h1 id="rq-h" className="serif text-[30px] leading-[36px]">Requirements</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-[#4A5568]">What members need to buy. Answer the ones your business can supply.</p>
        <PostNeed sectors={SECTORS} />
        <nav className="seg mt-5" aria-label="Show">
          {([["browse", "Browse"], ["mine", "Mine"], ["responding", "Answered"]] as const).map(([k, l]) => (
            <Link key={k} href={tabHref(k)} aria-current={tab === k ? "page" : undefined} className="press"><span>{l} <span className="num font-medium text-[#5E6878]">{count[k]}</span></span></Link>
          ))}
        </nav>
        <form action="/m/requirements" role="search" className="mt-3">
          {tab !== "browse" && <input type="hidden" name="tab" value={tab} />}
          <label className="flex h-12 items-center gap-3 rounded-[14px] bg-white px-4 shadow-[0_0_0_1px_var(--mx-card-edge)]">
            <Search size={20} strokeWidth={1.75} className="shrink-0 text-[#174A78]" aria-hidden /><span className="sr-only">Search requirements</span>
            <input name="q" defaultValue={sp.q ?? ""} type="search" enterKeyHint="search" placeholder="Product, service or place" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#5E6878]" />
          </label>
        </form>
      </section>
      <section className="gutter mt-4" aria-label="Requirements" data-requirements={tab}>
        {!all ? <p className="mx-card px-4 py-4 text-[15px] text-[#4A5568]">Could not load requirements. Please try again in a moment.</p>
          : rows.length === 0 ? (
            <div className="mx-card flex flex-col gap-2 px-4 py-5">
              <p className="text-[16px] font-semibold">{q ? "No requirements match" : tab === "mine" ? "You have not posted a requirement" : tab === "responding" ? "You have not answered any yet" : "No open requirements right now"}</p>
              <p className="text-[15px] leading-[22px] text-[#4A5568]">{tab === "mine" ? "Post what you need and members who supply it can reply." : "New requirements from members appear here."}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {rows.map((r) => {
                const [tone, label] = REQ_PILL[r.reqStatus] ?? REQ_PILL.OPEN;
                return (
                  <li key={r.id}><Link href={`/m/requirements/${r.id}`} className="mx-card press flex gap-3 px-4 py-4" data-req={r.id}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#E6EDF5] text-[15px] font-semibold text-[#0A2352]" aria-hidden>{initials(r.author)}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[15px] font-medium">{r.mine ? "You" : r.author}</span><span className="shrink-0 text-[13px] text-[#5E6878]">{ago(r.at)}</span></span>
                      <span className="mt-0.5 line-clamp-2 text-[16px] font-semibold leading-[22px]">{r.title}</span>
                      <span className="mt-0.5 text-[14px] text-[#4A5568]">{[r.quantity, r.location].filter(Boolean).join(" · ") || r.category}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="mx-pill mx-pill-muted">{r.mode}</span>
                        {(r.mine || r.reqStatus !== "OPEN") && <span className={`mx-pill ${tone}`}>{label}</span>}
                        {r.listingStatus === "rejected" && <span className="mx-pill mx-pill-err">Removed by admin</span>}
                        {(r.mine || r.replied) && <span className="inline-flex items-center gap-1 text-[14px] text-[#174A78]"><MessageSquareText size={16} aria-hidden />{r.mine ? `${r.responses} ${r.responses === 1 ? "response" : "responses"}` : "You answered"}</span>}
                      </span>
                    </span>
                  </Link></li>
                );
              })}
            </ul>
          )}
      </section>
    </>
  );
}
