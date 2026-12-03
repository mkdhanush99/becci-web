"use client";
// A card that leans toward the pointer (max 6°) and catches a moving light. Mouse and pen only; touch and
// reduced motion get the still card. Transform and opacity only.
import { useRef, type ReactNode } from "react";

export function TiltCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const b = el.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
    el.style.transform = `rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
    el.style.setProperty("--lx", `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--ly", `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const leave = () => { const el = ref.current; if (el) { el.style.transform = ""; el.style.removeProperty("--lx"); el.style.removeProperty("--ly"); } };
  return (
    <div className="[perspective:900px]">
      <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`tilt-card ${className}`}>{children}</div>
    </div>
  );
}
