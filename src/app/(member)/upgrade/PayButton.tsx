"use client";
// Opens Cashfree Checkout (cashfree.js v3) in the same tab. The browser only ever gets the payment_session_id;
// the return page and the webhook confirm the payment with Cashfree before anything changes.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/design/ui";
import { payExtra, payForPlan, payLink } from "./actions";

type CashfreeFn = (o: { mode: "sandbox" | "production" }) => { checkout: (o: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<{ error?: { message?: string }; redirect?: boolean } | undefined> };
declare global { interface Window { Cashfree?: CashfreeFn } }

let sdk: Promise<CashfreeFn> | null = null;
function loadSdk(): Promise<CashfreeFn> {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  sdk ??= new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.async = true;
    s.onload = () => (window.Cashfree ? ok(window.Cashfree) : fail(new Error("sdk")));
    s.onerror = () => { sdk = null; s.remove(); fail(new Error("sdk")); };
    document.head.appendChild(s);
  });
  return sdk;
}

export function PayButton({ categoryId = 0, extra, token, children, variant = "primary", className }: { categoryId?: number; extra?: "upkeep" | "bizconnect"; token?: string; children: React.ReactNode; variant?: "primary" | "secondary"; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const go = () => start(async () => {
    setError("");
    const r = token ? await payLink(token) : extra ? await payExtra(extra) : await payForPlan(categoryId);
    if ("error" in r) return setError(r.error);
    if ("done" in r) return router.push(`/upgrade/return?order_id=${encodeURIComponent(r.done)}`);
    if ("formUrl" in r) { window.location.href = r.formUrl; return; }
    try {
      const cashfree = (await loadSdk())({ mode: r.mode });
      const res = await cashfree.checkout({ paymentSessionId: r.sessionId, redirectTarget: "_self" });
      if (res?.error) setError("The payment was not completed. Nothing was charged — you can try again.");
    } catch {
      setError("We could not open the secure payment page. Check your connection and try again.");
    }
  });
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant={variant} icon="arrow-right" onClick={go} disabled={pending} className={className} data-pay-plan={extra ?? (token ? "link" : categoryId)}>{pending ? "Opening secure payment…" : children}</Button>
      {error && <p role="alert" className="t-body-s text-status-error">{error}</p>}
    </div>
  );
}
