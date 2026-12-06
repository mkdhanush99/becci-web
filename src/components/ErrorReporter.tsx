"use client";
// Reports uncaught browser errors to Admin › Monitoring (at most 5 per page load; text is scrubbed on the server).
import { useEffect } from "react";

let sent = 0;
export function reportClientError(message: string, stack?: string, digest?: string) {
  if (sent >= 5 || !message) return;
  sent++;
  try {
    const body = JSON.stringify({ message, stack, digest, route: location.pathname });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/monitoring/client-error", new Blob([body], { type: "application/json" }));
    else fetch("/api/monitoring/client-error", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* never throw from the reporter */ }
}

export function ErrorReporter() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => {
      if (!e.error && /^(Script error|ResizeObserver loop)/.test(e.message || "")) return; // cross-origin / benign browser noise
      reportClientError(e.message, e.error?.stack);
    };
    const onRej = (e: PromiseRejectionEvent) => {
      const r = e.reason as Error | undefined;
      reportClientError(r?.message ? `Unhandled rejection: ${r.message}` : `Unhandled rejection: ${String(e.reason).slice(0, 200)}`, r?.stack);
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}
