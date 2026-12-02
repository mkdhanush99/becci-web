import { db } from "@/lib/db";
import VerifyCheck from "@/components/VerifyCheck";
import { when } from "@/lib/format";

export default async function Verify() {
  const recent = await db.apiUsage.findMany({ where: { provider: "idspay" }, orderBy: { at: "desc" }, take: 20 });
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl">Verify a business (IDSpay)</h1>
        <p className="mt-1 text-sm text-slate">Environment: <b>{process.env.IDSPAY_ENV === "prod" ? "Production" : "UAT"}</b>. Results are cached 30 days per number; live checks are billed.</p></div>
      <section className="card"><h2 className="mb-3 text-lg">Company (MCA) — CIN</h2><VerifyCheck kind="cin" /></section>
      <section className="card"><h2 className="mb-3 text-lg">GST — GSTIN</h2><VerifyCheck kind="gst" /></section>
      <section className="card"><h2 className="mb-3 text-lg">MSME — Udyam</h2><VerifyCheck kind="udyam" /></section>
      <section className="card">
        <h2 className="text-lg">Recent IDSpay calls</h2>
        <ul className="mt-2 divide-y divide-mist text-sm">{recent.map((r) => (
          <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{r.endpoint} · {r.key}</span><span className="text-slate">{r.status} · ₹{(r.costPaise / 100).toFixed(2)} · {when(r.at)}</span></li>))}
          {!recent.length && <li className="py-2 text-slate">No calls yet.</li>}</ul>
      </section>
    </div>
  );
}
