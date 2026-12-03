"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Icon, StatusPill, TextField, VisibilityPill, type Vis } from "@/design/ui";
import { Dialog, VisibilityMenu } from "@/design/interactive";
import type { RegVis } from "@/lib/business";
import { BizFrame } from "../../BizFrame";
import { finishRegistrations, removeRegistration, saveRegistration, setRegistrationVis } from "../../actions";

const Badge = ({ r }: { r: Row }) => (r.verified ? <StatusPill tone="success">Verified by BECCI</StatusPill> : <StatusPill tone="self">Self-declared</StatusPill>);
type Row = { key: string; label: string; example: string; fixed: boolean; masked: string | null; vis: RegVis; verified?: boolean };
const ALLOWED: Vis[] = ["public", "members", "private"];

export function RegistrationsForm({ id, setup, crumb, lead, main, other }: { id: string; setup: boolean; crumb: string; lead: string; main: Row[]; other: Row[] }) {
  const router = useRouter();
  const [showOther, setShowOther] = useState(other.some((r) => r.masked));
  const [edit, setEdit] = useState<Row | null>(null);
  const [num, setNum] = useState(""), [err, setErr] = useState(""), [vis, setVis] = useState<RegVis>("private");
  const [pending, start] = useTransition();
  const rows = showOther ? [...main, ...other] : main;
  const open = (r: Row) => { setEdit(r); setNum(""); setErr(""); setVis(r.vis); };
  const save = () => edit && start(async () => {
    const r = await saveRegistration(id, edit.key, num, vis);
    if ("error" in r && r.error) { setErr(r.error); return; }
    setNum(""); setEdit(null); router.refresh(); // plain number is not kept in the page after saving
  });
  const remove = () => edit && start(async () => { await removeRegistration(id, edit.key); setEdit(null); router.refresh(); });
  const changeVis = (r: Row, v: Vis) => start(async () => { await setRegistrationVis(id, r.key, v as RegVis); router.refresh(); });
  const visCell = (r: Row) => r.fixed ? <VisibilityPill mode="never" chevron={false} />
    : r.masked ? <VisibilityMenu value={r.vis as Vis} allowed={ALLOWED} onChange={(v) => changeVis(r, v)} /> : null;
  const action = (r: Row) => <button type="button" onClick={() => open(r)} className="t-label-m text-text-accent hover:underline">{r.masked ? "Edit" : "Add"}<span className="sr-only"> {r.label}</span></button>;
  const number = (r: Row) => r.masked
    ? <span className="t-body-m flex items-center gap-2 text-text-primary"><Icon name="lock" size={14} className="text-text-secondary" />{r.masked}</span>
    : <span className="t-body-m text-text-tertiary">Not added</span>;

  return (
    <BizFrame crumb={crumb} title="Registrations" lead={lead} mobileTitle="Registrations" formId="biz-regs" pending={pending} setup={setup} sections={{ id, current: "registrations" }} width="lg">
      <form id="biz-regs" onSubmit={(e) => { e.preventDefault(); start(() => finishRegistrations(id, setup)); }} className="flex flex-col gap-6">
        {/* Desktop table */}
        <div className="hidden overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface md:block">
          <table className="w-full table-fixed text-left">
            <thead className="t-label-s bg-bg-subtle text-text-secondary">
              <tr><th className="w-[28%] px-6 py-3 font-medium">Registration</th><th className="w-[32%] px-4 py-3 font-medium">Number</th><th className="w-[18%] px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">On Passport</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-border-subtle">
                  <td className="t-body-m-strong px-6 py-4 text-text-primary">{r.label}</td>
                  <td className="px-4 py-4">{number(r)}</td>
                  <td className="px-4 py-4">{r.masked && <Badge r={r} />}</td>
                  <td className="px-4 py-4"><div className="flex items-center gap-4">{visCell(r)}{action(r)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Mobile stacked cards */}
        <ul className="flex flex-col gap-3 md:hidden">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4">
              <div className="flex items-center gap-3"><span className="t-body-m-strong flex-1 text-text-primary">{r.label}</span>{action(r)}</div>
              {number(r)}
              {r.masked && <div className="flex flex-wrap items-center gap-2"><Badge r={r} />{visCell(r)}</div>}
              {!r.masked && r.fixed && <div><VisibilityPill mode="never" chevron={false} /></div>}
            </li>
          ))}
        </ul>
        {!showOther && other.length > 0 && (
          <button type="button" onClick={() => setShowOther(true)} className="t-label-m flex items-center gap-2 self-start text-left text-text-accent hover:underline">
            <Icon name="plus" size={18} />Show other registrations ({other.map((o) => o.label.replace(/ (recognition|seller ID)$/, "")).join(", ")})
          </button>
        )}
        <Alert tone="info" title="How identifiers are handled">Numbers are stored encrypted and shown masked. PAN and Aadhaar-related data are never shown on your Passport. Adding a number does not verify it: ask BECCI to check it in Verification. BECCI does not fetch turnover or financial data from it.</Alert>
      </form>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit ? `${edit.masked ? "Replace" : "Add"} ${edit.label}` : ""}
        actions={<>
          {edit?.masked && <Button type="button" variant="ghost" onClick={remove} disabled={pending}>Remove</Button>}
          <Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
          <Button type="button" onClick={save} disabled={pending || !num.trim()}>{pending ? "Saving…" : "Save"}</Button>
        </>}>
        {edit && (
          <div className="flex flex-col gap-4">
            <TextField id="reg-number" label={`${edit.label} number`} hint={`Example: ${edit.example}. Stored encrypted; shown masked.`} error={err || null}
              value={num} onChange={(e) => { setNum(e.target.value); setErr(""); }} autoComplete="off" spellCheck={false} autoCapitalize="characters" />
            <div className="flex items-center gap-3">
              <span className="t-body-s text-text-secondary">On Passport</span>
              {edit.fixed ? <VisibilityPill mode="never" chevron={false} /> : <VisibilityMenu value={vis as Vis} allowed={ALLOWED} onChange={(v) => setVis(v as RegVis)} />}
            </div>
            {edit.fixed && <p className="t-caption text-text-secondary">PAN is protected by BECCI policy and never shown on your Passport.</p>}
          </div>
        )}
      </Dialog>
    </BizFrame>
  );
}
