import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { EDITABLE_STATUSES, FEATURES, STATUS, fmtTemp } from "@/lib/org";
import { completion, docsFor, isBusinessFlow } from "@/lib/regform";
import { chooseCategory } from "./actions";
import { ArrowRight, BadgeCheck, Building2, CircleCheck, Clock, FileText } from "lucide-react";
import Symbol3D from "@/components/Symbol3D";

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
  const stages = [["Phase 1", "Application started"], ["Submitted", "Sent to Secretariat"], ["Verification", "Documents & community check"], ["Approved", "Choose category"], ["Active", "Full member access"]];
  const docTone = (st?: string) => st === "VERIFIED" ? "pill-gold" : st && ["REJECTED", "REUPLOAD"].includes(st) ? "pill-red" : st ? "pill" : "pill text-slate";
  const verified = (x?: string) => !!x && x.startsWith("Verified");
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-navy text-white shadow-pop">
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 size-96 rounded-full bg-horizon/25 blur-3xl" />
        <div className="relative flex flex-col gap-6 p-5 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${bad ? "bg-red-500/20 text-red-100" : "bg-teal/25 text-[#9CF0E0]"}`}>
              <span aria-hidden className={`size-2 rounded-full ${bad ? "bg-red-300" : "bg-[#71ECD8]"}`} />{st.label}</span>
            <h1 className="mt-3 break-words text-2xl text-white sm:text-3xl">{m.name}</h1>
            <p className="mt-1 break-all font-mono text-sm tracking-wider text-lift">{m.memberNo ? `Membership no. ${m.memberNo}` : `Temporary ID ${fmtTemp(m.tempNo)}`}{m.appRef && ` · ${m.appRef}`}</p>
            <p className="mt-3 max-w-2xl text-sm text-tint">{st.msg}</p>
          </div>
          <div className="flex shrink-0 items-center gap-4 rounded-xl bg-white/10 p-4 backdrop-blur">
            <Symbol3D dark className="h-20 w-32" />
            <div><p className="font-display text-3xl font-extrabold">{pct}%</p><p className="text-xs text-tint">profile complete</p></div>
          </div>
        </div>
        {m.statusNote && <p className="relative mx-5 mb-5 rounded-lg bg-white/10 p-3 text-sm sm:mx-8"><b>Note from BECCI:</b> {m.statusNote}</p>}
        <div className="relative flex flex-wrap gap-2 border-t border-white/10 px-5 py-4 sm:px-8">
          {editable && <Link href="/app/register" className="btn bg-white text-navy hover:bg-tint">{m.status === "TEMPORARY" ? (pct > 40 ? "Continue Phase 2" : "Start Phase 2") : "Update & resubmit application"}</Link>}
          {m.appRef && <Link href="/app/acknowledgement" className="btn border border-white/25 bg-transparent hover:bg-white/10">Download acknowledgement</Link>}
          <Link href="/app/profile" className="btn border border-white/25 bg-transparent hover:bg-white/10">Edit profile & privacy</Link>
        </div>
      </section>

      {!bad && step >= 0 && <section className="card">
        <p className="kicker">Application lifecycle</p>
        <h2 className="mt-1 text-lg">Where your membership stands</h2>
        <ol className="mt-4 grid gap-2 sm:grid-cols-5">
          {stages.map(([l, d], i) => (
            <li key={l} className={`relative overflow-hidden rounded-lg p-3 ${i === step ? "bg-tint" : "bg-canvas"}`}>
              <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${i <= step ? "bg-teal" : "bg-line"}`} />
              <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate">Stage {i + 1}
                {i < step ? <CircleCheck size={16} className="text-teal" aria-label="done" /> : i === step ? <Clock size={16} className="text-navy" aria-label="current" /> : null}</span>
              <span className={`mt-1 block font-display text-sm font-bold ${i <= step ? "text-navy" : "text-slate"}`}>{l}</span>
              <span className="block text-xs text-slate">{d}</span>
            </li>))}
        </ol>
      </section>}
      {m.status === "APPROVED" && (
        <section className="card">
          <h2 className="text-lg">Choose your membership category</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {cats.map((c) => (
              <form key={c.id} action={chooseCategory} className="rounded-xl border border-line p-4">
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
          <p className="kicker">Document dossier</p>
          <h2 className="mt-1 text-lg">Documents</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {required.map((r) => { const d = byKind[r.kind]; return (
              <li key={r.kind} className="flex items-center gap-3 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-navy"><FileText size={18} aria-hidden /></span>
                <span className="min-w-0 flex-1">{r.label}{r.required && <span className="text-red-700"> *</span>}</span>
                <span className={`${docTone(d?.status)} shrink-0`}>{d?.status === "VERIFIED" && <BadgeCheck size={14} aria-hidden />}{d ? DOC_STATUS[d.status] : "Not uploaded"}</span>
              </li>); })}
          </ul>
          {editable && <Link href="/app/register" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-bluetext">Upload documents <ArrowRight size={16} aria-hidden /></Link>}
        </section>
        <section className="card">
          <p className="kicker">Enterprises</p>
          <h2 className="mt-1 text-lg">Business profiles</h2>
          <ul className="mt-3 space-y-3 text-sm">{businesses.map((b, i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-line p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-navy text-white"><Building2 size={18} aria-hidden /></span>
              <div className="min-w-0">
                <p className="break-words font-display font-bold text-navy">{b.name || `Business ${i + 1}`}</p>
                {b.constitution && <p className="text-xs text-slate">{b.constitution}</p>}
                <p className="mt-2 flex flex-wrap gap-2">
                  {b.udyamStatus && <span className={verified(b.udyamStatus) ? "pill-gold" : "pill"}>{verified(b.udyamStatus) && <BadgeCheck size={14} aria-hidden />}Udyam: {b.udyamStatus}</span>}
                  {b.gstStatus && <span className={verified(b.gstStatus) ? "pill-gold" : "pill"}>{verified(b.gstStatus) && <BadgeCheck size={14} aria-hidden />}GST: {b.gstStatus}</span>}
                </p>
              </div>
            </li>))}
            {!businesses.length && <li className="rounded-xl border border-dashed border-line p-4 text-slate">No business profiles yet.</li>}</ul>
          {editable && isBusinessFlow(reg) && <Link href="/app/register" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-bluetext">{businesses.length ? "Add or update business" : "Add a business"} <ArrowRight size={16} aria-hidden /></Link>}
        </section>
      </div>
    </div>
  );
}
