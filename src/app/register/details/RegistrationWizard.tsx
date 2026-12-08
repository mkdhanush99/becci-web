"use client";
// Registration — bare minimum, one question per screen: name → mobile → email → community (+ terms, ticked by default) → code.
// Everything else (profession, details, presence, KYC/KYB) comes after sign-in. The draft is kept on this device only
// until the code is confirmed; it never holds a code or token.
// Layout: public-site membership form — cream page, BECCI logo, large light headline, white form card, pill actions.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Alert, FieldShell, Icon, Logo, SelectField, inputClass, cx } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { INDIAN_STATES } from "@/lib/regform";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";

const DRAFT = "bdp-registration-draft-v2";
const SCREENS = [
  { key: "fullName", label: "Name", title: "What’s your name?", lead: "Your full name as you’d like it on your membership." },
  { key: "mobile", label: "Mobile", title: "Your mobile number", lead: "We’ll send a 6-digit code to confirm it. It stays private." },
  { key: "email", label: "Email", title: "Your email", lead: "For receipts and updates on your membership. It stays private." },
  { key: "community", label: "Community", title: "Your community", lead: "Recorded as declared for membership. It is never shown publicly." },
] as const;
const LAST = SCREENS.length - 1;

const pill = "ds-motion inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[13px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap disabled:pointer-events-none disabled:opacity-40";
const pillPrimary = cx(pill, "bg-action-primary text-text-on-inverse hover:bg-action-primary-hover");
const pillOutline = cx(pill, "border border-action-primary text-action-primary hover:bg-bg-muted");

export default function RegistrationWizard() {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<RegValues>({ consentTerms: "on" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as { v?: RegValues; step?: number } | null;
      if (d?.v) { setV({ consentTerms: "on", ...d.v }); setStep(Math.min(d.step ?? 0, LAST)); }
    } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ v, step })); } catch {} }, [v, step]);
  useEffect(() => { input.current?.focus(); }, [step]);

  const set = (k: string, val: string) => { setV((p) => ({ ...p, [k]: val })); if (errors[k]) setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };
  const go = (n: number) => { setStep(n); setErrors({}); setFormError(""); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const errs = await validateRegistration(v, (step + 1) as 1 | 2 | 3 | 4);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    if (step < LAST) return go(step + 1);
    setFormError("");
    // The draft is cleared before the code is sent (a successful send navigates away) and restored on any error.
    try { localStorage.removeItem(DRAFT); } catch {}
    start(async () => {
      const r = await submitRegistration(v);
      if (r) try { localStorage.setItem(DRAFT, JSON.stringify({ v, step })); } catch {}
      if (r?.errors) {
        setErrors(r.errors);
        if (r.errors.fullName) setStep(0); else if (r.errors.mobile) setStep(1); else if (r.errors.email) setStep(2);
      } else if (r?.error) setFormError(r.error);
    });
  }

  const s = SCREENS[step];
  const err = errors[s.key] ?? (step === LAST ? errors.communityId : undefined);
  return (
    <div className="bdp flex min-h-screen flex-col bg-bg-page font-onest text-text-primary">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-4 md:px-8">
          <Link href="/register" aria-label="BECCI membership"><Logo className="h-7 w-[114px]" /></Link>
          <Link href="/sign-in" className="t-label-m text-action-primary hover:underline">Sign in</Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 gap-6 px-4 py-8 md:px-8 md:py-14 lg:grid-cols-[1fr_520px] lg:gap-16 lg:py-20">
        {/* Intro */}
        <section className="flex min-w-0 flex-col gap-4 md:gap-5 lg:pt-4">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-action-primary/30 bg-bg-surface py-1 pl-1 pr-3 text-[12px] font-medium text-action-primary">
            <span className="rounded-full bg-action-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-on-inverse">Membership</span>
            Application form
          </span>
          <h1 className="max-w-[600px] text-[32px] font-normal leading-[1.08] tracking-[-0.02em] text-action-primary md:text-[52px] lg:text-[56px]">
            Become a<br /><span className="text-text-accent">BECCI member.</span>
          </h1>
          <span className="hidden h-0.5 w-12 bg-signature-gold md:block" aria-hidden />
          <p className="hidden max-w-[480px] text-[17px] md:block leading-relaxed text-text-secondary">Four short questions, one at a time. We confirm your mobile with a 6-digit code and your application goes to BECCI.</p>
          <ol className="mt-2 hidden max-w-[420px] flex-col lg:flex" aria-label="Registration steps">
            {SCREENS.map((x, i) => (
              <li key={x.key} className={cx("flex items-center gap-4 border-t border-border-default py-4 last:border-b", i === step ? "text-action-primary" : "text-text-secondary")}>
                <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                  i < step ? "bg-action-primary text-text-on-inverse" : i === step ? "border-2 border-signature-gold text-action-primary" : "border border-border-strong")}>
                  {i < step ? <Icon name="check" size={16} /> : i + 1}
                </span>
                <span className={cx("text-[15px]", i === step && "font-semibold")}>{x.label}</span>
                {i === LAST && <span className="ml-auto text-[12px] text-text-tertiary">then a 6-digit code</span>}
              </li>
            ))}
          </ol>
        </section>

        {/* Form card */}
        <section className="h-fit min-w-0 rounded-[20px] border border-border-default bg-bg-surface p-5 shadow-[0_1px_2px_rgba(16,54,92,0.04),0_12px_32px_-12px_rgba(16,54,92,0.12)] md:p-10">
          <div className="mb-6 flex items-center gap-3">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">Step {step + 1} of {SCREENS.length}</span>
            <span className="flex flex-1 gap-1.5" aria-hidden>
              {SCREENS.map((x, i) => <span key={x.key} className={cx("h-1 flex-1 rounded-full", i <= step ? "bg-signature-gold" : "bg-bg-muted")} />)}
            </span>
          </div>
          <h2 className="text-[26px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[30px]">{s.title}</h2>
          <p className="mt-2 text-[15px] text-text-secondary">{s.lead}</p>

          <form onSubmit={submit} noValidate className="mt-7 flex flex-col gap-6" data-reg-step={s.key}>
            {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}
            {step === LAST ? (
              <div className="flex flex-col gap-5">
                <SelectField id="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={v.state ?? ""} error={errors.state} className="[&_select]:h-14"
                  onChange={(e) => { set("state", e.target.value); setV((p) => ({ ...p, state: e.target.value, communityId: "", communityName: "", communityOther: "" })); }} />
                <CommunityPicker state={v.state ?? ""} error={errors.communityId}
                  value={{ id: v.communityId ?? "", name: v.communityName ?? "", other: v.communityOther ?? "" }}
                  onChange={(c) => { setV((p) => ({ ...p, communityId: c.id, communityName: c.name, communityOther: c.other })); if (errors.communityId) setErrors((e) => { const n = { ...e }; delete n.communityId; return n; }); }} />
              </div>
            ) : (
              <FieldShell id={s.key} label={step === 0 ? "Full name" : step === 1 ? "Mobile number" : "Email"} error={err}>
                {step === 1 ? (
                  <div className={cx(inputClass(!!err), "flex h-14 items-center gap-2 text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
                    <span className="text-text-secondary">+91</span>
                    <input ref={input} id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={v.mobile ?? ""} aria-invalid={!!err || undefined}
                      onChange={(e) => set("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))} className="min-w-0 flex-1 bg-transparent outline-none" />
                  </div>
                ) : (
                  <input ref={input} id={s.key} name={s.key} type={step === 2 ? "email" : "text"} autoComplete={step === 2 ? "email" : "name"} autoCapitalize={step === 0 ? "words" : "none"}
                    value={v[s.key] ?? ""} aria-invalid={!!err || undefined} onChange={(e) => set(s.key, e.target.value)} className={cx(inputClass(!!err), "h-14 w-full text-lg")} />
                )}
              </FieldShell>
            )}

            {step === LAST && (
              <div className="flex flex-col gap-1 rounded-ds-lg bg-bg-subtle p-3">
                <Checkbox name="consentTerms" checked={v.consentTerms === "on"} onChange={(c) => set("consentTerms", c ? "on" : "")}
                  label={<>I agree to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a></>} />
                {errors.consentTerms && <p className="t-caption flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
                <Checkbox name="consentComms" checked={v.consentComms === "on"} onChange={(c) => set("consentComms", c ? "on" : "")} label="Send me BECCI programme updates (optional)" />
              </div>
            )}

            <div className="flex items-center gap-3">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className={pillOutline}><Icon name="arrow-left" size={16} />Back</button>}
              <button type="submit" disabled={pending} className={cx(pillPrimary, "flex-1")}>
                {step < LAST ? "Continue" : pending ? "Sending…" : "Send code"}<Icon name="arrow-right" size={16} />
              </button>
            </div>
            {step === 0 && <p className="text-center text-[14px] text-text-secondary">Already registered? <Link href="/sign-in" className="font-medium text-action-primary hover:underline">Sign in</Link></p>}
          </form>
        </section>
      </main>
    </div>
  );
}
