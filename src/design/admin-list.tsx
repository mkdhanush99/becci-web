// Admin list-view primitives (Figma U2 Members pattern), shared by every admin list page:
// pill filters + search + Apply/Clear, a hairline table frame, and a pager. Server-safe (no hooks).
import Link from "next/link";
import type { ReactNode } from "react";
import { btnClass, cx } from "./ui";

export function FilterBar({ action, clear = action, children, hidden }: { action: string; clear?: string; children: ReactNode; hidden?: Record<string, string> }) {
  return (
    <form className="flex flex-wrap items-center gap-3" action={action}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button className={btnClass("primary", "!min-h-11")}>Apply</button>
      <Link href={clear} className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">Clear all</Link>
    </form>
  );
}

/** Pill select: "State: any". Highlighted when a value is chosen. */
export function FilterSelect({ name, value, label, options, anyLabel }: { name: string; value: string; label: string; options: [string, string][]; anyLabel?: string }) {
  return (
    <label className={cx("t-label-m relative flex h-11 min-w-0 max-w-full items-center rounded-full border px-4", value ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary")}>
      <span className="sr-only">{label}</span>
      <select name={name} defaultValue={value} className="w-full min-w-0 appearance-none truncate bg-transparent pr-1 outline-none">
        <option value="">{anyLabel ?? `${label}: any`}</option>{options.map(([v, l]) => <option key={v} value={v}>{label}: {l}</option>)}
      </select>
    </label>
  );
}

export function FilterSearch({ name = "q", value, placeholder, label = "Search" }: { name?: string; value: string; placeholder: string; label?: string }) {
  return (
    <label className="relative w-full md:w-[320px]"><span className="sr-only">{label}</span>
      <input name={name} defaultValue={value} placeholder={placeholder} className="t-body-m h-11 w-full rounded-ds-md border border-border-strong bg-bg-surface px-4 outline-none focus:border-2 focus:border-border-focus" />
    </label>
  );
}

/** Quick-queue tabs as links (Support status, Moderation sources). */
export function QueueTabs({ items }: { items: { label: string; href: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label="Queues" className="flex flex-wrap gap-2">
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={cx("t-label-m flex min-h-10 items-center gap-2 rounded-full border px-4", t.active ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary hover:border-border-strong")}>
          {t.label}{t.count != null && <span className="tabular-nums text-text-secondary">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export const TH = "px-4 py-3 font-medium";
export const TD = "px-4 py-3";
export const TR = "border-t border-border-subtle align-top hover:bg-bg-subtle";

/** Hairline table frame with sentence-case headers. Rows are passed as children (<tr className={TR}>). */
export function Table({ head, children, min = 880, className, label = "Table (scrolls sideways on small screens)" }: { head: ReactNode[]; children: ReactNode; min?: number; className?: string; label?: string }) {
  // Focusable so keyboard users can scroll it when it is wider than the screen.
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cx("overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface", className)}>
      <table className="t-body-m w-full tabular-nums" style={{ minWidth: min }}>
        <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{head.map((h, i) => <th key={i} className={TH}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** `pages` when the total is known; otherwise `hasNext` (large logs are not counted). */
export function Pager({ page, pages, hasNext, per, total, href }: { page: number; pages?: number; hasNext?: boolean; per: number; total?: number; href: (p: number) => string }) {
  const next = pages != null ? page < pages : !!hasNext;
  return (
    <div className="t-caption mt-4 flex flex-wrap items-center gap-4 text-text-secondary">
      <span className="tabular-nums">{total != null ? `${total} result${total === 1 ? "" : "s"} · ` : ""}Rows per page {per} · Page {page}{pages != null ? ` of ${pages}` : ""}</span>
      {page > 1 && <Link href={href(page - 1)} className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">Previous</Link>}
      {next && <Link href={href(page + 1)} className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">Next</Link>}
    </div>
  );
}
