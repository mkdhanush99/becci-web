import Link from "next/link";
import { db } from "@/lib/db";

export default async function AdminSchemes({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q = "", status = "" } = await searchParams;
  const list = await db.scheme.findMany({ where: { ...(status ? { status } : {}), ...(q ? { name: { contains: q } } : {}) }, orderBy: { updatedAt: "desc" } });
  const stale = (d: Date) => Date.now() - d.getTime() > 180 * 86400_000;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Government schemes</h1>
        <Link href="/admin/schemes/new" className="btn">Add scheme</Link>
      </div>
      <form className="mt-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name" className="field max-w-sm" />
        <select name="status" defaultValue={status} className="field max-w-40"><option value="">All</option><option value="draft">Draft</option><option value="published">Published</option></select>
        <button className="btn">Filter</button>
      </form>
      <div className="mt-6 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="bg-tint text-left text-slate"><tr><th className="p-3">Scheme</th><th className="p-3">Level</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Last verified</th></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.id} className="border-t border-mist hover:bg-bone">
              <td className="p-3"><Link href={`/admin/schemes/${s.id}`} className="font-semibold text-bluetext">{s.name}</Link><div className="text-xs text-slate">{s.ministry}</div></td>
              <td className="p-3">{s.level}{s.state && ` · ${s.state}`}</td>
              <td className="p-3">{s.fundingType}</td>
              <td className="p-3"><span className={`pill ${s.status === "published" ? "bg-teal/10 text-teal" : ""}`}>{s.status}</span></td>
              <td className={`p-3 ${stale(s.verifiedAt) ? "font-semibold text-red-800" : ""}`}>{s.verifiedAt.toLocaleDateString("en-IN")}{stale(s.verifiedAt) && " · re-check"}</td>
            </tr>))}
            {!list.length && <tr><td colSpan={5} className="p-6 text-center text-slate">No schemes.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
