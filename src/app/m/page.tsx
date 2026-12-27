// Mobile Home: the morning brief (MOBILE-DESIGN.md §12). Real data only; every query degrades on its own.
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, FilePlus2, Flag, Search, UsersRound } from "lucide-react";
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
import { avatarUrl } from "@/lib/avatar";
import { istDate } from "@/lib/growth-policy";
import { TopBar, Face } from "@/mobile/TopBar";
import { Pass } from "@/mobile/Pass";
import { Ticket, type TicketData, daysTo } from "@/mobile/Ticket";
import { inrPaise, passFor, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };

const OPEN = { hidden: false, status: { notIn: ["closed", "expired", "cancelled"] } };

export default async function MobileHome() {
  const m = await requireMember();
  const now = new Date();
  const today = istDate();
  const in7 = istDate(new Date(now.getTime() + 7 * 864e5));
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile home", e instanceof Error ? e.message : e); return fb; });
  const invoicing = canInvoice(m);

  const [sh, pass, home, curated, fresh, regional7, membership, given, received, unpaid, quotes, biz, events] = await Promise.all([
    shell(m), passFor(m), loadHomeState(m),
    safe(curatedFor(m.id).then((c) => c.items), []),
    safe(dataFreshness(), { lastSync: null as Date | null }),
    safe(db.engineRecord.count({ where: { ...OPEN, kind: "tender", deadline: { gte: today, lte: in7 }, OR: [{ state: { contains: "Telangana" } }, { state: { contains: "Andhra Pradesh" } }] } }), 0),
    safe(db.chapterMember.findMany({ where: { memberId: m.id, status: "active" }, orderBy: { home: "desc" }, take: 1, include: { chapter: true } }), []),
    safe(db.referral.count({ where: { fromId: m.id } }), 0),
    safe(db.referral.count({ where: { toId: m.id } }), 0),
    invoicing ? safe(db.invoice.aggregate({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null }, _sum: { total: true }, _count: true }), null) : null,
    invoicing ? safe(db.invoice.count({ where: { memberId: m.id, kind: "quote", status: "issued", quoteStatus: "", cancelledAt: null } }), 0) : 0,
    safe(primaryBusiness(m.id), null),
    safe(db.event.findMany({ where: { date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, take: 3, select: { id: true, title: true, date: true, location: true, chapterId: true } }), []),
  ]);

  // Opportunities: matched by the curation engine first; otherwise the open tenders closing soonest.
  const open = curated.filter((c) => !c.row.deadline || c.row.deadline >= today);
  const fallback = open.length ? [] : await safe(db.engineRecord.findMany({ where: { ...OPEN, deadline: { gte: today } }, orderBy: { deadline: "asc" }, take: 6, select: { id: true, kind: true, title: true, department: true, authority: true, state: true, deadline: true, source: true } }), []);
  const tickets: TicketData[] = (open.length ? open.slice(0, 6).map((c) => ({ ...c.row, why: c.reasons[0] })) : fallback).map((r) => ({
    id: r.id, kind: r.kind, title: displayTitle(r.title, r.department, r.authority), buyer: r.authority || r.department, state: r.state, deadline: r.deadline, source: r.source, why: "why" in r ? (r.why as string | undefined) : undefined,
  }));
  const matchedSoon = open.filter((c) => c.row.deadline && daysTo(c.row.deadline, today) <= 7).length;
  const brief = matchedSoon
    ? <>{matchedSoon} {matchedSoon === 1 ? "opportunity" : "opportunities"} matched to your business {matchedSoon === 1 ? "closes" : "close"} <em className="not-italic text-[#7A5C22]">this week</em>.</>
    : regional7
      ? <>{regional7} {regional7 === 1 ? "tender" : "tenders"} in Telangana and Andhra Pradesh {regional7 === 1 ? "closes" : "close"} <em className="not-italic text-[#7A5C22]">this week</em>.</>
      : <>No tenders close this week. Here is what opens next.</>;

  // Chapter: the member's home chapter, with real member count and faces.
  const ch = membership[0]?.chapter ?? null;
  const [chCount, chFaces, chEvent] = ch ? await Promise.all([
    safe(db.chapterMember.count({ where: { chapterId: ch.id, status: "active" } }), 0),
    safe(db.chapterMember.findMany({ where: { chapterId: ch.id, status: "active", memberId: { not: m.id } }, take: 5, orderBy: { joinedAt: "asc" }, select: { memberId: true } })
      .then((rows) => db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true, data: true } })), []),
    safe(db.event.findFirst({ where: { chapterId: ch.id, date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" }, select: { title: true, date: true } }), null),
  ]) : [0, [], null];

  const bizPct = biz ? bizCompletion(biz.name, biz.d).pct : null;
  const synced = fresh.lastSync ? new Date(fresh.lastSync).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null;
  const dateLine = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  const actions = [
    { href: "/m/discover", label: "Tenders", Icon: Flag, gold: true },
    { href: "/m/network", label: "Biz Connect", Icon: UsersRound },
    { href: invoicing ? "/m/business/invoice/new" : "/m/business", label: "New invoice", Icon: FilePlus2 },
    { href: "/m/network#people", label: "Find members", Icon: Search },
  ];

  return (
    <>
      <TopBar title="Home" {...sh} />

      <section className="gutter pt-2" aria-labelledby="hello">
        <p className="text-[14px] text-[#5E6878]">{dateLine}</p>
        <h1 id="hello" className="serif mt-1 text-[30px] leading-[36px]" data-home-greeting>{greeting()}, {firstName(m.name)}</h1>
      </section>

      <div className="gutter mt-5">
        {home.key === "G_active" || home.key === "G_renew" ? <Pass d={pass} /> : (
          <div className="stage rise rounded-[24px] p-6" data-home-state={home.key}>
            <p className="over text-[#C6A15B]">{home.status}</p>
            <p className="serif mt-2 text-[24px] leading-[30px]">{home.title}</p>
            <p className="mt-2 text-[15px] leading-[22px] text-[#AAB8C8]">{home.body}</p>
            {home.cta && <Link href={home.cta.href} className="mx-btn mx-btn-gold press mt-5 w-full">{home.cta.label}</Link>}
          </div>
        )}
      </div>

      {/* Four primary actions: one control, not four cards. */}
      <nav aria-label="Quick actions" className="gutter mt-5" data-quick-actions>
        <ul className="group grid grid-cols-4" style={{ borderTop: 0 }}>
          {actions.map(({ href, label, Icon, gold }, i) => (
            <li key={label} className={i ? "border-l border-[#E6ECF2]" : ""} style={{ borderTop: 0 }}>
              <Link href={href} className="press flex h-[88px] flex-col items-center justify-center gap-2 px-1 text-center text-[13px] font-semibold leading-4">
                <Icon size={24} strokeWidth={1.75} className={gold ? "text-[#A9874C]" : "text-[#0A2352]"} aria-hidden />{label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Today's brief: one sentence from real data, then the opportunity rail. */}
      <section className="mt-10" aria-labelledby="brief" data-home-brief>
        <div className="gutter">
          <p className="over text-[#7A5C22]">Today&apos;s brief</p>
          <h2 id="brief" className="serif mt-2 text-[24px] leading-[30px]">{brief}</h2>
          {synced && <p className="mt-2 text-[14px] text-[#5E6878]">From official sources, updated {synced}. Confirm details on the source before you apply.</p>}
        </div>
        {tickets.length ? (
          <ul className="rail mt-4" aria-label="Opportunities">
            {tickets.map((t, i) => <li key={t.id} style={{ width: 280 }}><Ticket t={t} today={today} i={i} /></li>)}
          </ul>
        ) : (
          <p className="gutter mt-4 text-[15px] text-[#4A5568]">Nothing open right now. New tenders arrive with each sync.</p>
        )}
        <div className="gutter mt-3"><Link href="/m/discover" className="press inline-flex h-12 items-center gap-1 font-semibold text-[#174A78]">All tenders and schemes<ChevronRight size={18} aria-hidden /></Link></div>
      </section>

      {/* Biz Connect: the chapter as a place, on the navy stage. */}
      <section className="mt-8 px-3" aria-labelledby="chapter" data-home-bizconnect>
        <div className="stage rounded-[28px] px-6 pb-6 pt-7">
          <p className="over text-[#C6A15B]">{ch ? "Your chapter" : "Biz Connect"}</p>
          <h2 id="chapter" className="serif mt-2 text-[26px] leading-[32px]">{ch ? ch.name : "Meet members who do business together"}</h2>
          {ch ? (
            <>
              <p className="mt-2 text-[15px] leading-[22px] text-[#AAB8C8]">{chEvent ? `Next: ${chEvent.title}, ${chEvent.date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : ch.rhythm ? `Meets ${ch.rhythm}` : "Meeting dates are shared by your chapter."}</p>
              <div className="mt-5 flex items-center gap-3">
                <span className="flex -space-x-1.5">{chFaces.map((f) => <span key={f.id} className="rounded-full ring-2 ring-[#0A2352]"><Face name={f.name} src={avatarUrl(f.id, f.data)} size={36} /></span>)}</span>
                <span className="text-[14px] text-[#AAB8C8]"><span className="num font-semibold text-white">{chCount}</span> {chCount === 1 ? "member" : "members"}</span>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[16px] bg-white/10">
                {[["Referrals given", given], ["Referrals received", received]].map(([k, v]) => (
                  <div key={k as string} className="bg-[#0C2148] px-4 py-3"><dt className="text-[13px] text-[#AAB8C8]">{k}</dt><dd className="serif num mt-0.5 text-[28px] leading-8">{v}</dd></div>
                ))}
              </dl>
            </>
          ) : (
            <p className="mt-2 text-[15px] leading-[22px] text-[#AAB8C8]">Chapters meet every month to pass referrals, share requirements and meet one to one.</p>
          )}
          <Link href="/m/network" className="mx-btn mx-btn-gold press mt-6 w-full">{ch ? "Enter Biz Connect" : "Find a chapter"}<ArrowUpRight size={18} aria-hidden /></Link>
        </div>
      </section>

      {/* Workspace: money first, then the tools. */}
      <section className="gutter mt-10" aria-labelledby="ws" data-home-workspace>
        <h2 id="ws" className="text-[22px] font-semibold leading-7">Your business</h2>
        {invoicing ? (
          <div className="mt-4 rounded-[20px] bg-[#EFEBE1] px-5 py-5">
            <p className="text-[14px] text-[#4A5568]">Waiting to be paid</p>
            <p className="serif num mt-1 text-[36px] leading-[42px]" data-unpaid>{inrPaise(unpaid?._sum.total ?? 0)}</p>
            <p className="mt-1 text-[14px] text-[#4A5568]">{unpaid?._count ? `${unpaid._count} unpaid ${unpaid._count === 1 ? "invoice" : "invoices"}` : "No unpaid invoices"}</p>
            <Link href="/m/business/invoice/new" className="mx-btn mx-btn-primary press mt-4 w-full"><FilePlus2 size={20} aria-hidden />Create invoice</Link>
          </div>
        ) : null}
        <div className="group mt-4">
          {invoicing && <Link href="/invoices" className="row press"><span className="flex-1 font-medium">Invoices</span><span className="text-[14px] text-[#4A5568]">All</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>}
          {invoicing && <Link href="/quotes" className="row press"><span className="flex-1 font-medium">Quotations</span><span className="num text-[14px] text-[#4A5568]">{quotes ? `${quotes} awaiting reply` : "None open"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>}
          <Link href={biz ? `/businesses/${biz.id}/identity` : "/businesses/new"} className="row press"><span className="min-w-0 flex-1 truncate font-medium">{biz ? biz.name : "Add your business"}</span><span className="num text-[14px] text-[#4A5568]">{bizPct !== null ? `${bizPct}% complete` : "5 min"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>
        </div>
      </section>

      {events.length > 0 && (
        <section className="gutter mt-10" aria-labelledby="up">
          <h2 id="up" className="text-[22px] font-semibold leading-7">Coming up</h2>
          <ul className="mt-4 flex flex-col gap-4">
            {events.map((e) => (
              <li key={e.id}>
                <Link href="/meetings?tab=calendar" className="press flex items-center gap-4">
                  <span className="flex w-14 shrink-0 flex-col items-center rounded-[14px] bg-white py-2 shadow-[0_1px_2px_rgba(8,26,48,.06),0_8px_24px_rgba(8,26,48,.06)]">
                    <span className="over text-[#A23B2A]">{e.date.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                    <span className="serif num text-[24px] leading-7">{e.date.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                  </span>
                  <span className="flex min-w-0 flex-col"><span className="truncate font-semibold">{e.title}</span><span className="truncate text-[14px] text-[#4A5568]">{e.location}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
