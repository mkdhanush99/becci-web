"use client";
import { useActionState, useEffect, useState } from "react";
import { submitApplication } from "./actions";
import { SECTORS, STATES } from "@/lib/org";

type Opt = { id: number; name: string; badge: string };

function F({ label, name, type = "text", required, ...rest }: { label: string; name: string; type?: string; required?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label className="lbl" htmlFor={name}>{label}{required && <span className="text-red-700"> *</span>}</label><input id={name} name={name} type={type} required={required} className="field" {...rest} /></div>;
}
function Sel({ label, name, opts, required, ...rest }: { label: string; name: string; opts: string[]; required?: boolean } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <div><label className="lbl" htmlFor={name}>{label}{required && <span className="text-red-700"> *</span>}</label>
    <select id={name} name={name} required={required} className="field" {...(rest.value === undefined ? { defaultValue: "" } : {})} {...rest}><option value="" disabled>Select</option>{opts.map((o) => <option key={o}>{o}</option>)}</select></div>;
}
function Checks({ label, name, opts }: { label: string; name: string; opts: string[] }) {
  return <fieldset><legend className="lbl">{label}</legend><div className="flex flex-wrap gap-2">
    {opts.map((o) => <label key={o} className="flex min-h-11 items-center gap-2 rounded-md border border-mist bg-white px-3 text-sm"><input type="checkbox" name={name} value={o} />{o}</label>)}
  </div></fieldset>;
}
function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return <section className="card"><h2 className="text-lg"><span className="mr-2 text-teal">{n}</span>{title}</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div></section>;
}

export default function JoinForm({ refToken = "" }: { refToken?: string }) {
  const [err, action, pending] = useActionState(submitApplication, null);
  const [type, setType] = useState("INDIVIDUAL");
  const [inBiz, setInBiz] = useState("");
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<Opt[]>([]);
  const [picked, setPicked] = useState<Opt | null>(null);
  const [notListed, setNotListed] = useState(false);
  const [addr, setAddr] = useState({ postOffice: "", district: "", addrState: "" });
  const [pinMsg, setPinMsg] = useState("");
  const [biz, setBiz] = useState({ udyam: "", enterpriseName: "", nature: "", constitution: "", yearEst: "", bizAddress: "", products: "" });
  const [udyamMsg, setUdyamMsg] = useState("");
  const setB = (k: keyof typeof biz) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setBiz({ ...biz, [k]: e.target.value });

  async function fetchUdyam() {
    setUdyamMsg("Fetching from Udyam…");
    const r = await fetch("/api/udyam", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ udyam: biz.udyam }) });
    const j = await r.json();
    if (!r.ok) { setUdyamMsg(j.error); return; }
    const year = (j.incorporationDate.match(/\d{4}/) || [""])[0];
    const known = ["Proprietorship", "Partnership", "LLP", "Private Limited", "Public Limited"].find((c) => j.constitution.toLowerCase().startsWith(c.toLowerCase().slice(0, 6)));
    setBiz({ ...biz, enterpriseName: j.enterpriseName, nature: j.majorActivity, constitution: known || biz.constitution, yearEst: year || biz.yearEst,
      bizAddress: [j.address, j.district, j.state].filter(Boolean).join(", "), products: j.nic || biz.products });
    setUdyamMsg(`Filled from Udyam (${[j.enterpriseType, j.majorActivity].filter(Boolean).join(" · ")}). Please check and edit if needed.`);
  }

  useEffect(() => {
    if (!state || q.length < 3 || picked?.name === q) { setOpts([]); return; }
    const t = setTimeout(() => fetch(`/api/communities?state=${state}&q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setOpts), 250);
    return () => clearTimeout(t);
  }, [state, q, picked]);

  async function lookupPin(pin: string) {
    if (!/^\d{6}$/.test(pin)) return;
    setPinMsg("Looking up PIN…");
    try {
      const [res] = await (await fetch(`https://api.postalpincode.in/pincode/${pin}`)).json();
      const po = res?.PostOffice?.[0];
      if (po) { setAddr({ postOffice: po.Name, district: po.District, addrState: po.State }); setPinMsg(""); }
      else setPinMsg("PIN not found — please fill in manually.");
    } catch { setPinMsg("Lookup unavailable — please fill in manually."); }
  }

  return (
    <form action={action} className="space-y-6">
      {refToken && <input type="hidden" name="ref" value={refToken} />}
      <Section n="A" title="Membership & applicant details">
        <fieldset className="sm:col-span-2"><legend className="lbl">Membership type *</legend><div className="flex gap-2">
          {[["INDIVIDUAL", "Individual"], ["BUSINESS", "Business"]].map(([v, l]) => (
            <label key={v} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-md border font-semibold ${type === v ? "border-navy bg-navy text-white" : "border-mist bg-white"}`}>
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />{l}</label>))}
        </div></fieldset>
        <F label={type === "BUSINESS" ? "Full name of representative" : "Full name"} name="name" required maxLength={120} autoComplete="name" />
        <F label="Date of birth" name="dob" type="date" required max={new Date().toISOString().slice(0, 10)} />
        <Sel label="Gender (optional)" name="gender" opts={["Female", "Male", "Other", "Prefer not to say"]} />
        <F label="Father's / spouse's name (optional)" name="relation" />
        <F label="Occupation / profession" name="occupation" required />
        <F label="Mobile number" name="mobile" type="tel" required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} placeholder="10-digit mobile" autoComplete="tel-national" />
        <F label="Email" name="email" type="email" required autoComplete="email" />
        <F label="Photograph (optional, JPG/PNG)" name="photo" type="file" accept="image/jpeg,image/png" />
      </Section>

      <Section n="B" title="Address">
        <F label="House / door no." name="house" required />
        <F label="Street" name="street" />
        <F label="Locality" name="locality" />
        <div><F label="PIN code" name="pincode" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} onBlur={(e) => lookupPin(e.target.value)} />{pinMsg && <p className="mt-1 text-sm text-slate">{pinMsg}</p>}</div>
        <F label="Post office" name="postOffice" value={addr.postOffice} onChange={(e) => setAddr({ ...addr, postOffice: e.target.value })} />
        <F label="Town / city / village" name="city" required />
        <F label="District" name="district" required value={addr.district} onChange={(e) => setAddr({ ...addr, district: e.target.value })} />
        <F label="State / UT" name="addrState" required value={addr.addrState} onChange={(e) => setAddr({ ...addr, addrState: e.target.value })} />
        <F label="Country" name="country" defaultValue="India" />
      </Section>

      <Section n="C" title="Caste / community">
        <div><label className="lbl" htmlFor="state">State *</label>
          <select id="state" name="state" required className="field" value={state} onChange={(e) => { setState(e.target.value); setPicked(null); setQ(""); }}>
            <option value="" disabled>Select state</option>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="relative">
          <label className="lbl" htmlFor="community">Caste / community *</label>
          <input id="community" className="field" disabled={!state || notListed} value={q} autoComplete="off" role="combobox" aria-expanded={opts.length > 0}
            placeholder={state ? "Type at least 3 letters" : "Select state first"} onChange={(e) => { setQ(e.target.value); setPicked(null); }} />
          <input type="hidden" name="communityId" value={picked?.id ?? ""} />
          {opts.length > 0 && (
            <ul role="listbox" className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-md border border-mist bg-white shadow-lg">
              {opts.map((o) => <li key={o.id} role="option" aria-selected={false}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-tint" onClick={() => { setPicked(o); setQ(o.name); setOpts([]); }}>
                  {o.name}<span className="pill shrink-0">{o.badge}</span></button></li>)}
            </ul>)}
          {picked && <p className="mt-1 text-sm text-teal">Classification: {picked.badge}</p>}
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={notListed} onChange={(e) => { setNotListed(e.target.checked); setPicked(null); setQ(""); }} />I can&apos;t find my community</label>
          {notListed && <input name="otherCommunity" required className="field mt-2" placeholder="Enter your community name (verified manually)" />}
        </div>
        <div className="sm:col-span-2"><F label="Caste / community certificate (PDF/JPG/PNG, max 5 MB)" name="certificate" type="file" required accept="application/pdf,image/jpeg,image/png" /></div>
      </Section>

      <Section n="D" title="Business information">
        <fieldset className="sm:col-span-2"><legend className="lbl">Are you currently engaged in business? *</legend><div className="flex gap-2">
          {[["yes", "Yes"], ["no", "No"]].map(([v, l]) => <label key={v} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-md border font-semibold ${inBiz === v ? "border-navy bg-navy text-white" : "border-mist bg-white"}`}>
            <input type="radio" name="inBusiness" value={v} required checked={inBiz === v} onChange={() => setInBiz(v)} className="sr-only" />{l}</label>)}
        </div></fieldset>
        {inBiz === "yes" && <>
          <div className="sm:col-span-2 rounded-lg bg-tint p-4">
            <label className="lbl" htmlFor="udyam">Udyam number (optional — fills the details below)</label>
            <div className="flex gap-2">
              <input id="udyam" name="udyam" className="field uppercase" placeholder="UDYAM-TS-00-0000000" value={biz.udyam} onChange={setB("udyam")} />
              <button type="button" className="btn-teal shrink-0" onClick={fetchUdyam} disabled={!/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/i.test(biz.udyam.trim())}>Fetch</button>
            </div>
            {udyamMsg && <p className="mt-2 text-sm text-slate" role="status">{udyamMsg}</p>}
          </div>
          <F label="Enterprise / business name" name="enterpriseName" required value={biz.enterpriseName} onChange={setB("enterpriseName")} />
          <F label="Nature of business" name="nature" value={biz.nature} onChange={setB("nature")} />
          <Sel label="Constitution" name="constitution" opts={["Proprietorship", "Partnership", "LLP", "Private Limited", "Public Limited", "Section 8 / Society / Trust", "Other"]} value={biz.constitution} onChange={setB("constitution")} />
          <F label="Year established" name="yearEst" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={biz.yearEst} onChange={setB("yearEst")} />
          <F label="Business address" name="bizAddress" value={biz.bizAddress} onChange={setB("bizAddress")} />
          <Sel label="Industry / sector" name="sector" opts={SECTORS} />
          <F label="Products & services" name="products" value={biz.products} onChange={setB("products")} />
          <F label="Number of employees" name="employees" type="number" min={0} />
          <F label="Website / social links" name="website" />
          <F label="GSTIN (optional)" name="gstin" maxLength={15} />
          <F label="CIN / LLPIN (optional)" name="cin" />
          <div className="sm:col-span-2"><label className="lbl" htmlFor="bizDesc">Business description</label><textarea id="bizDesc" name="bizDesc" rows={3} className="field" /></div>
          <F label="Logo / brochure (optional)" name="logo" type="file" accept="application/pdf,image/jpeg,image/png" />
        </>}
        {inBiz === "no" && <>
          <Sel label="Current status" name="currentStatus" required opts={["Aspiring entrepreneur", "Student", "Salaried professional", "Other"]} />
          <Sel label="Do you intend to start a business?" name="intends" opts={["Yes", "Maybe", "No"]} />
          <Sel label="Preferred sector" name="prefSector" opts={SECTORS} />
          <F label="Proposed investment (optional)" name="investment" placeholder="e.g. ₹5 lakh" />
          <F label="Preferred business location" name="prefLocation" />
          <F label="Business idea (optional)" name="idea" />
          <div className="sm:col-span-2"><Checks label="Interested in" name="interestIn" opts={["Training", "Finance", "Mentoring", "Business partnerships"]} /></div>
        </>}
      </Section>

      {type === "BUSINESS" && (
        <Section n="E" title="Business representative">
          <F label="Representative name" name="repName" required />
          <Sel label="Role" name="repRole" required opts={["Proprietor", "Partner", "Director", "Authorised representative"]} />
          <div className="sm:col-span-2"><F label="Authorisation document (if not proprietor/partner/director)" name="authDoc" type="file" accept="application/pdf,image/jpeg,image/png" /></div>
        </Section>
      )}

      <Section n={type === "BUSINESS" ? "F" : "E"} title="Communication & interests">
        <div className="sm:col-span-2"><Checks label="Preferred channels" name="channels" opts={["SMS", "Email", "WhatsApp", "Phone call"]} /></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="whatsappConsent" value="yes" />I agree to receive updates on WhatsApp</label>
        <div className="sm:col-span-2"><Checks label="Areas of interest" name="interests" opts={["Government schemes", "Finance & loans", "Networking", "Marketplace", "Training", "Startups & innovation", "Exports", "Tenders"]} /></div>
      </Section>

      <section className="card space-y-3">
        <h2 className="text-lg">Declaration & consent</h2>
        {[["c_accuracy", "The information I have given is accurate."], ["c_verify", "I consent to verification of my documents."], ["c_terms", "I accept the membership terms and privacy policy."], ["c_comms", "I consent to receive communication and notifications."]].map(([n, l]) => (
          <label key={n} className="flex items-start gap-3 text-sm"><input type="checkbox" name={n} required className="mt-1 size-4" />{l}</label>))}
      </section>

      {err && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      <button className="btn w-full sm:w-auto" disabled={pending}>{pending ? "Submitting…" : "Submit & verify mobile"}</button>
      <p className="text-sm text-slate">Next, we&apos;ll send an OTP to your mobile. OTP verification makes you a Temporary Member — membership becomes active only after verification and approval.</p>
    </form>
  );
}
