"use client";
// "Your Digital Passport is being prepared": walks through the steps that have already happened on the server
// (each is real), then reveals the Passport. Reduced motion shows everything at once.
import { useEffect, useState, type ReactNode } from "react";
import { Icon, cx } from "@/design/ui";

export function Preparing({ steps, children }: { steps: string[]; children: ReactNode }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(steps.length + 1); return; }
    const t = setInterval(() => setShown((n) => { if (n > steps.length) { clearInterval(t); return n; } return n + 1; }), 650);
    return () => clearInterval(t);
  }, [steps.length]);
  const ready = shown > steps.length;
  return (
    <div className="flex flex-col gap-8">
      <section aria-live="polite" className="flex flex-col items-center gap-5 text-center">
        <span className={cx("flex size-16 items-center justify-center rounded-full ds-motion", ready ? "bg-status-success-bg text-status-success" : "bg-bg-accent-soft text-text-accent")}>
          <Icon name={ready ? "check" : "id-card"} size={28} className={ready ? "" : "motion-safe:animate-pulse"} />
        </span>
        <h1 className="t-display-m text-text-primary">{ready ? "Your Digital Passport is ready" : "Your Digital Passport is being prepared"}</h1>
        <ul className="flex w-full max-w-[420px] flex-col gap-2 text-left">
          {steps.map((s, i) => {
            const done = i < shown;
            return (
              <li key={s} className={cx("t-body-m flex items-center gap-3 rounded-ds-md border px-4 py-3 ds-motion", done ? "border-border-default bg-bg-surface text-text-primary" : "border-dashed border-border-subtle text-text-tertiary")}>
                <span className={cx("flex size-6 shrink-0 items-center justify-center rounded-full", done ? "bg-status-success text-text-on-inverse" : "border border-border-strong")}>{done && <Icon name="check" size={14} />}</span>
                {s}
              </li>
            );
          })}
        </ul>
      </section>
      <div className={cx("ds-motion", ready ? "opacity-100" : "pointer-events-none opacity-0")} aria-hidden={!ready}>{children}</div>
    </div>
  );
}
