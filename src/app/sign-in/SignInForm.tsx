"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { FieldShell, Icon, inputClass, cx } from "@/design/ui";
import { pillPrimary } from "@/components/JoinShell";
import { signIn } from "../register/actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className={cx(pillPrimary, "w-full")}>{pending ? "Sending…" : "Send code"}{!pending && <Icon name="arrow-right" size={16} />}</button>;
}

export default function SignInForm({ next }: { next?: string | null }) {
  const [err, action] = useActionState(signIn, null);
  return (
    <form action={action} className="mt-7 flex flex-col gap-6">
      {next && <input type="hidden" name="next" value={next} />}
      <FieldShell id="mobile" label="Mobile number" error={err}>
        <div className={cx(inputClass(!!err), "flex h-14 items-center gap-2 text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <span className="text-text-secondary">+91</span>
          <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} required aria-invalid={!!err || undefined} className="min-w-0 flex-1 bg-transparent outline-none" autoFocus />
        </div>
      </FieldShell>
      <Submit />
      <div className="flex flex-col gap-2 text-center text-[14px] text-text-secondary">
        <p>New to BECCI? <Link href="/register/details" className="font-medium text-action-primary hover:underline">Register</Link></p>
        <Link href="/account-recovery" className="text-text-accent hover:underline">Can’t access this number? Recover account</Link>
      </div>
    </form>
  );
}
