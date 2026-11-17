import Page from "@/components/Page";
import { db } from "@/lib/db";
export const metadata = { title: "Government Schemes" };
export const dynamic = "force-dynamic";

export default async function Schemes({ searchParams }: { searchParams: Promise<{ q?: string; level?: string; type?: string }> }) {
  const { q = "", level = "", type = "" } = await searchParams;
  const all = await db.scheme.findMany({ where: { status: "published" }, orderBy: { name: "asc" } });
  const types = [...new Set(all.map((s) => s.fundingType))];
  const ql = q.toLowerCase();
  const list = all.filter((s) =>
    (!ql || [s.name, s.ministry, s.fundingType, s.beneficiaries, s.description].join(" ").toLowerCase().includes(ql)) &&
    (!level || s.level === level) && (!type || s.fundingType === type));
  return (
    <Page title="Government Scheme Finder" intro="Central and State schemes for OBC/BC entrepreneurs, MSMEs and startups — with official links.">
      <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input name="q" defaultValue={q} className="field" placeholder="Search scheme, ministry or loan type" />
        <select name="level" defaultValue={level} className="field"><option value="">Central & State</option><option>Central</option><option>State</option></select>
        <select name="type" defaultValue={type} className="field"><option value="">All funding types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
        <button className="btn">Filter</button>
      </form>
      <p className="mt-4 text-sm text-slate">{list.length} scheme{list.length === 1 ? "" : "s"}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {list.map((s) => (
          <article key={s.id} className="card flex flex-col">
            <div className="flex flex-wrap gap-2"><span className="pill">{s.level}{s.state && ` · ${s.state}`}</span><span className="pill bg-teal/10 text-teal">{s.fundingType}</span></div>
            <h2 className="mt-3 text-lg">{s.name}</h2>
            <p className="text-sm text-slate">{s.ministry}</p>
            <p className="mt-3 text-sm">{s.description}</p>
            <dl className="mt-3 space-y-1 text-sm"><dt className="font-semibold text-slate">Who can apply</dt><dd>{s.beneficiaries}</dd><dt className="pt-1 font-semibold text-slate">Benefit</dt><dd>{s.benefit}</dd></dl>
            <div className="mt-auto flex items-center justify-between pt-4">
              <span className="text-xs text-stone">Last verified {s.verifiedAt.toLocaleDateString("en-IN")}</span>
              <a href={s.link} target="_blank" rel="noreferrer" className="btn-ghost text-sm">Official site ↗</a>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-8 text-xs text-slate">BECCI only provides information and assistance and does not guarantee government approval or financial help. Always check the official guidelines.</p>
    </Page>
  );
}
