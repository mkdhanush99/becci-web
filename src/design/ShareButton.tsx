"use client";
import { useState } from "react";
import { Button, Icon } from "./ui";
import { Toast } from "./interactive";

export function ShareButton({
  title, text, url, label = "Share", variant = "secondary",
}: {
  title: string; text?: string; url: string; label?: string; variant?: "primary" | "secondary" | "ghost";
}) {
  const [toast, setToast] = useState<string | null>(null);

  const share = async () => {
    const fullUrl = url.startsWith("http") ? url : `${window.location.origin}${url}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: fullUrl });
        setToast("Shared");
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(fullUrl);
      setToast("Link copied to clipboard");
    } catch {
      setToast("Copy failed — copy the URL from the address bar");
    }
  };

  return (
    <>
      <Button type="button" variant={variant} onClick={share} className="!min-h-11">
        <Icon name="share" size={18} />{label}
      </Button>
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
