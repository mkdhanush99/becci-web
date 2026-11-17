import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify, people } from "@/lib/people";
import { KINDS } from "@/lib/market";

async function moderate(id: number, status: "approved" | "rejected" | "closed", fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  const note = String(fd.get("note") || "").slice(0, 300);
  const l = await db.listing.update({ where: { id }, data: { status, modNote: note } });
  await notify(l.memberId, `Listing ${status}: ${l.title}`, note, `/app/marketplace/${id}`);
  await audit(admin.id, `listing:${status}`, `${l.title} (listing ${id})`);
  revalidatePath("/admin/marketplace");
}

export default async function AdminMarket() {
  const queue = await db.listing.findMany({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] }, orderBy: { createdAt: "asc" } });
  const who = await people(queue.map((l) => l.memberId));
  return (
    <div>
      <h1 className="text-2xl">Marketplace moderation</h1>
      <p className="mt-1 text-sm text-slate">New listings and reported live listings.</p>
      <div className="mt-4 space-y-3">
        {queue.map((l) => (
          <form key={l.id} className="card">
            <div className="flex flex-wrap gap-2"><span className="pill">{KINDS[l.kind]}</span><span className="pill">{l.status}</span>{l.modNote && <span className="pill bg-red-50 text-red-800">{l.modNote}</span>}</div>
            <h2 className="mt-2 text-lg">{l.title}</h2>
            <p className="text-sm text-slate">{who[l.memberId]?.name} · {l.category} · {l.location}</p>
            <p className="mt-2 whitespace-pre-line text-sm">{l.description}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input name="note" placeholder="Note to member (for rejection)" className="field max-w-md" />
              <button formAction={moderate.bind(null, l.id, "approved")} className="btn">Approve</button>
              <button formAction={moderate.bind(null, l.id, "rejected")} className="btn-ghost">Reject</button>
              {l.status === "approved" && <button formAction={moderate.bind(null, l.id, "closed")} className="btn-ghost">Take down</button>}
            </div>
          </form>))}
        {!queue.length && <p className="text-slate">Nothing to review.</p>}
      </div>
    </div>
  );
}
