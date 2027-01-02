import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify, people } from "@/lib/people";
import { KINDS } from "@/lib/market";
import { parseRfqMeta } from "@/lib/marketplace";
import { decideAd } from "@/lib/market-ad";
import { AdminHeader } from "@/design/admin-shell";
import { Pager, TD, TR, Table } from "@/design/admin-list";
import { Button, EmptyState, KpiRow, StatusPill, inputClass } from "@/design/ui";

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

async function decidePromo(id: string, approve: boolean, fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  await decideAd(admin.id, id, approve, String(fd.get("note") || ""));
  revalidatePath("/admin/marketplace");
  revalidatePath("/marketplace");
}

const PER = 25;

export default async function AdminMarket({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin("operations", "see");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const catWhere = { visibility: { in: ["public", "members"] } };
  const promos = await db.marketAd.findMany({ where: { status: "pending" }, orderBy: { updatedAt: "asc" }, take: 50 });
  const [queue, catTotal, featuredTotal, catItems, reports, enquiries] = await Promise.all([
    db.listing.findMany({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] }, orderBy: { createdAt: "asc" } }),
    db.catalogueItem.count({ where: catWhere }),
    db.catalogueItem.count({ where: { ...catWhere, featured: true } }),
    db.catalogueItem.findMany({ where: catWhere, orderBy: [{ featured: "desc" }, { createdAt: "desc" }], take: PER, skip: (page - 1) * PER }),
    db.post.findMany({ where: { kind: "MARKET_MOD" }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.listing.findMany({ where: { kind: { in: ["ENQUIRY", "RFQ"] } }, include: { _count: { select: { replies: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const pages = Math.max(1, Math.ceil(catTotal / PER));
  const businesses = await db.business.findMany({ where: { id: { in: [...new Set(catItems.map((c) => c.businessId))] } }, select: { id: true, name: true } });
  const bizName = new Map(businesses.map((b) => [b.id, b.name]));
  const who = await people([...promos.map((l) => l.memberId), ...queue.map((l) => l.memberId), ...enquiries.map((e) => e.memberId)]);
  const openReports = reports.filter((r) => r.body.startsWith("REPORTED:"));
  const hiddenCount = reports.filter((r) => r.body.startsWith("HIDDEN:")).length;
  const vis = (v: string) => (v === "members" ? "BECCI members" : "Public");

  return (
    <>
      <AdminHeader title="Marketplace moderation" lead="Pending listings, reported items, featured items and enquiry monitoring." />
      <KpiRow items={[
        { label: "Pending listings", value: queue.length, href: "#pending" },
        { label: "Open reports", value: openReports.length, href: "#reports", note: `${hiddenCount} hidden so far` },
        { label: "Public catalogue items", value: catTotal, href: "#catalogue", note: `${featuredTotal} featured` },
        { label: "Enquiries and RFQs", value: enquiries.length, href: "#enquiries", note: "latest 20" },
      ]} />

      <section id="promotions" className="mt-10 scroll-mt-6" data-admin-promos>
        <h2 className="t-h3 text-text-primary">Member promotions waiting for approval</h2>
        <p className="t-body-s mt-1 text-text-secondary">The complimentary listing for Associate and Biz Connect members.</p>
        {!promos.length ? <p className="t-body-s mt-2 text-text-secondary">None waiting.</p> : (
          <ul className="mt-3 divide-y divide-border-subtle rounded-ds-md border border-border-default bg-bg-surface">
            {promos.map((a) => (
              <li key={a.id} className="px-5 py-4" data-promo-row={a.id}>
                <form className="flex flex-col gap-3">
                  <div>
                    <h3 className="t-h4 text-text-primary">{a.title}</h3>
                    <p className="t-body-s text-text-secondary">{who[a.memberId]?.name ?? "Member"}</p>
                    <p className="t-body-s mt-2 whitespace-pre-line text-text-primary">{a.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <input name="note" aria-label="Note to member" placeholder="Note to member" className={`${inputClass(false)} max-w-md`} />
                    <Button formAction={decidePromo.bind(null, a.id, true)}>Approve</Button>
                    <Button variant="secondary" formAction={decidePromo.bind(null, a.id, false)}>Ask for changes</Button>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="pending" className="mt-10 scroll-mt-6">
        <h2 className="t-h3 text-text-primary">Pending listing approvals</h2>
        {!queue.length ? <p className="t-body-s mt-2 text-text-secondary">No pending listings.</p> : (
          <ul className="mt-3 divide-y divide-border-subtle rounded-ds-md border border-border-default bg-bg-surface">
            {queue.map((l) => (
              <li key={l.id} className="px-5 py-4">
                <form className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone="info">{KINDS[l.kind] ?? l.kind}</StatusPill>
                    <StatusPill tone={l.status === "pending" ? "warning" : "neutral"}>{l.status}</StatusPill>
                    {l.modNote && <StatusPill tone="error">{l.modNote}</StatusPill>}
                  </div>
                  <div>
                    <h3 className="t-h4 text-text-primary">{l.title}</h3>
                    <p className="t-body-s text-text-secondary">{[who[l.memberId]?.name, l.category, l.location].filter(Boolean).join(" · ")}</p>
                    <p className="t-body-s mt-2 whitespace-pre-line text-text-primary">{l.kind === "RFQ" ? parseRfqMeta(l.description).text : l.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <input name="note" aria-label="Note to member" placeholder="Note to member (needed for rejection)" className={`${inputClass(false)} max-w-md`} />
                    <Button formAction={moderate.bind(null, l.id, "approved")}>Approve</Button>
                    <Button variant="secondary" formAction={moderate.bind(null, l.id, "rejected")}>Reject</Button>
                    {l.status === "approved" && <Button variant="secondary" formAction={moderate.bind(null, l.id, "closed")}>Take down</Button>}
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="reports" className="mt-10 scroll-mt-6">
        <h2 className="t-h3 text-text-primary">Reported catalogue items</h2>
        {!openReports.length ? <p className="t-body-s mt-2 text-text-secondary">No open reports.</p> : (
          <Table className="mt-3" min={720} head={["Item", "Report", ""]}>
            {openReports.map((r) => (
              <tr key={r.id} className={TR}>
                <td className={`${TD} font-medium`}>{r.link.split(":")[1] || r.title}</td>
                <td className={TD}>{r.body.replace(/^REPORTED:\s*/, "")}</td>
                <td className={TD}><div className="flex justify-end gap-2">
                  <form action={hideReportedItem.bind(null, r.id, r.title)}><Button className="!min-h-10">Hide from marketplace</Button></form>
                  <form action={dismissReport.bind(null, r.id, r.title)}><Button variant="secondary" className="!min-h-10">Dismiss report</Button></form>
                </div></td>
              </tr>
            ))}
          </Table>
        )}
      </section>

      <section id="catalogue" className="mt-10 scroll-mt-6">
        <h2 className="t-h3 text-text-primary">Catalogue items and featuring</h2>
        <p className="t-body-s mt-1 text-text-secondary">Featured items are listed first on the member Marketplace.</p>
        {!catItems.length ? <div className="mt-3"><EmptyState icon="package" title="No catalogue items">No public or member catalogue items yet.</EmptyState></div> : (
          <>
            <Table className="mt-3" min={720} head={["Item", "Business", "Type", "Visibility", "Featured"]}>
              {catItems.map((it) => (
                <tr key={it.id} className={TR}>
                  <td className={`${TD} font-medium`}>{it.name}</td>
                  <td className={TD}>{bizName.get(it.businessId) ?? "—"}</td>
                  <td className={`${TD} capitalize`}>{it.kind}</td>
                  <td className={TD}>{vis(it.visibility)}</td>
                  <td className={TD}>
                    <form action={toggleFeaturedItem.bind(null, it.id, !it.featured)} className="flex items-center gap-3">
                      {it.featured && <StatusPill tone="success">Featured</StatusPill>}
                      <button className="t-label-m min-h-10 text-text-accent hover:underline">{it.featured ? "Remove" : "Feature"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </Table>
            <Pager page={Math.min(page, pages)} pages={pages} per={PER} total={catTotal} href={(p) => `/admin/marketplace?page=${p}#catalogue`} />
          </>
        )}
      </section>

      <section id="enquiries" className="mt-10 scroll-mt-6">
        <h2 className="t-h3 text-text-primary">Enquiry and RFQ monitoring</h2>
        {!enquiries.length ? <p className="t-body-s mt-2 text-text-secondary">No enquiries or RFQs yet.</p> : (
          <Table className="mt-3" min={720} head={["Title", "Buyer", "Type", "Workflow", "Quotes"]}>
            {enquiries.map((e) => (
              <tr key={e.id} className={TR}>
                <td className={`${TD} font-medium`}>{e.title}</td>
                <td className={TD}>{who[e.memberId]?.name ?? "Member"}</td>
                <td className={TD}>{e.kind === "RFQ" ? "RFQ" : "Enquiry"}</td>
                <td className={`${TD} capitalize`}>{parseRfqMeta(e.description).meta.workflowStatus.toLowerCase()}</td>
                <td className={TD}>{e._count.replies}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}
