import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { EDITABLE_STATUSES, FEATURES, STATUS, fmtTemp } from "@/lib/org";
import { completion, docsFor, isBusinessFlow } from "@/lib/regform";
import { chooseCategory } from "./actions";

const DOC_STATUS: Record<string, string> = { UPLOADED: "Uploaded", UNDER_REVIEW: "Under review", VERIFIED: "Verified", REJECTED: "Rejected", REUPLOAD: "Re-upload required" };
const FLOW = ["TEMPORARY", "SUBMITTED", "UNDER_VERIFICATION", "APPROVED", "ACTIVE"];

export default async function Dashboard() {
  const m = await requireMember();
  const reg = JSON.parse(m.data).reg ?? {};
  const st = STATUS[m.status] ?? STATUS.TEMPORARY;
  const pct = completion(reg);
  const editable = EDITABLE_STATUSES.includes(m.status);
  const step = FLOW.indexOf(["CLARIFICATION", "DOCS_REQUIRED", "RECOMMENDED"].includes(m.status) ? "UNDER_VERIFICATION" : m.status);
  const bad = ["REJECTED", "HOLD", "CANCELLED", "EXPIRED"].includes(m.status);
  const [docs, cats] = await Promise.all([
    db.document.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" } }),
    m.status === "APPROVED" ? db.category.findMany() : Promise.resolve([]),
  ]);
  const required = docsFor(reg);
  const byKind = Object.fromEntries(docs.map((d) => [d.kind, d]));
  const businesses = (reg.businesses ?? []) as { name?: string; constitution?: string; udyamStatus?: string; gstStatus?: string }[];
  return (
    <div className="space-y-6">
      <section className={`card border-l-4 ${bad ? "border-l-red-700" : m.status === "ACTIVE" ? "border-l-teal" : "border-l-horizon"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="break-all text-sm font-semibold uppercase tracking-wide text-slate">{m.memberNo ? `Membership no. ${m.memberNo}` : `Temporary ID ${fmtTemp(m.tempNo)}`}{m.appRef && ` · ${m.appRef}`}</p>
            <h1 className="mt-1 text-2xl">{st.label}</h1>
          </div>
          <div className="text-right"><p className="font-display text-3xl font-extrabold text-navy">{pct}%</p><p className="text-xs text-slate">profile complete</p></div>
        </div>
        <p className="mt-2 text-slate">{st.msg}</p>
        {m.statusNote && <p className="mt-3 rounded-md bg-tint p-3 text-sm"><b>Note from BECCI:</b> {m.statusNote}</p>}
        {!bad && step >= 0 && <ol className="mt-6 grid grid-cols-5 gap-2 text-[11px] sm:text-sm">
          {["Phase 1", "Submitted", "Verification", "Approved", "Active"].map((l, i) => <li key={l} className={`border-t-4 pt-2 ${i <= step ? "border-teal font-semibold text-navy" : "border-mist text-stone"}`}>{l}</li>)}</ol>}
        <div className="mt-6 flex flex-wrap gap-2">
          {editable && <Link href="/app/register" className="btn">{m.status === "TEMPORARY" ? (pct > 40 ? "Continue Phase 2" : "Start Phase 2") : "Update & resubmit application"}</Link>}
          {m.appRef && <Link href="/app/acknowledgement" className="btn-ghost">Download acknowledgement</Link>}
          <Link href="/app/profile" className="btn-ghost">Edit profile & privacy</Link>
        </div>
      </section>

      {m.status === "APPROVED" && (
        <section className="card">
          <h2 className="text-lg">Choose your membership category</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {cats.map((c) => (
              <form key={c.id} action={chooseCategory} className="rounded-lg border border-mist p-4">
                <input type="hidden" name="categoryId" value={c.id} />
                <p className="font-display font-bold text-navy">{c.name}</p>
                <p className="text-sm text-slate">{c.fee ? `₹${c.fee.toLocaleString("en-IN")}` : "Fee to be announced"}</p>
                <ul className="mt-2 text-sm text-slate">{c.features.split(",").filter(Boolean).map((f) => <li key={f}>✓ {FEATURES[f] ?? f}</li>)}</ul>
                <button className="btn mt-3 w-full">Select</button>
              </form>))}
          </div>
        </section>)}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="text-lg">Documents</h2>
          <ul className="mt-3 divide-y divide-mist text-sm">
            {required.map((r) => { const d = byKind[r.kind]; return (
              <li key={r.kind} className="flex items-center justify-between gap-2 py-2">
                <span>{r.label}{r.required && <span className="text-red-700"> *</span>}</span>
                <span className={`pill ${d?.status === "VERIFIED" ? "bg-teal/10 text-teal" : d && ["REJECTED", "REUPLOAD"].includes(d.status) ? "bg-red-50 text-red-800" : ""}`}>{d ? DOC_STATUS[d.status] : "Not uploaded"}</span>
              </li>); })}
          </ul>
          {editable && <Link href="/app/register" className="mt-3 inline-block text-sm font-semibold text-bluetext">Upload documents →</Link>}
        </section>
        <section className="card">
          <h2 className="text-lg">Business profiles</h2>
          <ul className="mt-3 space-y-2 text-sm">{businesses.map((b, i) => (
            <li key={i} className="rounded-md border border-mist p-3"><p className="font-semibold">{b.name || `Business ${i + 1}`}</p>
              <p className="text-xs text-slate">{[b.constitution, b.udyamStatus && `Udyam: ${b.udyamStatus}`, b.gstStatus && `GST: ${b.gstStatus}`].filter(Boolean).join(" · ")}</p></li>))}
            {!businesses.length && <li className="text-slate">No business profiles yet.</li>}</ul>
          {editable && isBusinessFlow(reg) && <Link href="/app/register" className="mt-3 inline-block text-sm font-semibold text-bluetext">{businesses.length ? "Add or update business →" : "Add a business →"}</Link>}
        </section>
      </div>
    </div>
  );
}
