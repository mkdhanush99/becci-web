import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { KINDS } from "@/lib/market";
import { SECTORS } from "@/lib/org";
import { closeListing, createListing } from "./actions";

export default async function Marketplace({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; posted?: string; err?: string }> }) {
  const m = await requireMember();
  if (!can(m, "marketplace")) notFound();
  const { kind = "", q = "", posted, err } = await searchParams;
  const [all, mine] = await Promise.all([
    db.listing.findMany({ where: { status: "approved", ...(kind in KINDS ? { kind } : {}) }, orderBy: { createdAt: "desc" }, take: 200, include: { _count: { select: { replies: true } } } }),
    db.listing.findMany({ where: { memberId: m.id, status: { not: "closed" } }, orderBy: { createdAt: "desc" } }),
  ]);
  const ql = q.toLowerCase();
  const list = all.filter((l) => !ql || [l.title, l.description, l.category, l.location].join(" ").toLowerCase().includes(ql));
  const who = await people(list.map((l) => l.memberId));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl">B2B Marketplace</h1>
      {posted && <p className="rounded-md bg-teal/10 p-3 text-sm text-teal">Submitted. Your listing goes live after a quick moderation check.</p>}
      {err && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">You’ve reached today’s posting limit, or posted the same title this week.</p>}
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="What are you looking for? e.g. cotton yarn, packaging, CA services" className="field flex-1" />
        <select name="kind" defaultValue={kind} className="field max-w-52"><option value="">All types</option>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((l) => (
          <Link key={l.id} href={`/app/marketplace/${l.id}`} className="card block hover:border-horizon">
            <div className="flex flex-wrap gap-2"><span className="pill">{KINDS[l.kind]}</span><span className="pill bg-teal/10 text-teal">{l.category}</span></div>
            <h2 className="mt-2 text-lg">{l.title}</h2>
            <p className="line-clamp-2 text-sm text-slate">{l.description}</p>
            <p className="mt-2 text-xs text-stone">{who[l.memberId]?.business || who[l.memberId]?.name} · {l.location || "—"} · {l._count.replies} enquiries</p>
          </Link>))}
        {!list.length && <p className="text-slate">No listings match. Post your requirement below.</p>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={createListing} className="card grid gap-3">
          <h2 className="text-lg">Post a listing</h2>
          <select name="kind" className="field" aria-label="Type">{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input name="title" required maxLength={150} placeholder="Title" className="field" />
          <textarea name="description" required rows={4} placeholder="Specification, terms, timeline" className="field" />
          <select name="category" className="field" aria-label="Sector">{SECTORS.map((s) => <option key={s}>{s}</option>)}</select>
          <div className="grid grid-cols-3 gap-2"><input name="location" placeholder="Location" className="field" /><input name="quantity" placeholder="Quantity" className="field" /><input name="budget" placeholder="Budget" className="field" /></div>
          <button className="btn">Submit for review</button>
          <p className="text-xs text-slate">Internal buying/selling between members. Outside-customer introductions belong in Business Referrals.</p>
        </form>
        <section className="card">
          <h2 className="text-lg">My listings</h2>
          <ul className="mt-3 divide-y divide-mist">{mine.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <Link href={`/app/marketplace/${l.id}`} className="hover:text-bluetext">{l.title} <span className="pill ml-1">{l.status}</span>{l.status === "rejected" && l.modNote && <span className="block text-xs text-red-800">{l.modNote}</span>}</Link>
              <form action={closeListing.bind(null, l.id)}><button className="text-slate">Close</button></form>
            </li>))}
            {!mine.length && <li className="py-4 text-slate">None yet.</li>}</ul>
        </section>
      </div>
      <p className="text-xs text-slate">BECCI verification confirms membership only. It is not a guarantee of product quality or commercial performance.</p>
    </div>
  );
}
