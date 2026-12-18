"use client";
import { useEffect } from "react";
import { Alert, Button } from "@/design/ui";
import { recoverFromStaleBuild, reportClientError } from "@/components/ErrorReporter";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (recoverFromStaleBuild(error)) return; reportClientError(error.message || "Page failed to render", error.stack, error.digest); }, [error]);
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-16">
      <h1 className="t-h2 text-text-primary">Something went wrong</h1>
      <Alert tone="error" title="We could not load this page">Your saved data is safe. Check your connection and try again.</Alert>
      <div className="flex gap-3">
        <Button type="button" onClick={() => { reset(); window.location.reload(); }}>Try again</Button>
        <Button type="button" variant="secondary" onClick={() => { window.location.href = "/"; }}>Home</Button>
      </div>
    </main>
  );
}
