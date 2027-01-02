"use client";
import { useEffect } from "react";
import { Alert, Button } from "@/design/ui";
import { recoverFromStaleBuild, reportClientError } from "@/components/ErrorReporter";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (recoverFromStaleBuild(error)) return; reportClientError(error.message || "Admin page failed to render", error.stack, error.digest); }, [error]);
  return (
    <div className="flex max-w-xl flex-col gap-4 py-6">
      <h1 className="t-h2 text-text-primary">Something went wrong</h1>
      <Alert tone="error" title="This page could not load">The error has been recorded in Monitoring{error.digest ? ` (reference ${error.digest})` : ""}. Try again, or go back to the dashboard.</Alert>
      {error.message && !error.digest && <p className="t-caption break-words text-text-tertiary" data-error-detail>Detail: {error.message.slice(0, 300)}</p>}
      <div className="flex gap-3">
        <Button type="button" onClick={() => { reset(); window.location.reload(); }}>Try again</Button>
        <Button type="button" variant="secondary" onClick={() => { window.location.href = "/admin"; }}>Dashboard</Button>
      </div>
    </div>
  );
}
