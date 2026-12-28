// Mobile Home: the member's business headquarters (MOBILE-DESIGN.md §12).
// Order: identity strip → one primary action + three shortcuts → money → closing soon → Biz Connect → coming up.
// Real data only; every query degrades on its own and never turns a failure into a fake zero.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ChevronRight, FilePlus2, Flag, MessageSquareText, Search, UsersRound } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { canInvoice } from "@/lib/invoices";
import { curatedFor, dataFreshness } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { loadHomeState } from "@/lib/home-state-server";
import { primaryBusiness } from "@/lib/business-server";
import { bizCompletion } from "@/lib/business";
import { firstName } from "@/lib/birthday-core";
import { greeting } from "@/lib/member-view";
import { people } from "@/lib/people";
import { istDate } from "@/lib/growth-policy";
import { TopBar } from "@/mobile/TopBar";
import { Pass } from "@/mobile/Pass";
import { Ticket, type TicketData, daysTo } from "@/mobile/Ticket";
import { inrPaise, passFor, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };
export const viewport: Viewport = { themeColor: "#0A2352" };

const OPEN = { hidden: false, status: { notIn: ["closed", "expired", "cancelled"] } };
const ago = (d: Date) => { const h = Math.round((Date.now() - d.getTime()) / 36e5); return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`; };

export default async function MobileHome() {
  const m = await requireMember();
  const now = new Date();
  const today = istDate();
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile home", e instanceof Error ? e.message : e); return fb; });
  const invoicing = canInvoice(m);

  const [sh, pass, home, curated, fresh, membership, given, received, unpaid, quotes, biz, events, ask] = await Promise.all([
    shell(m), passFor(m), loadHomeState(m),
    safe(curatedFor(m.id).then((c) => c.items), []),
    safe(dataFreshness(), { lastSync: null as Date | null }),
    safe(db.chapterMember.findMany({ where: { memberId: m.id, status: "active" }, orderBy: { home: "desc" }, take: 1, include: { chapter: true } }), []),
    safe(db.referral.count({ where: { fromId: m.id } }), null),
    safe(db.referral.count({ where: { toId: m.id } }), null),
    invoicing ? safe(db.invoice.aggregate({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null }, _sum: { total: true }, _count: true }), null) : null,
    invoicing ? safe(db.invoice.count({ where: { memberId: m.id, kind: "quote", status: "issued", quoteStatus: "", cancelledAt: null } }), null) : null,
    safe(primaryBusiness(m.id), null),
    safe(db.event.findMany({ where: { date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, take: 3, select: { id: true, title: true, date: true, location: true } }), []),
    safe(db.listing.findFirst({ where: { status: "approved", kind: { in: ["BUY", "RFQ"] }, memberId: { not: m.id } }, orderBy: { createdAt: "desc" } }), null),
  ]);

  // Closing soon: matched by the curation engine first; otherwise the open tenders closing soonest.
  const open = curated.filter((c) => !c.row.deadline || c.row.deadline >= today);
  const fallback = open.length ? [] : await safe(db.engineRecord.findMany({ where: { ...OPEN, kind: "tender", deadline: { gte: today } }, orderBy: { deadline: "asc" }, take: 6, select: { id: true, kind: true, title: true, department: true, authority: true, state: true, deadline: true, source: true } }), []);
  const tickets: TicketData[] = (open.length ? open.slice(0, 6).map((c) => ({ ...c.row, why: c.reasons[0] })) : fallback).map((r) => ({
    id: r.id, kind: r.kind, title: displayTitle(r.title, r.department, r.authority), buyer: r.authority || r.department, state: r.state, deadline: r.deadline, source: r.source, why: "why" in r ? (r.why as string | undefined) : undefined,
  }));
  const soon = tickets.filter((t) => t.deadline && daysTo(t.deadline, today) <= 7).length;
  const asker = ask ? (await safe(people([ask.memberId]), {} as Awaited<ReturnType<typeof people>>))[ask.memberId] : null;

  const ch = membership[0]?.chapter ?? null;
  const chEvent = ch ? await safe(db.event.findFirst({ where: { chapterId: ch.id, date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, select: { title: true, date: true } }), null) : null;
  const bizPct = biz ? bizCompletion(biz.name, biz.d).pct : null;
  const synced = fresh.lastSync ? new Date(fresh.lastSync).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null;
  const dateLine = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  const fmtDay = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { ...o, timeZone: "Asia/Kolkata" });

  // One primary action (filled) and three shortcuts. Invoicing members get "Create invoice"; others start with tenders.
  const primary = invoicing ? { href: "/m/business/invoice/new", label: "Create invoice", sub: "GST invoice in four steps", Icon: FilePlus2 }
    : { href: "/m/discover", label: "Find tenders", sub: "Open tenders and schemes", Icon: Flag };
  const shortcuts = [
    ...(invoicing ? [{ href: "/m/discover", label: "Tenders", Icon: Flag, well: "well-gold" }] : []),
    { href: "/m/network", label: "Biz Connect", Icon: UsersRound, well: "well-blue" },
    { href: "/m/requirements", label: "Requirements", Icon: MessageSquareText, well: "well-sand" },
    ...(invoicing ? [] : [{ href: "/community", label: "Members", Icon: Search, well: "well-blue" }]),
  ];

  return (
    <>
      <TopBar title="Home" tone="dark" {...sh} />

      {/* Brand band: greeting, identity and the one primary action, on navy. */}
      <section className="band" aria-labelledby="hello">
        <p className="text-[15px] text-[#AAB8C8]">{dateLine}</p>
        <h1 id="hello" className="serif mt-0.5 text-[30px] leading-[36px]" data-home-greeting>{greeting()}, {firstName(m.name)}</h1>
        <div className="mt-5">
          {home.key === "G_active" || home.key === "G_renew" ? <Pass d={pass} compact /> : (
            <Link href={home.cta?.href ?? "/m/profile"} className="pass-strip press rise" data-home-state={home.key}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="over text-[#C6A15B]">{home.status}</span>
                <span className="mt-1 text-[17px] font-semibold leading-6">{home.title}</span>
                <span className="mt-0.5 line-clamp-2 text-[14px] leading-5 text-[#AAB8C8]">{home.body}</span>
              </span>
              {home.cta && <span className="shrink-0 rounded-full bg-[#C6A15B] px-3 py-2 text-[14px] font-semibold text-[#081A30]">{home.cta.label}</span>}
            </Link>
          )}
        </div>
        <Link href={primary.href} className="press mt-4 flex min-h-[64px] items-center gap-4 rounded-[18px] bg-[#C6A15B] px-4 text-[#081A30] shadow-[0_14px_30px_-14px_rgba(198,161,91,.8)]" data-primary-action>
          <span className="tile-icon bg-[#081A30]/10"><primary.Icon size={24} strokeWidth={1.9} aria-hidden /></span>
          <span className="flex min-w-0 flex-1 flex-col"><span className="text-[17px] font-semibold leading-6">{primary.label}</span><span className="text-[14px] text-[#081A30]/75">{primary.sub}</span></span>
          <ChevronRight size={22} aria-hidden />
        </Link>
      </section>

      {/* The content sheet rises over the band. */}
      <div className="rise-sheet stagger">
      <nav aria-label="Shortcuts" className="gutter" data-quick-actions>
        <ul className="grid grid-cols-3 gap-3">
          {shortcuts.map(({ href, label, Icon, well }) => (
            <li key={label}><Link href={href} className="mx-card press flex h-[96px] flex-col items-center justify-center gap-2 px-1 text-center text-[14px] font-semibold leading-5">
              <span className={`grid size-11 place-items-center rounded-[14px] ${well}`}><Icon size={22} strokeWidth={1.9} aria-hidden /></span>{label}
            </Link></li>
          ))}
        </ul>
      </nav>

      {/* Money: two honest numbers; no giant zero. */}
      {invoicing && (
        <section className="gutter mt-8" aria-labelledby="money" data-home-workspace>
          <div className="sec-h"><h2 id="money">Your business</h2><Link href="/m/business" className="sec-link">Open<ChevronRight size={18} aria-hidden /></Link></div>
          <div className="mx-card mt-2 grid grid-cols-2 divide-x divide-[#E6ECF2]">
            <Link href="/m/business/invoices?status=unpaid" className="press flex flex-col px-4 py-4">
              <span className="text-[14px] text-[#4A5568]">Waiting to be paid</span>
              <span className="serif num mt-1 text-[28px] leading-9 text-[#0A2352]" data-unpaid>{unpaid ? inrPaise(unpaid._sum.total ?? 0) : "—"}</span>
              <span className="text-[14px] text-[#5E6878]">{!unpaid ? "Could not load" : unpaid._count ? `${unpaid._count} unpaid ${unpaid._count === 1 ? "invoice" : "invoices"}` : "Nothing outstanding"}</span>
            </Link>
            <Link href="/m/business/quotes?status=sent" className="press flex flex-col px-4 py-4">
              <span className="text-[14px] text-[#4A5568]">Quotations</span>
              <span className="serif num mt-1 text-[28px] leading-9 text-[#0A2352]">{quotes ?? "—"}</span>
              <span className="text-[14px] text-[#5E6878]">{quotes === null ? "Could not load" : "awaiting a reply"}</span>
            </Link>
          </div>
          {biz && bizPct !== null && bizPct < 100 && (
            <Link href={`/businesses/${biz.id}/identity`} className="mx-card press mt-3 flex items-center gap-3 px-4 py-3">
              <span className="relative grid size-11 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#0A2352 ${bizPct * 3.6}deg, #E6ECF2 0)` }} aria-hidden>
                <span className="num grid size-9 place-items-center rounded-full bg-white text-[12px] font-semibold">{bizPct}%</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-semibold">{biz.name}</span><span className="text-[14px] text-[#4A5568]">Complete your business profile</span></span>
              <ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
            </Link>
          )}
        </section>
      )}

      {/* Closing soon: a horizontal rail of real tenders. */}
      <section className="mt-8" aria-labelledby="soon" data-home-brief>
        <div className="gutter">
          <div className="sec-h"><h2 id="soon">{open.length ? "Matched for you" : "Closing soon"}</h2><Link href="/m/discover" className="sec-link">See all<ChevronRight size={18} aria-hidden /></Link></div>
          <p className="text-[15px] leading-[22px] text-[#4A5568]">
            {soon ? `${soon} of these close within 7 days.` : tickets.length ? "Nothing here closes this week." : "Nothing open right now."}
            {synced ? ` Updated ${synced}.` : ""}
          </p>
        </div>
        {tickets.length > 0 && (
          <ul className="rail mt-3 pb-2" aria-label="Opportunities">
            {tickets.map((t, i) => <li key={t.id} style={{ width: 272 }}><Ticket t={t} today={today} i={i} /></li>)}
          </ul>
        )}
      </section>

      {/* Biz Connect: what is happening in the network, not a second hero. */}
      <section className="gutter mt-8" aria-labelledby="bc" data-home-bizconnect>
        <div className="sec-h"><h2 id="bc">Biz Connect</h2><Link href="/m/network" className="sec-link">Open<ChevronRight size={18} aria-hidden /></Link></div>
        <div className="mx-card mt-2 overflow-hidden">
          {ch ? (
            <Link href="/m/network" className="press flex items-center gap-4 px-4 py-4">
              {chEvent ? (
                <span className="flex w-14 shrink-0 flex-col items-center rounded-[14px] bg-[#0A2352] py-1.5 text-white">
                  <span className="text-[12px] font-semibold uppercase text-[#C6A15B]">{fmtDay(chEvent.date, { month: "short" })}</span>
                  <span className="serif num text-[24px] leading-7">{fmtDay(chEvent.date, { day: "numeric" })}</span>
                </span>
              ) : <span className="tile-icon well-blue"><UsersRound size={22} aria-hidden /></span>}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{ch.name}</span>
                <span className="truncate text-[14px] text-[#4A5568]">{chEvent ? `Next: ${chEvent.title}` : ch.rhythm ? `Meets ${ch.rhythm}` : "Meeting dates to be shared"}</span>
              </span>
              <ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
            </Link>
          ) : (
            <Link href="/m/network" className="press flex items-center gap-4 px-4 py-4">
              <span className="tile-icon well-blue"><UsersRound size={22} aria-hidden /></span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="font-semibold">Join a chapter</span><span className="text-[14px] text-[#4A5568]">Meet members monthly and pass referrals</span></span>
              <ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
            </Link>
          )}
          {given !== null && received !== null && (
            <Link href="/referrals" className="press flex items-center gap-4 border-t border-[#E6ECF2] px-4 py-3">
              <span className="flex-1 text-[15px] text-[#4A5568]">Referrals</span>
              <span className="num text-[15px]"><b className="font-semibold text-[#121826]">{given}</b> given · <b className="font-semibold text-[#121826]">{received}</b> received</span>
              <ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
            </Link>
          )}
          {ask && (
            <Link href={`/m/requirements/${ask.id}`} className="press flex flex-col border-t border-[#E6ECF2] px-4 py-3" data-home-ask>
              <span className="flex items-baseline justify-between gap-2 text-[13px] text-[#5E6878]"><span className="font-semibold uppercase tracking-[.06em] text-[#7A5C22]">Latest requirement</span><span>{ago(ask.createdAt)}</span></span>
              <span className="mt-1 line-clamp-2 font-semibold leading-[22px]">{ask.title}</span>
              <span className="truncate text-[14px] text-[#4A5568]">{[asker?.business || asker?.name, ask.location].filter(Boolean).join(" · ")}</span>
            </Link>
          )}
        </div>
      </section>

      {events.length > 0 && (
        <section className="gutter mt-8" aria-labelledby="up">
          <div className="sec-h"><h2 id="up">Coming up</h2><Link href="/meetings?tab=calendar" className="sec-link">Calendar<ChevronRight size={18} aria-hidden /></Link></div>
          <ul className="mx-card mt-2 divide-y divide-[#E6ECF2]">
            {events.map((e) => (
              <li key={e.id}>
                <Link href="/meetings?tab=calendar" className="press flex items-center gap-4 px-4 py-3">
                  <span className="flex w-14 shrink-0 flex-col items-center rounded-[14px] bg-[var(--mx-page)] py-1.5">
                    <span className="text-[12px] font-semibold uppercase text-[#A23B2A]">{fmtDay(e.date, { month: "short" })}</span>
                    <span className="serif num text-[24px] leading-7">{fmtDay(e.date, { day: "numeric" })}</span>
                  </span>
                  <span className="flex min-w-0 flex-col"><span className="truncate font-semibold">{e.title}</span><span className="truncate text-[14px] text-[#4A5568]">{[fmtDay(e.date, { weekday: "short" }), e.location].filter(Boolean).join(" · ")}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </>
  );
}
