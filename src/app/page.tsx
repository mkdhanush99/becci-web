import Link from "next/link";
import { db } from "@/lib/db";
import { achievements } from "@/lib/achievements";

export const dynamic = "force-dynamic";

const PHILOSOPHY = [
  ["B", "Beginning of a Journey"], ["E", "Enterprise & Entrepreneurship"], ["C", "Community Building"], ["C", "Commerce & Collaboration"], ["I", "Impact Created"],
];
const WHAT = ["Chamber of Commerce Functions", "Entrepreneurship & Enterprise Development", "MSME & Startup Ecosystem", "Skill & Livelihood Development", "Financial Inclusion", "Market Access & Global Facilitation", "Government Schemes & CSR Facilitation", "Innovation, Research & SPVs"];

export default async function Home() {
  const [ach, events, news] = await Promise.all([
    achievements(),
    db.event.findMany({ where: { date: { gte: new Date() } }, orderBy: { date: "asc" }, take: 3 }),
    db.post.findMany({ where: { kind: "NEWS" }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  return (
    <>
      <section className="relative overflow-hidden bg-navy text-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo: a vector file, nothing for the image optimiser to resize */}
        <img src="/logo-symbol.svg" alt="" aria-hidden className="pointer-events-none absolute -right-24 -top-10 w-[34rem] opacity-[0.07] invert" />
        <div className="wrap relative py-20 sm:py-28">
          <span className="pill bg-white/10 text-lift">Exclusively for OBC/BC Communities</span>
          <h1 className="mt-5 max-w-3xl text-4xl leading-tight text-white sm:text-5xl">Where Enterprise Meets Opportunity, and Opportunity Creates Impact.</h1>
          <p className="mt-5 max-w-2xl text-lg text-white/80">A non-political, non-profit chamber advancing entrepreneurship, enterprise development and economic empowerment among OBC communities.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/join" className="btn bg-white text-navy hover:bg-tint">Join the BECCI Movement</Link>
            <Link href="/about" className="inline-flex min-h-11 items-center rounded-md border border-white/40 px-5 font-semibold hover:bg-white/10">Know More About Us</Link>
          </div>
        </div>
      </section>

      <section className="wrap py-16">
        <h2 className="h-section">A New Beginning. A Shared Vision. A Greater Impact.</h2>
        <p className="mt-4 max-w-3xl text-slate">BECCI builds an entrepreneurial ecosystem that gives aspiring and existing entrepreneurs access to knowledge, mentorship, technology, finance, markets, professional networks and institutional support — helping transform inherited skills into modern entrepreneurship.</p>
        <p className="mt-8 font-quote text-2xl text-navy">“Bahujana Hitāya, Bahujana Sukhāya”</p>
        <p className="text-sm text-slate">For the welfare of the many, for the happiness of the many.</p>
      </section>

      <section className="bg-navy/[0.04] py-16">
        <div className="wrap">
          <h2 className="h-section">The BECCI Philosophy</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-5">
            {PHILOSOPHY.map(([l, t], i) => (
              <div key={i} className="card"><div className="font-display text-4xl font-extrabold text-navy">{l}</div><p className="mt-2 text-sm font-semibold text-slate">{t}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-16">
        <h2 className="h-section">What We Do</h2>
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          {WHAT.map((w) => <div key={w} className="card text-sm font-semibold text-navy">{w}</div>)}
        </div>
      </section>

      <section className="wrap">
        <div className="grid items-center gap-6 rounded-2xl bg-midnight p-8 text-white sm:grid-cols-[1fr_auto] sm:p-12">
          <div>
            <h2 className="h-section text-white">Become a Member</h2>
            <p className="mt-2 text-white/80">Individuals and businesses from communities in the Central OBC list or the State BC/OBC list of Telangana or Andhra Pradesh can apply.</p>
          </div>
          <Link href="/join" className="btn bg-white text-navy hover:bg-tint">Apply now</Link>
        </div>
      </section>

      <section className="wrap py-16">
        <div className="flex items-end justify-between gap-4">
          <h2 className="h-section">Government Schemes & Business Support</h2>
          <Link href="/schemes" className="text-sm font-semibold text-bluetext">All schemes →</Link>
        </div>
        <form action="/schemes" className="mt-6 flex max-w-xl gap-2">
          <input name="q" className="field" placeholder="Search scheme name, ministry or loan type (e.g. Mudra, CGTMSE)" />
          <button className="btn">Search</button>
        </form>
      </section>

      <section className="wrap grid gap-10 pb-16 md:grid-cols-2">
        <div>
          <div className="flex justify-between"><h2 className="text-xl">Upcoming Events</h2><Link href="/events" className="text-sm font-semibold text-bluetext">Calendar →</Link></div>
          <div className="mt-4 space-y-3">
            {events.length ? events.map((e) => (
              <div key={e.id} className="card"><p className="text-sm text-teal">{e.date.toLocaleDateString("en-IN", { dateStyle: "medium" })} · {e.location}</p><p className="font-semibold">{e.title}</p></div>
            )) : <p className="text-slate">Events will be announced soon.</p>}
          </div>
        </div>
        <div>
          <div className="flex justify-between"><h2 className="text-xl">Latest News</h2><Link href="/news" className="text-sm font-semibold text-bluetext">News Desk →</Link></div>
          <div className="mt-4 space-y-3">
            {news.length ? news.map((n) => <div key={n.id} className="card"><p className="font-semibold">{n.title}</p><p className="mt-1 line-clamp-2 text-sm text-slate">{n.body}</p></div>)
              : <p className="text-slate">Announcements will appear here.</p>}
          </div>
        </div>
      </section>

      <section className="bg-navy/[0.04] py-16">
        <div className="wrap grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="h-section">Wings & Chapters</h2>
            <p className="mt-3 text-slate">Women&apos;s Wing, Youth Wing and sector councils, organised National → State → District → City. Launching in Telangana and Andhra Pradesh.</p>
            <Link href="/wings" className="btn-ghost mt-5">Explore</Link>
          </div>
          <div className="card">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate">Performance & achievements · to date</p>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div><dt className="text-xs text-slate">Active members</dt><dd className="font-display text-3xl font-extrabold text-navy">{ach.members.toLocaleString("en-IN")}</dd></div>
              <div><dt className="text-xs text-slate">Verified business via referrals</dt><dd className="font-display text-3xl font-extrabold text-navy">₹{ach.verifiedValue.toLocaleString("en-IN")}</dd></div>
              <div><dt className="text-xs text-slate">Top Networking Performer</dt><dd className="font-semibold text-navy">{ach.topNetworker ?? "To be announced"}</dd></div>
              <div><dt className="text-xs text-slate">Top Membership Inviter</dt><dd className="font-semibold text-navy">{ach.topInviter ?? "To be announced"}</dd></div>
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
