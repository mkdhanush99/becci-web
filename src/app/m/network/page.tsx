// Mobile Network: Biz Connect as an active business network (MOBILE-DESIGN.md §12).
// Short header with the member's real status → three networking actions → requirements feed → people → referrals → chapters.
// Member cards use the website's directory projection, so nothing private is shown. No fabricated counts or activity.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ArrowRightLeft, CalendarDays, ChevronRight, MapPin, Megaphone, MessageSquareText, Search } from "lucide-react";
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
export const viewport: Viewport = { themeColor: "#0A2352" };

const LIVE = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
const ago = (d: Date) => { const h = Math.round((Date.now() - d.getTime()) / 36e5); return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`; };
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { ...o, timeZone: "Asia/Kolkata" });

export default async function MobileNetwork() {
  const m = await requireMember();
  const now = new Date();
  const safe = <T,>(p: Promise<T>, fb: T) => p.catch((e) => { console.error("mobile network", e instanceof Error ? e.message : e); return fb; });

  const [sh, mine, biz, given, received, won, asks, chapters] = await Promise.all([
    shell(m),
    safe(db.chapterMember.findFirst({ where: { memberId: m.id, status: "active" }, orderBy: { home: "desc" }, include: { chapter: true } }), null),
    safe(bizFor(m.id), null),
    safe(db.referral.count({ where: { fromId: m.id } }), null),
    safe(db.referral.count({ where: { toId: m.id } }), null),
    safe(db.referral.count({ where: { OR: [{ fromId: m.id }, { toId: m.id }], status: "WON" } }), null),
    safe(db.listing.findMany({ where: { status: "approved", kind: { in: ["BUY", "RFQ"] }, memberId: { not: m.id } }, orderBy: { createdAt: "desc" }, take: 2 }), []),
    safe(db.chapter.findMany({ where: { status: { in: ["active", "forming"] } }, orderBy: { name: "asc" }, take: 3, include: { _count: { select: { members: { where: { status: "active" } } } } } }), []),
  ]);
  const ch = mine?.chapter ?? null;

  // People: the member's chapter first, else recent members; projected through the directory privacy rules.
  const peerIds = ch ? (await safe(db.chapterMember.findMany({ where: { chapterId: ch.id, status: "active", memberId: { not: m.id } }, take: 12, select: { memberId: true } }), [])).map((r) => r.memberId) : null;
  const raw = await safe(db.member.findMany({ where: { role: "member", status: { in: LIVE }, id: peerIds ? { in: peerIds } : { not: m.id } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, name: true, status: true, mobile: true, email: true, mobileVis: true, emailVis: true, data: true } }), []);
  const [bizRows, slugs, askers, nextEvent, chCount] = await Promise.all([
    safe(db.business.findMany({ where: { memberId: { in: raw.map((r) => r.id) }, archivedAt: null, primary: true }, select: { memberId: true, name: true, visibility: true, data: true } }), []),
    safe(db.passport.findMany({ where: { memberId: { in: raw.map((r) => r.id) }, status: "live" }, select: { memberId: true, slug: true } }), []),
    safe(people(asks.map((a) => a.memberId)), {} as Awaited<ReturnType<typeof people>>),
    ch ? safe(db.event.findFirst({ where: { chapterId: ch.id, date: { gte: now }, cancelledAt: null }, orderBy: { date: "asc" } }), null) : null,
    ch ? safe(db.chapterMember.count({ where: { chapterId: ch.id, status: "active" } }), null) : null,
  ]);
  const bizBy = new Map(bizRows.map((b) => [b.memberId, b]));
  const slugBy = new Map(slugs.map((s) => [s.memberId, s.slug]));
  const peers = raw.map((r) => ({ ...projectDirectoryMember(r, bizBy.get(r.id), slugBy.get(r.id) ?? null, { state: "none" }), avatar: avatarUrl(r.id, r.data) }));
  const status = biz ? BIZ_STATUS[biz.status] ?? biz.status : ch ? "Chapter member" : "Not in a chapter yet";

  const actions = [
    { href: "/referrals", label: "Pass a referral", Icon: ArrowRightLeft, well: "well-gold" },
    { href: "/m/requirements", label: "Post a need", Icon: Megaphone, well: "well-blue" },
    { href: "/community", label: "Find members", Icon: Search, well: "well-sand" },
  ];

  return (
    <>
      <TopBar title="Biz Connect" tone="dark" {...sh} />

      {/* Brand band: the member's place in the network. */}
      <section className="band" aria-labelledby="bc-h" data-network-stage>
        <p className="over text-[#C6A15B]">Business network</p>
        <h1 id="bc-h" className="serif mt-1 text-[32px] leading-[38px]">Biz Connect</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mx-pill mx-pill-glass" data-biz-status>
            <span className={`size-2 rounded-full ${ch || biz?.status === "active" ? "bg-[#4FBF8A]" : biz ? "bg-[#C6A15B]" : "bg-[#AAB8C8]"}`} aria-hidden />{status}
          </span>
          {ch && chCount !== null && <span className="text-[15px] text-[#AAB8C8]"><span className="num font-semibold text-white">{chCount}</span> in {ch.name}</span>}
        </div>
        {ch ? (
          <Link prefetch={false} href="/meetings?tab=calendar" className="press mt-5 flex items-center gap-4 rounded-[18px] bg-white/[.07] p-4 ring-1 ring-inset ring-[#C6A15B]/35" data-next-meeting>
            {nextEvent ? (
              <span className="flex w-14 shrink-0 flex-col items-center rounded-[14px] bg-[#C6A15B] py-1.5 text-[#081A30]">
                <span className="text-[12px] font-semibold uppercase">{fmt(nextEvent.date, { month: "short" })}</span>
                <span className="serif num text-[24px] leading-7">{fmt(nextEvent.date, { day: "numeric" })}</span>
              </span>
            ) : <span className="tile-icon bg-white/10"><CalendarDays size={22} className="text-[#C6A15B]" aria-hidden /></span>}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[14px] text-[#AAB8C8]">{nextEvent ? "Next meeting" : ch.name}</span>
              <span className="line-clamp-2 font-semibold leading-[22px]">{nextEvent ? nextEvent.title : ch.rhythm ? `Meets ${ch.rhythm}` : "Meeting dates to be shared"}</span>
              {(ch.venue || ch.city) && <span className="mt-0.5 truncate text-[14px] text-[#AAB8C8]">{ch.venue || ch.city}</span>}
            </span>
            <ChevronRight size={20} className="text-[#AAB8C8]" aria-hidden />
          </Link>
        ) : (
          <>
            <p className="mt-3 max-w-[34ch] text-[16px] leading-6 text-[#C9D4E0]">{biz ? "Your application is with the BECCI team." : "Join a chapter near you. Members meet monthly, pass referrals and meet one to one."}</p>
            <Link prefetch={false} href="/biz-connect/apply" className="mx-btn mx-btn-gold press mt-5 w-full">{biz ? "View my application" : "Apply for Biz Connect"}<ChevronRight size={20} aria-hidden /></Link>
          </>
        )}
      </section>

      <div className="rise-sheet stagger">
      {/* Networking actions: verbs, one tap each. */}
      <nav aria-label="Networking actions" className="gutter">
        <ul className="grid grid-cols-3 gap-3">
          {actions.map(({ href, label, Icon, well }) => (
            <li key={label}><Link prefetch={false} href={href} className="mx-card press flex h-[96px] flex-col items-center justify-center gap-2 px-1 text-center text-[14px] font-semibold leading-5">
              <span className={`grid size-11 place-items-center rounded-[14px] ${well}`}><Icon size={22} strokeWidth={1.9} aria-hidden /></span>{label}
            </Link></li>
          ))}
        </ul>
      </nav>

      {/* Requirements feed: members' open needs, written like messages. */}
      <section className="gutter mt-8" aria-labelledby="asks" data-network-asks>
        <div className="sec-h"><h2 id="asks">Members need</h2><Link prefetch={false} href="/m/requirements" className="sec-link">All<ChevronRight size={18} aria-hidden /></Link></div>
        <p className="text-[15px] text-[#4A5568]">Answer the ones your business can supply.</p>
        {asks.length ? (
          <ul className="mt-3 flex flex-col gap-3">
            {asks.map((a) => {
              const who = askers[a.memberId];
              return (
                <li key={a.id}>
                  <Link prefetch={false} href={`/m/requirements/${a.id}`} className="mx-card press flex gap-3 p-4">
                    <Face name={who?.name ?? "Member"} src={null} size={40} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-baseline justify-between gap-2 text-[14px] text-[#5E6878]"><span className="truncate font-semibold text-[#121826]">{who?.business || who?.name || "A member"}</span><span className="shrink-0">{ago(a.createdAt)}</span></span>
                      <span className="mt-1 font-semibold leading-[22px]">{a.title}</span>
                      {(a.quantity || a.location) && <span className="mt-0.5 text-[15px] text-[#4A5568]">{[a.quantity, a.location].filter(Boolean).join(" · ")}</span>}
                      <span className="mt-2 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#174A78]"><MessageSquareText size={18} aria-hidden />Respond</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="mx-card mt-3 px-4 py-4 text-[15px] text-[#4A5568]">No open requirements right now. <Link prefetch={false} href="/m/requirements" className="font-semibold text-[#174A78]">Post what you need</Link></p>}
      </section>

      {/* People: a horizontal rail of business cards. */}
      <section className="mt-8" aria-labelledby="people-h" id="people" data-network-people>
        <div className="gutter sec-h"><h2 id="people-h">{ch ? "Your chapter" : "Members to meet"}</h2><Link prefetch={false} href="/community" className="sec-link">Directory<ChevronRight size={18} aria-hidden /></Link></div>
        {peers.length ? (
          <ul className="rail mt-2 pb-2" aria-label="Members">
            {peers.map((p) => (
              <li key={p.id} style={{ width: 188 }}>
                <Link prefetch={false} href={p.passportSlug ? `/p/${p.passportSlug}` : "/community"} className="mx-card press flex h-full flex-col p-4">
                  <Face name={p.name} src={p.avatar} size={52} />
                  <span className="mt-3 line-clamp-1 font-semibold">{p.name}</span>
                  <span className="line-clamp-2 text-[14px] leading-5 text-[#4A5568]">{p.businessName || p.headline || "BECCI member"}</span>
                  {p.place && <span className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] text-[#5E6878]"><MapPin size={14} aria-hidden /><span className="truncate">{p.place}</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="gutter mt-2 text-[15px] text-[#4A5568]">Members appear here as they join.</p>}
      </section>

      {/* Referrals: one compact row of real counts. */}
      <section className="gutter mt-6" aria-labelledby="ref" data-network-referrals>
        <div className="sec-h"><h2 id="ref">Referrals</h2><Link prefetch={false} href="/referrals" className="sec-link">Open<ChevronRight size={18} aria-hidden /></Link></div>
        {given === null || received === null ? <p className="text-[15px] text-[#4A5568]">Referral counts could not be loaded.</p> : (
          <dl className="mx-card mt-2 grid grid-cols-3 divide-x divide-[#E6ECF2] text-center">
            {[["Given", given], ["Received", received], ["Won", won ?? "—"]].map(([k, v]) => (
              <div key={k as string} className="px-2 py-3"><dt className="text-[14px] text-[#4A5568]">{k}</dt><dd className="serif num text-[28px] leading-9 text-[#0A2352]">{v}</dd></div>
            ))}
          </dl>
        )}
      </section>

      {!ch && chapters.length > 0 && (
        <section className="gutter mt-8" aria-labelledby="chs" data-network-chapters>
          <div className="sec-h"><h2 id="chs">Chapters</h2><Link prefetch={false} href="/chapters" className="sec-link">All<ChevronRight size={18} aria-hidden /></Link></div>
          <ul className="group mt-2">
            {chapters.map((c) => (
              <li key={c.id}><Link prefetch={false} href={`/chapters/${c.slug}`} className="row press">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block truncate text-[14px] text-[#4A5568]">{[c.city || c.district || c.state, c.rhythm].filter(Boolean).join(" · ") || "Meeting rhythm to be announced"}</span></span>
                <span className="num shrink-0 text-[14px] text-[#4A5568]">{c._count.members} {c._count.members === 1 ? "member" : "members"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden />
              </Link></li>
            ))}
          </ul>
          <p className="mt-2 text-[14px] text-[#5E6878]">Seat limits per chapter: Pending.</p>
        </section>
      )}
      </div>
    </>
  );
}
