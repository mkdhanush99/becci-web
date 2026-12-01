"use client";
import { Alert, Button, MemberPage } from "@/design/ui";

export default function MemberError({ reset }: { error: Error; reset: () => void }) {
  return (
    <MemberPage crumb="Status" title="Something went wrong" lead="We could not load this screen. Your saved data is safe.">
      <div className="flex flex-col gap-4">
        <Alert tone="error" title="Connection or server error">
          Check your internet connection and try again.
        </Alert>
        <div className="flex gap-3">
          <Button type="button" onClick={() => reset()}>Try again</Button>
          <Button type="button" variant="secondary" onClick={() => { window.location.href = "/dashboard"; }}>Go to Home</Button>
        </div>
      </div>
    </MemberPage>
  );
}
