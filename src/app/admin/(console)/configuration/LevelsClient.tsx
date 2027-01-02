"use client";
// Membership levels: which level each member section needs (membership policy). Saves on change (audited).
import { useState, useTransition } from "react";
import { Alert, Card, cx } from "@/design/ui";
import { LEVELS, LEVEL_SHORT, type Level } from "@/lib/levels";
import { setLevel } from "./actions";

export default function LevelsClient({ groups, initial, canEdit }: { groups: { id: string; title: string; rows: { key: string; label: string }[] }[]; initial: Record<string, Level>; canEdit: boolean }) {
  const [lv, setLv] = useState(initial);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const change = (key: string, label: string, l: Level) => {
    setErr(""); setMsg("");
    start(async () => {
      const r = await setLevel(key, l);
      if ("error" in r) setErr(r.error); else { setLv(r.levels); setMsg(`${label}: ${LEVEL_SHORT[l]}.`); }
    });
  };
  return (
    <section aria-labelledby="cfg-levels" className="mt-10 flex flex-col gap-4" data-config-levels>
      <div className="flex flex-col gap-1">
        <h2 id="cfg-levels" className="t-h3 text-text-primary">Membership levels</h2>
        <p className="t-body-m max-w-[760px] text-text-secondary">Which membership a section needs. A member below that level sees the section in the menu, and opening it shows how to upgrade. Biz Connect includes everything Associate members get.</p>
      </div>
      {err && <Alert tone="error" title="Not saved">{err}</Alert>}
      <p role="status" aria-live="polite" className="t-body-s text-text-secondary">{msg}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.id} as="section" aria-labelledby={`lv-${g.id}`} className="flex flex-col p-0">
            <h3 id={`lv-${g.id}`} className="t-h4 border-b border-border-subtle px-4 py-3 text-text-primary">{g.title}</h3>
            <ul className="flex flex-col">
              {g.rows.map((r) => (
                <li key={r.key} className="flex items-center gap-3 border-b border-border-subtle px-4 py-2 last:border-0" data-level-row={r.key}>
                  <label htmlFor={`lv-${r.key}`} className="t-body-m min-w-0 flex-1 text-text-primary">{r.label}</label>
                  <select id={`lv-${r.key}`} value={lv[r.key] ?? "free"} disabled={!canEdit || pending} onChange={(e) => change(r.key, r.label, e.target.value as Level)}
                    className={cx("t-body-s h-10 rounded-ds-md border border-border-default bg-bg-surface px-2", (lv[r.key] ?? "free") !== "free" && "border-action-primary text-text-accent")}>
                    {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_SHORT[l]}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
