"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Button, ButtonLink, FieldShell, inputClass, cx } from "@/design/ui";
import { FlowActions } from "@/design/flow";
import { signIn } from "../register/actions";

function Submit() {
  const { pending } = useFormStatus();
  return <Button type="submit" icon={pending ? undefined : "arrow-right"} disabled={pending}>{pending ? "Sending…" : "Send code"}</Button>;
}

export default function SignInForm({ next }: { next?: string | null }) {
  const [err, action] = useActionState(signIn, null);
  return (
    <form action={action} className="flex flex-col gap-6 md:gap-8">
      {next && <input type="hidden" name="next" value={next} />}
      <section className="flex flex-col gap-6 rounded-ds-lg border-border-default md:border md:bg-bg-surface md:p-8">
        <FieldShell id="mobile" label="Mobile number" error={err}>
          <div className={cx(inputClass(!!err), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
            <span className="text-text-primary">+91</span>
            <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} required aria-invalid={!!err || undefined} className="flex-1 bg-transparent outline-none" autoFocus />
          </div>
        </FieldShell>
        <Link href="/account-recovery" className="t-label-m text-text-accent hover:underline">Can’t access this number? Recover account</Link>
      </section>
      <FlowActions back={<ButtonLink href="/register" variant="secondary">Back</ButtonLink>} primary={<Submit />} />
      <p className="t-body-s text-center text-text-secondary md:text-left">New to BECCI? <Link href="/register" className="font-medium text-text-accent hover:underline">Create your Digital Passport</Link></p>
    </form>
  );
}
