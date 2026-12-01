"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, ButtonLink, Icon } from "@/design/ui";
import { OtpInput } from "@/design/interactive";
import { FlowActions } from "@/design/flow";
import { resendCode, resendCodeByEmail, verifyCode, type OtpState } from "../register/actions";

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <Button type="submit" icon={pending ? undefined : "arrow-right"} disabled={pending || disabled}>{pending ? "Verifying…" : "Verify and continue"}</Button>;
}

export default function OtpForm({ resendIn, resendsLeft, backHref, testMode, emailOption = false }: { resendIn: number; resendsLeft: number; backHref: string; testMode: boolean; emailOption?: boolean }) {
  const [state, action] = useActionState<OtpState, FormData>(verifyCode, null);
  const [info, setInfo] = useState<OtpState>(null);
  const [left, setLeft] = useState(resendIn);
  const [resends, setResends] = useState(resendsLeft);
  const [pending, start] = useTransition();
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  const s = info?.kind === "limit" ? info : state;
  const blocked = s?.kind === "expired" || s?.kind === "limit";
  const resend = (email = false) => start(async () => {
    const r = await (email ? resendCodeByEmail() : resendCode()); setInfo(r);
    if (r?.kind === "info") { setLeft(60); setResends((n) => Math.max(0, n - 1)); }
  });
  return (
    <form action={action} className="flex flex-col gap-6 md:gap-8">
      <section className="flex flex-col gap-5 rounded-ds-lg border-border-default md:border md:bg-bg-surface md:p-8">
        <OtpInput error={s?.kind === "wrong"} disabled={blocked} />
        {s?.kind === "wrong" && <p className="t-body-s flex items-center gap-2 text-status-error" role="alert"><Icon name="alert-circle" size={18} />{s.message}</p>}
        {s?.kind === "expired" && <Alert tone="warning" title="Code expired">{s.message}</Alert>}
        {s?.kind === "limit" && <Alert tone="error" title="Too many attempts">{s.message}</Alert>}
        {s?.kind === "info" && <Alert tone="info" title="Check your number">{s.message}</Alert>}
        {info?.kind === "info" && <Alert tone="success" title="Code sent">{info.message}</Alert>}
        {!blocked && (
          <p className="t-body-s text-text-secondary">
            {left > 0 ? <>Resend code in 0:{String(left).padStart(2, "0")} · {resends} resends left</>
              : resends > 0 ? <span className="flex flex-wrap gap-x-4 gap-y-1"><button type="button" onClick={() => resend()} disabled={pending} className="t-label-m text-text-accent hover:underline">{pending ? "Sending…" : "Resend code"}</button>
                {emailOption && <button type="button" onClick={() => resend(true)} disabled={pending} className="t-label-m text-text-accent hover:underline">Email me the code instead</button>}</span>
              : "No resends left. Try again in an hour."}
          </p>
        )}
        <p className="t-caption text-text-secondary">The code works for 10 minutes. Confirming your mobile does not verify your identity or make you a BECCI member.</p>
        {testMode && <p className="t-caption rounded-ds-sm bg-status-warning-bg px-2 py-1 text-status-warning">Development mode: test code 1234 is accepted. Disabled in production.</p>}
      </section>
      <FlowActions
        back={<ButtonLink href={backHref} variant="secondary">Back</ButtonLink>}
        primary={blocked ? <Button type="button" icon="arrow-right" onClick={() => resend()} disabled={pending || s?.kind === "limit"}>Send a new code</Button> : <Submit disabled={false} />}
      />
    </form>
  );
}
