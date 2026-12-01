import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify, people } from "@/lib/people";
import { KINDS } from "@/lib/market";
import { parseRfqMeta } from "@/lib/marketplace";

async function moderate(id: number, status: "approved" | "rejected" | "closed", fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  const note = String(fd.get("note") || "").slice(0, 300);
  const l = await db.listing.update({ where: { id }, data: { status, modNote: note } });
  await notify(l.memberId, `Listing ${status}: ${l.title}`, note, `/marketplace?tab=enquiries`);
  await audit(admin.id, `listing:${status}`, `${l.title} (listing ${id})`);
  revalidatePath("/admin/marketplace");
  revalidatePath("/marketplace");
}

async function toggleFeaturedItem(itemId: string, featured: boolean) {
  "use server";
  const admin = await requireAdmin();
  const it = await db.catalogueItem.update({ where: { id: itemId }, data: { featured } });
  await audit(admin.id, featured ? "market.feature" : "market.unfeature", `${it.name} (${itemId})`);
  revalidatePath("/admin/marketplace");
  revalidatePath("/marketplace");
}

async function hideReportedItem(postId: number, itemId: string) {
  "use server";
  const admin = await requireAdmin();
  await db.post.update({ where: { id: postId }, data: { body: `HIDDEN: moderated by admin` } });
  await audit(admin.id, "market.item_hidden", itemId);
  revalidatePath("/admin/marketplace");
  revalidatePath("/marketplace");
}

async function dismissReport(postId: number, itemId: string) {
  "use server";
  const admin = await requireAdmin();
  await db.post.delete({ where: { id: postId } });
  await audit(admin.id, "market.report_dismissed", itemId);
  revalidatePath("/admin/marketplace");
}

export default async function AdminMarket() {
  const [queue, catItems, reports, enquiries] = await Promise.all([
    db.listing.findMany({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] }, orderBy: { createdAt: "asc" } }),
    db.catalogueItem.findMany({ where: { visibility: { in: ["public", "members"] } }, orderBy: [{ featured: "desc" }, { createdAt: "desc" }], take: 30 }),
    db.post.findMany({ where: { kind: "MARKET_MOD" }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.listing.findMany({ where: { kind: { in: ["ENQUIRY", "RFQ"] } }, include: { _count: { select: { replies: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  const who = await people([...queue.map((l) => l.memberId), ...enquiries.map((e) => e.memberId)]);
  const openReports = reports.filter((r) => r.body.startsWith("REPORTED:"));
  const hiddenCount = reports.filter((r) => r.body.startsWith("HIDDEN:")).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl">Marketplace &amp; B2B Commerce moderation</h1>
        <p className="mt-1 text-sm text-slate">Listing moderation, reported items, featured showcase control, and enquiry monitoring.</p>
      </div>

      {/* Activity reporting */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{catItems.length}</p><p className="text-xs text-slate">Catalogue listings</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{catItems.filter((c) => c.featured).length}</p><p className="text-xs text-slate">Featured listings</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{enquiries.length}</p><p className="text-xs text-slate">Enquiries &amp; RFQs</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{openReports.length} / {hiddenCount}</p><p className="text-xs text-slate">Open reports / hidden</p></div>
      </section>

      {/* Reported catalogue listings */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Reported catalogue listings ({openReports.length})</h2>
        {openReports.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{r.link.split(":")[1] || r.title}</p>
              <p className="text-sm text-red-800">{r.body}</p>
            </div>
            <div className="flex gap-2">
              <form action={hideReportedItem.bind(null, r.id, r.title)}><button className="btn">Hide from marketplace</button></form>
              <form action={dismissReport.bind(null, r.id, r.title)}><button className="btn-ghost">Dismiss report</button></form>
            </div>
          </div>
        ))}
        {!openReports.length && <p className="text-sm text-slate">No open reports.</p>}
      </section>

      {/* Featured listing management */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Featured &amp; visibility management</h2>
        <div className="overflow-x-auto rounded-xl border border-mist bg-white">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-tint text-left text-slate">
              <tr><th className="p-3">Item</th><th className="p-3">Type</th><th className="p-3">Visibility</th><th className="p-3">Featured</th></tr>
            </thead>
            <tbody>
              {catItems.map((it) => (
                <tr key={it.id} className="border-t border-mist">
                  <td className="p-3 font-semibold">{it.name}</td>
                  <td className="p-3">{it.kind}</td>
                  <td className="p-3">{it.visibility}</td>
                  <td className="p-3">
                    <form action={toggleFeaturedItem.bind(null, it.id, !it.featured)}>
                      <button className="text-xs font-semibold text-bluetext underline">{it.featured ? "Remove featured" : "Make featured"}</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!catItems.length && <tr><td colSpan={4} className="p-6 text-center text-slate">No public/member catalogue items yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Enquiry & RFQ monitoring */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Enquiry &amp; RFQ monitoring ({enquiries.length})</h2>
        <div className="overflow-x-auto rounded-xl border border-mist bg-white">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-tint text-left text-slate">
              <tr><th className="p-3">Title</th><th className="p-3">Buyer</th><th className="p-3">Type</th><th className="p-3">Workflow</th><th className="p-3">Quotes</th></tr>
            </thead>
            <tbody>
              {enquiries.map((e) => {
                const { meta } = parseRfqMeta(e.description);
                return (
                  <tr key={e.id} className="border-t border-mist">
                    <td className="p-3 font-semibold">{e.title}</td>
                    <td className="p-3">{who[e.memberId]?.name ?? "Member"}</td>
                    <td className="p-3">{e.kind}</td>
                    <td className="p-3">{meta.workflowStatus}</td>
                    <td className="p-3">{e._count.replies}</td>
                  </tr>
                );
              })}
              {!enquiries.length && <tr><td colSpan={5} className="p-6 text-center text-slate">No enquiries or RFQs yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Legacy Listing approval queue */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pending listing approvals ({queue.length})</h2>
        {queue.map((l) => (
          <form key={l.id} className="card">
            <div className="flex flex-wrap gap-2"><span className="pill">{KINDS[l.kind] ?? l.kind}</span><span className="pill">{l.status}</span>{l.modNote && <span className="pill bg-red-50 text-red-800">{l.modNote}</span>}</div>
            <h3 className="mt-2 text-lg">{l.title}</h3>
            <p className="text-sm text-slate">{who[l.memberId]?.name} · {l.category} · {l.location}</p>
            <p className="mt-2 whitespace-pre-line text-sm">{l.description}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input name="note" placeholder="Note to member (for rejection)" className="field max-w-md" />
              <button formAction={moderate.bind(null, l.id, "approved")} className="btn">Approve</button>
              <button formAction={moderate.bind(null, l.id, "rejected")} className="btn-ghost">Reject</button>
              {l.status === "approved" && <button formAction={moderate.bind(null, l.id, "closed")} className="btn-ghost">Take down</button>}
            </div>
          </form>
        ))}
        {!queue.length && <p className="text-sm text-slate">No pending listings.</p>}
      </section>
    </div>
  );
}
