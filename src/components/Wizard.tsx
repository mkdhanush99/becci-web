"use client";
import { useEffect, useMemo, useState } from "react";
import { DISTRICTS, INDIAN_STATES, ageOf, allSteps, docsFor, phase1Steps, phase2Steps, validateStep, type Field, type Step, type V } from "@/lib/regform";
import { STATES } from "@/lib/org";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BadgeCheck, ShieldCheck } from "lucide-react";

type Item = { step: Step; bi: number } | { step: { key: "biz_summary" | "review"; title: string; intro: string }; bi: number };
export type WizardProps = {
  phase: 1 | 2 | "all";
  initial: V;
  save: (values: V, stepKey: string) => Promise<string | null>; // returns error or null
  submit: (values: V) => Promise<string | null>;
  exit: (values: V) => void;
  submitLabel: string;
  canVerify?: boolean; // live Udyam/GST/CIN (needs a logged-in member)
};

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export default function Wizard({ phase, initial, save, submit, exit, submitLabel, canVerify }: WizardProps) {
  const [values, setValues] = useState<V>(initial);
  const [idx, setIdx] = useState(() => Number(initial._step ?? 0) || 0);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const reduce = useReducedMotion();

  // Navigation sequence: business-scoped steps repeat for each business, followed by a summary.
  const seq: Item[] = useMemo(() => {
    const steps = phase === 1 ? phase1Steps() : phase === 2 ? phase2Steps(values) : allSteps(values);
    const out: Item[] = [];
    const nBiz = Math.max(1, ((values.businesses as V[]) ?? []).length);
    let bizDone = false;
    for (const s of steps) {
      if (s.scope === "business") {
        if (bizDone) continue;
        bizDone = true;
        const bizSteps = steps.filter((x) => x.scope === "business");
        for (let i = 0; i < nBiz; i++) bizSteps.forEach((b) => out.push({ step: b, bi: i }));
        out.push({ step: { key: "biz_summary", title: "Your businesses", intro: "Add another enterprise you own, or continue." }, bi: 0 });
      } else out.push({ step: s, bi: 0 });
    }
    out.push({ step: { key: "review", title: "Review & submit", intro: "Check your details. Use Previous to edit anything." }, bi: 0 });
    return out;
  }, [phase, values]);

  const cur = seq[Math.min(idx, seq.length - 1)];
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [idx]);

  // Scoped getters/setters
  const scopeOf = (it: Item): V => ("scope" in it.step && it.step.scope === "business") ? (((values.businesses as V[]) ?? [])[it.bi] ?? {}) : values;
  const setScoped = (patch: V) => setValues((prev) => {
    const next = clone(prev);
    if ("scope" in cur.step && cur.step.scope === "business") {
      const list = ((next.businesses as V[]) ??= []);
      while (list.length <= cur.bi) list.push({});
      list[cur.bi] = { ...list[cur.bi], ...patch };
    } else Object.assign(next, patch);
    return next;
  });

  const markDone = (v: V, key: string) => ({ ...v, _done: Array.from(new Set([...(((v._done as string[]) ?? [])), key])), _step: idx });

  async function next() {
    if (cur.step.key === "biz_summary") { setIdx(idx + 1); return; }
    const errs = validateStep(cur.step as Step, values, cur.bi);
    setErrors(errs);
    if (errs.length) return;
    const v = markDone(values, cur.step.key);
    setBusy(true);
    const err = await save({ ...v, _step: idx + 1 }, cur.step.key);
    setBusy(false);
    if (err) { setErrors([err]); return; }
    setValues({ ...v, _step: idx + 1 });
    setIdx(idx + 1);
  }
  async function saveExit() {
    setBusy(true);
    await save({ ...values, _step: idx }, cur.step.key);
    setBusy(false);
    exit(values);
  }
  async function doSubmit() {
    setBusy(true); setErrors([]);
    const err = await submit(values);
    setBusy(false);
    if (err) setErrors(err.split("\n"));
  }
  function addBusiness() {
    const list = [...(((values.businesses as V[]) ?? [])), {}];
    const v = { ...values, businesses: list };
    setValues(v);
    const first = seq.findIndex((s) => "scope" in s.step && s.step.scope === "business");
    const perBiz = seq.filter((s) => "scope" in s.step && s.step.scope === "business" && s.bi === 0).length;
    setIdx(first + perBiz * (list.length - 1));
  }

  const total = seq.length;
  const scope = scopeOf(cur);
  return (
    <div className="mx-auto max-w-5xl pb-28">
      {/* Progress strip */}
      <div className="card mb-6 p-4 shadow-pop sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-navy font-display font-bold text-white">{String(idx + 1).padStart(2, "0")}</span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-ink">Step {idx + 1} of {total} <span className="text-teal">• {Math.round((idx / (total - 1)) * 100)}% completed</span></p>
              <p className="truncate text-xs text-slate">{phase === "all" ? "Membership application" : `Phase ${phase}`} · {cur.step.title}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EEFF] px-3 py-1 text-xs font-semibold text-ink"><span aria-hidden className="size-2 rounded-full bg-teal" />{busy ? "Saving…" : "Autosaved on this device"}</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((idx / (total - 1)) * 100)} aria-label="Application progress">
          <div className="h-full rounded-full bg-navy transition-[width] duration-500" style={{ width: `${Math.round((idx / (total - 1)) * 100)}%` }} /></div>
        <ol className="mt-3 flex gap-1 overflow-x-auto pb-1 text-[11px] font-semibold" aria-label="Application steps">
          {seq.map((it, i) => (
            <li key={`${it.step.key}-${it.bi}-${i}`} aria-current={i === idx ? "step" : undefined} className={`shrink-0 rounded-md px-2 py-1 ${i === idx ? "bg-tint text-navy" : i < idx ? "text-bluetext" : "text-stone"}`}>
              {i + 1}. {it.step.title}{i < idx && " ✓"}</li>))}
        </ol>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      <motion.section key={idx} className="card shadow-pop sm:p-8" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy font-display text-sm font-bold text-white">{idx + 1}</span>
            <div className="min-w-0">
              <h2 className="text-xl">{cur.step.title}{"scope" in cur.step && cur.step.scope === "business" && ((values.businesses as V[]) ?? []).length > 1 ? ` — Business ${cur.bi + 1}` : ""}</h2>
              <p className="mt-1 text-sm text-slate">{cur.step.intro}</p>
            </div>
          </div>
          <span className="shrink-0 rounded bg-[#E8EEFF] px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-navy">{cur.step.key === "review" ? "Final step" : cur.step.key === "documents" ? "Document vault" : `Step ${String(idx + 1).padStart(2, "0")}`}</span>
        </div>
        <p className="mt-3 text-xs text-slate"><span className="text-red-700">*</span> required</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {cur.step.key === "review" ? <Review values={values} phase={phase} />
            : cur.step.key === "biz_summary" ? <BizSummary values={values} onEdit={(i) => setIdx(seq.findIndex((s) => "scope" in s.step && s.step.scope === "business" && s.bi === i))} onAdd={addBusiness} />
            : cur.step.key === "documents" ? <Documents values={values} setValues={setValues} />
            : (cur.step as Step).fields.map((f) => (!f.showIf || f.showIf(scope, values)) &&
                <FieldInput key={f.name} f={f} v={scope} all={values} set={setScoped} canVerify={canVerify} />)}
        </div>

        {errors.length > 0 && <div role="alert" className="mt-5 rounded-md bg-red-50 p-3 text-sm text-red-800"><p className="font-semibold">Please fix the following:</p><ul className="mt-1 list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}

      </motion.section>
      </AnimatePresence>
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur print:hidden">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3">
            {idx > 0 && <button type="button" className="btn-ghost px-3 text-sm sm:px-5" onClick={() => { setErrors([]); setIdx(idx - 1); }}>← <span className="hidden sm:inline">Previous ({seq[idx - 1].step.title})</span><span className="sr-only sm:hidden">Previous</span></button>}
            <div className="ml-auto flex items-center gap-2">
              <button type="button" className="btn border border-[#C5D3F5] bg-[#E8EEFF] text-sm text-navy hover:bg-tint" onClick={saveExit} disabled={busy}>Save &amp; exit</button>
              {cur.step.key === "review"
                ? <button type="button" className="btn bg-deep text-sm" onClick={doSubmit} disabled={busy}>{busy ? "Please wait…" : submitLabel}</button>
                : <button type="button" className="btn bg-deep text-sm" onClick={next} disabled={busy}>{busy ? "Saving…" : <><span className="hidden sm:inline">Proceed to {seq[idx + 1]?.step.title ?? "next"}</span><span className="sm:hidden">Next</span> →</>}</button>}
            </div>
          </div>
        </div>
    </div>
  );
}

// ---------------------------------------------------------------- fields
function Label({ f, id }: { f: Field; id: string }) {
  return <label className="lbl" htmlFor={id}>{f.label}{f.required && <span className="text-red-700"> *</span>}</label>;
}

function FieldInput({ f, v, all, set, canVerify }: { f: Field; v: V; all: V; set: (p: V) => void; canVerify?: boolean }) {
  const id = `f-${f.name}`;
  const val = (v[f.name] ?? "") as string;
  const wrap = (child: React.ReactNode) => <div className={f.half ? "" : "sm:col-span-2"}>{child}{f.help && <p className="mt-1 text-xs text-slate">{f.help}</p>}</div>;
  const input = (type: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    wrap(<><Label f={f} id={id} /><input id={id} type={type} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value })} {...extra} /></>);

  switch (f.type) {
    case "text": return input("text");
    case "email": return input("email", { autoComplete: "email" });
    case "tel": return input("tel", { inputMode: "numeric", maxLength: 10, placeholder: "10-digit mobile" });
    case "number": return input("number", { min: 0 });
    case "date": return input("date", { max: new Date().toISOString().slice(0, 10) });
    case "textarea": return wrap(<><Label f={f} id={id} /><textarea id={id} rows={3} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value })} /></>);
    case "age": { const a = ageOf(all.dob); return wrap(<><Label f={f} id={id} /><input id={id} className="field bg-mist" readOnly value={a === null ? "" : `${a} years`} placeholder="Calculated from date of birth" /></>); }
    case "select": return wrap(<><Label f={f} id={id} /><select id={id} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value })}><option value="">Select</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select></>);
    case "addrState": return wrap(<><Label f={f} id={id} /><select id={id} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value })}><option value="">Select state</option>{INDIAN_STATES.map((o) => <option key={o}>{o}</option>)}</select></>);
    case "district": {
      const stateKey = f.name === "collegeDistrict" ? "collegeState" : "addrState";
      const list = DISTRICTS[String(v[stateKey] ?? "")] ?? [];
      return wrap(<><Label f={f} id={id} /><input id={id} list={`${id}-l`} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value })} placeholder={list.length ? "Start typing to search" : "Enter district"} /><datalist id={`${id}-l`}>{list.map((d) => <option key={d} value={d} />)}</datalist></>);
    }
    case "radio": case "cards": return wrap(<fieldset><legend className="lbl">{f.label}{f.required && <span className="text-red-700"> *</span>}</legend>
      <div className={f.type === "cards" ? "grid gap-2 sm:grid-cols-3" : "flex flex-wrap gap-2"}>
        {f.options!.map((o) => <label key={o} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm transition-colors ${f.type === "cards" ? "py-4 font-semibold" : ""} ${val === o ? "border-navy bg-navy text-white shadow-sm" : "border-line bg-white hover:border-navy hover:bg-canvas"} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold`}>
          <span aria-hidden className={`flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${val === o ? "border-white" : "border-stone"}`}>{val === o && <span className="size-1.5 rounded-full bg-white" />}</span>
          <input type="radio" name={id} className="sr-only" checked={val === o} onChange={() => set({ [f.name]: o })} />{f.optionLabels?.[o] ?? o}</label>)}
      </div></fieldset>);
    case "multi": { const arr = (v[f.name] as string[]) ?? []; return wrap(<fieldset><legend className="lbl">{f.label}{f.required && <span className="text-red-700"> *</span>}</legend>
      <div className="flex flex-wrap gap-2">{f.options!.map((o) => <label key={o} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors ${arr.includes(o) ? "border-navy bg-tint text-navy" : "border-line bg-white hover:border-navy"}`}>
        <input type="checkbox" className="size-4 accent-navy" checked={arr.includes(o)} onChange={(e) => set({ [f.name]: e.target.checked ? [...arr, o] : arr.filter((x) => x !== o) })} />{o}</label>)}</div></fieldset>); }
    case "pincode": return <PinField f={f} v={v} set={set} />;
    case "communityState": return wrap(<><Label f={f} id={id} /><select id={id} className="field" value={val} onChange={(e) => set({ [f.name]: e.target.value, communityId: "", communityName: "", communityBadge: "" })}><option value="">Select state</option>{Object.entries(STATES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><p className="mt-1 text-xs text-slate">Applications are open for Telangana and Andhra Pradesh.</p></>);
    case "community": return <CommunityField f={f} v={v} set={set} />;
    case "file": return wrap(<FileField f={f} kind={f.docKind!} v={v} set={set} />);
    case "verifyUdyam": case "verifyGst": case "verifyCin": return <VerifyField f={f} v={v} set={set} canVerify={canVerify} />;
    case "repeater": { const items = (v[f.name] as V[]) ?? []; const upd = (list: V[]) => set({ [f.name]: list });
      return wrap(<fieldset><legend className="lbl">{f.label}</legend>
        <div className="space-y-3">{items.map((it, i) => (
          <div key={i} className="rounded-lg border border-line bg-canvas p-3">
            <div className="mb-2 flex justify-between text-xs text-slate"><span>#{i + 1}</span><button type="button" className="text-red-800" onClick={() => upd(items.filter((_, j) => j !== i))}>Remove</button></div>
            <div className="grid gap-3 sm:grid-cols-2">{f.fields!.map((sf) => <FieldInput key={sf.name} f={sf} v={it} all={all} set={(p) => upd(items.map((x, j) => (j === i ? { ...x, ...p } : x)))} />)}</div>
          </div>))}
        </div>
        <button type="button" className="btn-ghost mt-2 text-sm" onClick={() => upd([...items, {}])}>+ {f.addLabel ?? "Add"}</button></fieldset>); }
    default: return null;
  }
}

function PinField({ f, v, set }: { f: Field; v: V; set: (p: V) => void }) {
  const [msg, setMsg] = useState("");
  async function lookup(pin: string) {
    if (!/^\d{6}$/.test(pin)) return;
    setMsg("Looking up PIN…");
    try {
      const [res] = await (await fetch(`https://api.postalpincode.in/pincode/${pin}`)).json();
      const po = res?.PostOffice?.[0];
      if (!po) { setMsg("PIN not found — please fill in manually."); return; }
      const st = INDIAN_STATES.find((s) => s.toLowerCase() === String(po.State).toLowerCase()) ?? po.State;
      set({ postOffice: v.postOffice || po.Name, district: v.district || po.District, addrState: v.addrState || st, mandal: v.mandal || po.Block || "", city: v.city || "" , country: v.country || "India" });
      setMsg(`Found: ${po.Name}, ${po.District}. Please check.`);
    } catch { setMsg("Lookup unavailable — please fill in manually."); }
  }
  return <div><Label f={f} id="f-pin" />
    <input id="f-pin" className="field" inputMode="numeric" maxLength={6} value={(v.pincode as string) ?? ""} onChange={(e) => { set({ pincode: e.target.value.replace(/\D/g, ""), country: v.country || "India" }); if (e.target.value.length === 6) lookup(e.target.value); }} />
    {msg && <p className="mt-1 text-xs text-slate">{msg}</p>}</div>;
}

type Opt = { id: number; name: string; badge: string };
function CommunityField({ f, v, set }: { f: Field; v: V; set: (p: V) => void }) {
  const state = String(v.commState ?? "");
  const [q, setQ] = useState(String(v.communityName ?? ""));
  const [opts, setOpts] = useState<Opt[]>([]);
  useEffect(() => {
    if (!state || q.length < 3 || q === v.communityName) { setOpts([]); return; }
    const t = setTimeout(() => fetch(`/api/communities?state=${state}&q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setOpts).catch(() => setOpts([])), 250);
    return () => clearTimeout(t);
  }, [state, q, v.communityName]);
  const other = v.communityId === "other";
  return <div className="relative">
    <Label f={f} id="f-comm" />
    <input id="f-comm" className="field" role="combobox" aria-expanded={opts.length > 0} aria-controls="comm-list" autoComplete="off" disabled={!state || other}
      placeholder={state ? "Type at least 3 letters" : "Select state first"} value={other ? "Others" : q} onChange={(e) => { setQ(e.target.value); set({ communityId: "", communityName: "", communityBadge: "" }); }} />
    {opts.length > 0 && <ul id="comm-list" role="listbox" className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-md border border-mist bg-white shadow-lg">
      {opts.map((o) => <li key={o.id} role="option" aria-selected={false}><button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-tint"
        onClick={() => { set({ communityId: String(o.id), communityName: o.name, communityBadge: o.badge }); setQ(o.name); setOpts([]); }}>{o.name}<span className="pill shrink-0">{o.badge}</span></button></li>)}
    </ul>}
    {v.communityBadge ? <p className="mt-1 text-sm text-teal">Classification: {String(v.communityBadge)}</p> : null}
    {other && <p className="mt-1 text-sm text-slate">Classification: Other / Pending verification</p>}
    <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={other} disabled={!state} onChange={(e) => { setQ(""); set(e.target.checked ? { communityId: "other", communityName: "", communityBadge: "Other / Pending Verification" } : { communityId: "", communityBadge: "" }); }} />Others — my community is not listed</label>
  </div>;
}

function FileField({ f, kind, v, set, allSet }: { f: Field; kind: string; v: V; set: (p: V) => void; allSet?: (p: V) => void }) {
  const [state, setState] = useState<"" | "uploading" | "error">("");
  const [msg, setMsg] = useState("");
  const current = v[f.name] as string | undefined;
  async function upload(file: File) {
    if (file.size > 5 * 1024 * 1024) { setState("error"); setMsg("File must be 5 MB or smaller."); return; }
    setState("uploading"); setMsg("");
    const fd = new FormData(); fd.append("file", file); fd.append("kind", kind); fd.append("label", f.label);
    const r = await fetch("/api/upload", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setState("error"); setMsg(j.error || "Upload failed."); return; }
    setState(""); setMsg(`Uploaded: ${file.name}`);
    set({ [f.name]: j.id }); allSet?.({ [kind]: j.id });
  }
  return <div><label className="lbl" htmlFor={`file-${kind}`}>{f.label}{f.required && <span className="text-red-700"> *</span>}</label>
    <input id={`file-${kind}`} type="file" accept="application/pdf,image/jpeg,image/png" className="field" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
    <p className={`mt-1 text-xs ${state === "error" ? "text-red-800" : "text-slate"}`}>{state === "uploading" ? "Uploading…" : msg || (current ? "✓ Uploaded" : "PDF, JPG or PNG · max 5 MB")}</p></div>;
}

function Documents({ values, setValues }: { values: V; setValues: (fn: (p: V) => V) => void }) {
  const docs = (values.docs as Record<string, string>) ?? {};
  const setDoc = (p: V) => setValues((prev) => ({ ...prev, docs: { ...((prev.docs as V) ?? {}), ...p } }));
  return <div className="overflow-hidden rounded-xl border border-line sm:col-span-2">
    <p className="th grid grid-cols-[1fr_auto] px-4 py-2"><span>Required record</span><span>Status</span></p>
    <div className="divide-y divide-line">
      {docsFor(values).map((d) => (
        <div key={d.kind} className="relative px-4 py-3 [&_.lbl]:pr-24">
          <span className={`absolute right-4 top-3 ${docs[d.kind] ? "pill-teal" : d.required ? "pill-red" : "pill"}`}>{docs[d.kind] ? "Uploaded" : d.required ? "Pending" : "Optional"}</span>
          <FileField kind={d.kind} f={{ name: d.kind, label: d.label, type: "file", required: d.required }} v={docs} set={setDoc} />
        </div>))}
    </div>
    <p className="border-t border-line bg-canvas px-4 py-3 text-xs text-slate">PDF, JPG or PNG · max 5 MB each. Documents are stored securely and seen only by the BECCI Secretariat.</p>
  </div>;
}

function VerifyField({ f, v, set, canVerify }: { f: Field; v: V; set: (p: V) => void; canVerify?: boolean }) {
  const kind = f.type === "verifyUdyam" ? "udyam" : f.type === "verifyGst" ? "gst" : "cin";
  const valueKey = f.name;
  const statusKey = `${kind}Status`, dataKey = `${kind}Data`;
  const [busy, setBusy] = useState(false);
  const value = String(v[valueKey] ?? "");
  const status = v[statusKey] as string | undefined;
  const data = v[dataKey] as [string, string][] | undefined;
  async function verify() {
    setBusy(true);
    const r = await fetch("/api/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, value }) });
    const j = await r.json().catch(() => ({ status: "Verification Failed", error: "Network error" }));
    setBusy(false);
    // Only fill empty fields; applicant reviews and can edit everything.
    const pre: V = {};
    for (const [k, val] of Object.entries((j.prefill as V) ?? {})) if (val && !v[k]) pre[k] = val;
    set({ ...pre, [statusKey]: j.status ?? "Verification Failed", [dataKey]: j.fields ?? null, [`${kind}Error`]: j.error ?? "" });
  }
  const colour = status === "Verified" ? "text-teal" : status ? "text-red-800" : "text-slate";
  return <div className="sm:col-span-2 rounded-xl border border-line bg-canvas p-4">
    <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-bluetext"><ShieldCheck size={14} aria-hidden />Government registry check</p>
    <label className="lbl" htmlFor={`v-${kind}`}>{f.label}{f.required && <span className="text-red-700"> *</span>}</label>
    <input id={`v-${kind}`} className="field uppercase" value={value} onChange={(e) => set({ [valueKey]: e.target.value.toUpperCase().trim(), [statusKey]: "", [dataKey]: null, [`${kind}Error`]: "" })}
      placeholder={kind === "udyam" ? "UDYAM-TS-00-0000000" : kind === "gst" ? "36AAAAA0000A1Z5" : "U12345TS2020PTC123456"} maxLength={kind === "udyam" ? 19 : kind === "gst" ? 15 : 21} />
    {f.help && <p className="mt-1 text-xs text-slate">{f.help}</p>}
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <button type="button" className="btn-teal" disabled={!canVerify || busy || !value} onClick={verify}>{busy ? "Verifying…" : "Verify and fetch details"}</button>
      {status === "Verified" ? <span className="pill-gold"><BadgeCheck size={14} aria-hidden />Verified</span> : <span className={`text-sm font-semibold ${colour}`}>{status || "Not verified"}</span>}
    </div>
    {v[`${kind}Error`] ? <p className="mt-1 text-sm text-red-800">{String(v[`${kind}Error`])} You can continue — our team will verify manually.</p> : null}
    {data && <dl className="mt-3 grid gap-x-6 gap-y-2 rounded-lg border border-line bg-white p-3 text-sm sm:grid-cols-2">{data.filter(([, x]) => x).map(([k, x]) => <div key={k}><dt className="text-slate">{k}</dt><dd>{x}</dd></div>)}</dl>}
  </div>;
}

// ---------------------------------------------------------------- summary screens
function BizSummary({ values, onEdit, onAdd }: { values: V; onEdit: (i: number) => void; onAdd: () => void }) {
  const list = (values.businesses as V[]) ?? [];
  return <div className="space-y-3 sm:col-span-2">
    {list.map((b, i) => <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-line p-4">
      <div><p className="font-semibold">{String(b.name || `Business ${i + 1}`)}</p><p className="text-xs text-slate">{[b.constitution, b.industry, b.udyamStatus && `Udyam: ${b.udyamStatus}`, b.gstStatus && `GST: ${b.gstStatus}`].filter(Boolean).join(" · ")}</p></div>
      <button type="button" className="btn-ghost text-sm" onClick={() => onEdit(i)}>Edit</button></div>)}
    <button type="button" className="btn-ghost" onClick={onAdd}>+ Add another business</button>
  </div>;
}

const show = (x: unknown) => Array.isArray(x) ? x.join(", ") : typeof x === "object" && x ? "" : String(x ?? "");
function Review({ values, phase }: { values: V; phase: 1 | 2 | "all" }) {
  const steps = (phase === 1 ? phase1Steps() : phase === 2 ? phase2Steps(values) : allSteps(values)).filter((s) => s.key !== "documents");
  const block = (title: string, fields: Field[], v: V) => {
    const rows = fields.filter((f) => (!f.showIf || f.showIf(v, values)) && !["file", "repeater", "info"].includes(f.type))
      .map((f) => [f.label, f.type === "community" ? (v.communityId === "other" ? `${v.otherCommunity} (pending verification)` : `${v.communityName ?? ""} — ${v.communityBadge ?? ""}`)
        : f.type === "age" ? `${ageOf(values.dob) ?? ""}` : f.type === "communityState" ? (STATES as Record<string, string>)[String(v[f.name])] ?? "" : f.optionLabels ? f.optionLabels[String(v[f.name])] ?? show(v[f.name]) : show(v[f.name])] as const).filter(([, x]) => x);
    return <div key={title} className="sm:col-span-2"><h3 className="border-b border-line pb-1 text-[11px] font-bold uppercase tracking-wider text-bluetext">{title}</h3>
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{rows.map(([k, x]) => <div key={k}><dt className="text-slate">{k}</dt><dd className="break-words">{x}</dd></div>)}</dl></div>;
  };
  return <div className="space-y-6 sm:col-span-2">
    {steps.flatMap((s) => s.scope === "business"
      ? ((values.businesses as V[]) ?? []).map((b, i) => block(`${s.title}${((values.businesses as V[]) ?? []).length > 1 ? ` — Business ${i + 1}` : ""}`, s.fields, b))
      : [block(s.title, s.fields, values)])}
    {phase !== 1 && <p className="text-sm text-slate">Documents uploaded: {Object.keys((values.docs as V) ?? {}).length}</p>}
    {phase === "all" && <p className="rounded-md bg-teal/10 p-3 text-sm text-teal">When you submit, we’ll send an OTP to {String(values.mobile)}. After verification you’ll receive your temporary registration ID and your application goes for review.</p>}
  </div>;
}
