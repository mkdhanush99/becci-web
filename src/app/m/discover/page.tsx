// Mobile Discover: tenders and opportunities as a deadline river (MOBILE-DESIGN.md §12). BECCI Engine data via the
// same browse/curation functions as the website; save uses the website's server action.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { browse, curatedFor, dataFreshness, parseFilters, PER_PAGE, type TabKey } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { TopBar } from "@/mobile/TopBar";
import { DateBlock, DeadlinePill, Ticket, daysTo } from "@/mobile/Ticket";
import { SaveToggle } from "@/mobile/SaveToggle";
import { shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discover" };
export const viewport: Viewport = { themeColor: "#0A2352" };

const SEGS = [["tenders", "Tenders"], ["schemes", "Schemes"], ["business", "Business"]] as const;
type Seg = (typeof SEGS)[number][0];
const CHIPS = [["", "All"], ["week", "Closing in 7 days"], ["ts", "Telangana"], ["ap", "Andhra Pradesh"], ["saved", "Saved"]] as const;

export default async function MobileDiscover({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const m = await requireMember();
  const sp = await searchParams;
  const seg: Seg = SEGS.some(([k]) => k === sp.seg) ? (sp.seg as Seg) : "tenders";
  const chip = CHIPS.some(([k]) => k === sp.chip) ? sp.chip! : "";
  const f = parseFilters({ q: sp.q, page: sp.page, due: chip === "week" ? "7" : undefined });
  const tab: TabKey = chip === "saved" ? "saved" : seg === "schemes" ? "schemes" : seg === "business" ? "business" : chip === "ts" ? "telangana" : chip === "ap" ? "andhra" : "tenders";
  const extra = chip === "saved" ? { kind: seg === "tenders" ? "tender" : seg === "schemes" ? "scheme" : "opportunity" }
    : seg !== "tenders" && chip === "ts" ? { state: { contains: "Telangana" } } : seg !== "tenders" && chip === "ap" ? { state: { contains: "Andhra Pradesh" } } : undefined;

  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile discover", e instanceof Error ? e.message : e); return fb; });
  const openWhere = (kind: string) => db.engineRecord.count({ where: { hidden: false, kind, status: { notIn: ["closed", "expired", "cancelled"] }, OR: [{ deadline: "" }, { deadline: { gte: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) } }] } });
  const [sh, list, fresh, counts, curated] = await Promise.all([
    shell(m),
    safe(browse(tab, f, m.id, extra), { total: 0, rows: [], today: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) }),
    safe(dataFreshness(), { lastSync: null as Date | null }),
    safe(Promise.all([openWhere("tender"), openWhere("scheme"), openWhere("opportunity")]), [0, 0, 0]),
    !f.q && !chip && seg === "tenders" ? safe(curatedFor(m.id).then((c) => c.items.slice(0, 6)), []) : Promise.resolve([]),
  ]);
  const { rows, total, today } = list;
  const savedIds = new Set((await safe(db.engineInteraction.findMany({ where: { memberId: m.id, saved: true, recordId: { in: rows.map((r) => r.id) } }, select: { recordId: true } }), [])).map((s) => s.recordId));
  const matched = curated.filter((c) => !c.row.deadline || c.row.deadline >= today);

  // Group the river by how soon each record closes.
  const band = (d: string) => (!d ? "Open, no closing date" : daysTo(d, today) <= 7 ? "Closes this week" : daysTo(d, today) <= 21 ? "Next three weeks" : "Later");
  const groups = rows.reduce<{ name: string; rows: typeof rows }[]>((acc, r) => {
    const name = chip === "saved" && r.deadline && r.deadline < today ? "Closed" : band(r.deadline);
    const g = acc.find((x) => x.name === name); if (g) g.rows.push(r); else acc.push({ name, rows: [r] });
    return acc;
  }, []);
  const href = (p: Record<string, string>) => { const q = new URLSearchParams({ seg, ...(chip ? { chip } : {}), ...(f.q ? { q: f.q } : {}), ...p }); for (const [k, v] of [...q]) if (!v) q.delete(k); const s = q.toString(); return `/m/discover${s ? `?${s}` : ""}`; };
  const synced = fresh.lastSync ? new Date(fresh.lastSync).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null;

  const row = (r: (typeof rows)[number]) => {
                const title = displayTitle(r.title, r.department, r.authority);
                return (
                  <li key={r.id} className="flex items-start gap-3 py-4 pl-4 pr-2" data-river-row={r.kind}>
                    <DateBlock deadline={r.deadline} today={today} />
                    <Link prefetch={false} href={`/discover/${r.id}?from=/m/discover`} className="press min-w-0 flex-1">
                      <span className="line-clamp-2 text-[16px] font-semibold leading-[22px]">{title}</span>
                      <span className="mt-0.5 line-clamp-1 text-[15px] text-[#4A5568]">{r.authority || r.department || "Buyer not listed"}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1"><DeadlinePill deadline={r.deadline} today={today} /><span className="line-clamp-1 text-[13px] text-[#5E6878]">{r.state || "National"}</span></span>
                    </Link>
                    <SaveToggle id={r.id} saved={savedIds.has(r.id)} title={title} />
                  </li>
                );
              };

  return (
    <>
      <TopBar title="Discover" tone="dark" {...sh} />
      <section className="band" aria-labelledby="dt">
        <p className="over text-[#C6A15B]">Tenders and schemes</p>
        <h1 id="dt" className="serif mt-1 text-[32px] leading-[38px]">Opportunities</h1>
        <p className="mt-1 text-[15px] text-[#AAB8C8]"><span className="num font-semibold text-white">{(counts[0] + counts[1] + counts[2]).toLocaleString("en-IN")}</span> open from official sources{synced ? `, updated ${synced}` : ""}</p>
        <form action="/m/discover" role="search" className="mt-4">
          <input type="hidden" name="seg" value={seg} />
          {chip && <input type="hidden" name="chip" value={chip} />}
          <label className="flex h-14 items-center gap-3 rounded-[16px] bg-white px-4 text-[#121826] shadow-[0_16px_32px_-16px_rgba(0,0,0,.6)]">
            <Search size={22} strokeWidth={1.75} className="shrink-0 text-[#174A78]" aria-hidden />
            <span className="sr-only">Search tenders, schemes and opportunities</span>
            <input name="q" defaultValue={f.q} type="search" enterKeyHint="search" placeholder="Product, service, buyer or place" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#5E6878]" />
          </label>
        </form>
      </section>

      <div className="rise-sheet">
      <nav aria-label="Type" className="gutter">
        <div className="seg" data-discover-seg>
          {SEGS.map(([k, label], i) => (
            <Link prefetch={false} key={k} href={href({ seg: k, page: "" })} aria-current={seg === k ? "page" : undefined} className="press">
              <span>{label} <span className="num font-medium text-[#5E6878]">{counts[i].toLocaleString("en-IN")}</span></span>
            </Link>
          ))}
        </div>
      </nav>
      <nav aria-label="Filters" className="rail mt-3 py-1" data-discover-chips>
        {CHIPS.map(([k, label]) => <Link prefetch={false} key={k || "all"} href={href({ chip: k, page: "" })} className="chip press" aria-current={chip === k ? "true" : undefined}>{label}</Link>)}
      </nav>

      {matched.length > 0 && (
        <section className="mt-8" aria-labelledby="mt" data-discover-matched>
          <div className="gutter"><p className="over text-[#7A5C22]">Matched to your business</p><h2 id="mt" className="serif mt-1 text-[24px] leading-[30px]">Worth a look first</h2>
            <p className="mt-1 text-[14px] text-[#5E6878]">Relevance is a guide, not a decision on eligibility.</p></div>
          <ul className="rail mt-4" aria-label="Matched opportunities">
            {matched.map((c, i) => <li key={c.id} style={{ width: 280 }}><Ticket i={i} today={today} from="/m/discover" t={{ id: c.row.id, kind: c.row.kind, title: displayTitle(c.row.title, c.row.department, c.row.authority), buyer: c.row.authority || c.row.department, state: c.row.state, deadline: c.row.deadline, source: c.row.source, why: c.reasons[0] }} /></li>)}
          </ul>
        </section>
      )}

      <div className="mt-8 flex flex-col gap-8" data-discover-river>
        {groups.map((g) => (
          <section key={g.name} aria-labelledby={`g-${g.name}`} className="gutter">
            <h2 id={`g-${g.name}`} className="sticky top-[calc(56px+env(safe-area-inset-top))] z-10 -mx-5 flex items-baseline justify-between bg-[color-mix(in_srgb,var(--mx-page)_95%,transparent)] px-5 py-2 text-[17px] font-semibold">
              {g.name}<span className="num text-[14px] font-medium text-[#5E6878]">{g.rows.length}</span>
            </h2>
            <ul className="group mt-2">{g.rows.slice(0, 3).map(row)}</ul>
            {g.rows.length > 3 && (
              <details className="fold mt-3" data-river-more>
                <summary className="press text-[#174A78]">Show {g.rows.length - 3} more<ChevronDown size={18} className="chev" aria-hidden /></summary>
                <ul className="group rounded-t-none">{g.rows.slice(3).map(row)}</ul>
              </details>
            )}
          </section>
        ))}
        {!rows.length && (
          <div className="gutter py-10 text-center" data-discover-empty>
            <p className="serif text-[22px]">{chip === "saved" ? "Nothing saved yet" : f.q ? "No matches" : "Nothing open here right now"}</p>
            <p className="mx-auto mt-2 max-w-[300px] text-[15px] text-[#4A5568]">{chip === "saved" ? "Tap the bookmark on any tender or scheme to keep it here." : f.q ? "Try a shorter word, or a different type above." : "New records arrive with each sync."}</p>
          </div>
        )}
        {total > f.page * PER_PAGE && (
          <div className="gutter"><Link prefetch={false} href={href({ page: String(f.page + 1) })} className="mx-btn mx-btn-ghost press w-full">Show more<ChevronDown size={18} aria-hidden /></Link></div>
        )}
        <p className="gutter text-[13px] leading-5 text-[#5E6878]">BECCI collects these from official and public sources. Always confirm the details and eligibility on the source before you apply.</p>
      </div>
      </div>
    </>
  );
}
