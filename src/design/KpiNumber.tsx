"use client";
// Animated KPI figure (NumberFlow). The server renders the real value, so it reads correctly without JavaScript.
// On first appearance it counts up once; later value changes animate digit by digit. Reduced motion: no animation.
import NumberFlow from "@number-flow/react";
import { useEffect, useRef, useState } from "react";

const INR = { style: "currency", currency: "INR", maximumFractionDigits: 0 } as const;

export function KpiNumber({ value, format = "number", suffix }: { value: number; format?: "number" | "inr" | "percent"; suffix?: string }) {
  const [shown, setShown] = useState(value);
  const [animated, setAnimated] = useState(true);
  const ref = useRef<HTMLSpanElement>(null);
  const counted = useRef(false);

  useEffect(() => {
    if (counted.current) { setShown(value); return; }
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0) { counted.current = true; setShown(value); return; }
    // Count up once, when the tile first scrolls into view.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      counted.current = true;
      setAnimated(false); setShown(0);
      requestAnimationFrame(() => requestAnimationFrame(() => { setAnimated(true); setShown(value); }));
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      <NumberFlow value={shown} animated={animated} locales="en-IN"
        format={format === "inr" ? INR : undefined} suffix={format === "percent" ? "%" : suffix} />
    </span>
  );
}
