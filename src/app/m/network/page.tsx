// Mobile Network: Biz Connect as "the room" (MOBILE-DESIGN.md §12). Real chapters, members, referrals and asks.
// Member cards use the website's directory projection, so nothing private is shown.
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ChevronRight, MapPin, MessageSquareText } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { avatarUrl } from "@/lib/avatar";
import { people } from "@/lib/people";
import { projectDirectoryMember } from "@/lib/networking";
import { BIZ_STATUS, bizFor } from "@/lib/bizconnect";
import { TopBar, Face } from "@/mobile/TopBar";
import { shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect" };

const LIVE = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
const ago = (d: Date) => { const h = Math.round((Date.now() - d.getTime()) / 36e5); return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`; };

export default async function MobileNetwork() {
  const m = await requireMember();
  const now = new Date();
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile network", e instanceof Error ? e.message : e); return fb; });

  const [sh, mine, biz, given, received, won, asks, chapters] = await Promise.all([
    shell(m),
    safe(db.chapterMember.findFirst({ where: { memberId: m.id, status: "active" }, orderBy: { home: "desc" }, include: { chapter: true } }), null),
    safe(bizFor(m.id), null),
    safe(db.referral.count({ where: { fromId: m.id } }), 0),
    safe(db.referral.count({ where: { toId: m.id } }), 0),
    safe(db.referral.count({ where: { OR: [{ fromId: m.id }, { toId: m.id }], status: "WON" } }), 0),
    safe(db.listing.findMany({ where: { status: "approved", kind: { in: ["BUY", "RFQ"] }, memberId: { not: m.id } }, orderBy: { createdAt: "desc" }, take: 4 }), []),
    safe(db.chapter.findMany({ where: { status: { in: ["active", "forming"] } }, orderBy: { name: "asc" }, take: 6, include: { _count: { select: { members: { where: { status: "active" } } } } } }), []),
  ]);
  const ch = mine?.chapter ?? null;

  // People: the member's chapter first, else recent members; projected through the directory rules.
  const peerIds = ch ? (await safe(db.chapterMember.findMany({ where: { chapterId: ch.id, status: "active", memberId: { not: m.id } }, take: 12, select: { memberId: true } }), [])).map((r) => r.memberId) : null;
  const raw = await safe(db.member.findMany({ where: { role: "member", status: { in: LIVE }, id: peerIds ? { in: peerIds } : { not: m.id } }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, name: true, status: true, mobile: true, email: true, mobileVis: true, emailVis: true, data: true } }), []);
  const [bizRows, slugs, askers, nextEvent, chCount] = await Promise.all([
    safe(db.business.findMany({ where: { memberId: { in: raw.map((r) => r.id) }, archivedAt: null, primary: true }, select: { memberId: true, name: true, visibility: true, data: true } }), []),
    safe(db.passport.findMany({ where: { memberId: { in: raw.map((r) => r.id) }, status: "live" }, select: { memberId: true, slug: true } }), []),
    safe(people(asks.map((a) => a.memberId)), {} as Awaited<ReturnType<typeof people>>),
    ch ? safe(db.event.findFirst({ where: { chapterId: ch.id, date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" } }), null) : null,
    ch ? safe(db.chapterMember.count({ where: { chapterId: ch.id, status: "active" } }), 0) : 0,
  ]);
  const bizBy = new Map(bizRows.map((b) => [b.memberId, b]));
  const slugBy = new Map(slugs.map((s) => [s.memberId, s.slug]));
  const peers = raw.map((r) => ({ ...projectDirectoryMember(r, bizBy.get(r.id), slugBy.get(r.id) ?? null, { state: "none" }), avatar: avatarUrl(r.id, r.data) }));
  const total = given + received;

  return (
    <>
      <TopBar title="Biz Connect" {...sh} />

      {/* The stage: chapter identity and the people in the room. */}
      <section className="stage mx-3 mt-1 rounded-[28px] px-5 pb-7 pt-7" aria-labelledby="room" data-network-stage>
        <p className="over text-[#C6A15B]">Biz Connect{biz ? ` · ${BIZ_STATUS[biz.status] ?? biz.status}` : ""}</p>
        <h1 id="room" className="serif mt-2 text-[34px] leading-[40px]">{ch ? ch.name : "The room where members do business"}</h1>
        {ch ? (
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-[#AAB8C8]">
            {(ch.city || ch.district || ch.state) && <span className="inline-flex items-center gap-1.5"><MapPin size={16} aria-hidden />{[ch.city || ch.district, ch.state].filter(Boolean).join(", ")}</span>}
            {ch.rhythm && <span className="inline-flex items-center gap-1.5"><CalendarDays size={16} aria-hidden />{ch.rhythm}</span>}
          </p>
        ) : (
          <p className="mt-3 text-[16px] leading-6 text-[#AAB8C8]">Join a chapter near you. Members meet every month, pass referrals, answer each other&apos;s requirements and meet one to one.</p>
        )}
        {peers.length > 0 && (
          <div className="mt-6 flex items-center gap-3">
            <span className="flex -space-x-1.5">{peers.slice(0, 5).map((p) => <span key={p.id} className="rounded-full ring-2 ring-[#0A2352]"><Face name={p.name} src={p.avatar} size={44} /></span>)}</span>
            <span className="text-[14px] leading-5 text-[#AAB8C8]">{ch ? <><span className="num font-semibold text-white">{chCount}</span> {chCount === 1 ? "member" : "members"} in this chapter</> : "Members already on BECCI"}</span>
          </div>
        )}
        {ch && nextEvent ? (
          <Link href="/meetings?tab=calendar" className="press mt-7 flex items-center gap-4 rounded-[20px] bg-white/[.07] p-4 ring-1 ring-inset ring-[#C6A15B]/30" data-next-meeting>
            <span className="flex w-14 shrink-0 flex-col items-center rounded-[12px] bg-[#C6A15B] py-1.5 text-[#081A30]">
              <span className="over">{nextEvent.date.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
              <span className="serif num text-[24px] leading-7">{nextEvent.date.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
            </span>
            <span className="min-w-0 flex-1"><span className="block text-[13px] text-[#AAB8C8]">Next meeting</span><span className="line-clamp-2 font-semibold">{nextEvent.title}</span></span>
            <ChevronRight size={20} className="text-[#AAB8C8]" aria-hidden />
          </Link>
        ) : !ch ? (
          <Link href="/biz-connect/apply" className="mx-btn mx-btn-gold press mt-7 w-full">{biz ? "See my application" : "Apply for Biz Connect"}<ArrowUpRight size={18} aria-hidden /></Link>
        ) : null}
      </section>

      {/* Referral balance: give and receive, as two honest numbers. */}
      <section className="gutter mt-8" aria-labelledby="ref" data-network-referrals>
        <div className="flex items-baseline justify-between"><h2 id="ref" className="text-[22px] font-semibold leading-7">Referrals</h2><Link href="/referrals" className="press inline-flex h-12 items-center gap-1 font-semibold text-[#174A78]">Open<ChevronRight size={18} aria-hidden /></Link></div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[["Given", given], ["Received", received], ["Won", won]].map(([k, v]) => (
            <div key={k as string} className="rounded-[16px] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(8,26,48,.06),0_8px_24px_rgba(8,26,48,.06)]"><p className="text-[13px] text-[#4A5568]">{k}</p><p className="serif num text-[30px] leading-9">{v}</p></div>
          ))}
        </div>
        {total > 0 && (
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-[#EFEBE1]" role="img" aria-label={`${given} given and ${received} received`}>
            <span className="bg-[#0A2352]" style={{ width: `${(given / total) * 100}%` }} /><span className="bg-[#C6A15B]" style={{ width: `${(received / total) * 100}%` }} />
          </div>
        )}
        <Link href="/referrals" className="mx-btn mx-btn-primary press mt-4 w-full">Pass a referral</Link>
      </section>

      {/* Asks in the room: members' open requirements, written like messages. */}
      <section className="gutter mt-10" aria-labelledby="asks" data-network-asks>
        <h2 id="asks" className="text-[22px] font-semibold leading-7">Asks from members</h2>
        <p className="mt-1 text-[14px] text-[#5E6878]">Requirements members have posted. Answer the ones you can supply.</p>
        {asks.length ? (
          <ul className="mt-4 flex flex-col gap-3">
            {asks.map((a) => (
              <li key={a.id} className="flex gap-3">
                <Face name={askers[a.memberId]?.name ?? "Member"} src={null} size={40} />
                <Link href="/requirements" className="press min-w-0 flex-1 rounded-[4px_20px_20px_20px] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(8,26,48,.06),0_8px_24px_rgba(8,26,48,.06)]">
                  <span className="flex items-baseline justify-between gap-2 text-[13px] text-[#5E6878]"><span className="truncate font-semibold text-[#121826]">{askers[a.memberId]?.business || askers[a.memberId]?.name || "A member"}</span><span className="shrink-0">{ago(a.createdAt)}</span></span>
                  <span className="mt-1 block font-semibold leading-[22px]">{a.title}</span>
                  {(a.quantity || a.location) && <span className="mt-0.5 block text-[14px] text-[#4A5568]">{[a.quantity, a.location].filter(Boolean).join(" · ")}</span>}
                  <span className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#174A78]"><MessageSquareText size={16} aria-hidden />I can help</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 rounded-[16px] bg-[#EFEBE1] px-4 py-4 text-[15px] text-[#4A5568]">No open asks right now. <Link href="/requirements" className="font-semibold text-[#174A78]">Post what you need</Link></p>}
      </section>

      {/* People: business profile cards. */}
      <section className="mt-10" aria-labelledby="people-h" id="people" data-network-people>
        <div className="gutter flex items-baseline justify-between"><h2 id="people-h" className="text-[22px] font-semibold leading-7">{ch ? "People in your chapter" : "Members to meet"}</h2><Link href="/community" className="press inline-flex h-12 items-center gap-1 font-semibold text-[#174A78]">Directory<ChevronRight size={18} aria-hidden /></Link></div>
        {peers.length ? (
          <ul className="rail mt-3" aria-label="Members">
            {peers.map((p) => (
              <li key={p.id} style={{ width: 196 }}>
                <Link href={p.passportSlug ? `/p/${p.passportSlug}` : "/community"} className="press flex h-full flex-col rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(8,26,48,.06),0_8px_24px_rgba(8,26,48,.06)]">
                  <Face name={p.name} src={p.avatar} size={56} />
                  <span className="mt-3 line-clamp-1 font-semibold">{p.name}</span>
                  <span className="line-clamp-2 text-[14px] leading-5 text-[#4A5568]">{p.businessName || p.headline || "BECCI member"}</span>
                  {p.place && <span className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] text-[#5E6878]"><MapPin size={14} aria-hidden /><span className="truncate">{p.place}</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="gutter mt-3 text-[15px] text-[#4A5568]">Members appear here as they join.</p>}
      </section>

      {/* Chapters to join, for members not in one yet. */}
      {!ch && chapters.length > 0 && (
        <section className="gutter mt-10" aria-labelledby="chs" data-network-chapters>
          <h2 id="chs" className="text-[22px] font-semibold leading-7">Chapters</h2>
          <ul className="group mt-3">
            {chapters.map((c) => (
              <li key={c.id}><Link href={`/chapters/${c.slug}`} className="row press">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block truncate text-[14px] text-[#4A5568]">{[c.city || c.district || c.state, c.rhythm].filter(Boolean).join(" · ") || "Meeting rhythm to be announced"}</span></span>
                <span className="num text-[14px] text-[#4A5568]">{c._count.members}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
              </Link></li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] text-[#5E6878]">Chapter seat limits: Pending.</p>
        </section>
      )}
    </>
  );
}
