import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { STATUS, classification, fmtTemp } from "@/lib/org";
import { STEPS, ageOf, completion, docsFor, isBusinessFlow, type Field, type V } from "@/lib/regform";
import { setDocStatus, setStatus, verifyCommunity } from "../../actions";
import VerifyCheck from "@/components/VerifyCheck";

const ACTIONS: [string, string, boolean][] = [
  ["UNDER_VERIFICATION", "Start verification", false], ["CLARIFICATION", "Ask for clarification", true], ["DOCS_REQUIRED", "Request documents", true],
  ["RECOMMENDED", "Recommend for approval", false], ["APPROVED", "Approve", false], ["REJECTED", "Reject", true],
  ["HOLD", "Suspend", true], ["ACTIVE", "Reactivate (after suspension)", false], ["CANCELLED", "Cancel membership", true],
];
const DOC_STATUS: Record<string, string> = { UPLOADED: "Uploaded", UNDER_REVIEW: "Under review", VERIFIED: "Verified", REJECTED: "Rejected", REUPLOAD: "Re-upload required" };
const show = (x: unknown) => (Array.isArray(x) ? x.join(", ") : typeof x === "object" && x ? "" : String(x ?? ""));

function Answers({ fields, v, all }: { fields: Field[]; v: V; all: V }) {
  const rows = fields.filter((f) => (!f.showIf || f.showIf(v, all)) && !["file", "verifyUdyam", "verifyGst", "verifyCin", "info", "communityState", "community"].includes(f.type))
    .map((f) => {
      if (f.type === "repeater") return [f.label, ((v[f.name] as V[]) ?? []).map((it) => Object.values(it).filter(Boolean).join(" · ")).join(" | ")] as const;
      if (f.type === "age") return [f.label, String(ageOf(all.dob) ?? "")] as const;
      return [f.label, show(v[f.name])] as const;
    }).filter(([, x]) => x);
  if (!rows.length) return <p className="text-sm text-slate">No answers.</p>;
  return <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{rows.map(([k, x]) => <div key={k}><dt className="text-slate">{k}</dt><dd className="break-words">{x}</dd></div>)}</dl>;
}

export default async function MemberDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const m = await db.member.findUnique({ where: { id }, include: { community: true, category: true } });
  if (!m) notFound();
  const d = JSON.parse(m.data);
  const reg: V = d.reg ?? {};
  const [docs, logs] = await Promise.all([
    db.document.findMany({ where: { memberId: id }, orderBy: { createdAt: "desc" } }),
    db.auditLog.findMany({ where: { target: { contains: id } }, orderBy: { at: "desc" }, take: 50 }),
  ]);
  const cv = d.communityVerification as { central: string; state: string; note: string; at: string } | undefined;
  const businesses = (reg.businesses as V[]) ?? [];
  const steps = STEPS.filter((s) => s.key !== "documents" && s.key !== "declaration" && (!s.showIf || s.showIf(reg)));
  const required = docsFor(reg);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <section className="card">
          <p className="font-mono text-xs text-slate">{m.memberType} · {fmtTemp(m.tempNo)}{m.appRef && ` · ${m.appRef}`} · registered {m.createdAt.toLocaleString("en-IN")}</p>
          <h1 className="text-2xl">{m.name}</h1>
          <p className="mt-1 flex flex-wrap gap-2"><span className="pill">{STATUS[m.status]?.label}</span><span className="pill">{m.profession || "—"}</span><span className="pill">{completion(reg)}% complete</span>{m.category && <span className="pill">{m.category.name}</span>}</p>
          {m.statusNote && <p className="mt-3 text-sm text-slate">Last note: {m.statusNote}</p>}
          <p className="mt-2 text-sm">{(reg.kyc as V)?.verified || (d.kyc as V)?.verified ? <span className="text-teal">✓ Aadhaar (DigiLocker) verified · ref {String((reg.kyc as V)?.ref ?? "").slice(-6)}</span> : <span className="text-slate">Aadhaar verification: not used (manual registration)</span>}</p>
        </section>

        <section className="card">
          <h2 className="text-lg">Community verification</h2>
          {m.community
            ? <p className="mt-2">{m.community.name} · {m.community.state} · <b>{classification(m.community)}</b> <span className="text-sm text-slate">(list reference: {m.community.reference})</span></p>
            : <p className="mt-2 text-red-800">Not in list — applicant entered “{String(reg.otherCommunity ?? "")}”. Pending verification; not classified as OBC until verified.</p>}
          <p className="mt-1 text-sm text-slate">Certificate: {String(reg.certAvailable ?? "—")}{reg.certNo ? ` · No. ${reg.certNo}` : ""}{reg.certAuthority ? ` · ${reg.certAuthority}` : ""}</p>
          {m.recognitionBasis && <p className="mt-1 text-sm text-slate">Basis recorded at approval: {m.recognitionBasis}</p>}
          <form action={verifyCommunity.bind(null, m.id)} className="mt-4 grid gap-3 sm:grid-cols-3">
            {(["central", "state"] as const).map((k) => <div key={k}><label className="lbl" htmlFor={`cv-${k}`}>{k === "central" ? "Central OBC list" : "State BC/OBC list"}</label>
              <select id={`cv-${k}`} name={k} defaultValue={cv?.[k] ?? "Pending"} className="field"><option>Pending</option><option>Verified</option><option>Not on list</option></select></div>)}
            <div><label className="lbl" htmlFor="cv-note">Note</label><input id="cv-note" name="note" defaultValue={cv?.note ?? ""} className="field" /></div>
            <button className="btn sm:col-span-3 sm:w-fit">Save community verification</button>
          </form>
          {cv && <p className="mt-2 text-xs text-slate">Last saved {new Date(cv.at).toLocaleString("en-IN")}</p>}
        </section>

        {steps.filter((s) => s.scope !== "business").map((s) => (
          <section key={s.key} className="card"><h2 className="mb-3 text-lg">{s.title}</h2><Answers fields={s.fields} v={reg} all={reg} /></section>))}

        {isBusinessFlow(reg) && businesses.map((b, i) => (
          <section key={i} className="card space-y-4">
            <h2 className="text-lg">Business {i + 1}: {String(b.name ?? "")}</h2>
            <p className="text-sm text-slate">Applicant-side checks: Udyam {String(b.udyamStatus || "—")} · GST {String(b.gstStatus || "—")} · CIN {String(b.cinStatus || "—")}</p>
            {steps.filter((s) => s.scope === "business").map((s) => <div key={s.key}><h3 className="kicker mb-2">{s.title}</h3><Answers fields={s.fields} v={b} all={reg} /></div>)}
            <div className="space-y-4 border-t border-mist pt-4">
              <h3 className="kicker">Admin verification (IDSpay)</h3>
              {b.udyam ? <VerifyCheck kind="udyam" memberId={m.id} defaultValue={String(b.udyam)} /> : null}
              {b.gstin ? <VerifyCheck kind="gst" memberId={m.id} defaultValue={String(b.gstin)} compareNames={[m.name, ...((b.promoters as V[]) ?? []).map((p) => String(p.name ?? ""))]} /> : null}
              {b.cin ? <VerifyCheck kind="cin" memberId={m.id} defaultValue={String(b.cin)} compareNames={[m.name, ...((b.partners as V[]) ?? []).map((p) => String(p.name ?? ""))]} /> : null}
            </div>
          </section>))}

        <section className="card">
          <h2 className="text-lg">Documents</h2>
          <ul className="mt-3 divide-y divide-mist">
            {required.filter((r) => r.required && !docs.some((x) => x.kind === r.kind)).map((r) => <li key={r.kind} className="py-2 text-sm text-red-800">Missing required: {r.label}</li>)}
            {docs.map((doc) => (
              <li key={doc.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a href={`/api/doc?f=${doc.file}`} target="_blank" rel="noreferrer" className="font-semibold text-bluetext">{doc.label || doc.kind} ↗</a>
                  <span className="pill">{DOC_STATUS[doc.status]}</span>
                </div>
                {doc.note && <p className="text-xs text-slate">Note: {doc.note}</p>}
                <form className="mt-2 flex flex-wrap gap-2">
                  <input name="note" placeholder="Note (for reject / re-upload)" className="field max-w-xs" />
                  <button formAction={setDocStatus.bind(null, doc.id, "VERIFIED")} className="btn text-sm">Verify</button>
                  <button formAction={setDocStatus.bind(null, doc.id, "REUPLOAD")} className="btn-ghost text-sm">Re-upload</button>
                  <button formAction={setDocStatus.bind(null, doc.id, "REJECTED")} className="btn-ghost text-sm">Reject</button>
                </form>
              </li>))}
            {!docs.length && <li className="py-2 text-sm text-slate">No documents uploaded.</li>}
          </ul>
        </section>
      </div>

      <aside className="space-y-6">
        <form className="space-y-3 rounded-2xl bg-navy p-5 text-white shadow-pop sm:p-6 lg:sticky lg:top-8 [&_.lbl]:text-tint">
          <p className="text-[11px] font-bold uppercase tracking-wider text-lift">Secretariat action</p>
          <h2 className="text-lg text-white">Decision</h2>
          {err && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{err}</p>}
          <input type="hidden" name="id" value={m.id} />
          <label className="lbl" htmlFor="note">Note / reason (shown to applicant)</label>
          <textarea id="note" name="note" rows={3} className="field" />
          <div className="grid gap-2">
            {ACTIONS.filter(([s]) => s !== m.status && (s !== "ACTIVE" || (m.status === "HOLD" && m.categoryId))).map(([s, l, danger]) => (
              <button key={s} formAction={setStatus.bind(null, s)} className={danger ? "btn border border-white/25 bg-transparent hover:bg-white/10" : "btn bg-white text-navy hover:bg-tint"}>{l}</button>))}
          </div>
          <p className="break-all text-xs text-tint">Mobile {m.mobile} · {m.email}</p>
          <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-lift hover:text-white">← Applications</Link>
        </form>
        <section className="card">
          <h2 className="text-lg">History</h2>
          <ul className="mt-2 space-y-2 text-sm">{logs.map((l) => <li key={l.id}><span className="text-slate">{l.at.toLocaleString("en-IN")}</span><br />{l.action}</li>)}</ul>
        </section>
      </aside>
    </div>
  );
}
