"use client";
// Passport readiness ring: a gold arc that sweeps to the member's real completion once, on first view.
// The server-rendered arc already shows the value, so it reads correctly without JavaScript or with reduced motion.
import { useEffect, useRef, useState } from "react";
import { KpiNumber } from "./KpiNumber";

export function ReadinessRing({ value, label, live = false, size = 168, className = "", light = false }: { value: number; label: string; live?: boolean; size?: number; className?: string; light?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = 44, c = 2 * Math.PI * r;
  const [shown, setShown] = useState(v);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setShown(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(() => setShown(v)));
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [v]);
  const ticks = Array.from({ length: 48 }, (_, i) => i);
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }} role="img" aria-label={`${label}: ${v}%`}>
      <svg ref={ref} viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        {ticks.map((i) => {
          const a = (i / 48) * 2 * Math.PI;
          return <line key={i} x1={50 + 49 * Math.cos(a)} y1={50 + 49 * Math.sin(a)} x2={50 + 46.5 * Math.cos(a)} y2={50 + 46.5 * Math.sin(a)} stroke="rgba(198,161,91,0.35)" strokeWidth="0.6" />;
        })}
        <circle cx="50" cy="50" r={r} fill="none" stroke={light ? "#EEF1F5" : "rgba(255,255,255,0.10)"} strokeWidth="5" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#ring-gold)" strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} className="ring-arc" />
        <defs>
          <linearGradient id="ring-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E2C58C" /><stop offset="1" stopColor="#A9874C" /></linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {live
          ? <span className="font-serif4 text-[22px] font-semibold leading-none text-signature-gold max-sm:text-[15px]">Live</span>
          : <span className={`font-serif4 text-[36px] font-semibold leading-none ${light ? "!font-onest !text-[19px] !font-semibold text-[#081A30]" : "text-text-on-inverse"} max-sm:text-[22px]`}><KpiNumber value={v} format="percent" /></span>}
        <span className={`t-caption mt-1 max-w-[6.5rem] ${light ? "text-[#667085]" : "text-text-on-inverse-muted"} max-sm:hidden`}>{label}</span>
      </div>
    </div>
  );
}
