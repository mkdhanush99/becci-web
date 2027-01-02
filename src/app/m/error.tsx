"use client";
// Errors on an app screen stay inside the mobile shell (the Dock remains usable) instead of falling back to the
// website's root error page. Same reporting as the website's member error page.
import { useEffect } from "react";
import Link from "next/link";
import { recoverFromStaleBuild, reportClientError } from "@/components/ErrorReporter";

export default function MobileError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (recoverFromStaleBuild(error)) return; reportClientError(error.message || "App screen failed to render", error.stack, error.digest); }, [error]);
  return (
    <div className="gutter flex flex-col gap-4 pt-[calc(32px+env(safe-area-inset-top))]" role="alert" data-mobile-error>
      <h1 className="text-[24px] leading-8">Something went wrong</h1>
      <p className="text-[16px] leading-6 text-[var(--mx-ink-2)]">We could not load this screen. Your saved data is safe. Check your internet connection and try again.</p>
      <div className="flex gap-3">
        <button type="button" onClick={() => { reset(); window.location.reload(); }}
          className="press min-h-12 rounded-xl bg-[var(--mx-action)] px-5 text-[16px] font-medium text-white">Try again</button>
        <Link prefetch={false} href="/m" className="press flex min-h-12 items-center rounded-xl border border-[var(--mx-line-2)] bg-[var(--mx-surface)] px-5 text-[16px] font-medium">Go to Home</Link>
      </div>
    </div>
  );
}
