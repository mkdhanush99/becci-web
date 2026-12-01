"use client";
import { useActionState } from "react";
import { Button, TextField } from "@/design/ui";
import { checkAdminOtp, checkTotp, sendAdminOtp } from "./actions";

export function MobileStep() {
  const [st, act, pending] = useActionState(sendAdminOtp, null);
  return (
    <form action={act} className="flex flex-col gap-4">
      <TextField id="mobile" name="mobile" label="Registered mobile number" type="tel" inputMode="numeric" maxLength={10} autoComplete="tel-national" error={st?.error} />
      <Button disabled={pending} icon="arrow-right">Send code</Button>
    </form>
  );
}

export function OtpStep() {
  const [st, act, pending] = useActionState(checkAdminOtp, null);
  return (
    <form action={act} className="flex flex-col gap-4">
      <TextField id="code" name="code" label="Code sent by SMS" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
        hint="Step 1 of 2 · if this number has admin access, we have sent a 6-digit code." error={st?.error} className="[&_input]:text-center [&_input]:tracking-[0.3em]" />
      <Button disabled={pending} icon="arrow-right">Continue</Button>
    </form>
  );
}

export function TotpStep({ hint }: { hint: string }) {
  const [st, act, pending] = useActionState(checkTotp, null);
  return (
    <form action={act} className="flex flex-col gap-4">
      <TextField id="totp" name="code" label="6-digit code from your authenticator app" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
        hint={hint} error={st?.error} className="[&_input]:text-center [&_input]:tracking-[0.3em]" />
      <Button disabled={pending} icon="arrow-right">Verify and sign in</Button>
    </form>
  );
}
