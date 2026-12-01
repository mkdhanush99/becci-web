"use client";
import { useActionState } from "react";
import { checkVerification, type VerifyKind, type VerifyState } from "@/app/admin/(console)/verify/actions";

const META: Record<VerifyKind, { label: string; placeholder: string; cost: string; max: number }> = {
  cin: { label: "Company CIN", placeholder: "U94110TS2026NPL222589", cost: "₹1.50", max: 21 },
  gst: { label: "GSTIN", placeholder: "36AAAAA0000A1Z5", cost: "₹2.00", max: 15 },
  udyam: { label: "Udyam number", placeholder: "UDYAM-TS-00-0000000", cost: "₹2.40", max: 19 },
};

export default function VerifyCheck({ kind, memberId = "", defaultValue = "", compareNames = [] }: { kind: VerifyKind; memberId?: string; defaultValue?: string; compareNames?: string[] }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(checkVerification.bind(null, kind), null);
  const r = state?.result, meta = META[kind];
  const norm = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");
  const nameMatch = r && r.people.length && compareNames.some(Boolean)
    ? r.people.some((p) => compareNames.some((n) => n && norm(p).includes(norm(n).slice(0, 6)))) : null;
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="memberId" value={memberId} />
        <div className="min-w-60 flex-1"><label className="lbl" htmlFor={`v-${kind}`}>{meta.label}</label>
          <input id={`v-${kind}`} name="value" defaultValue={defaultValue} required maxLength={meta.max} className="field uppercase" placeholder={meta.placeholder} /></div>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="fresh" value="1" />Skip cache (charged)</label>
        <button className="btn" disabled={pending}>{pending ? "Checking…" : `Verify (${meta.cost})`}</button>
      </form>
      {state?.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      {r && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg">{r.title}</h3>
            <span className={`pill ${r.active ? "bg-teal/10 text-teal" : "bg-red-50 text-red-800"}`}>{r.status || "Status unknown"}</span>
            <span className="text-xs text-slate">{state.cached ? "From cache" : "Live"} · {new Date(state.at!).toLocaleString("en-IN")}</span>
          </div>
          {nameMatch !== null && <p className={`text-sm ${nameMatch ? "text-teal" : "text-red-800"}`}>{nameMatch ? `✓ Applicant/representative appears in ${r.peopleLabel.toLowerCase()}.` : `⚠ Applicant/representative not found in ${r.peopleLabel.toLowerCase()} — check authorisation.`}</p>}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {r.fields.filter(([, v]) => v).map(([k, v]) => <div key={k} className={k.match(/address|place|Nature|NIC/i) ? "sm:col-span-2" : ""}><dt className="text-slate">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {r.people.length > 0 && <div><p className="lbl">{r.peopleLabel}</p><ul className="list-disc pl-5 text-sm">{r.people.map((p) => <li key={p}>{p}</li>)}</ul></div>}
        </div>)}
    </div>
  );
}
