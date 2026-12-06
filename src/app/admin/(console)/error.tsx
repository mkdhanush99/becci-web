"use client";
import { useEffect } from "react";
import { Alert, Button } from "@/design/ui";
import { reportClientError } from "@/components/ErrorReporter";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error.message || "Admin page failed to render", error.stack, error.digest); }, [error]);
  return (
    <div className="flex max-w-xl flex-col gap-4 py-6">
      <h1 className="t-h2 text-text-primary">Something went wrong</h1>
      <Alert tone="error" title="This page could not load">The error has been recorded in Monitoring{error.digest ? ` (reference ${error.digest})` : ""}. Try again, or go back to the dashboard.</Alert>
      <div className="flex gap-3">
        <Button type="button" onClick={() => reset()}>Try again</Button>
        <Button type="button" variant="secondary" onClick={() => { window.location.href = "/admin"; }}>Dashboard</Button>
      </div>
    </div>
  );
}
