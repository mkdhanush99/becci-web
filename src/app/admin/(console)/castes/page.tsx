import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { STATES, classification } from "@/lib/org";
import { saveCommunity } from "../actions";
import { day } from "@/lib/format";
import { canAct } from "@/lib/admin-roles";
import { ImportForm } from "./ImportForm";

export default async function Castes({ searchParams }: { searchParams: Promise<{ state?: string; q?: string }> }) {
  const a = await requireAdmin("masterdata", "see");
  const { state = "TG", q = "" } = await searchParams;
  const [rows, datasets] = await Promise.all([
    db.community.findMany({ where: { state, ...(q ? { name: { contains: q } } : {}) }, orderBy: { name: "asc" } }),
    db.communityDataset.findMany({ orderBy: { importedAt: "desc" } }),
  ]);
  const dsOf = new Map(datasets.map((d) => [d.id, d]));
  const official = datasets.some((d) => d.sourceKind === "official");
  return (
    <div>
      <h1 className="text-2xl">Caste / community database</h1>
      {!official && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm" data-no-official>No official list has been imported yet. The rows below come from BECCI&apos;s own master data and have not been re-verified against the NCBC Central List. Import the official list below.</p>}
      <section className="mt-4" data-datasets>
        <h2 className="text-lg">Sources</h2>
        <ul className="mt-2 space-y-2 text-sm">{datasets.map((d) => (
          <li key={d.id} className="rounded-lg border border-mist bg-white p-3"><span className="font-semibold">{d.title}</span> · {d.sourceKind === "official" ? "Official" : "Secondary"}{d.version && ` · ${d.version}`}{d.publishedOn && ` · published ${d.publishedOn}`} · {d.rows} rows · imported {day(d.importedAt)}
            {d.sourceUrl && <span className="block break-all text-slate">{d.sourceUrl}</span>}{d.checksum && <span className="block font-mono text-xs text-slate">sha256 {d.checksum.slice(0, 16)}…</span>}{d.notes && <span className="block text-slate">{d.notes}</span>}</li>))}
          {!datasets.length && <li className="text-slate">No sources recorded.</li>}</ul>
      </section>
      {canAct(a.adminRole, "masterdata") && <ImportForm />}
      <form className="mt-4 flex gap-2">
        <select name="state" defaultValue={state} className="field max-w-48">{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input name="q" defaultValue={q} placeholder="Search" className="field" /><button className="btn">Go</button>
      </form>
      <form action={saveCommunity} className="card mt-6 grid gap-3 sm:grid-cols-3">
        <h2 className="text-lg sm:col-span-3">Add or update a community</h2>
        <input name="name" required placeholder="Official name" className="field" />
        <input name="aliases" placeholder="Aliases (comma separated)" className="field" />
        <select name="state" defaultValue={state} className="field">{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="centralObc" />Central OBC list</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="stateBc" />State BC/OBC list</label>
        <input name="reference" placeholder="Notification / reference" className="field" />
        <button className="btn sm:col-span-3 sm:w-fit">Save</button>
      </form>
      <div className="mt-6 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-tint text-left text-slate"><tr><th className="p-3">Community</th><th className="p-3">Classification</th><th className="p-3">Reference</th><th className="p-3">Source</th><th className="p-3">Verified</th><th className="p-3" /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className={`border-t border-mist ${r.active ? "" : "text-stone"}`}>
              <td className="p-3 font-semibold">{r.name}</td><td className="p-3">{classification(r)}</td><td className="p-3">{r.reference}</td><td className="p-3">{r.datasetId ? (dsOf.get(r.datasetId)?.sourceKind === "official" ? "Official" : "Secondary") : "Manual"}{r.entryNo && ` · entry ${r.entryNo}`}</td>
              <td className="p-3">{day(r.verifiedAt)}</td>
              <td className="p-3"><form action={saveCommunity}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={r.active ? "0" : "1"} /><button className="text-sm font-semibold text-bluetext">{r.active ? "Deactivate" : "Activate"}</button></form></td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
