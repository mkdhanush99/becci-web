import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATES, classification } from "@/lib/org";
import { match, stageOf, type Label, type Profile } from "@/lib/match";
import PrintButton from "@/components/PrintButton";

const LABEL: Record<Label, [string, string]> = {
  strong: ["Strong potential match", "bg-teal/10 text-teal border-teal"],
  possible: ["Possible match — more information needed", "bg-tint text-bluetext border-horizon"],
  not_eligible: ["Does not appear eligible", "bg-mist text-slate border-stone"],
};
const DISCLAIMER = "BECCI provides guidance and assistance only. We do not guarantee eligibility, government approval or financial assistance. Final decisions rest with the respective government department or financial institution.";

export default async function Recommendations() {
  const m = await requireMember();
  if (!can(m, "schemes")) notFound();
  const d = JSON.parse(m.data);
  const num = (v: unknown) => (v === undefined || v === "" ? null : Number(v));
  const p: Profile = {
    state: m.community?.state ?? d.state ?? "", centralObc: !!m.community?.centralObc, stateBc: !!m.community?.stateBc,
    type: m.type as Profile["type"], inBusiness: d.inBusiness === "yes", udyam: d.udyam || "", yearEst: num(d.yearEst), employees: num(d.employees),
  };
  const schemes = await db.scheme.findMany({ where: { status: "published" }, orderBy: { name: "asc" } });
  const rows = schemes.map((s) => ({ s, r: match(p, s) }));
  const order: Label[] = ["strong", "possible", "not_eligible"];
  rows.sort((a, b) => order.indexOf(a.r.label) - order.indexOf(b.r.label));
  const applicable = rows.filter((x) => x.r.label !== "not_eligible");
  const byType = applicable.reduce<Record<string, number>>((a, { s }) => ((a[s.fundingType] = (a[s.fundingType] ?? 0) + 1), a), {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl">Scheme Discovery Report</h1><p className="text-sm text-slate">Generated {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })} for {m.name}</p></div>
        <PrintButton />
      </div>

      <section className="card">
        <h2 className="text-lg">Your profile</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div><dt className="text-slate">State</dt><dd>{STATES[p.state as keyof typeof STATES] ?? "—"}</dd></div>
          <div><dt className="text-slate">Community recognition</dt><dd>{m.community ? classification(m.community) : "Pending verification"}</dd></div>
          <div><dt className="text-slate">Applicant</dt><dd>{p.inBusiness ? d.enterpriseName || "Business" : d.currentStatus || "Individual"}</dd></div>
          <div><dt className="text-slate">Enterprise stage</dt><dd>{stageOf(p) || "Unknown"}</dd></div>
          <div><dt className="text-slate">Sector</dt><dd>{d.sector || d.prefSector || "—"}</dd></div>
          <div><dt className="text-slate">Udyam</dt><dd>{p.inBusiness ? (p.udyam ? "Registered" : "Not provided") : "Not needed yet"}</dd></div>
        </dl>
      </section>

      <section className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div className="card text-center"><p className="font-display text-5xl font-extrabold text-navy">{applicable.length}</p><p className="text-sm text-slate">potentially applicable of {rows.length} schemes</p></div>
        <div className="card flex flex-wrap content-start gap-2">
          <p className="w-full text-sm font-semibold text-slate">By benefit type</p>
          {Object.entries(byType).map(([t, n]) => <span key={t} className="pill text-sm">{t}: {n}</span>)}
          {!applicable.length && <p className="text-sm text-slate">No matches yet — completing your business details may help.</p>}
        </div>
      </section>

      <section className="space-y-3">
        {rows.map(({ s, r }) => {
          const [label, cls] = LABEL[r.label];
          return (
            <article key={s.id} className={`card border-l-4 break-inside-avoid ${cls.split(" ").pop()}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="text-lg">{s.name}</h3><p className="text-sm text-slate">{s.level} · {s.ministry} · {s.fundingType}</p></div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>{label}</span>
              </div>
              <p className="mt-2 text-sm">{s.benefit}</p>
              <ul className="mt-2 list-disc pl-5 text-sm text-slate">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
              {r.missing.length > 0 && <p className="mt-2 text-sm text-bluetext">Needed to confirm: {r.missing.join(", ")}</p>}
              <a href={s.link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-bluetext underline print:no-underline">Official site ↗ <span className="hidden print:inline">{s.link}</span></a>
            </article>);
        })}
      </section>

      <p className="rounded-md bg-tint p-4 text-sm text-ink">{DISCLAIMER}</p>
      <p className="text-sm text-slate print:hidden">Unsure about a scheme? Contact our research team at the <a href="/contact" className="underline">support desk</a>.</p>
    </div>
  );
}
