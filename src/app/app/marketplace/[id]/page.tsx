import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { KINDS } from "@/lib/market";
import { replyListing, reportListing } from "../actions";
import { formatMemberNo } from "@/lib/member-no";

export default async function ListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reported?: string }> }) {
  const m = await requireMember();
  if (!can(m, "marketplace")) notFound();
  const id = Number((await params).id);
  const { reported } = await searchParams;
  const l = await db.listing.findUnique({ where: { id }, include: { replies: { orderBy: { createdAt: "asc" } } } });
  const owner = l?.memberId === m.id;
  if (!l || (l.status !== "approved" && !owner)) notFound();
  // Owner sees every enquiry; others see only their own thread. No phone numbers are exchanged here.
  const replies = owner ? l.replies : l.replies.filter((r) => r.fromId === m.id);
  const who = await people([l.memberId, ...replies.map((r) => r.fromId)]);
  return (
    <div className="space-y-4">
      <Link href="/app/marketplace" className="text-sm text-bluetext">← Marketplace</Link>
      <article className="card">
        <div className="flex flex-wrap gap-2"><span className="pill">{KINDS[l.kind]}</span><span className="pill bg-teal/10 text-teal">{l.category}</span>{owner && <span className="pill">{l.status}</span>}</div>
        <h1 className="mt-2 text-2xl">{l.title}</h1>
        <p className="text-sm text-slate">By {who[l.memberId]?.name} ({formatMemberNo(who[l.memberId]?.memberNo)}) {who[l.memberId]?.business && `· ${who[l.memberId]?.business}`} · ✓ Verified member</p>
        <p className="mt-3 whitespace-pre-line">{l.description}</p>
        <dl className="mt-3 flex flex-wrap gap-x-6 text-sm"><div><dt className="inline text-slate">Location: </dt><dd className="inline">{l.location || "—"}</dd></div><div><dt className="inline text-slate">Quantity: </dt><dd className="inline">{l.quantity || "—"}</dd></div><div><dt className="inline text-slate">Budget: </dt><dd className="inline">{l.budget || "—"}</dd></div></dl>
      </article>
      <section className="space-y-3">
        <h2 className="text-lg">{owner ? `Enquiries (${replies.length})` : "Your enquiry"}</h2>
        {replies.map((r) => <div key={r.id} className="rounded-xl border border-mist bg-white p-4"><p className="text-xs text-slate"><b>{who[r.fromId]?.name}</b> · {r.createdAt.toLocaleString("en-IN")}</p><p className="mt-1 whitespace-pre-line">{r.body}</p></div>)}
        {l.status === "approved" && <form action={replyListing.bind(null, l.id)} className="card space-y-3"><textarea name="body" required rows={3} placeholder={owner ? "Post an update" : "Send an enquiry / quote — your phone number stays private"} className="field" /><button className="btn">Send</button></form>}
      </section>
      {!owner && (reported ? <p className="text-sm text-slate">Thanks — our team will review this listing.</p> : <form action={reportListing.bind(null, l.id)}><button className="text-sm text-red-800">Report this listing</button></form>)}
    </div>
  );
}
