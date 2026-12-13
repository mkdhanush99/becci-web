"use client";
// Date of birth typed as DD/MM/YYYY (numeric keypad on phones; slashes are added automatically).
// Impossible digits are refused while typing; the full date is checked strictly (real date,
// not in the future, age within the allowed range). Value is an ISO date (YYYY-MM-DD) only
// when the date is acceptable, otherwise "".
import { useEffect, useState } from "react";
import { FieldShell, inputClass, cx } from "@/design/ui";
import { dobProblem, maskDob } from "@/lib/dob";

const fromIso = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const toRawIso = (text: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };
export function toIso(text: string): string {
  const iso = toRawIso(text);
  return iso && !dobProblem(iso) ? iso : "";
}

export function DobInput({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (iso: string) => void; error?: string }) {
  const [text, setText] = useState(fromIso(value));
  const [touched, setTouched] = useState(false);
  // Follow outside changes (a restored draft, "Clear") without fighting the user's typing.
  useEffect(() => { if (value !== toIso(text)) setText(fromIso(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = text.length === 10 ? dobProblem(toRawIso(text)) : touched && text ? "Enter the full date as DD/MM/YYYY." : null;
  const shown = local || error;
  return (
    <FieldShell id={id} label={label} error={shown || undefined} hint={shown ? undefined : "Type it as DD/MM/YYYY."}>
      <input id={id} name={id} inputMode="numeric" autoComplete="bday" placeholder="DD/MM/YYYY" maxLength={10} value={text}
        aria-invalid={!!shown || undefined}
        onBlur={() => setTouched(true)}
        onChange={(e) => { const t = maskDob(e.target.value); setText(t); if (t.length < 10) setTouched(false); onChange(toIso(t)); }}
        className={cx(inputClass(!!shown), "h-14 text-lg tabular-nums")} data-dob />
    </FieldShell>
  );
}
