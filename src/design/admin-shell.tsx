"use client";
// Admin console shell — Figma 13 · Administration (U1–U7 sidebar) and U* "needs a larger screen" (44:2087).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, Logo, cx } from "./ui";
import { LinkPending } from "./register-client";
import type { IconName } from "./icon-data";

export type AdminNavItem = { label: string; href: string; icon: IconName; locked?: boolean };
export type AdminNavGroup = { section?: string; items: AdminNavItem[] };

const matches = (p: string, href: string) => p === href || (href !== "/admin" && p.startsWith(`${href}/`));
const activeIn = (groups: AdminNavGroup[], path: string) => {
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  return (href: string) => matches(path, href) && !all.some((h) => h !== href && h.length > href.length && matches(path, h));
};

function Nav({ groups, path, filter = "" }: { groups: AdminNavGroup[]; path: string; filter?: string }) {
  const active = activeIn(groups, path);
  const f = filter.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, items: f ? g.items.filter((i) => i.label.toLowerCase().includes(f) || (g.section ?? "").toLowerCase().includes(f)) : g.items })).filter((g) => g.items.length);
  if (f && !shown.length) return <p className="t-body-s px-3 py-4 text-text-on-inverse-muted" role="status">No section matches “{filter.trim()}”.</p>;
  return (
    <nav aria-label="Admin" className="flex flex-col">
      {shown.map((g, i) => (
        <div key={g.section ?? i} className="flex flex-col gap-0.5">
          {g.section && <p className="px-3 pb-1 pt-5 text-[13px] font-medium text-text-on-inverse-muted">{g.section}</p>}
          {g.items.map((it) => it.locked ? (
            <span key={it.href} aria-disabled="true" className="t-label-m flex h-9 items-center gap-3 rounded-[6px] px-3 text-text-on-inverse-muted/70 max-lg:h-11">
              <Icon name={it.icon} size={18} />{it.label}<Icon name="lock" size={14} className="ml-auto" label="No access for your role" />
            </span>
          ) : (
            <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined}
              className={cx("t-label-m relative flex h-9 items-center gap-3 rounded-[6px] px-3 transition-colors duration-100 max-lg:h-11",
                active(it.href) ? "bg-bg-inverse-raised font-semibold text-text-on-inverse shadow-[inset_2px_0_0_#C6A15B]" : "text-text-on-inverse/80 hover:bg-bg-inverse-raised hover:text-text-on-inverse")}>
              <Icon name={it.icon} size={18} className={active(it.href) ? "text-signature-gold" : undefined} />{it.label}<LinkPending />
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function NavFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative mx-1 mt-5">
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-on-inverse-muted" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }} placeholder="Find a section" aria-label="Find a section in the admin menu"
        className="t-body-s h-9 w-full rounded-[6px] border border-white/15 bg-white/5 pl-9 pr-3 text-text-on-inverse placeholder:text-text-on-inverse-muted focus:border-white/40 focus:outline-none" />
    </div>
  );
}

export function AdminShell({ groups, name, role, signOut, children }: { groups: AdminNavGroup[]; name: string; role: string; signOut: () => void; children: ReactNode }) {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  useEffect(() => { setOpen(false); setFilter(""); }, [path]);
  const active = activeIn(groups, path);
  const here = groups.flatMap((g) => g.items.map((i) => ({ ...i, section: g.section }))).find((i) => active(i.href));
  const brand = <Link href="/admin" className="flex items-center gap-2.5 px-3"><Logo tone="white" className="h-5 w-[74px]" /><span className="t-body-s text-text-on-inverse-muted">Admin console</span></Link>;
  const who = (
    <div className="flex items-center gap-3 border-t border-white/10 px-3 pt-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bg-inverse-raised text-[13px] font-semibold text-signature-gold" aria-hidden>{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
      <div className="min-w-0 flex-1"><p className="t-label-m truncate text-text-on-inverse">{name}</p><p className="t-caption truncate text-text-on-inverse-muted">{role} · MFA on</p></div>
      <form action={signOut}><button aria-label="Sign out" title="Sign out" className="flex size-9 items-center justify-center rounded-[6px] text-text-on-inverse-muted hover:bg-bg-inverse-raised hover:text-text-on-inverse"><Icon name="log-out" size={18} /></button></form>
    </div>
  );
  return (
    <div className="bdp bdp-admin flex min-h-dvh">
      <a href="#admin-content" className="t-label-m sr-only z-50 rounded-ds-md bg-bg-surface px-4 py-3 text-text-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col bg-bg-inverse px-3 pb-4 pt-5 lg:flex">
        {brand}
        <NavFilter value={filter} onChange={setFilter} />
        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-4 [scrollbar-color:#2A3F57_transparent] [scrollbar-width:thin]"><Nav groups={groups} path={path} filter={filter} /></div>
        {who}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-border-default bg-white/95 px-10 backdrop-blur lg:flex" data-topbar>
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="t-label-m flex min-w-0 items-center gap-1.5">
              <li className="text-text-secondary">Admin</li>
              {here?.section && <><li aria-hidden className="text-border-strong"><Icon name="chevron-right" size={14} /></li><li className="truncate text-text-secondary">{here.section.replace(/^Jurisdiction · /, "")}</li></>}
              <li aria-hidden className="text-border-strong"><Icon name="chevron-right" size={14} /></li>
              <li className="truncate font-semibold text-text-primary" aria-current="page">{here?.label ?? "Console"}</li>
            </ol>
          </nav>
          <span className="flex-1" />
          <span className="t-caption text-text-secondary">{role}</span>
        </header>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-bg-inverse px-2 lg:hidden">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open admin menu" className="flex size-11 items-center justify-center rounded-ds-md text-text-on-inverse"><Icon name="menu" size={22} /></button>
          {brand}
          {here && <span className="t-caption ml-auto truncate pr-2 text-text-on-inverse-muted">{here.label}</span>}
        </header>
        <main id="admin-content" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-8">{children}</main>
      </div>
      {open && (
        <div className="reg-fade fixed inset-0 z-40 bg-bg-inverse/60 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Admin menu" className="reg-drawer-left absolute inset-y-0 left-0 flex w-[300px] max-w-[88vw] flex-col bg-bg-inverse px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
            <div className="flex items-center justify-between">{brand}<button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="flex size-11 items-center justify-center text-text-on-inverse"><Icon name="x" size={20} /></button></div>
            <NavFilter value={filter} onChange={setFilter} />
            <div className="mt-2 min-h-0 flex-1 overflow-y-auto pb-4"><Nav groups={groups} path={path} filter={filter} /></div>
            {who}
          </div>
        </div>
      )}
    </div>
  );
}

/** Figma U* — sensitive actions are limited to tablet and desktop so reasons can be recorded carefully. */
export function LargeScreenOnly({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="flex flex-col items-center px-4 py-24 text-center md:hidden">
        <span className="flex size-16 items-center justify-center rounded-full bg-bg-muted text-text-secondary"><Icon name="dashboard" size={24} /></span>
        <h1 className="t-h3 mt-5 text-text-primary">Open this on a larger screen</h1>
        <p className="t-body-s mt-2 max-w-[300px] text-text-secondary">Sensitive reveals, suspensions, moderation and master-data publishing are limited to tablet and desktop so reasons can be recorded carefully.</p>
      </div>
      <div className="hidden md:block">{children}</div>
    </>
  );
}

/** Shared admin page header (U1–U7): title, lead, actions on the right. */
export function AdminHeader({ title, lead, actions, sub }: { title: ReactNode; lead?: ReactNode; actions?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4" data-page-header>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0"><h1 className="reg-serif text-[28px] leading-[1.15] text-text-primary sm:text-[32px]">{title}</h1>{lead && <p className="t-body-m mt-1.5 max-w-[720px] text-text-secondary">{lead}</p>}{sub}</div>
        {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
      </div>
      <div aria-hidden className="reg-hallmark" />
    </div>
  );
}
