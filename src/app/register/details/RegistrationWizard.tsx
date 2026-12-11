"use client";
// Step 1 of the member journey — basic registration on one form, then a review screen, then "Confirm and send code"
// (step 2: the 6-digit code). Sections: about you (with optional disability status, consent-based), addresses
// (communication, correspondence, permanent — the last two can reuse the first), caste, work and MSME, email and consent.
// The mobile number is asked first, in its own section.
// Age comes from the date of birth. State drives the District list and the Caste list. Several roles may be chosen; the
// first chosen is the main role. MSME is asked only for roles that may run an enterprise.
// The draft is kept on this device only until the code is confirmed; it never holds a code, token or disability status.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Alert, FieldShell, Icon, SelectField, TextField, inputClass, cx } from "@/design/ui";
import { JoinShell, pillOutline, pillPrimary } from "@/components/JoinShell";
import { Checkbox } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { DobInput } from "@/components/DobInput";
import { ROLES } from "@/lib/bdp";
import { DISABILITY_CERT_STATUS, DISABILITY_TYPES, DISTRICTS, GENDERS, INDIAN_STATES, ageOf } from "@/lib/regform";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";

const DRAFT = "bdp-registration-draft-v4";
const PRIVATE_KEYS = ["disability", "disabilityType", "disabilityCert", "disabilityConsent"]; // never kept in the device draft
const MSME_ROLES = ["business", "professional", "artisan", "homemaker"];
const SECTIONS = [
  { key: "mobile", title: "Mobile number", lead: "We’ll send a 6-digit code to this number to confirm it." },
  { key: "personal", title: "About you", lead: "Your name as you’d like it on your membership, and your date of birth." },
  { key: "address", title: "Your addresses", lead: "Where we write to you. Correspondence and permanent addresses can be the same. They stay private." },
  { key: "caste", title: "Your caste", lead: "The list follows the state in your address for communication. Recorded as you declare it; verification is a separate step later." },
  { key: "profession", title: "Work and business", lead: "You can select more than one category. The first one you select is your main role." },
  { key: "contact", title: "Email and consent", lead: "Email is optional." },
] as const;
type SecKey = (typeof SECTIONS)[number]["key"];
type Kind = "comm" | "corr" | "perm";
const AK: Record<Kind, { state: string; district: string; l1: string; l2: string; l3: string; pin: string }> = {
  comm: { state: "state", district: "district", l1: "addressLine1", l2: "addressLine2", l3: "addressLine3", pin: "pin" },
  corr: { state: "corrState", district: "corrDistrict", l1: "corrLine1", l2: "corrLine2", l3: "corrLine3", pin: "corrPin" },
  perm: { state: "permState", district: "permDistrict", l1: "permLine1", l2: "permLine2", l3: "permLine3", pin: "permPin" },
};
const addrKeys = (k: Kind) => Object.values(AK[k]);
// Field order on the page, so the first error gets focus.
const ORDER = ["mobile", "fullName", "dob", "gender", "disability", "disabilityType", "disabilityCert", "disabilityConsent", ...addrKeys("comm"), ...addrKeys("corr"), ...addrKeys("perm"),
  "communityId", "professions", "msme", "udyam", "enterpriseCategory", "email", "consentTerms"];
const FOCUS: Record<string, string> = { communityId: "community", professions: "professions-first", msme: "msme-Yes", disability: "disability-Yes" };

function Section({ n, k, children }: { n: number; k: SecKey; children: ReactNode }) {
  const sx = SECTIONS[n];
  return (
    <section aria-labelledby={`sec-${k}`} id={`section-${k}`} className="grid scroll-mt-6 grid-cols-1 gap-5 border-t border-border-default pt-7 first:border-0 first:pt-0 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:pt-10" data-reg-section={k}>
      <div className="flex flex-col gap-1 lg:self-start">
        <h2 id={`sec-${k}`} className="text-[22px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[24px]"><span className="mr-2 text-text-tertiary">{n + 1}.</span>{sx.title}</h2>
        <p className="text-[15px] text-text-secondary">{sx.lead}</p>
      </div>
      {children}
    </section>
  );
}

function ErrorLine({ id, msg }: { id?: string; msg?: string }) {
  return msg ? <p id={id} className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{msg}</p> : null;
}

/** Accessible single choice shown as pills (real radio inputs). */
function Choice({ name, legend, hint, options, value, error, onChange, optional }: {
  name: string; legend: string; hint?: ReactNode; options: string[]; value: string; error?: string; onChange: (v: string) => void; optional?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${name}-err` : undefined} data-choice={name}>
      <legend className="t-label-m mb-1 flex w-full items-center justify-between text-text-primary">{legend}<span className="t-caption font-normal text-text-secondary">{optional ? "Optional" : "Required"}</span></legend>
      {hint && <p className="t-caption -mt-1 text-text-secondary">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o;
          return (
            <label key={o} className={cx("flex h-12 min-w-[96px] cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-[15px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-border-focus",
              on ? "border-action-primary bg-action-primary text-text-on-inverse" : "border-border-default bg-bg-surface text-text-primary hover:border-border-strong")}>
              <input type="radio" id={`${name}-${o}`} name={name} value={o} checked={on} onChange={() => onChange(o)} className="sr-only" />{o}
            </label>
          );
        })}
      </div>
      <ErrorLine id={`${name}-err`} msg={error} />
    </fieldset>
  );
}

function AddressFields({ kind, v, errors, set }: { kind: Kind; v: RegValues; errors: FieldErrors; set: (p: RegValues) => void }) {
  const f = AK[kind];
  const districts = DISTRICTS[v[f.state] ?? ""];
  const showLines = !!(v[f.district] ?? "").trim();
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2" data-address={kind}>
      <SelectField id={f.state} label="State" placeholder="Select state" options={INDIAN_STATES} value={v[f.state] ?? ""} error={errors[f.state]} className="[&_select]:h-14"
        onChange={(e) => set(kind === "comm" ? { state: e.target.value, district: "", communityId: "", communityName: "", communityOther: "" } : { [f.state]: e.target.value, [f.district]: "" })} />
      {v[f.state] ? (districts
        ? <SelectField id={f.district} label="District" placeholder="Select district" options={districts} value={v[f.district] ?? ""} error={errors[f.district]} className="[&_select]:h-14"
            onChange={(e) => set({ [f.district]: e.target.value })} />
        : <TextField id={f.district} label="District" value={v[f.district] ?? ""} error={errors[f.district]} className="[&_input]:h-14" onChange={(e) => set({ [f.district]: e.target.value })} />)
        : <div className="hidden md:block" />}
      {showLines && <>
        <fieldset className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-3" data-address-lines={kind}>
          <legend className="sr-only">Address</legend>
          <TextField id={f.l1} label="Door / Building" hint="House or flat number, building" autoComplete={kind === "comm" ? "address-line1" : "off"} maxLength={150} value={v[f.l1] ?? ""} error={errors[f.l1]} onChange={(e) => set({ [f.l1]: e.target.value })} />
          <TextField id={f.l2} label="Street / Locality" hint="Street, area or locality" autoComplete={kind === "comm" ? "address-line2" : "off"} maxLength={150} value={v[f.l2] ?? ""} error={errors[f.l2]} onChange={(e) => set({ [f.l2]: e.target.value })} />
          <TextField id={f.l3} label="Village / Town / City" autoComplete={kind === "comm" ? "address-level2" : "off"} maxLength={150} value={v[f.l3] ?? ""} error={errors[f.l3]} onChange={(e) => set({ [f.l3]: e.target.value })} />
        </fieldset>
        <TextField id={f.pin} label="PIN code" inputMode="numeric" autoComplete={kind === "comm" ? "postal-code" : "off"} maxLength={6} value={v[f.pin] ?? ""} error={errors[f.pin]}
          onChange={(e) => set({ [f.pin]: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
        <TextField id={`${kind}-country`} label="Country" required={false} value="India" readOnly disabled hint="Registration is open to residents of India." />
      </>}
    </div>
  );
}

function SameAs({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <div className="flex flex-col gap-3" data-same-as={id}>
      <h3 className="t-label-l text-text-primary">{label}</h3>
      <Checkbox name={id} checked={checked} onChange={onChange} label="Same as address for communication" />
    </div>
  );
}

const fmtAddr = (v: RegValues, k: Kind) => { const f = AK[k]; return [v[f.l1], v[f.l2], v[f.l3], v[f.district], v[f.state], v[f.pin], "India"].filter(Boolean).join(", "); };
const draftOf = (v: RegValues) => JSON.stringify({ v: Object.fromEntries(Object.entries(v).filter(([k]) => !PRIVATE_KEYS.includes(k))) });

export default function RegistrationWizard() {
  const [v, setV] = useState<RegValues>({ consentTerms: "on", corrSame: "on", permSame: "on" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [pending, start] = useTransition();
  const [loaded, setLoaded] = useState(false);
  const sent = useRef(false);

  useEffect(() => {
    try {
      ["bdp-registration-draft-v2", "bdp-registration-draft-v3"].forEach((k) => localStorage.removeItem(k));
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as { v?: RegValues } | null;
      if (d?.v) setV((p) => ({ ...p, ...d.v }));
    } catch {}
    setLoaded(true);
  }, []);
  // Saved only after the draft has been read, so the empty first render never overwrites it. Disability status is never saved.
  useEffect(() => { if (loaded) try { localStorage.setItem(DRAFT, draftOf(v)); } catch {} }, [v, loaded]);

  const clearErr = (...ks: string[]) => setErrors((e) => { const n = { ...e }; ks.forEach((k) => delete n[k]); return n; });
  const set = (patch: RegValues) => { setV((p) => ({ ...p, ...patch })); clearErr(...Object.keys(patch)); };
  const roles = (v.professions || "").split(",").filter(Boolean);
  const toggleRole = (k: string) => set({ professions: (roles.includes(k) ? roles.filter((r) => r !== k) : [...roles, k]).join(",") });
  const askMsme = roles.some((r) => MSME_ROLES.includes(r));

  const goTo = (id: string) => requestAnimationFrame(() => {
    const el = id === "consentTerms" ? document.querySelector<HTMLElement>("input[name=consentTerms]") : document.getElementById(FOCUS[id] ?? id);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  });
  const showErrors = (errs: FieldErrors) => {
    setErrors(errs);
    setReviewing(false);
    const first = ORDER.find((k) => errs[k]) ?? Object.keys(errs)[0];
    if (first) goTo(first);
  };

  async function review(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const errs = await validateRegistration(v, "all");
    if (v.consentTerms !== "on") errs.consentTerms = "Agree to the Terms and Privacy notice to continue.";
    if (Object.keys(errs).length) return showErrors(errs);
    setFormError("");
    setReviewing(true);
    requestAnimationFrame(() => { window.scrollTo({ top: 0 }); document.getElementById("review-title")?.focus({ preventScroll: true }); });
  }

  function confirm() {
    if (pending || sent.current) return; // one submission at a time
    sent.current = true;
    // The draft is cleared before the code is sent (a successful send navigates away) and restored on any error.
    try { localStorage.removeItem(DRAFT); } catch {}
    start(async () => {
      const r = await submitRegistration(v);
      sent.current = false;
      if (r) try { localStorage.setItem(DRAFT, draftOf(v)); } catch {}
      if (r?.errors) showErrors(r.errors);
      else if (r?.error) { setFormError(r.error); setReviewing(false); }
    });
  }

  const edit = (k: SecKey) => { setReviewing(false); requestAnimationFrame(() => document.getElementById(`section-${k}`)?.scrollIntoView({ block: "start" })); };
  const age = v.dob ? ageOf(v.dob) : null;
  const roleTitle = (k: string) => ROLES.find((r) => r.key === k)?.title ?? k;

  if (reviewing) {
    const rows: { k: SecKey; items: [string, string][] }[] = [
      { k: "mobile", items: [["Mobile", `+91 ${v.mobile}`]] },
      { k: "personal", items: [["Full name", v.fullName], ["Date of birth", v.dob ? new Date(v.dob).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""], ["Age", age !== null ? String(age) : ""], ["Gender", v.gender],
        ["Disability status", v.disability ? (v.disability === "Yes" ? ["Yes", v.disabilityType, v.disabilityCert, "consent given"].filter(Boolean).join(" · ") : v.disability) : "Not answered"]] },
      { k: "address", items: [["Address for communication", fmtAddr(v, "comm")], ["Correspondence address", v.corrSame === "on" ? "Same as address for communication" : fmtAddr(v, "corr")],
        ["Permanent address", v.permSame === "on" ? "Same as address for communication" : fmtAddr(v, "perm")]] },
      { k: "caste", items: [["Caste (declared)", v.communityId === "other" ? `${v.communityOther} (not in the list)` : v.communityName], ["Verification", "Not verified yet — a separate step after registration"]] },
      { k: "profession", items: [["Main role", roleTitle(roles[0])], ["Other roles", roles.slice(1).map(roleTitle).join(", ") || "None"],
        ...(askMsme ? [["MSME (Udyam) registered", v.msme === "Yes" ? `Yes · ${(v.udyam || "").toUpperCase()} · ${v.enterpriseCategory}` : "No"] as [string, string]] : [])] },
      { k: "contact", items: [["Email", v.email || "Not given"], ["Programme updates", v.consentComms === "on" ? "Yes" : "No"]] },
    ];
    return (
      <JoinShell wide tag="Registration" title="Check your" accent="details." headerLink={{ href: "/sign-in", label: "Sign in" }}
        lead="Check everything before we send the code. You can edit any section.">
        <div id="review" className="flex flex-col gap-7 lg:gap-8" data-reg-review>
          {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}
          <h2 id="review-title" tabIndex={-1} className="text-[22px] font-medium text-action-primary outline-none md:text-[24px]">Review your registration</h2>
          {rows.map(({ k, items }, i) => (
            <section key={k} className="grid grid-cols-1 gap-3 border-t border-border-default pt-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12" data-review-section={k}>
              <div className="flex items-start justify-between gap-3 lg:flex-col">
                <h3 className="t-label-l text-text-primary"><span className="mr-2 text-text-tertiary">{i + 1}.</span>{SECTIONS[i].title}</h3>
                <button type="button" onClick={() => edit(k)} className="t-label-m inline-flex items-center gap-1 text-text-accent hover:underline" data-edit={k}><Icon name="pencil" size={16} />Edit</button>
              </div>
              <dl className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
                {items.map(([label, val]) => <div key={label} className="flex flex-col gap-0.5"><dt className="t-caption text-text-secondary">{label}</dt><dd className="t-body-m break-words text-text-primary">{val || "—"}</dd></div>)}
              </dl>
            </section>
          ))}
          <div className="rounded-ds-lg bg-bg-subtle p-4 t-body-s text-text-secondary">
            By confirming, you declare that these details are true. Your caste and any MSME details are recorded as you declared them; they are verified separately and are never shown publicly. You agreed to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a>.
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-border-default pt-6 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={() => edit("mobile")} className={cx(pillOutline, "w-full sm:w-auto")}>Back to edit</button>
            <button type="button" onClick={confirm} disabled={pending} className={cx(pillPrimary, "w-full sm:w-auto sm:min-w-[260px]")} data-confirm>
              {pending ? "Sending…" : "Confirm and send code"}<Icon name="arrow-right" size={16} />
            </button>
          </div>
        </div>
      </JoinShell>
    );
  }

  return (
    <JoinShell wide tag="Registration" title="Register with" accent="BECCI." headerLink={{ href: "/sign-in", label: "Sign in" }}
      lead="One form, a quick review, then a 6-digit code to your mobile. Registering is free and is separate from BECCI membership, which you can apply for later.">
      <form onSubmit={review} noValidate className="flex flex-col gap-7 lg:gap-10" data-reg-form>
        {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}
        {Object.keys(errors).length > 1 && <p role="alert" className="t-body-s rounded-ds-md bg-status-error-bg px-3 py-2 text-status-error" data-reg-errors>{Object.keys(errors).length} fields need your attention.</p>}

        <Section n={0} k="mobile">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FieldShell id="mobile" label="Mobile number" error={errors.mobile} hint="The 6-digit code is sent here.">
              <div className={cx(inputClass(!!errors.mobile), "flex h-14 items-center gap-2 text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
                <span className="text-text-secondary">+91</span>
                <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={v.mobile ?? ""} aria-invalid={!!errors.mobile || undefined}
                  onChange={(e) => set({ mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="min-w-0 flex-1 bg-transparent outline-none" />
              </div>
            </FieldShell>
          </div>
        </Section>

        <Section n={1} k="personal">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <TextField id="fullName" label="Full name" autoComplete="name" autoCapitalize="words" value={v.fullName ?? ""} error={errors.fullName}
              onChange={(e) => set({ fullName: e.target.value })} className="md:col-span-2 [&_input]:h-14 [&_input]:text-lg" />
            <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
              <DobInput id="dob" label="Date of birth" value={v.dob ?? ""} error={errors.dob} onChange={(dob) => set({ dob })} />
              <div className="flex flex-col gap-2">
                <span id="age-label" className="t-label-m text-text-primary">Age</span>
                <output aria-labelledby="age-label" aria-live="polite" className={cx(inputClass(false), "flex h-14 items-center bg-bg-subtle text-lg text-text-primary")} data-age>{age !== null && age >= 0 ? age : "—"}</output>
                <span className="t-caption text-text-secondary">Auto</span>
              </div>
            </div>
            <SelectField id="gender" label="Gender" placeholder="Select gender" options={GENDERS} value={v.gender ?? ""} error={errors.gender}
              onChange={(e) => set({ gender: e.target.value })} className="[&_select]:h-14" />
            <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default p-4 md:col-span-2" data-disability>
              <Choice name="disability" legend="Do you have a disability?" optional options={["Yes", "No"]} value={v.disability ?? ""} error={errors.disability}
                hint="Asked only to find welfare schemes you may be eligible for. You can leave it unanswered. It is stored encrypted, seen only by authorised BECCI officers, and never shown on your public profile."
                onChange={(d) => set({ disability: d, ...(d === "No" ? { disabilityType: "", disabilityCert: "", disabilityConsent: "" } : {}) })} />
              {v.disability === "Yes" && <>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2" data-disability-details>
                  <SelectField id="disabilityType" label="Type of disability" placeholder="Select type" options={DISABILITY_TYPES} value={v.disabilityType ?? ""} error={errors.disabilityType}
                    hint="As listed in the RPwD Act, 2016." onChange={(e) => set({ disabilityType: e.target.value })} className="[&_select]:h-14" />
                  <SelectField id="disabilityCert" label="Disability certificate status" placeholder="Select status" options={DISABILITY_CERT_STATUS} value={v.disabilityCert ?? ""} error={errors.disabilityCert}
                    onChange={(e) => set({ disabilityCert: e.target.value })} className="[&_select]:h-14" />
                </div>
                <Checkbox name="disabilityConsent" checked={v.disabilityConsent === "on"} onChange={(c) => set({ disabilityConsent: c ? "on" : "" })}
                  label="I consent to BECCI recording my disability status to check welfare-scheme eligibility. I can withdraw this consent at any time." />
                <ErrorLine msg={errors.disabilityConsent} />
              </>}
              {v.disability && <button type="button" onClick={() => set({ disability: "", disabilityType: "", disabilityCert: "", disabilityConsent: "" })} className="t-caption w-fit text-text-accent hover:underline">Clear my answer</button>}
            </div>
          </div>
        </Section>

        <Section n={2} k="address">
          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-3"><h3 className="t-label-l text-text-primary">Address for communication</h3><AddressFields kind="comm" v={v} errors={errors} set={set} /></div>
            <div className="flex flex-col gap-4 border-t border-border-subtle pt-6">
              <SameAs id="corrSame" label="Correspondence address" checked={v.corrSame === "on"} onChange={(c) => set({ corrSame: c ? "on" : "" })} />
              {v.corrSame !== "on" && <AddressFields kind="corr" v={v} errors={errors} set={set} />}
            </div>
            <div className="flex flex-col gap-4 border-t border-border-subtle pt-6">
              <SameAs id="permSame" label="Permanent address" checked={v.permSame === "on"} onChange={(c) => set({ permSame: c ? "on" : "" })} />
              {v.permSame !== "on" && <AddressFields kind="perm" v={v} errors={errors} set={set} />}
            </div>
          </div>
        </Section>

        <Section n={3} k="caste">
          <div className="flex flex-col gap-3 md:max-w-[calc(50%-10px)]">
            <CommunityPicker label="Caste" note="Caste list as per the NCBC Central List of OBCs." state={v.state ?? ""} error={errors.communityId}
              value={{ id: v.communityId ?? "", name: v.communityName ?? "", other: v.communityOther ?? "" }}
              onChange={(c) => set({ communityId: c.id, communityName: c.name, communityOther: c.other })} />
          </div>
        </Section>

        <Section n={4} k="profession">
          <div className="flex flex-col gap-6">
            <fieldset className="flex flex-col gap-2" aria-describedby={errors.professions ? "professions-err" : "professions-hint"}>
              <legend className="t-label-m mb-1 flex w-full items-center justify-between text-text-primary">Your categories<span className="t-caption font-normal text-text-secondary">Select one or more</span></legend>
              <p id="professions-hint" className="sr-only">Choose one or more roles. The first role you choose is your main role.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLES.map((r, i) => {
                  const idx = roles.indexOf(r.key), on = idx >= 0;
                  return (
                    <label key={r.key} className={cx("relative flex min-h-16 cursor-pointer items-center gap-3 rounded-ds-lg border bg-bg-surface p-3 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-border-focus",
                      on ? "border-2 border-action-primary p-[11px]" : "border-border-default hover:border-border-strong")} data-profession={r.key}>
                      <input type="checkbox" id={i === 0 ? "professions-first" : undefined} name="professions" value={r.key} checked={on} onChange={() => toggleRole(r.key)} className="sr-only" />
                      <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", on ? "bg-action-primary text-text-on-inverse" : "bg-bg-subtle text-text-secondary")}><Icon name={on ? "check" : r.icon} size={20} /></span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m text-text-primary">{r.title}</span><span className="t-caption text-text-secondary">{r.description}</span></span>
                      {idx === 0 && <span className="t-caption shrink-0 rounded-full bg-bg-subtle px-2 py-0.5 text-text-primary" data-main-role>Main</span>}
                    </label>
                  );
                })}
              </div>
              <ErrorLine id="professions-err" msg={errors.professions} />
            </fieldset>
            {askMsme && (
              <div className="flex flex-col gap-4 rounded-ds-lg border border-border-default p-4" data-msme>
                <Choice name="msme" legend="Is your enterprise registered as an MSME (Udyam)?" options={["Yes", "No"]} value={v.msme ?? ""} error={errors.msme}
                  onChange={(m) => set({ msme: m, ...(m === "No" ? { udyam: "", enterpriseCategory: "" } : {}) })} />
                {v.msme === "Yes" && (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <TextField id="udyam" label="Udyam Registration Number" autoCapitalize="characters" autoComplete="off" maxLength={19} placeholder="UDYAM-TS-02-0012345" value={v.udyam ?? ""} error={errors.udyam}
                      hint="We check the format only. It is verified separately, later." onChange={(e) => set({ udyam: e.target.value.toUpperCase() })} />
                    <SelectField id="enterpriseCategory" label="Enterprise category" placeholder="Select category" options={["Micro", "Small", "Medium"]} value={v.enterpriseCategory ?? ""} error={errors.enterpriseCategory}
                      onChange={(e) => set({ enterpriseCategory: e.target.value })} />
                  </div>
                )}
              </div>
            )}
          </div>
        </Section>

        <Section n={5} k="contact">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <TextField id="email" label="Email" required={false} type="email" autoComplete="email" autoCapitalize="none" hint="For receipts and updates. You can add it later."
              value={v.email ?? ""} error={errors.email} onChange={(e) => set({ email: e.target.value })} className="[&_input]:h-14 [&_input]:text-lg" />
            <div className="flex flex-col gap-1 rounded-ds-lg bg-bg-subtle p-3 md:col-span-2">
              <Checkbox name="consentTerms" checked={v.consentTerms === "on"} onChange={(c) => set({ consentTerms: c ? "on" : "" })}
                label={<>I agree to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a></>} />
              {errors.consentTerms && <p className="t-caption flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
              <Checkbox name="consentComms" checked={v.consentComms === "on"} onChange={(c) => set({ consentComms: c ? "on" : "" })} label="Send me BECCI programme updates (optional)" />
            </div>
          </div>
        </Section>

        <div className="flex flex-col-reverse gap-4 border-t border-border-default pt-7 lg:flex-row lg:items-center lg:justify-between lg:pl-[308px]">
          <p className="text-center text-[14px] text-text-secondary lg:text-left">Already registered? <Link href="/sign-in" className="font-medium text-action-primary hover:underline">Sign in</Link></p>
          <button type="submit" disabled={pending} className={cx(pillPrimary, "w-full lg:w-auto lg:min-w-[240px]")} data-review-button>
            Review details<Icon name="arrow-right" size={16} />
          </button>
        </div>
      </form>
    </JoinShell>
  );
}
