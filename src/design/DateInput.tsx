"use client";
// Date box shown and typed as DD/MM/YYYY everywhere (browsers' own date boxes follow the
// device locale and often show MM/DD/YYYY). The value stays an ISO date (YYYY-MM-DD):
// a hidden input carries it for forms, and onChange receives { target: { value: iso } }.
// The calendar button opens the browser's own date picker.
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { ICONS } from "./icon-data";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isoToDmy = (iso?: string | null) => (iso && ISO.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const mask = (raw: string) => {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join("/");
};
export function dmyToIso(text: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return "";
  const [, dd, mm, yyyy] = m;
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
  if (d.getUTCFullYear() !== +yyyy || d.getUTCMonth() !== +mm - 1 || d.getUTCDate() !== +dd) return "";
  return `${yyyy}-${mm}-${dd}`;
}

type Props = Omit<ComponentProps<"input">, "type" | "value" | "defaultValue" | "onChange"> & {
  value?: string; defaultValue?: string;
  onChange?: (e: { target: { value: string; name?: string }; currentTarget: { value: string; name?: string } }) => void;
};

export function DateInput({ id, name, value, defaultValue, onChange, min, max, required, className, disabled, ...rest }: Props) {
  const controlled = value !== undefined;
  const [iso, setIso] = useState<string>(String(controlled ? value : defaultValue ?? ""));
  const [text, setText] = useState(isoToDmy(iso));
  const textRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  // Follow outside changes without fighting the user's typing.
  useEffect(() => {
    if (!controlled) return;
    const v = String(value ?? "");
    setIso(v);
    if (v !== dmyToIso(text)) setText(isoToDmy(v));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const minS = typeof min === "string" ? min : undefined;
  const maxS = typeof max === "string" ? max : undefined;
  const invalid = text.length === 10 && !dmyToIso(text) ? "This date does not exist. Check the day and month."
    : iso && minS && iso < minS ? `Choose ${isoToDmy(minS)} or later.`
    : iso && maxS && iso > maxS ? `Choose ${isoToDmy(maxS)} or earlier.`
    : text && text.length < 10 ? "Type the full date as DD/MM/YYYY." : "";
  useEffect(() => { textRef.current?.setCustomValidity(invalid); }, [invalid]);

  const emit = (next: string, t: string) => {
    setText(t);
    if (!controlled) setIso(next);
    onChange?.({ target: { value: next, name: name ?? undefined }, currentTarget: { value: next, name: name ?? undefined } });
  };

  return (
    <div className="relative">
      <input
        {...rest} ref={textRef} id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10}
        required={required} disabled={disabled} value={text} data-date-input data-iso={iso}
        aria-invalid={rest["aria-invalid"] ?? (invalid && text.length === 10 ? true : undefined)}
        onChange={(e) => {
          const raw = e.target.value.trim();
          if (ISO.test(raw)) return emit(raw, isoToDmy(raw)); // pasted or autofilled ISO date
          const t = mask(raw);
          emit(dmyToIso(t), t);
        }}
        className={[className, "pr-12 tabular-nums"].filter(Boolean).join(" ")}
      />
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      <input ref={pickRef} type="date" tabIndex={-1} aria-hidden="true" min={minS} max={maxS} value={iso} disabled={disabled}
        onChange={(e) => emit(e.target.value, isoToDmy(e.target.value))}
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0" />
      <button type="button" disabled={disabled} aria-label="Open calendar"
        onClick={() => { const p = pickRef.current; if (!p) return; try { p.showPicker(); } catch { p.focus(); p.click(); } }}
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-ds-md text-text-secondary hover:text-text-primary disabled:opacity-50">
        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS.calendar }} />
      </button>
    </div>
  );
}
