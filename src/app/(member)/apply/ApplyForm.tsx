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
      {error && <p id="apply-err" role="alert" className="t-body-s text-status-error">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Link href="/passport" className="t-label-m flex min-h-11 items-center justify-center px-3 text-text-accent hover:underline">Not now — back to my Passport</Link>
        <span className="hidden flex-1 sm:block" />
        <Button type="submit" icon="arrow-right" disabled={pending}>{pending ? "Submitting…" : "Submit membership application"}</Button>
      </div>
    </form>
  );
}
