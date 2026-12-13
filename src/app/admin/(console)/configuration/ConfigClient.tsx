"use client";
// Eye toggles for System configuration. Each click saves straight away (server action, audited).
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, Card, Icon, StatusPill, cx } from "@/design/ui";
import { setVisible, showEverything } from "./actions";

export type Row = { key: string; label: string; sub?: string; page?: boolean; parent?: string };
export type Section = { id: string; title: string; lead: string; groups: { id: string; title: string; rows: Row[] }[] };

export default function ConfigClient({ sections, initialOff, core, canEdit, updated }: {
  sections: Section[]; initialOff: string[]; core: string[]; canEdit: boolean; updated: { at: string; by: string } | null;
}) {
  const [off, setOff] = useState(() => new Set(initialOff));
  const [tab, setTab] = useState(sections[0].id);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");
  const [, start] = useTransition();
  const cur = sections.find((s) => s.id === tab)!;
  const hiddenIn = useMemo(() => Object.fromEntries(sections.map((s) => [s.id, s.groups.flatMap((g) => g.rows).filter((r) => off.has(r.key)).length])), [sections, off]);

  const run = (id: string, fn: () => Promise<{ ok: true; off: string[] } | { error: string }>, msg: string) => {
    setBusy(id); setErr(""); setSaved("");
    start(async () => {
      const r = await fn();
      if ("error" in r) setErr(r.error); else { setOff(new Set(r.off)); setSaved(msg); }
      setBusy(null);
    });
  };
  const toggle = (r: Row) => { const on = off.has(r.key); run(r.key, () => setVisible([r.key], on), `${r.label}: ${on ? "visible to members" : "hidden from members"}.`); };
  const setGroup = (id: string, rows: Row[], on: boolean) => run(`g:${id}`, () => setVisible(rows.map((r) => r.key), on), on ? "All items in this group are visible." : "All items in this group are hidden.");

  return (
    <div className="flex flex-col gap-5" data-config>
      <div className="flex flex-wrap items-center gap-3">
        <StatusPill tone={off.size ? "warning" : "success"}>{off.size ? `${off.size} item${off.size === 1 ? "" : "s"} hidden` : "Everything visible"}</StatusPill>
        {updated && <span className="t-caption text-text-secondary">Last changed {new Date(updated.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}{updated.by ? ` by ${updated.by}` : ""}</span>}
        {canEdit && off.size > 0 && (
          <Button type="button" variant="secondary" className="ml-auto" disabled={busy !== null}
            onClick={() => { if (window.confirm("Make every feature, step and question visible again?")) run("all", showEverything, "Everything is visible again."); }}>
            Show everything
          </Button>
        )}
      </div>
      {!canEdit && <Alert tone="info" title="View only">Only a Super admin can change system configuration.</Alert>}
      {err && <Alert tone="error" title="Not saved">{err}</Alert>}
      <p role="status" aria-live="polite" className="t-body-s text-text-secondary">{saved}</p>

      <div role="tablist" aria-label="Configuration areas" className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === tab} onClick={() => setTab(s.id)}
            className={cx("t-label-m flex h-10 items-center gap-2 rounded-ds-md border px-4", s.id === tab ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary hover:bg-bg-subtle")}>
            {s.title}{hiddenIn[s.id] > 0 && <span className="t-caption rounded-full bg-bg-subtle px-2 text-text-secondary">{hiddenIn[s.id]} hidden</span>}
          </button>
        ))}
      </div>

      <section role="tabpanel" aria-label={cur.title} className="flex flex-col gap-4">
        <p className="t-body-m max-w-[760px] text-text-secondary">{cur.lead}</p>
        {cur.id === "features" && <p className="t-body-s text-text-secondary">Always visible: {core.join(", ")}.</p>}
        <div className="grid gap-4 xl:grid-cols-2">
          {cur.groups.map((g) => {
            const allOn = g.rows.every((r) => !off.has(r.key));
            return (
              <Card key={g.id} as="section" aria-labelledby={`cfg-${g.id}`} className="flex flex-col p-0" data-config-group={g.id}>
                <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
                  <h2 id={`cfg-${g.id}`} className="t-h4 flex-1 text-text-primary">{g.title}</h2>
                  {canEdit && <button type="button" disabled={busy !== null} onClick={() => setGroup(g.id, g.rows, !allOn)} className="t-label-s text-text-accent hover:underline disabled:opacity-50">{allOn ? "Hide all" : "Show all"}</button>}
                </div>
                <ul className="flex flex-col">
                  {g.rows.map((r) => {
                    const hidden = off.has(r.key);
                    const parentHidden = !!r.parent && off.has(r.parent);
                    return (
                      <li key={r.key} className={cx("flex items-center gap-3 border-b border-border-subtle px-4 py-2.5 last:border-0", r.parent && "pl-9", r.page && "bg-bg-subtle")} data-config-row={r.key} data-hidden={hidden ? "1" : "0"}>
                        <span className={cx("flex min-w-0 flex-1 flex-col", (hidden || parentHidden) && "opacity-60")}>
                          <span className={cx(r.page ? "t-label-m" : "t-body-m", "text-text-primary")}>{r.label}</span>
                          {(r.sub || parentHidden) && <span className="t-caption text-text-secondary">{parentHidden ? "Hidden because its page is hidden" : r.sub}</span>}
                        </span>
                        <span className={cx("t-caption w-14 text-right", hidden ? "text-text-secondary" : "text-text-accent")}>{hidden ? "Hidden" : "Visible"}</span>
                        <button type="button" disabled={!canEdit || busy !== null} onClick={() => toggle(r)} aria-pressed={!hidden}
                          aria-label={`${hidden ? "Show" : "Hide"} ${r.label}`} title={hidden ? "Show to members" : "Hide from members"}
                          className={cx("flex size-10 shrink-0 items-center justify-center rounded-ds-md border transition-colors disabled:cursor-not-allowed",
                            hidden ? "border-border-default bg-bg-surface text-text-tertiary hover:bg-bg-subtle" : "border-action-primary bg-bg-accent-soft text-action-primary hover:bg-bg-subtle",
                            busy === r.key && "animate-pulse")}>
                          <Icon name={hidden ? "eye-off" : "eye"} size={18} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
