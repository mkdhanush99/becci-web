"use client";
// Short confirmation after an action the server has confirmed. Announced politely; gone after 3.5 s.
import { useEffect } from "react";

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => { if (!message) return; const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, [message, onDone]);
  return <div role="status" aria-live="polite">{message && <p className="toast" data-toast>{message}</p>}</div>;
}
