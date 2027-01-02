"use client";
// Shares the Passport PDF itself where the device can share files (phones: WhatsApp, email…); otherwise downloads it.
import { useState } from "react";
import { Button, Icon } from "./ui";
import { Toast } from "./interactive";

export function SharePdfButton({ href, filename, title, label = "Share PDF", variant = "secondary", className }: { href: string; filename: string; title: string; label?: string; variant?: "primary" | "secondary" | "ghost"; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    try {
      const r = await fetch(href, { cache: "no-store" });
      if (!r.ok) throw new Error("pdf");
      const blob = await r.blob();
      const file = new File([blob], filename, { type: "application/pdf" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); setToast("Shared"); return; }
        catch (e) { if ((e as Error)?.name === "AbortError") return; }
      }
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: filename });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setToast("PDF downloaded");
    } catch {
      setToast("Could not make the PDF. Try again in a moment.");
    } finally { setBusy(false); }
  };
  return (
    <>
      <Button type="button" variant={variant} onClick={go} disabled={busy} className={className ?? "!min-h-11"} data-share-pdf>
        <Icon name="download" size={18} />{busy ? "Preparing PDF…" : label}
      </Button>
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
