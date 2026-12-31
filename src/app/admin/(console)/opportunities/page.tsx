import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { OPP_CATEGORIES, parseOppPost } from "@/lib/opportunities";
import { toggleOpportunityStatus, toggleSchemeStatus } from "./actions";

export default async function AdminOpportunities({ searchParams }: { searchParams: Promise<{ cat?: string; status?: string }> }) {
  await requireAdmin("operations", "see");
  const { cat = "", status = "" } = await searchParams;
  const [posts, schemes] = await Promise.all([
    db.post.findMany({ where: { kind: "OPPORTUNITY" }, orderBy: { createdAt: "desc" } }),
    db.scheme.findMany({ orderBy: { updatedAt: "desc" }, take: 30 }),
  ]);

  const opps = posts
    .map(parseOppPost)
    .filter((o): o is NonNullable<typeof o> => !!o)
    .filter((o) => (!cat || o.category === cat) && (!status || o.status === status));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl">Opportunity Engine management</h1>
          <p className="mt-1 text-sm text-slate">Create, categorise, publish/unpublish tenders, funding, training and schemes.</p>
        </div>
        <Link href="/admin/opportunities/new" className="btn">Add opportunity</Link>
      </div>

      <form className="flex flex-wrap gap-2">
        <select name="cat" defaultValue={cat} className="field max-w-64">
          <option value="">All categories</option>
          {OPP_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select name="status" defaultValue={status} className="field max-w-40">
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
        <button className="btn">Filter</button>
      </form>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Tenders, funding &amp; training ({opps.length})</h2>
        <div className="overflow-x-auto rounded-xl border border-mist bg-white">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-tint text-left text-slate">
              <tr><th className="p-3">Title</th><th className="p-3">Category</th><th className="p-3">Deadline</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {opps.map((o) => {
                const numId = Number(o.id.replace("post:", ""));
                const next = o.status === "published" ? "draft" : "published";
                return (
                  <tr key={o.id} className="border-t border-mist hover:bg-bone">
                    <td className="p-3">
                      <Link href={`/admin/opportunities/${numId}`} className="font-semibold text-bluetext">{o.title}</Link>
                      <div className="text-xs text-slate">{o.provider}</div>
                    </td>
                    <td className="p-3">{OPP_CATEGORIES.find((c) => c.value === o.category)?.label ?? o.category}</td>
                    <td className="p-3">{o.deadline || "Ongoing"}</td>
                    <td className="p-3"><span className={`pill ${o.status === "published" ? "bg-teal/10 text-teal" : ""}`}>{o.status}</span></td>
                    <td className="p-3">
                      <form action={toggleOpportunityStatus.bind(null, numId, next)}>
                        <button className="text-xs font-semibold text-bluetext underline">{o.status === "published" ? "Unpublish" : "Publish"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!opps.length && <tr><td colSpan={5} className="p-6 text-center text-slate">No curated opportunities yet. Click “Add opportunity” to create one.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Government schemes (top 30)</h2>
          <Link href="/admin/schemes" className="text-sm font-semibold text-bluetext underline">Full scheme editor →</Link>
        </div>
        <div className="overflow-x-auto rounded-xl border border-mist bg-white">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-tint text-left text-slate">
              <tr><th className="p-3">Scheme</th><th className="p-3">Scope</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {schemes.map((s) => {
                const next = s.status === "published" ? "draft" : "published";
                return (
                  <tr key={s.id} className="border-t border-mist hover:bg-bone">
                    <td className="p-3"><Link href={`/admin/schemes/${s.id}`} className="font-semibold text-bluetext">{s.name}</Link><div className="text-xs text-slate">{s.ministry}</div></td>
                    <td className="p-3">{s.level}{s.state ? ` · ${s.state}` : ""}</td>
                    <td className="p-3"><span className={`pill ${s.status === "published" ? "bg-teal/10 text-teal" : ""}`}>{s.status}</span></td>
                    <td className="p-3">
                      <form action={toggleSchemeStatus.bind(null, s.id, next)}>
                        <button className="text-xs font-semibold text-bluetext underline">{s.status === "published" ? "Unpublish" : "Publish"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
