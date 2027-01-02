"use client";
// Community: one field that is both a drop-down (open it and scroll the full list) and a search (type to filter).
// The master list exists for Telangana and Andhra Pradesh; "Others" (and every other state) takes the community as typed.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FieldShell, Icon, TextField, inputClass, cx } from "@/design/ui";

export const COMMUNITY_STATE_CODE: Record<string, string> = { Telangana: "TG", "Andhra Pradesh": "AP" };
type Row = { id: number; name: string; aliases?: string; badge: string };
export type CommunityValue = { id: string; name: string; other: string };

const cache: Record<string, Row[]> = {};

export function CommunityPicker({ state, value, onChange, error, label = "Community", note }: { state: string; value: CommunityValue; onChange: (v: CommunityValue) => void; error?: string; label?: string; note?: string }) {
  const word = label.toLowerCase();
  const code = COMMUNITY_STATE_CODE[state];
  const [rows, setRows] = useState<Row[]>(code ? cache[code] ?? [] : []);
  const [q, setQ] = useState(value.id && value.id !== "other" ? value.name : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useId();

  useEffect(() => {
    if (!code) { setRows([]); return; }
    if (cache[code]) { setRows(cache[code]); return; }
    fetch(`/api/communities?state=${code}&all=1`).then((r) => r.json()).then((x: Row[]) => { cache[code] = x; setRows(x); }).catch(() => setRows([]));
  }, [code]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    const selected = value.id && value.id !== "other" && q === value.name;
    if (!t || selected) return rows;
    // Names that start with what was typed come first, then any other match (name or alias).
    const hit = rows.filter((r) => `${r.name} ${r.aliases ?? ""}`.toLowerCase().includes(t));
    return [...hit.filter((r) => r.name.toLowerCase().startsWith(t)), ...hit.filter((r) => !r.name.toLowerCase().startsWith(t))];
  }, [rows, q, value]);
  const options = [...filtered.map((r) => ({ id: String(r.id), name: r.name, badge: r.badge })), { id: "other", name: `Others — type your ${word}`, badge: "Not listed" }];

  const pick = (o: { id: string; name: string }) => {
    if (o.id === "other") { onChange({ id: "other", name: "Others", other: value.other }); setQ(""); }
    else { onChange({ id: o.id, name: o.name, other: "" }); setQ(o.name); }
    setOpen(false);
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && open) { e.preventDefault(); pick(options[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  if (!state) return <TextField id="community" label={label} value="" disabled placeholder="Choose your state first" onChange={() => {}} />;
  if (!code) return <TextField id="communityOther" label={label} hint={`Type your ${word} as declared.`} value={value.other} error={error}
    onChange={(e) => onChange({ id: "other", name: "Others", other: e.target.value })} />;

  return (
    <div ref={box} className="relative flex flex-col gap-2">
      <FieldShell id="community" label={label} error={value.id === "other" ? undefined : error} hint={value.id ? note : `Type to search or open the list.${note ? ` ${note}` : ""}`}>
        <div className={cx(inputClass(!!error && value.id !== "other"), "flex h-14 items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <Icon name="search" size={20} className="shrink-0 text-text-tertiary" />
          <input id="community" role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list" autoComplete="off"
            aria-activedescendant={open ? `${list}-${active}` : undefined}
            placeholder="Search or choose…" value={value.id === "other" ? "Others" : q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); if (value.id) onChange({ id: "", name: "", other: "" }); }}
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={key}
            className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-text-tertiary" />
          {value.id && value.id !== "other" && <Icon name="check-circle" size={20} className="shrink-0 text-status-success" />}
          <button type="button" tabIndex={-1} aria-label={open ? "Close list" : "Open list"} onClick={() => setOpen((o) => !o)} className="flex size-8 shrink-0 items-center justify-center text-text-secondary">
            <Icon name="chevron-down" size={20} className={cx("ds-motion", open && "rotate-180")} />
          </button>
        </div>
      </FieldShell>
      {open && (
        <ul id={list} role="listbox" data-community-list className="elev-overlay absolute inset-x-0 top-full z-30 mt-1 flex max-h-72 flex-col overflow-y-auto rounded-ds-lg border border-border-default bg-bg-surface py-1">
          {note && <li role="presentation" className="t-caption border-b border-border-subtle px-4 py-2 text-text-tertiary" data-community-note>{note}</li>}
          {rows.length === 0 && <li className="t-body-s px-4 py-3 text-text-secondary">Loading…</li>}
          {options.map((o, i) => (
            <li key={o.id} id={`${list}-${i}`} role="option" aria-selected={value.id === o.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)} onMouseEnter={() => setActive(i)}
                className={cx("flex w-full items-center gap-3 px-4 py-3 text-left", i === active ? "bg-bg-subtle" : "", o.id === "other" && "border-t border-border-subtle")}>
                <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m text-text-primary">{o.name}</span><span className="t-caption text-text-secondary">{o.badge}</span></span>
                {value.id === o.id && <Icon name="check" size={18} className="shrink-0 text-text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.id === "other" && <TextField id="communityOther" label={`Your ${word}, as declared`} value={value.other} error={error}
        onChange={(e) => onChange({ ...value, other: e.target.value })} />}
    </div>
  );
}
