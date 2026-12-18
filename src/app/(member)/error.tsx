"use client";
import { useEffect } from "react";
import { Alert, Button, MemberPage } from "@/design/ui";
import { recoverFromStaleBuild, reportClientError } from "@/components/ErrorReporter";

export default function MemberError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (recoverFromStaleBuild(error)) return; reportClientError(error.message || "Page failed to render", error.stack, error.digest); }, [error]);
  return (
    <MemberPage crumb="Status" title="Something went wrong" lead="We could not load this screen. Your saved data is safe.">
      <div className="flex flex-col gap-4">
        <Alert tone="error" title="Connection or server error">
          Check your internet connection and try again.
        </Alert>
        <div className="flex gap-3">
          <Button type="button" onClick={() => { reset(); window.location.reload(); }}>Try again</Button>
          <Button type="button" variant="secondary" onClick={() => { window.location.href = "/dashboard"; }}>Go to Home</Button>
        </div>
      </div>
    </MemberPage>
  );
}
