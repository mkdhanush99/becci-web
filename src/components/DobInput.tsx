"use client";
// Date of birth typed as DD/MM/YYYY (numeric keypad on phones; slashes are added automatically).
// Value is an ISO date (YYYY-MM-DD) when the typed date is complete and real, otherwise "".
import { useEffect, useState } from "react";
import { FieldShell, inputClass, cx } from "@/design/ui";

const pad = (n: string) => n.padStart(2, "0");
const fromIso = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const mask = (raw: string) => {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join("/");
};
export function toIso(text: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return "";
  const [, dd, mm, yyyy] = m;
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
  if (d.getUTCFullYear() !== +yyyy || d.getUTCMonth() !== +mm - 1 || d.getUTCDate() !== +dd) return "";
  return `${yyyy}-${pad(mm)}-${pad(dd)}`;
}

export function DobInput({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (iso: string) => void; error?: string }) {
  const [text, setText] = useState(fromIso(value));
  // Follow outside changes (a restored draft, "Clear") without fighting the user's typing.
  useEffect(() => { if (value !== toIso(text)) setText(fromIso(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const typedButInvalid = text.length === 10 && !toIso(text);
  return (
    <FieldShell id={id} label={label} error={error || (typedButInvalid ? "This date does not exist. Check the day and month." : undefined)} hint={error ? undefined : "Type it as DD/MM/YYYY."}>
      <input id={id} name={id} inputMode="numeric" autoComplete="bday" placeholder="DD/MM/YYYY" maxLength={10} value={text}
        aria-invalid={!!error || typedButInvalid || undefined}
        onChange={(e) => { const t = mask(e.target.value); setText(t); onChange(toIso(t)); }}
        className={cx(inputClass(!!error || typedButInvalid), "h-14 text-lg tabular-nums")} data-dob />
    </FieldShell>
  );
}
