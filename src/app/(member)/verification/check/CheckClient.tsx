"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon, StatusPill, TextField, cx, type Tone } from "@/design/ui";
import { Tabs } from "@/design/interactive";

type Kind = "cin" | "udyam";
type Result = { type: Kind; status: string; verified: boolean; number: string; name: string; fields: [string, string][]; ref: string; cached: boolean; checkedAt: string; message: string };
export type HistoryRow = { id: string; type: Kind; number: string; status: string; name: string; ref: string; cached: boolean; at: string };

const CFG: Record<Kind, { label: string; field: string; key: string; hint: string; placeholder: string; cta: string; max: number }> = {
  cin: { label: "CIN", field: "Corporate Identification Number (CIN)", key: "cin", hint: "21 characters, for example U94110TS2026NPL222589", placeholder: "U94110TS2026NPL222589", cta: "Verify CIN", max: 25 },
  udyam: { label: "Udyam", field: "Udyam Registration Number", key: "udyam", hint: "For example UDYAM-TS-02-0012345", placeholder: "UDYAM-TS-02-0012345", cta: "Verify Udyam", max: 24 },
};
const CIN_RE = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
const UDYAM_RE = /^UDYAM-?[A-Z]{2}-?\d{2}-?\d{7}$/;

// verified = record found; not_verified = register answered with no record; everything else = no answer either way.
export const STATUS: Record<string, [string, Tone]> = {
  verified: ["Verified", "success"], not_verified: ["Not verified", "error"], inconclusive: ["Inconclusive", "warning"],
  invalid_input: ["Invalid number", "error"], auth_error: ["Service error", "warning"], provider_error: ["Service error", "warning"],
  timeout: ["Timed out", "warning"], not_configured: ["Not available", "neutral"], rate_limited: ["Limit reached", "warning"],
};
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function CheckClient({ initialTab, history }: { initialTab: Kind; history: HistoryRow[] }) {
  const [tab, setTab] = useState<Kind>(initialTab);
  return (
    <div className="flex flex-col gap-6">
      <Tabs tabs={[{ value: "cin", label: "CIN verification" }, { value: "udyam", label: "Udyam verification" }]} value={tab} onChange={setTab} />
      {/* Both panels stay mounted so a result is not lost when switching tabs. */}
      <div role="tabpanel" hidden={tab !== "cin"}><Panel kind="cin" /></div>
      <div role="tabpanel" hidden={tab !== "udyam"}><Panel kind="udyam" /></div>
      <History rows={history} />
    </div>
  );
}

function Panel({ kind }: { kind: Kind }) {
  const c = CFG[kind];
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim().toUpperCase().replace(/\s+/g, kind === "udyam" ? "-" : "");
    if (!v) { setError(`Enter the ${c.field}.`); return; }
    if (!(kind === "cin" ? CIN_RE : UDYAM_RE).test(v)) { setError(`That does not look like a valid ${c.label} number. ${c.hint}.`); return; }
    setError(null); setBusy(true); setRes(null);
    try {
      const r = await fetch(`/api/verification/${kind}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ [c.key]: v }) });
      const j = (await r.json().catch(() => null)) as Result | null;
      if (!j || !j.status) throw new Error();
      if (j.status === "invalid_input") setError(j.message); else setRes(j);
      router.refresh();
    } catch {
      setRes({ type: kind, status: "provider_error", verified: false, number: v, name: "", fields: [], ref: "", cached: false, checkedAt: new Date().toISOString(), message: "Could not reach BECCI. Check your connection and try again. No check was made." });
    } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:flex-row sm:flex-wrap sm:items-end">
        <TextField id={`${kind}-number`} label={c.field} hint={c.hint} error={error} placeholder={c.placeholder} value={value} maxLength={c.max}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setValue(e.target.value)} className="sm:min-w-0 sm:flex-1 [&_input]:font-mono" />
        <Button type="submit" disabled={busy} aria-busy={busy} className="sm:mb-7">
          {busy ? <><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />Checking with the register…</> : c.cta}
        </Button>
        <p className="t-caption basis-full text-text-secondary">Checked through IDSPay with the official register. Each new check is billed to BECCI, so a result from the last 30 days is reused.</p>
      </form>
      <div aria-live="polite">{res ? <ResultCard r={res} /> : !busy && <Empty kind={kind} />}{busy && <Skeleton />}</div>
    </div>
  );
}

function ResultCard({ r }: { r: Result }) {
  const [label, tone] = STATUS[r.status] ?? ["Unknown", "neutral"];
  const isError = !["verified", "not_verified"].includes(r.status);
  return (
    <section data-result={r.status} aria-label="Verification result" className={cx("flex flex-col gap-4 rounded-ds-lg border bg-bg-surface p-5", r.verified ? "border-status-success" : isError ? "border-border-default" : "border-status-error")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={cx("flex size-10 items-center justify-center rounded-full", r.verified ? "bg-status-success-bg text-status-success" : "bg-bg-muted text-text-secondary")}>
          <Icon name={r.verified ? "check" : isError ? "alert-circle" : "x"} size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="t-body-m-strong text-text-primary">{r.verified ? r.name : r.number}</p>
          <p className="t-caption font-mono text-text-secondary">{r.type === "cin" ? "CIN" : "Udyam"} · {r.number}</p>
        </div>
        <StatusPill tone={tone}>{label}</StatusPill>
      </div>
      <p className="t-body-s text-text-secondary">{r.message}</p>
      {isError && <p className="t-caption text-text-tertiary">This is not a verification result — the register was not checked successfully.</p>}
      {r.fields.length > 0 && (
        <dl className="grid gap-x-6 gap-y-3 border-t border-border-default pt-4 sm:grid-cols-2">
          {r.fields.map(([k, v]) => (
            <div key={k} className={cx("flex flex-col gap-0.5", /address/i.test(k) && "sm:col-span-2")}>
              <dt className="t-caption text-text-tertiary">{k}</dt><dd className="t-body-s break-words text-text-primary">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="t-caption text-text-tertiary">Checked {fmt(r.checkedAt)}{r.cached ? " · earlier result reused" : ""}{r.ref ? ` · Provider ref ${r.ref}` : ""}</p>
    </section>
  );
}

const Empty = ({ kind }: { kind: Kind }) => (
  <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 rounded-ds-lg border border-dashed border-border-strong p-6 text-center">
    <Icon name="shield" size={24} className="text-text-tertiary" />
    <p className="t-body-s text-text-secondary">Enter {kind === "cin" ? "a CIN" : "an Udyam number"} to see what the register holds.</p>
  </div>
);
const Skeleton = () => (
  <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5" aria-hidden>
    {[60, 40, 90, 70].map((w) => <span key={w} className="h-4 animate-pulse rounded bg-bg-muted" style={{ width: `${w}%` }} />)}
  </div>
);

function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <section aria-labelledby="hist-h" className="flex flex-col gap-3">
      <h2 id="hist-h" className="t-h4 text-text-primary">Your recent checks</h2>
      {rows.length === 0 ? <p className="t-body-s text-text-secondary">No checks yet.</p> : (
        <ul className="divide-y divide-border-default overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface" data-history>
          {rows.map((h) => {
            const [label, tone] = STATUS[h.status] ?? ["Unknown", "neutral"];
            return (
              <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className="t-label-s w-14 text-text-tertiary">{h.type === "cin" ? "CIN" : "Udyam"}</span>
                <span className="t-body-s min-w-0 flex-1 truncate"><span className="font-mono">{h.number}</span>{h.name && <span className="text-text-secondary"> · {h.name}</span>}</span>
                <span className="t-caption text-text-tertiary">{fmt(h.at)}{h.cached ? " · reused" : ""}</span>
                <StatusPill tone={tone}>{label}</StatusPill>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
