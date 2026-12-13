// Registration/onboarding chrome from Figma 05 — A2 "Top bar" with Phase rail (desktop) and
// mobile top bar (back · title · Save) with progress line.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Logo, cx } from "./ui";

// The member journey: registration → OTP → welcome → professional profile → digital presence → KYC/KYB → membership.
const PHASES = ["Register", "OTP", "Welcome", "Profile", "Presence", "Verify", "Membership"];
export type Phase = 1 | 2 | 3 | 4 | 5 | 6 | 7;

// Once registration is done (phase 4+), the rail shows only what is left: Profile → Presence → KYC/KYB → Membership.
const ONBOARDING = ["Profile", "Presence", "Verify (optional)", "Membership"];

// `off`: onboarding steps BECCI has switched off (System configuration); the rail leaves them out and renumbers.
export function PhaseRail({ current, done: doneList, off = [] }: { current: Phase; done?: boolean[]; off?: string[] }) {
  const all = (current >= 4 ? ONBOARDING : PHASES).map((p, i) => ({ p, i }));
  const list = current >= 4 ? all.filter((x) => !off.includes(x.p)) : all;
  const atIdx = current >= 4 ? current - 4 : current - 1;
  return (
    <ol className="hidden items-center gap-2 lg:flex" aria-label={current >= 4 ? "Steps left" : "Registration progress"}>
      {list.map(({ p, i: orig }, i) => {
        const n = i + 1, active = orig === atIdx, done = !active && (doneList && current >= 4 ? !!doneList[orig] : orig < atIdx);
        return (
          <li key={p} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-3 bg-border-strong xl:w-5" aria-hidden />}
            <span className={cx("t-label-s flex size-6 items-center justify-center rounded-full",
              done ? "bg-action-primary text-text-on-inverse" : active ? "border-2 border-action-primary bg-bg-surface text-text-accent" : "border border-border-strong bg-bg-surface text-text-tertiary")}>
              {done ? <Icon name="check" size={14} /> : n}
            </span>
            <span className={cx("t-label-m", active || done ? "text-text-primary" : "text-text-tertiary")} aria-current={active ? "step" : undefined}>{p}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function FlowTopBar({ phase, mobileTitle, backHref, onBack, progress, saveHref = "/dashboard", showSave = true, onSave, done, off }: { off?: string[]; phase: Phase; mobileTitle: string; backHref?: string; onBack?: () => void; progress?: number; saveHref?: string; showSave?: boolean; onSave?: () => void; done?: boolean[] }) {
  return (
    <>
      {/* Desktop / tablet */}
      <div className="hidden items-center border-b border-border-default bg-bg-surface px-6 py-5 md:flex lg:px-12">
        <Link href="/register" aria-label="BECCI Digital Passport"><Logo className="h-[22px] w-[90px]" /></Link>
        <div className="flex flex-1 justify-center"><PhaseRail current={phase} done={done} off={off} /></div>
        {showSave && (onSave
          ? <button type="button" onClick={onSave} className="t-label-m flex items-center gap-2 text-text-accent hover:underline"><Icon name="clock" size={18} />Save and finish later</button>
          : <Link href={saveHref} className="t-label-m flex items-center gap-2 text-text-accent hover:underline"><Icon name="clock" size={18} />Save and finish later</Link>)}
      </div>
      {/* Mobile */}
      <div className="md:hidden">
        <div className="flex h-14 items-center gap-3 bg-bg-page px-4">
          {onBack ? <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 flex size-11 items-center justify-center"><Icon name="arrow-left" size={24} /></button>
            : backHref ? <Link href={backHref} aria-label="Back" className="-ml-2 flex size-11 items-center justify-center"><Icon name="arrow-left" size={24} /></Link> : <Logo className="h-5 w-[82px]" />}
          <span className="t-label-m flex-1 text-text-secondary">{mobileTitle}</span>
          {showSave && (onSave ? <button type="button" onClick={onSave} className="t-label-m text-text-accent">Finish later</button> : <Link href={saveHref} className="t-label-m text-text-accent">Finish later</Link>)}
        </div>
        {progress !== undefined && <div className="h-[3px] bg-border-subtle"><div className="h-[3px] bg-action-primary ds-motion" style={{ width: `${progress}%` }} /></div>}
      </div>
    </>
  );
}

/* Centred 600px content column used by A2–A5, B1–B2 (desktop pt-64/pb-96) */
export function FlowColumn({ overline, title, lead, children, wide }: { overline?: ReactNode; title: ReactNode; lead?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <main className={cx("bdp-flow mx-auto flex w-full flex-col gap-6 px-4 pb-28 pt-6 md:gap-8 md:px-0 md:pb-24 md:pt-16", wide ? "md:w-[720px] lg:w-[776px]" : "md:w-[600px]")}>
      <div className="flex flex-col gap-3">
        {overline && <span className="hidden w-fit items-center rounded-full border border-action-primary/25 bg-bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-action-primary md:inline-flex">{overline}</span>}
        <h1 className="flow-title">{title}</h1>
        <span aria-hidden className="h-0.5 w-12 bg-signature-gold" />
        {lead && <p className="t-body-m md:t-body-l max-w-[600px] text-text-secondary">{lead}</p>}
      </div>
      {children}
    </main>
  );
}

/* Actions row: Back (secondary) · note · primary. On mobile the primary is a sticky full-width bottom bar. */
export function FlowActions({ back, note, primary }: { back?: ReactNode; note?: ReactNode; primary: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t border-border-default bg-bg-surface p-4 md:static md:border-0 md:bg-transparent md:p-0 [&>*:last-child]:flex-1 md:[&>*:last-child]:flex-none">
      {back && <div className="hidden md:block">{back}</div>}
      <span className="hidden flex-1 md:block" />
      {note && <span className="t-caption hidden text-text-tertiary md:block">{note}</span>}
      {primary}
    </div>
  );
}
