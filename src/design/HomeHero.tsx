// Home screen hero: answers "What is my membership status? What do I do next? Where do I do it?" in one card.
// One primary action, an optional quiet secondary, and the journey stepper below (collapsed on phones).
import Link from "next/link";
import type { HomeState, StepState } from "@/lib/home-state";
import { formatInr } from "@/lib/home-state";
import { ButtonLink, Icon, StatusPill, cx } from "./ui";

const DOT: Record<StepState, string> = {
  done: "bg-status-success text-text-on-inverse",
  current: "bg-action-primary text-text-on-inverse ring-4 ring-action-primary/15",
  todo: "border border-border-default bg-bg-surface text-text-tertiary",
  blocked: "border border-dashed border-border-default bg-bg-subtle text-text-tertiary",
};

export function HomeHero({ s, hint }: { s: HomeState; hint?: string }) {
  const cur = s.stepper.findIndex((x) => x.state === "current");
  const doneN = s.stepper.filter((x) => x.state === "done").length;
  const total = s.stepper.length;
  const here = cur >= 0 ? s.stepper[cur] : null;
  const active = s.key === "G_active";
  return (
    <section aria-labelledby="home-status" data-home-state={s.key} data-home-letter={s.letter}
      className={cx("flex flex-col gap-5 rounded-ds-lg border p-5 sm:p-6", active ? "border-border-default bg-bg-surface" : "border-border-default bg-bg-surface shadow-[0_1px_0_rgba(15,23,42,0.04)]")}>
      <div className="flex flex-col gap-2">
        <StatusPill tone={s.tone} className="w-fit">{s.status}</StatusPill>
        <h1 id="home-status" className="reg-serif text-[26px] leading-[1.15] text-text-primary sm:text-[32px]">{s.title}</h1>
        <p className="t-body-m text-text-secondary">{s.body}</p>
        {hint && <p className="t-body-s text-text-tertiary" data-home-hint>{hint}</p>}
      </div>

      {s.reason && (
        <div className="flex items-start gap-3 rounded-ds-md border border-status-error/40 bg-status-error-bg px-4 py-3" data-home-reason>
          <Icon name="alert-circle" size={20} className="mt-0.5 text-status-error" />
          <p className="t-body-s min-w-0 text-text-primary"><span className="block font-medium">What BECCI asked for</span>{s.reason}</p>
        </div>
      )}

      {s.amounts && s.amounts.length > 0 && (
        <dl className="flex flex-col divide-y divide-border-subtle rounded-ds-md border border-border-default" data-home-amounts>
          {s.amounts.map((a) => (
            <div key={a.plan} className="flex flex-col gap-1 px-4 py-3">
              <dt className="t-label-m text-text-primary">{a.plan}</dt>
              <dd className="t-body-s flex flex-wrap items-baseline gap-x-3 gap-y-1 text-text-secondary">
                {a.waived > 0 ? <>
                  <span>Fee <s className="tabular-nums">{formatInr(a.fee)}</s></span>
                  <span className="text-status-success">Waived {formatInr(a.waived)}</span>
                  <span className="t-label-m tabular-nums text-text-primary">You pay {formatInr(a.amount)}</span>
                </> : <span className="t-label-m tabular-nums text-text-primary">{formatInr(a.amount)}</span>}
                {a.why && <span className="basis-full text-text-tertiary">{a.why}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {s.progress && (
        <p className="t-body-s flex items-center gap-2 text-text-secondary" data-home-progress>
          <span className="tabular-nums font-medium text-text-primary">{s.progress.done} of {s.progress.total}</span> steps done
        </p>
      )}

      {(s.cta || s.secondary) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {s.cta && <ButtonLink href={s.cta.href} icon="arrow-right" className="min-h-12 w-full sm:w-auto" data-home-cta>{s.cta.label}</ButtonLink>}
          {s.secondary && <Link href={s.secondary.href} className="t-label-m inline-flex min-h-11 items-center justify-center rounded-ds-md px-3 text-text-accent hover:underline sm:justify-start" data-home-secondary>{s.secondary.label}</Link>}
        </div>
      )}

      {!active && s.key !== "G_renew" && (
        <details className="group border-t border-border-subtle pt-4 [&_summary::-webkit-details-marker]:hidden" data-home-stepper open={false}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
            <span className="flex flex-1 gap-1" aria-hidden>
              {s.stepper.map((x) => <span key={x.key} className={cx("h-1.5 flex-1 rounded-full", x.state === "done" ? "bg-status-success" : x.state === "current" ? "bg-action-primary" : "bg-border-subtle")} />)}
            </span>
            <span className="t-label-s shrink-0 text-text-secondary">{here ? `Step ${cur + 1} of ${total} · ${here.label}` : `${doneN} of ${total} done`}</span>
            <Icon name="chevron-down" size={16} className="shrink-0 text-text-secondary transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ol className="mt-3 flex flex-col" aria-label="Membership journey">
            {s.stepper.map((x, i) => (
              <li key={x.key} className="relative flex items-start gap-3 pb-3 last:pb-0" data-step={x.key} data-step-state={x.state} aria-current={x.state === "current" ? "step" : undefined}>
                {i < total - 1 && <span aria-hidden className={cx("absolute left-[11px] top-6 bottom-0 w-px", x.state === "done" ? "bg-status-success" : "bg-border-default")} />}
                <span className={cx("relative flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium", DOT[x.state])}>
                  {x.state === "done" ? <Icon name="check" size={14} /> : x.state === "blocked" ? <Icon name="lock" size={12} /> : i + 1}
                </span>
                <span className="flex min-w-0 flex-col pt-0.5">
                  <span className={cx("t-body-s", x.state === "current" ? "font-medium text-text-primary" : x.state === "done" ? "text-text-primary" : "text-text-secondary")}>
                    {x.label}<span className="sr-only"> — {x.state === "done" ? "completed" : x.state === "current" ? "current step" : x.state === "blocked" ? "not available yet" : "to do"}</span>
                  </span>
                  {x.note && <span className="t-caption text-text-tertiary">{x.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
