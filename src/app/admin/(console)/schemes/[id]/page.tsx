import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { STATES } from "@/lib/org";
import { deleteScheme, saveScheme } from "../actions";
import { day } from "@/lib/format";

const STAGES = ["Aspiring", "New", "Micro", "Growing", "Established"];
const TYPES = ["Subsidy", "Grant", "Loan", "Credit Guarantee", "Reimbursement", "Exemptions & Waivers", "Incentives", "Non-Monetary Support"];

function Txt({ label, name, value, area, required }: { label: string; name: string; value: string; area?: boolean; required?: boolean }) {
  return <div className={area ? "sm:col-span-2" : ""}><label className="lbl" htmlFor={name}>{label}{required && " *"}</label>
    {area ? <textarea id={name} name={name} defaultValue={value} rows={3} required={required} className="field" /> : <input id={name} name={name} defaultValue={value} required={required} className="field" />}</div>;
}
function Radio({ label, name, value, opts }: { label: string; name: string; value: string; opts: [string, string][] }) {
  return <fieldset><legend className="lbl">{label}</legend><div className="flex flex-wrap gap-2">{opts.map(([v, l]) =>
    <label key={v} className="flex min-h-11 items-center gap-2 rounded-md border border-mist px-3 text-sm"><input type="radio" name={name} value={v} defaultChecked={value === v} />{l}</label>)}</div></fieldset>;
}

export default async function EditScheme({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("operations", "see");
  const { id: raw } = await params;
  const { err } = await searchParams;
  const id = raw === "new" ? 0 : Number(raw);
  const s = id ? await db.scheme.findUnique({ where: { id } }) : null;
  if (id && !s) notFound();
  const v = s ?? { name: "", level: "Central", state: "", ministry: "", fundingType: "", beneficiaries: "", benefit: "", description: "", link: "https://", stages: "", socialBasis: "any", applicant: "any", requiresUdyam: false, newUnitOnly: false, status: "draft", verifiedAt: new Date() };

  return (
    <form action={saveScheme.bind(null, id)} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link href="/admin/schemes" className="text-sm text-bluetext">← All schemes</Link><h1 className="text-2xl">{id ? "Edit scheme" : "New scheme"}</h1></div>
        {s && <p className="text-sm text-slate">Last verified {day(s.verifiedAt)}</p>}
      </div>
      {err && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <section className="card grid gap-4 sm:grid-cols-2">
        <h2 className="text-lg sm:col-span-2">Public information</h2>
        <div className="sm:col-span-2"><Txt label="Scheme name" name="name" value={v.name} required /></div>
        <Txt label="Ministry / department" name="ministry" value={v.ministry} required />
        <div><label className="lbl" htmlFor="fundingType">Funding type *</label>
          <input id="fundingType" name="fundingType" list="types" defaultValue={v.fundingType} required className="field" />
          <datalist id="types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist></div>
        <Txt label="Who can apply" name="beneficiaries" value={v.beneficiaries} area />
        <Txt label="Benefit / financial assistance" name="benefit" value={v.benefit} area required />
        <Txt label="Description & objective" name="description" value={v.description} area />
        <div className="sm:col-span-2"><label className="lbl" htmlFor="link">Official link *</label><input id="link" name="link" type="url" pattern="https://.+" title="Must start with https://" defaultValue={v.link} required className="field" /></div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-2">
        <h2 className="text-lg sm:col-span-2">Matching rules <span className="text-sm font-normal text-slate">(drive member recommendations)</span></h2>
        <Radio label="Level" name="level" value={v.level} opts={[["Central", "Central"], ["State", "State"]]} />
        <div><label className="lbl" htmlFor="state">State (State schemes only)</label>
          <select id="state" name="state" defaultValue={v.state} className="field"><option value="">—</option>{Object.entries(STATES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
        <Radio label="Relies on which OBC list" name="socialBasis" value={v.socialBasis} opts={[["any", "Not caste-based / any"], ["central", "Central OBC"], ["state", "State BC/OBC"]]} />
        <Radio label="Applicant" name="applicant" value={v.applicant} opts={[["any", "Anyone"], ["individual", "Individuals"], ["business", "Existing businesses"]]} />
        <fieldset className="sm:col-span-2"><legend className="lbl">Enterprise stages (none = all)</legend><div className="flex flex-wrap gap-2">{STAGES.map((st) =>
          <label key={st} className="flex min-h-11 items-center gap-2 rounded-md border border-mist px-3 text-sm"><input type="checkbox" name="stages" value={st} defaultChecked={v.stages.split(",").includes(st)} />{st}</label>)}</div></fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requiresUdyam" defaultChecked={v.requiresUdyam} />Requires Udyam registration</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="newUnitOnly" defaultChecked={v.newUnitOnly} />New units only</label>
      </section>

      <section className="card flex flex-wrap items-center gap-4">
        <Radio label="Status" name="status" value={v.status} opts={[["draft", "Draft (hidden)"], ["published", "Published"]]} />
        {id > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="markVerified" defaultChecked />I checked this against the official source today</label>}
        <div className="ml-auto flex gap-2">
          {id > 0 && <button formAction={deleteScheme.bind(null, id)} formNoValidate className="btn-ghost text-red-800">Delete</button>}
          <button className="btn">Save</button>
        </div>
      </section>
    </form>
  );
}
