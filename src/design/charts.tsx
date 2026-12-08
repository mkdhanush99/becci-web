"use client";
// Analytics charts: one series per chart (no legend; the title names it), one hue (brand navy),
// thin bars with 4px rounded data ends and a 2px gap, recessive grid, hover/keyboard tooltip and a data table.
import { useEffect, useId, useRef, useState } from "react";

const NAVY = "#10365C", INK = "#081A30";
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const fmtValue = (n: number, unit: "count" | "inr") =>
  unit === "inr"
    ? n >= 1e7 ? `₹${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)} L` : `₹${Math.round(n).toLocaleString("en-IN")}`
    : Math.round(n).toLocaleString("en-IN");

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** "↑ 12% vs previous period" — direction in words and arrow, never colour alone. */
export function Delta({ now, prev, label }: { now: number; prev: number; label: string }) {
  if (!prev && !now) return <span className="t-caption text-text-tertiary">No activity in either period</span>;
  if (!prev) return <span className="t-caption text-text-secondary">New this period (none in the {label})</span>;
  const d = Math.round(((now - prev) / prev) * 100);
  const dir = d > 0 ? "up" : d < 0 ? "down" : "flat";
  return (
    <span className="t-caption inline-flex items-center gap-1 text-text-secondary" data-delta={dir}>
      <span aria-hidden className={cx("font-semibold", dir === "up" && "text-status-success", dir === "down" && "text-status-error")}>{dir === "up" ? "↑" : dir === "down" ? "↓" : "→"}</span>
      <span>{dir === "flat" ? "Same as" : `${Math.abs(d)}% ${dir === "up" ? "more than" : "less than"}`} the {label}</span>
    </span>
  );
}

export function TrendChart({ title, note, unit, labels, values, prev, prevLabel }: {
  title: string; note?: string; unit: "count" | "inr"; labels: string[]; values: number[]; prev: number; prevLabel: string;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real pixel width so axis text stays 11px on phones too.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 180, L = 44, R = 8, T = 10, B = 26;
  const n = values.length, max = niceMax(Math.max(0, ...values));
  const pw = W - L - R, ph = H - T - B, slot = pw / n, gap = Math.min(2, slot * 0.25), bw = Math.max(1.5, slot - gap);
  const y = (v: number) => T + ph - (v / max) * ph;
  const total = values.reduce((a, b) => a + b, 0);
  const ticks = [0, max / 2, max];
  const xl = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : values.map((_, i) => i);
  const bar = (i: number, v: number) => {
    const x = L + i * slot + gap / 2, top = y(v), h = T + ph - top, r = Math.min(4, bw / 2, h);
    if (v <= 0) return null;
    return <path key={i} d={`M${x},${T + ph} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${T + ph} Z`} fill={hover === i ? INK : NAVY} />;
  };
  const tipLeft = hover === null ? 0 : ((L + hover * slot + slot / 2) / W) * 100;
  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart={title}>
      <figcaption className="flex flex-col gap-0.5">
        <span className="t-label-m text-text-secondary">{title}</span>
        <span className="t-h2 font-serif4 tabular-nums text-text-primary" data-total={total}>{fmtValue(total, unit)}</span>
        <Delta now={total} prev={prev} label={prevLabel} />
      </figcaption>
      <div ref={box} className="relative" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-border-focus" role="img"
          aria-label={`${title}: ${fmtValue(total, unit)} in total. Use left and right arrow keys to read each value.`} tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); setHover((h) => (h === null ? 0 : Math.min(n - 1, h + 1))); }
            if (e.key === "ArrowLeft") { e.preventDefault(); setHover((h) => (h === null ? n - 1 : Math.max(0, h - 1))); }
            if (e.key === "Escape") setHover(null);
          }} onBlur={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-border-subtle)" strokeWidth={1} />
              <text x={L - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--color-text-tertiary)">{fmtValue(t, unit)}</text>
            </g>
          ))}
          {hover !== null && <line x1={L + hover * slot + slot / 2} x2={L + hover * slot + slot / 2} y1={T} y2={T + ph} stroke="var(--color-border-strong)" strokeWidth={1} strokeDasharray="2 3" />}
          {values.map((v, i) => bar(i, v))}
          <line x1={L} x2={W - R} y1={T + ph} y2={T + ph} stroke="var(--color-border-default)" strokeWidth={1} />
          {xl.map((i) => <text key={i} x={L + i * slot + slot / 2} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="var(--color-text-tertiary)">{labels[i]}</text>)}
          {values.map((_, i) => <rect key={i} x={L + i * slot} y={T} width={slot} height={ph} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />)}
        </svg>
        {hover !== null && (
          <div role="status" className="t-caption pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-ds-md bg-bg-inverse px-2.5 py-1.5 text-text-on-inverse shadow-md"
            style={{ left: `clamp(48px, ${tipLeft}%, calc(100% - 48px))` }}>
            <span className="text-text-on-inverse-muted">{labels[hover]}</span> · <strong className="font-semibold">{fmtValue(values[hover], unit)}</strong>
          </div>
        )}
      </div>
      {note && <p className="t-caption text-text-tertiary">{note}</p>}
      <details className="t-caption text-text-secondary">
        <summary className="cursor-pointer select-none text-text-accent">Show data</summary>
        <table className="mt-2 w-full" aria-describedby={id}>
          <caption id={id} className="sr-only">{title} by period</caption>
          <thead><tr><th className="py-1 text-left font-medium">Period</th><th className="py-1 text-right font-medium">{unit === "inr" ? "Value" : "Count"}</th></tr></thead>
          <tbody>{values.map((v, i) => <tr key={i} className="border-t border-border-subtle"><td className="py-1">{labels[i]}</td><td className="py-1 text-right tabular-nums">{fmtValue(v, unit)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars for parts of a whole (funnel, districts, member types). Labels and values in text inks. */
export function BarList({ items, total, unit = "count", showShare = true }: { items: { label: string; value: number }[]; total?: number; unit?: "count" | "inr"; showShare?: boolean }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const base = total ?? items.reduce((a, b) => a + b.value, 0);
  return (
    <ul className="flex flex-col gap-3" role="list">
      {items.map((it) => (
        <li key={it.label} className="flex flex-col gap-1" data-bar={it.label}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="t-body-s truncate text-text-primary">{it.label}</span>
            <span className="t-label-m shrink-0 tabular-nums text-text-primary">{fmtValue(it.value, unit)}{showShare && base ? <span className="t-caption ml-1.5 font-normal text-text-tertiary">{Math.round((it.value / base) * 100)}%</span> : null}</span>
          </div>
          <div className="h-2 rounded-full bg-bg-muted" aria-hidden>
            {it.value > 0 && <div className="h-2 rounded-full" style={{ width: `max(4px, ${(it.value / max) * 100}%)`, background: NAVY }} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Multi-series line chart (≤ 4 series, same unit). Legend always shown, series end labels, crosshair tooltip, data table.
 * Series colours: validated pair sapphire #2F6DB5 / gold #B8893A (light surface). */
const LINE_COLORS = ["#2F6DB5", "#B8893A", "#5E7A3A", "#8A4F7D"];
export function LineChart({ title, note, labels, series }: { title: string; note?: string; labels: string[]; series: { name: string; values: number[] }[] }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 220, L = 40, R = 12, T = 12, B = 26;
  const n = labels.length, max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const pw = W - L - R, ph = H - T - B;
  const x = (i: number) => L + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
  const y = (v: number) => T + ph - (v / max) * ph;
  const ticks = [0, max / 2, max];
  const xl = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : labels.map((_, i) => i);
  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !n) return;
    const px = ((clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(n <= 1 ? 0 : ((px - L) / pw) * (n - 1)))));
  };
  const tipLeft = hover === null ? 0 : (x(hover) / W) * 100;
  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-chart={title}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="t-label-m text-text-secondary">{title}</span>
        <span className="flex flex-wrap gap-4" aria-label="Legend">
          {series.map((s, i) => <span key={s.name} className="t-caption inline-flex items-center gap-1.5 text-text-secondary"><span aria-hidden className="inline-block h-0.5 w-4 rounded-full" style={{ background: LINE_COLORS[i] }} />{s.name}</span>)}
        </span>
      </figcaption>
      <div ref={box} className="relative" onMouseLeave={() => setHover(null)} onMouseMove={(e) => pick(e.clientX)} onTouchStart={(e) => pick(e.touches[0].clientX)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-border-focus" role="img" tabIndex={0}
          aria-label={`${title}. Use left and right arrow keys to read each day.`}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); setHover((h) => (h === null ? 0 : Math.min(n - 1, h + 1))); }
            if (e.key === "ArrowLeft") { e.preventDefault(); setHover((h) => (h === null ? n - 1 : Math.max(0, h - 1))); }
            if (e.key === "Escape") setHover(null);
          }} onBlur={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-border-subtle)" strokeWidth={1} />
              <text x={L - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--color-text-tertiary)">{fmtValue(t, "count")}</text>
            </g>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ph} stroke="var(--color-border-strong)" strokeWidth={1} strokeDasharray="2 3" />}
          {series.map((s, si) => (
            <g key={s.name}>
              <path d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ")} fill="none" stroke={LINE_COLORS[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {n === 1 && <circle cx={x(0)} cy={y(s.values[0])} r={4} fill={LINE_COLORS[si]} />}
              {hover !== null && <circle cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill={LINE_COLORS[si]} stroke="var(--color-bg-surface)" strokeWidth={2} />}
            </g>
          ))}
          <line x1={L} x2={W - R} y1={T + ph} y2={T + ph} stroke="var(--color-border-default)" strokeWidth={1} />
          {xl.map((i) => <text key={i} x={x(i)} y={H - 6} textAnchor={n > 1 && i === 0 ? "start" : n > 1 && i === n - 1 ? "end" : "middle"} fontSize="11" fill="var(--color-text-tertiary)">{labels[i]}</text>)}
        </svg>
        {hover !== null && (
          <div role="status" className="t-caption pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-ds-md bg-bg-inverse px-2.5 py-1.5 text-text-on-inverse shadow-md"
            style={{ left: `clamp(70px, ${tipLeft}%, calc(100% - 70px))` }}>
            <span className="text-text-on-inverse-muted">{labels[hover]}</span>
            {series.map((s, i) => <span key={s.name} className="ml-2 inline-flex items-center gap-1"><span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: LINE_COLORS[i] }} />{s.name} <strong className="font-semibold">{fmtValue(s.values[hover], "count")}</strong></span>)}
          </div>
        )}
      </div>
      {note && <p className="t-caption text-text-tertiary">{note}</p>}
      <details className="t-caption text-text-secondary">
        <summary className="cursor-pointer select-none text-text-accent">Show data</summary>
        <table className="mt-2 w-full" aria-describedby={id}>
          <caption id={id} className="sr-only">{title}</caption>
          <thead><tr><th className="py-1 text-left font-medium">Day</th>{series.map((s) => <th key={s.name} className="py-1 text-right font-medium">{s.name}</th>)}</tr></thead>
          <tbody>{labels.map((l, i) => <tr key={i} className="border-t border-border-subtle"><td className="py-1">{l}</td>{series.map((s) => <td key={s.name} className="py-1 text-right tabular-nums">{fmtValue(s.values[i], "count")}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
