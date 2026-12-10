"use client";
// Date of birth picker: three scroll wheels (day · month · year) with Clear and Done, like the iOS date wheel.
// Each wheel scroll-snaps; it is also a spinbutton (↑/↓, Page Up/Down, Home/End) for keyboard and screen readers.
// Value is an ISO date (YYYY-MM-DD) or "".
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon, inputClass, cx } from "@/design/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ROW = 44; // px per row
const VISIBLE = 5; // rows shown
const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

function Wheel({ label, items, index, onChange, width }: { label: string; items: string[]; index: number; onChange: (i: number) => void; width: string }) {
  const el = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ignore = useRef(false);

  useEffect(() => {
    const n = el.current;
    if (!n) return;
    const top = index * ROW;
    if (Math.abs(n.scrollTop - top) > 1) { ignore.current = true; n.scrollTop = top; setTimeout(() => { ignore.current = false; }, 60); }
  }, [index, items.length]);

  const onScroll = () => {
    if (ignore.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const n = el.current;
      if (!n) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(n.scrollTop / ROW)));
      if (i !== index) onChange(i);
      else n.scrollTo({ top: i * ROW, behavior: "smooth" });
    }, 90);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    if (step) { e.preventDefault(); onChange(Math.max(0, Math.min(items.length - 1, index + step))); }
    else if (e.key === "Home") { e.preventDefault(); onChange(0); }
    else if (e.key === "End") { e.preventDefault(); onChange(items.length - 1); }
  };

  return (
    <div ref={el} role="spinbutton" tabIndex={0} aria-label={label} aria-valuetext={items[index]} aria-valuenow={index} aria-valuemin={0} aria-valuemax={items.length - 1}
      onScroll={onScroll} onKeyDown={key} data-wheel={label}
      className={cx("relative snap-y snap-mandatory overflow-y-scroll overscroll-contain outline-none [scrollbar-width:none] focus-visible:bg-bg-accent-soft/40 [&::-webkit-scrollbar]:hidden", width)}
      style={{ height: ROW * VISIBLE, paddingBlock: ROW * Math.floor(VISIBLE / 2) }}>
      {items.map((t, i) => {
        const d = Math.abs(i - index);
        return (
          <button key={t + i} type="button" tabIndex={-1} onClick={() => onChange(i)} aria-hidden
            className={cx("flex w-full snap-center items-center justify-center whitespace-nowrap tabular-nums transition-[color,opacity,transform] duration-150",
              d === 0 ? "text-[20px] font-medium text-text-primary" : "text-[17px] text-text-secondary", d >= 2 && "opacity-40")}
            style={{ height: ROW }}>
            {t}
          </button>
        );
      })}
    </div>
  );
}

export function WheelDatePicker({ id, label, value, onChange, error, min = 1900, max = new Date().getFullYear(), defaultYear = 1990 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; min?: number; max?: number; defaultYear?: number;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const init = parsed ? { y: +parsed[1], m: +parsed[2] - 1, d: +parsed[3] } : { y: Math.min(max, defaultYear), m: 0, d: 1 };
  const [y, setY] = useState(init.y);
  const [m, setM] = useState(init.m);
  const [d, setD] = useState(init.d);
  const box = useRef<HTMLDivElement>(null);

  // Reopening shows the saved value.
  useEffect(() => { if (open && parsed) { setY(+parsed[1]); setM(+parsed[2] - 1); setD(+parsed[3]); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const years = Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
  const dim = daysIn(y, m);
  const days = Array.from({ length: dim }, (_, i) => String(i + 1));
  const day = Math.min(d, dim);
  const done = () => { onChange(`${y}-${pad(m + 1)}-${pad(day)}`); setOpen(false); };
  const shown = parsed ? `${+parsed[3]} ${MONTHS[+parsed[2] - 1].slice(0, 3)} ${parsed[1]}` : "";

  return (
    <div ref={box} className="relative flex flex-col gap-2">
      <label htmlFor={id} className="t-label-m text-text-primary">{label}</label>
      <button id={id} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={panel} aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-err` : undefined} onClick={() => setOpen((o) => !o)}
        className={cx(inputClass(!!error), "flex h-14 items-center justify-between gap-2 text-left text-lg")}>
        <span className={shown ? "text-text-primary" : "text-text-tertiary"}>{shown || "Select date"}</span>
        <Icon name="calendar" size={20} className="shrink-0 text-text-secondary" />
      </button>
      {error && <p id={`${id}-err`} className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{error}</p>}
      {open && (
        <div id={panel} role="dialog" aria-label={`${label}: choose day, month and year`} data-dob-wheel
          className="elev-overlay absolute left-0 top-full z-40 mt-2 w-[min(340px,calc(100vw-32px))] overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
          <div className="flex items-center justify-between border-b border-border-default px-4 py-2">
            <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="t-label-m min-h-11 px-1 text-text-accent">Clear</button>
            <button type="button" onClick={done} className="t-label-m min-h-11 px-1 font-semibold text-text-accent" data-dob-done>Done</button>
          </div>
          <div className="relative flex justify-center px-2">
            <span aria-hidden className="pointer-events-none absolute inset-x-2 border-y border-border-default bg-bg-subtle/60" style={{ top: ROW * 2, height: ROW }} />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-bg-surface to-transparent" style={{ height: ROW * 1.6 }} />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-bg-surface to-transparent" style={{ height: ROW * 1.6 }} />
            <Wheel label="Day" items={days} index={day - 1} onChange={(i) => setD(i + 1)} width="w-16" />
            <Wheel label="Month" items={MONTHS} index={m} onChange={setM} width="w-36" />
            <Wheel label="Year" items={years} index={y - min} onChange={(i) => setY(min + i)} width="w-24" />
          </div>
        </div>
      )}
    </div>
  );
}
