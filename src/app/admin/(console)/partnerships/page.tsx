import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify, people } from "@/lib/people";
import { KINDS } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Exchange & Partnerships Moderation · Admin" };

async function moderateListing(id: number, status: "approved" | "rejected" | "closed", fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  const note = String(fd.get("note") || "").trim().slice(0, 300);
  const updated = await db.listing.update({
    where: { id },
    data: { status, modNote: status === "approved" ? "" : note },
  });
  await notify(
    updated.memberId,
    `Exchange listing ${status}: ${updated.title}`,
    note,
    updated.kind === "PARTNERSHIP" ? "/partnerships?tab=mine" : "/requirements?tab=mine",
  );
  await audit(admin.id, `exchange.moderate:${status}`, `listing ${id}: ${updated.title}`);
  revalidatePath("/admin/partnerships");
  revalidatePath("/admin/marketplace");
  revalidatePath("/requirements");
  revalidatePath("/partnerships");
}

export default async function AdminPartnershipsPage() {
  await requireAdmin();

  const [listings, totalReqs, totalPartners, totalReplies, totalPartnerReqs] = await Promise.all([
    db.listing.findMany({
      where: { kind: { in: ["BUY", "RFQ", "PARTNERSHIP"] } },
      orderBy: [{ modNote: "desc" }, { createdAt: "desc" }],
      take: 60,
    }),
    db.listing.count({ where: { kind: { in: ["BUY", "RFQ"] } } }),
    db.listing.count({ where: { kind: "PARTNERSHIP" } }),
    db.listingReply.count(),
    db.post.count({ where: { kind: "PARTNER_REQ" } }),
  ]);

  const who = await people(listings.map((l) => l.memberId));
  const flagged = listings.filter((l) => Boolean(l.modNote) || l.status === "pending");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-navy">Requirements &amp; Partnerships Moderation</h1>
        <p className="mt-1 text-sm text-slate">
          Review reported requirements, moderate collaboration listings, and track exchange activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <p className="text-xs uppercase text-slate">Requirements</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalReqs}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Collaborations</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalPartners}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Responses &amp; Discussions</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalReplies}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Partner Requests / Flagged</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalPartnerReqs} / {flagged.length}</p>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Reported &amp; Pending Review ({flagged.length})</h2>
        {flagged.length === 0 ? (
          <div className="card text-sm text-slate">No reported or pending listings.</div>
        ) : (
          <div className="space-y-3">
            {flagged.map((l) => (
              <form key={l.id} className="card space-y-2">
                <div className="flex flex-wrap gap-2">
                  <span className="pill">{KINDS[l.kind] ?? l.kind}</span>
                  <span className="pill">{l.status}</span>
                  {l.modNote && <span className="pill bg-red-50 text-red-800">{l.modNote}</span>}
                </div>
                <h3 className="text-lg font-semibold text-navy">{l.title}</h3>
                <p className="text-sm text-slate">{who[l.memberId]?.name} · {l.category} · {l.location}</p>
                <p className="text-sm">{l.description}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <input name="note" placeholder="Moderation note" className="field max-w-md" />
                  <button formAction={moderateListing.bind(null, l.id, "approved")} className="btn">Approve / Clear</button>
                  <button formAction={moderateListing.bind(null, l.id, "rejected")} className="btn-ghost">Reject</button>
                  <button formAction={moderateListing.bind(null, l.id, "closed")} className="btn-ghost">Take down</button>
                </div>
              </form>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">All Exchange Listings ({listings.length})</h2>
        <div className="space-y-3">
          {listings.map((l) => (
            <form key={l.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="pill">{KINDS[l.kind] ?? l.kind}</span>
                  <span className="pill">{l.status}</span>
                </div>
                <p className="mt-1 font-semibold text-navy">{l.title}</p>
                <p className="text-xs text-slate">{who[l.memberId]?.name} · {l.category} · {l.location}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {l.status !== "approved" && (
                  <button formAction={moderateListing.bind(null, l.id, "approved")} className="btn text-sm">Approve</button>
                )}
                {l.status === "approved" && (
                  <button formAction={moderateListing.bind(null, l.id, "closed")} className="btn-ghost text-sm">Take down</button>
                )}
              </div>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
