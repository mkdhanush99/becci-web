// Standard page header for the member portal, same order on every page:
// 1 breadcrumb (optional) · 2 title · 3 short description · 4 page tabs (optional) · 5 primary actions (beside the title).
// Tabs are real links (?tab=…), so each tab has its own URL, works without JavaScript and keeps browser history.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, cx } from "./ui";
import { LinkPending } from "./register-client";
import type { IconName } from "./icon-data";

export type Crumb = { label: string; href?: string };
export type Tab = { key: string; label: string; href: string; icon?: IconName; count?: number };

export function PageHead({ crumbs, title, description, actions, tabs, active, meta }: { crumbs?: Crumb[]; title: ReactNode; description?: ReactNode; actions?: ReactNode; tabs?: Tab[]; active?: string; meta?: ReactNode }) {
  return (
    <header className={cx("flex flex-col gap-4", tabs ? "" : "pb-1")} data-page-header>
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Page breadcrumb" className="-mb-2 lg:hidden">
          <ol className="t-label-s flex flex-wrap items-center gap-1 text-text-tertiary">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <Icon name="chevron-right" size={12} className="text-border-strong" />}
                {c.href ? <Link href={c.href} className="hover:text-text-primary">{c.label}</Link> : <span>{c.label}</span>}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="flex min-w-0 max-w-[720px] flex-col gap-1.5">
          <h1 className="reg-serif text-[28px] leading-[1.15] text-text-primary sm:text-[34px]">{title}</h1>
          {description && <p className="t-body-m max-w-[640px] text-text-secondary">{description}</p>}
          {meta && <div className="flex flex-wrap items-center gap-2 pt-1">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {tabs ? <PageTabs tabs={tabs} active={active ?? tabs[0]?.key} /> : <div aria-hidden className="reg-hallmark" />}
    </header>
  );
}

export function PageTabs({ tabs, active, label = "Sections of this page" }: { tabs: Tab[]; active: string; label?: string }) {
  return (
    <nav aria-label={label} className="-mx-4 border-b border-border-default px-4 sm:mx-0 sm:px-0" data-page-tabs>
      <ul className="no-scrollbar -mb-px flex gap-1 overflow-x-auto" role="list">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key} className="shrink-0">
              <Link href={t.href} scroll={false} aria-current={on ? "page" : undefined} data-tab={t.key}
                className={cx("t-label-m ds-motion relative flex h-11 items-center gap-2 rounded-t-ds-sm px-3 outline-offset-[-2px]",
                  "after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-full after:transition-colors",
                  on ? "font-semibold text-text-primary after:bg-action-primary" : "text-text-secondary after:bg-transparent hover:text-text-primary hover:after:bg-border-default")}>
                {t.icon && <Icon name={t.icon} size={16} className={on ? "text-text-primary" : "text-text-tertiary"} />}
                {t.label}
                {t.count !== undefined && t.count > 0 && <span className="t-caption rounded-full bg-bg-muted px-1.5 tabular-nums text-text-secondary">{t.count}</span>}
                <LinkPending />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A content section with its own heading and the actions that act on it, next to the heading. */
export function Section({ id, title, description, action, children, className }: { id: string; title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cx("flex flex-col gap-4 border-t border-border-default pt-6 first:border-0 first:pt-0", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="text-[16px] font-semibold leading-6 text-text-primary">{title}</h2>
          {description && <p className="t-body-s text-text-secondary">{description}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Label / value rows with an optional per-row action (e.g. "Change"). */
export function Facts({ rows }: { rows: { k: string; v: ReactNode; action?: ReactNode; testId?: string }[] }) {
  return (
    <dl className="divide-y divide-border-subtle rounded-[10px] border border-border-default">
      {rows.map((r) => (
        <div key={r.k} className="grid grid-cols-1 gap-x-6 gap-y-0.5 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-center">
          <dt className="t-body-s text-text-secondary">{r.k}</dt>
          <dd className="t-body-s min-w-0 break-words text-text-primary" data-testid={r.testId}>{r.v}</dd>
          {r.action ? <dd className="sm:justify-self-end">{r.action}</dd> : <dd className="max-sm:hidden" />}
        </div>
      ))}
    </dl>
  );
}

export const textLink = "t-label-m inline-flex min-h-9 items-center gap-1.5 rounded-ds-sm text-text-accent hover:underline";
