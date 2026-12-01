"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Icon, TextField, inputClass, type Vis } from "@/design/ui";
import { Radio, Toast, Toggle, VisibilityMenu } from "@/design/interactive";
import { DAYS, HOURS_MODES, MAX_CLOSURES, MAX_SLOTS, type BizHours, type DayKey, type PlaceVis } from "@/lib/business";
import { BizFrame, panel } from "../../BizFrame";
import { saveHours } from "../../actions";

const VIS_ALLOWED: Vis[] = ["public", "members", "private"];

export function HoursForm({ id, crumb, initial }: { id: string; crumb: string; initial: BizHours }) {
  const router = useRouter();
  const [h, setH] = useState<BizHours>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const setDay = (k: DayKey, patch: Partial<BizHours["days"][DayKey]>) => {
    setH((p) => ({ ...p, days: { ...p.days, [k]: { ...p.days[k], ...patch } } }));
    setErrors((e) => { const n = { ...e }; delete n[k]; delete n.days; return n; });
  };
  const setSlot = (k: DayKey, idx: number, key: "from" | "to", val: string) => {
    const slots = h.days[k].slots.map((s, i) => (i === idx ? { ...s, [key]: val } : s));
    setDay(k, { slots });
  };
  const copyMonday = () => {
    const mon = h.days.mon;
    setH((p) => {
      const days = { ...p.days };
      for (const d of ["tue", "wed", "thu", "fri"] as DayKey[]) days[d] = { open: mon.open, slots: mon.slots.map((s) => ({ ...s })) };
      return { ...p, days };
    });
    setToast("Copied Monday hours to Tue–Fri");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveHours(id, h);
      if ("errors" in res && res.errors) { setErrors(res.errors); return; }
      if ("hours" in res && res.hours) setH(res.hours);
      setErrors({});
      setToast("Operating hours saved");
      router.refresh();
    });
  };

  const errList = Object.values(errors);

  return (
    <BizFrame crumb={crumb} title="Operating hours" lead="Let customers know when your business is open, and any upcoming holidays."
      mobileTitle="Operating hours" formId="biz-hours" pending={pending} sections={{ id, current: "hours" }}>
      <form id="biz-hours" onSubmit={submit} className="flex flex-col gap-6" noValidate>
        {errList.length > 0 && <Alert tone="error" title="Check your operating hours">{errList[0]}</Alert>}

        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-h3 text-text-primary">Schedule</h2>
            <div className="flex items-center gap-2">
              <span className="t-body-s text-text-secondary">On Passport</span>
              <VisibilityMenu value={h.vis as Vis} allowed={VIS_ALLOWED} onChange={(v) => setH((p) => ({ ...p, vis: v as PlaceVis }))} />
            </div>
          </div>

          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">How you operate</legend>
            {HOURS_MODES.map((m) => (
              <Radio key={m.value} name="hoursMode" value={m.value} label={m.label} sub={m.sub}
                checked={h.mode === m.value} onChange={() => setH((p) => ({ ...p, mode: m.value }))} />
            ))}
          </fieldset>

          {h.mode === "set" && (
            <div className="flex flex-col divide-y divide-border-subtle border-t border-border-subtle pt-2">
              {DAYS.map((d) => {
                const day = h.days[d.key];
                const err = errors[d.key];
                return (
                  <div key={d.key} className="flex flex-col gap-3 py-3.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-[140px]">
                        <Toggle name={`day-${d.key}`} label={d.label} checked={day.open}
                          onChange={(open) => setDay(d.key, { open, slots: open && !day.slots.length ? [{ from: "09:00", to: "18:00" }] : day.slots })} />
                      </div>
                      {!day.open ? (
                        <span className="t-body-s text-text-tertiary">Closed</span>
                      ) : (
                        <div className="flex flex-1 flex-col gap-2">
                          {day.slots.map((s, idx) => (
                            <div key={idx} className="flex flex-wrap items-center gap-2">
                              <input type="time" aria-label={`${d.label} opening time ${idx + 1}`} value={s.from}
                                onChange={(e) => setSlot(d.key, idx, "from", e.target.value)}
                                className={`${inputClass(!!err)} !w-auto min-w-[132px]`} />
                              <span className="t-body-s text-text-secondary">to</span>
                              <input type="time" aria-label={`${d.label} closing time ${idx + 1}`} value={s.to}
                                onChange={(e) => setSlot(d.key, idx, "to", e.target.value)}
                                className={`${inputClass(!!err)} !w-auto min-w-[132px]`} />
                              {idx > 0 && (
                                <button type="button" aria-label={`Remove second session on ${d.label}`}
                                  onClick={() => setDay(d.key, { slots: day.slots.filter((_, i) => i !== idx) })}
                                  className="flex size-11 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle hover:text-status-error">
                                  <Icon name="trash" size={18} />
                                </button>
                              )}
                            </div>
                          ))}
                          <div className="flex flex-wrap items-center gap-4">
                            {day.slots.length < MAX_SLOTS && (
                              <button type="button" onClick={() => setDay(d.key, { slots: [...day.slots, { from: "14:00", to: "19:00" }] })}
                                className="t-label-s inline-flex min-h-9 items-center gap-1 text-text-accent hover:underline">
                                <Icon name="plus" size={14} />Add afternoon/evening session
                              </button>
                            )}
                            {d.key === "mon" && (
                              <button type="button" onClick={copyMonday} className="t-label-s inline-flex min-h-9 items-center gap-1 text-text-accent hover:underline">
                                <Icon name="copy" size={14} />Copy Monday to Tue–Fri
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    {err && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{err}</p>}
                  </div>
                );
              })}
            </div>
          )}

          <TextField id="hoursNote" label="Hours note" required={false} maxLength={120}
            hint="Optional — e.g. Lunch break 1–2 pm, or Sunday deliveries by prior order."
            value={h.note ?? ""} onChange={(e) => setH((p) => ({ ...p, note: e.target.value }))} />
        </section>

        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="t-h3 text-text-primary">Holidays and planned closures</h2>
              <p className="t-body-s text-text-secondary">Upcoming dates when you are closed. Past dates are hidden automatically.</p>
            </div>
            {(h.closures?.length ?? 0) < MAX_CLOSURES && (
              <Button type="button" variant="secondary" iconLeft="plus"
                onClick={() => setH((p) => ({ ...p, closures: [...(p.closures ?? []), { date: "", label: "" }] }))}>
                Add closure
              </Button>
            )}
          </div>
          {errors.closures && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{errors.closures}</p>}
          {(h.closures?.length ?? 0) > 0 && (
            <div className="flex flex-col gap-3">
              {(h.closures ?? []).map((c, idx) => (
                <div key={idx} className="flex flex-wrap items-end gap-3">
                  <div className="w-full sm:w-[190px]">
                    <TextField id={`closure-date-${idx}`} type="date" label="Date" required={false} value={c.date}
                      onChange={(e) => setH((p) => ({ ...p, closures: (p.closures ?? []).map((x, i) => (i === idx ? { ...x, date: e.target.value } : x)) }))} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <TextField id={`closure-label-${idx}`} label="Reason" required={false} maxLength={60} placeholder="e.g. Sankranti, Stock-taking"
                      value={c.label} onChange={(e) => setH((p) => ({ ...p, closures: (p.closures ?? []).map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) }))} />
                  </div>
                  <button type="button" aria-label={`Remove closure ${idx + 1}`}
                    onClick={() => setH((p) => ({ ...p, closures: (p.closures ?? []).filter((_, i) => i !== idx) }))}
                    className="flex size-12 items-center justify-center rounded-ds-md border border-border-default text-text-secondary hover:bg-bg-subtle hover:text-status-error">
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </form>
      <Toast message={toast} onDone={() => setToast(null)} />
    </BizFrame>
  );
}
