import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { STATUS, classification } from "@/lib/org";
import { setStatus } from "../../actions";
import VerifyCheck from "@/components/VerifyCheck";

const ACTIONS: [string, string, boolean][] = [
  ["UNDER_VERIFICATION", "Start verification", false], ["DOCS_REQUIRED", "Request documents", true], ["APPROVED", "Approve", false],
  ["ACTIVE", "Reactivate (after hold)", false], ["REJECTED", "Reject", true], ["HOLD", "Put on hold", true], ["CANCELLED", "Cancel membership", true],
];
const Doc = ({ f, label }: { f: string; label: string }) => f ? <a href={`/api/doc?f=${f}`} target="_blank" rel="noreferrer" className="btn-ghost text-sm">{label} ↗</a> : null;

export default async function MemberDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const m = await db.member.findUnique({ where: { id }, include: { community: true, category: true } });
  if (!m) notFound();
  const d = JSON.parse(m.data) as Record<string, string | string[]>;
  const logs = await db.auditLog.findMany({ where: { target: { contains: id } }, orderBy: { at: "desc" } });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <section className="card">
          <p className="text-sm text-slate">{m.type === "BUSINESS" ? "Business" : "Individual"} application · {m.createdAt.toLocaleString("en-IN")}</p>
          <h1 className="text-2xl">{m.name}</h1>
          <p className="mt-1"><span className="pill">{STATUS[m.status]?.label}</span>{m.category && <span className="pill ml-2">{m.category.name}</span>}</p>
          {m.statusNote && <p className="mt-3 text-sm text-slate">Last note: {m.statusNote}</p>}
        </section>
        <section className="card">
          <h2 className="text-lg">Community (verification only)</h2>
          {m.community ? <p className="mt-2">{m.community.name} · {m.community.state} · <b>{classification(m.community)}</b> <span className="text-sm text-slate">(ref: {m.community.reference})</span></p>
            : <p className="mt-2 text-red-800">Not in list — applicant entered “{String(d.otherCommunity ?? "")}”. Verify manually.</p>}
          <p className="mt-2 text-sm">{(d.kyc as unknown as { verified?: boolean; at?: string } | undefined)?.verified ? <span className="text-teal">✓ DigiLocker identity verified {new Date(String((d.kyc as unknown as { at: string }).at)).toLocaleDateString("en-IN")}</span> : <span className="text-slate">DigiLocker identity: not done (optional)</span>}</p>
          {m.recognitionBasis && <p className="mt-2 text-sm text-slate">Basis recorded at approval: {m.recognitionBasis}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Doc f={m.certificate} label="Community certificate" /><Doc f={m.photo} label="Photo" /><Doc f={String(d.authDoc || "")} label="Authorisation" /><Doc f={String(d.logo || "")} label="Logo/brochure" />
            {[d.extraDocs ?? []].flat().map((f, i) => <Doc key={f} f={f} label={`Extra document ${i + 1}`} />)}
          </div>
        </section>
        {d.inBusiness === "yes" && (
          <section className="card space-y-6">
            <h2 className="text-lg">Business verification (IDSpay)</h2>
            {d.verifications && <ul className="text-sm text-slate">{Object.entries(d.verifications as unknown as Record<string, { value: string; title: string; status: string; at: string }>).map(([k, v]) =>
              <li key={k}>✓ {k.toUpperCase()} {v.value}: {v.title} · {v.status} · {new Date(v.at).toLocaleDateString("en-IN")}</li>)}</ul>}
            {d.cin ? <VerifyCheck kind="cin" memberId={m.id} defaultValue={String(d.cin)} compareNames={[m.name, String(d.repName ?? "")]} /> : null}
            {d.gstin ? <VerifyCheck kind="gst" memberId={m.id} defaultValue={String(d.gstin)} compareNames={[m.name, String(d.repName ?? "")]} /> : null}
            {d.udyam ? <VerifyCheck kind="udyam" memberId={m.id} defaultValue={String(d.udyam)} /> : null}
            {!d.cin && !d.gstin && !d.udyam && <p className="text-sm text-slate">Applicant gave no CIN, GSTIN or Udyam number. These are optional.</p>}
          </section>)}
        <section className="card">
          <h2 className="text-lg">Details</h2>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[["Mobile", m.mobile], ["Email", m.email], ["Date of birth", m.dob], ...Object.entries(d).filter(([k]) => !["authDoc", "logo", "extraDocs", "otherCommunity", "communityId", "cinCheck", "verifications", "kyc"].includes(k) && !k.startsWith("c_"))]
              .map(([k, v]) => <div key={k}><dt className="text-slate">{k}</dt><dd className="break-words">{[v].flat().join(", ") || "—"}</dd></div>)}
          </dl>
        </section>
      </div>
      <aside className="space-y-6">
        <form className="card space-y-3">
          <h2 className="text-lg">Decision</h2>
          {err && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{err}</p>}
          <input type="hidden" name="id" value={m.id} />
          <label className="lbl" htmlFor="note">Note / reason (shown to applicant; required for requests, rejection, hold, cancel)</label>
          <textarea id="note" name="note" rows={3} className="field" />
          <div className="grid gap-2">
            {ACTIONS.filter(([s]) => s !== m.status && (s !== "ACTIVE" || (m.status === "HOLD" && m.categoryId))).map(([s, l, danger]) => (
              <button key={s} formAction={setStatus.bind(null, s)} className={danger ? "btn-ghost" : "btn"}>{l}</button>))}
          </div>
        </form>
        <section className="card">
          <h2 className="text-lg">History</h2>
          <ul className="mt-2 space-y-2 text-sm">{logs.map((l) => <li key={l.id}><span className="text-slate">{l.at.toLocaleString("en-IN")}</span><br />{l.action}</li>)}</ul>
        </section>
      </aside>
    </div>
  );
}
