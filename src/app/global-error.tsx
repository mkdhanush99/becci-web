"use client";
// Last-resort boundary (the root layout itself failed). Plain markup: the app's styles may not have loaded.
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    try {
      navigator.sendBeacon?.("/api/monitoring/client-error", new Blob([JSON.stringify({ message: error.message || "App failed to load", stack: error.stack, digest: error.digest, route: location.pathname })], { type: "application/json" }));
    } catch { /* ignore */ }
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#F7F5EF", color: "#10365C", margin: 0, padding: "64px 16px" }}>
        <main style={{ maxWidth: 560, margin: "0 auto" }}>
          <h1 style={{ fontSize: 28 }}>Something went wrong</h1>
          <p>The BECCI member portal could not load. Your saved data is safe.</p>
          <button type="button" onClick={() => reset()} style={{ marginTop: 16, padding: "10px 18px", borderRadius: 8, border: 0, background: "#10365C", color: "#fff", fontSize: 16, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
