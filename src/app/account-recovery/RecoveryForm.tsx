"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, ButtonLink, TextField, TrustNote } from "@/design/ui";
import { FlowActions } from "@/design/flow";
import { requestRecovery } from "../register/actions";

function Submit() {
  const { pending } = useFormStatus();
  return <Button type="submit" icon={pending ? undefined : "arrow-right"} disabled={pending}>{pending ? "Submitting…" : "Submit request"}</Button>;
}

export default function RecoveryForm() {
  const [s, action] = useActionState(requestRecovery, null);
  if (s?.ok) return (
    <div className="flex flex-col gap-6">
      <Alert tone="success" title="Request received">A BECCI officer will review it and contact you. We will never ask for your OTP, Aadhaar or bank details.</Alert>
      <ButtonLink href="/sign-in" variant="secondary" className="self-start">Back to sign in</ButtonLink>
    </div>
  );
  const e = s?.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-6 md:gap-8">
      {e.form && <Alert tone="error" title="We couldn’t submit this">{e.form}</Alert>}
      <section className="flex flex-col gap-6 rounded-ds-lg border-border-default md:border md:bg-bg-surface md:p-8">
        <TextField id="regId" label="Registration ID (if you know it)" required={false} placeholder="BDP-TS-2026-000000" />
        <TextField id="name" label="Full name as registered" error={e.name} autoComplete="name" />
        <TextField id="oldMobile" label="Registered mobile (old)" inputMode="numeric" maxLength={13} error={e.oldMobile} />
        <TextField id="newMobile" label="New mobile number" inputMode="numeric" maxLength={13} hint="We will send a code to confirm the new number." error={e.newMobile} autoComplete="tel-national" />
        <TextField id="email" type="email" label="Email on your account" required={false} error={e.email} autoComplete="email" />
        <TrustNote>BECCI will never ask for your OTP, Aadhaar or bank details. Recovery is reviewed by an officer and recorded in the audit log.</TrustNote>
        <p className="t-caption text-text-secondary">Typical response: 2 working days (to be confirmed by BECCI).</p>
      </section>
      <FlowActions back={<ButtonLink href="/sign-in" variant="secondary">Back</ButtonLink>} primary={<Submit />} />
    </form>
  );
}
