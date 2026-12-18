// The Chamber Register — shared building blocks for the member portal and admin console.
// Server-safe (no hooks). Interactive pieces (filter bar, preview drawer, pending nav) live in ./register-client.tsx.
// Rules: white paper, silver-blue rules, Source Serif 4 for titles and verified figures, gold only for BECCI verification.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, cx } from "./ui";
import type { IconName } from "./icon-data";

/** A hairline rule that begins with a short champagne segment. Sits under page titles. */
export function Hallmark({ className }: { className?: string }) {
  return <div aria-hidden className={cx("reg-hallmark", className)} />;
}

/** The BECCI seal: shown only beside something BECCI has verified. Never decoration. */
export function Seal({ size = 18, label = "Verified by BECCI", className }: { size?: number; label?: string; className?: string }) {
  return (
    <span className={cx("reg-seal", className)} style={{ width: size, height: size }} role="img" aria-label={label} title={label} data-seal>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 12 12" fill="none" aria-hidden><path d="M2.5 6.2 5 8.6l4.6-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

/** "Verified by BECCI" with the seal, or a muted "Self-reported" when BECCI has not verified it. */
export function VerifiedTag({ verified, children }: { verified: boolean; children?: ReactNode }) {
  return verified
    ? <span className="t-label-s inline-flex items-center gap-1.5 text-text-gold"><Seal size={16} label="" />{children ?? "Verified by BECCI"}</span>
    : <span className="t-label-s text-text-secondary">{children ?? "Self-reported"}</span>;
}

/** Section heading inside a page: sentence case, with an optional link or action on the right. */
export function SectionTitle({ id, children, action, count, className }: { id?: string; children: ReactNode; action?: ReactNode; count?: number; className?: string }) {
  return (
    <div className={cx("flex min-h-8 items-baseline justify-between gap-3", className)}>
      <h2 id={id} className="text-[15px] font-semibold leading-6 text-text-primary">{children}{count !== undefined && <span className="ml-2 font-normal tabular-nums text-text-secondary">{count}</span>}</h2>
      {action}
    </div>
  );
}

/** A quiet "See all →" style link for section headers and rows. */
export function MoreLink({ href, children, className, ...p }: { href: string; children: ReactNode; className?: string } & Record<string, unknown>) {
  return <Link href={href} className={cx("t-label-m group inline-flex min-h-9 items-center gap-1 text-text-accent hover:underline hover:underline-offset-4 max-lg:min-h-11", className)} {...p}>{children}<Icon name="arrow-right" size={14} className="transition-transform duration-150 group-hover:translate-x-0.5" /></Link>;
}

export type LedgerItem = { label: string; value: ReactNode; verified?: boolean; href?: string; note?: ReactNode; empty?: ReactNode; serif?: boolean; key?: string };
/** Figures set like a ledger: one ruled strip, tabular numbers, the serif for verified totals.
 *  An item with `empty` shows that sentence instead of a bare zero. */
export function Ledger({ items, className, label }: { items: LedgerItem[]; className?: string; label?: string }) {
  return (
    <dl aria-label={label} className={cx("grid gap-px overflow-hidden rounded-[10px] border border-border-default bg-border-default", items.length >= 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2", className)} data-ledger>
      {items.map((it, i) => {
        const body = (
          <>
            <dt className="t-body-s text-text-secondary">{it.label}</dt>
            <dd className="mt-1 flex min-w-0 flex-col gap-1">
              {it.empty ? <span className="t-body-s text-text-primary">{it.empty}</span> : (
                <span className={cx("flex items-center gap-2 tabular-nums text-text-primary", it.serif ? "reg-serif text-[28px] leading-9" : "text-[24px] font-medium leading-8")}>
                  {it.value}{it.verified && <Seal size={18} />}
                </span>
              )}
              {it.note && <span className="t-caption text-text-secondary">{it.note}</span>}
            </dd>
          </>
        );
        const cls = cx("flex min-w-0 flex-col bg-bg-surface px-4 py-4 sm:px-5",
          i === items.length - 1 && items.length % 2 === 1 && "max-sm:col-span-2",
          items.length > 3 && i === items.length - 1 && items.length % 3 === 1 && "sm:col-span-3",
          items.length > 3 && i === items.length - 1 && items.length % 3 === 2 && "sm:col-span-2");
        return it.href
          ? <Link key={it.key ?? it.label} href={it.href} className={cx(cls, "reg-row")} data-kpi={it.label}>{body}</Link>
          : <div key={it.key ?? it.label} className={cls} data-kpi={it.label}>{body}</div>;
      })}
    </dl>
  );
}

/** A task the member must act on: icon, what and why, one verb. `primary` makes the verb the page's main button. */
export function TaskRow({ icon, title, sub, href, cta, primary, tone }: { icon: IconName; title: ReactNode; sub?: ReactNode; href: string; cta: string; primary?: boolean; tone?: "warning" }) {
  return (
    <li>
      <Link href={href} className="reg-row group flex items-center gap-4 px-1 py-4 sm:px-3" data-task>
        <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-[8px] border", tone === "warning" ? "border-[#E9D7AE] bg-status-warning-bg text-status-warning" : "border-border-default text-text-accent")}><Icon name={icon} size={18} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-body-m font-medium text-text-primary">{title}</span>
          {sub && <span className="t-body-s text-text-secondary">{sub}</span>}
        </span>
        <span className={cx("reg-press t-label-m hidden shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 py-2 sm:inline-flex",
          primary ? "bg-action-primary text-text-on-inverse group-hover:bg-action-primary-hover" : "border border-border-default text-action-primary group-hover:border-action-primary")}>{cta}</span>
        <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary sm:hidden" />
      </Link>
    </li>
  );
}

/** A ruled list: rows separated by silver-blue rules, top and bottom closed. */
export function RuledList({ children, className, label, ...p }: { children: ReactNode; className?: string; label?: string } & Record<string, unknown>) {
  return <ul role="list" aria-label={label} className={cx("divide-y divide-border-default border-y border-border-default", className)} {...p}>{children}</ul>;
}

/** Inline empty state for a section: what will appear here, and the one action that starts it. */
export function EmptyLine({ icon = "info", title, children, action }: { icon?: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-y border-border-default py-6 sm:flex-row sm:items-center sm:gap-4" data-empty>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border-default text-text-secondary"><Icon name={icon} size={18} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="t-body-m font-medium text-text-primary">{title}</p>
        {children && <p className="t-body-s text-text-secondary">{children}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Calendar date block for schedules: month over day, in a ruled box. */
export function DateBlock({ at }: { at: Date }) {
  return (
    <span className="flex w-11 shrink-0 flex-col items-center rounded-[8px] border border-border-default py-1 leading-none">
      <span className="text-[11px] font-medium text-text-secondary">{at.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
      <span className="reg-serif text-[18px] leading-6 text-text-primary">{at.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
    </span>
  );
}

/* Skeletons — shown by loading.tsx while a route's data loads. Shapes follow the real layout. */
export const Skel = ({ className }: { className?: string }) => <span aria-hidden className={cx("reg-skel block", className)} />;

export function PageSkeleton({ variant = "list" }: { variant?: "list" | "dashboard" | "table" }) {
  return (
    <div className="flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" aria-busy="true" role="status" aria-label="Loading">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-col gap-3"><Skel className="h-3.5 w-32" /><Skel className="h-9 w-72 max-w-full" /><Skel className="h-4 w-[28rem] max-w-full" /></div>
      <div className="reg-hallmark opacity-60" />
      {variant === "dashboard" ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-4 py-2"><Skel className="size-9" /><div className="flex flex-1 flex-col gap-2"><Skel className="h-4 w-2/3" /><Skel className="h-3 w-1/2" /></div></div>)}<Skel className="mt-4 h-28 w-full" /></div>
          <div className="flex flex-col gap-4"><Skel className="h-40 w-full" /><Skel className="h-24 w-full" /></div>
        </div>
      ) : variant === "table" ? (
        <div className="flex flex-col gap-3"><Skel className="h-10 w-full max-w-xl" /><div className="flex flex-col divide-y divide-border-subtle rounded-[10px] border border-border-default">{Array.from({ length: 7 }).map((_, i) => <div key={i} className="flex gap-6 px-4 py-3.5"><Skel className="h-4 w-1/4" /><Skel className="h-4 w-1/5" /><Skel className="h-4 w-1/6" /><Skel className="ml-auto h-4 w-16" /></div>)}</div></div>
      ) : (
        <div className="flex flex-col gap-3"><div className="flex gap-2"><Skel className="h-10 w-64" /><Skel className="h-10 w-24" /><Skel className="h-10 w-24" /></div><div className="flex flex-col divide-y divide-border-subtle border-y border-border-default">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex flex-col gap-2 py-4"><Skel className="h-3 w-24" /><Skel className="h-4 w-1/2" /><Skel className="h-3 w-1/3" /></div>)}</div></div>
      )}
    </div>
  );
}
