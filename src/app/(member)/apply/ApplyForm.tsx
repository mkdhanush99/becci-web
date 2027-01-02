"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { applyForMembership } from "./actions";

export function ApplyForm() {
  const [error, act, pending] = useActionState(applyForMembership, null);
  return (
    <form action={act} className="flex flex-col gap-4" aria-describedby={error ? "apply-err" : undefined}>
      <Checkbox name="declare" required label={<>I confirm the details in my registration are true, and I agree to the <Link href="/terms" className="text-text-accent underline">Terms of Membership</Link> and <Link href="/privacy" className="text-text-accent underline">Privacy Policy</Link>.</>} />
      <p className="t-body-s flex items-center gap-2 text-text-secondary" data-no-payment><span className="flex size-5 items-center justify-center rounded-full bg-status-success-bg text-status-success" aria-hidden>✓</span>No payment due now. You pay only after BECCI approves you.</p>
      {error && <p id="apply-err" role="alert" className="t-body-s text-status-error">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Link href="/dashboard" className="t-label-m flex min-h-11 items-center justify-center px-3 text-text-accent hover:underline">Not now — go to dashboard</Link>
        <span className="hidden flex-1 sm:block" />
        <Button type="submit" icon="arrow-right" disabled={pending}>{pending ? "Submitting…" : "Apply for membership"}</Button>
      </div>
    </form>
  );
}
