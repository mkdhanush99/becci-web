"use client";
// Registration — bare minimum, one question per screen: name → mobile → email → community (+ terms, ticked by default) → code.
// Everything else (profession, details, presence, KYC/KYB) comes after sign-in. The draft is kept on this device only
// until the code is confirmed; it never holds a code or token.
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Alert, Button, FieldShell, Icon, SelectField, inputClass, cx } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { CommunityPicker } from "@/components/CommunityPicker";
import { INDIAN_STATES } from "@/lib/regform";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";

const DRAFT = "bdp-registration-draft-v2";
const SCREENS = [
  { key: "fullName", title: "What’s your name?", lead: "As you’d like it on your Digital Passport." },
  { key: "mobile", title: "Your mobile number", lead: "We’ll send a 6-digit code to confirm it. It stays private." },
  { key: "email", title: "Your email", lead: "For receipts and updates on your membership. It stays private." },
  { key: "community", title: "Your community", lead: "Recorded as declared for membership. Never shown on your Passport." },
] as const;
const LAST = SCREENS.length - 1;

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
    <div className="bdp min-h-screen">
      <FlowTopBar phase={1} mobileTitle={`${step + 1} of ${SCREENS.length}`} progress={((step + 1) / SCREENS.length) * 100} showSave={false}
        onBack={step > 0 ? () => go(step - 1) : undefined} backHref="/register" />
      <FlowColumn overline={`${step + 1} of ${SCREENS.length}`} title={s.title} lead={s.lead}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-reg-step={s.key}>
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
            <div className="flex flex-col gap-1">
              <Checkbox name="consentTerms" checked={v.consentTerms === "on"} onChange={(c) => set("consentTerms", c ? "on" : "")}
                label={<>I agree to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a></>} />
              {errors.consentTerms && <p className="t-caption flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
              <Checkbox name="consentComms" checked={v.consentComms === "on"} onChange={(c) => set("consentComms", c ? "on" : "")} label="Send me BECCI programme updates (optional)" />
            </div>
          )}

          <div className="flex items-center gap-3">
            {step > 0 && <Button type="button" variant="secondary" onClick={() => go(step - 1)} className="hidden md:inline-flex">Back</Button>}
            <Button type="submit" icon="arrow-right" disabled={pending} className="flex-1 md:flex-none">{step < LAST ? "Continue" : pending ? "Sending…" : "Send code"}</Button>
          </div>
          {step === 0 && <p className="t-body-s text-text-secondary">Already registered? <a href="/sign-in" className="text-text-accent hover:underline">Sign in</a></p>}
        </form>
      </FlowColumn>
    </div>
  );
}
