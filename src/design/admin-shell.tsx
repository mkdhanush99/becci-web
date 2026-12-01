"use client";
// Admin console shell — Figma 13 · Administration (U1–U7 sidebar) and U* "needs a larger screen" (44:2087).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, Logo, cx } from "./ui";
import type { IconName } from "./icon-data";

export type AdminNavItem = { label: string; href: string; icon: IconName; locked?: boolean };
export type AdminNavGroup = { section?: string; items: AdminNavItem[] };

const matches = (p: string, href: string) => p === href || (href !== "/admin" && p.startsWith(`${href}/`));

function Nav({ groups, path }: { groups: AdminNavGroup[]; path: string }) {
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  const active = (href: string) => matches(path, href) && !all.some((h) => h !== href && h.length > href.length && matches(path, h));
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {groups.map((g, i) => (
        <div key={i} className="flex flex-col gap-1">
          {g.section && <p className="t-overline px-3 pb-1.5 pt-6 text-text-on-inverse-muted">{g.section}</p>}
          {g.items.map((it) => it.locked ? (
            <span key={it.href} aria-disabled="true" className="t-body-m flex h-10 items-center gap-3 rounded-ds-md px-3 text-text-on-inverse-muted">
              <Icon name={it.icon} size={20} />{it.label}<Icon name="lock" size={16} className="ml-auto" label="No access for your role" />
            </span>
          ) : (
            <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined}
              className={cx("t-body-m ds-motion flex h-10 items-center gap-3 rounded-ds-md px-3", active(it.href) ? "bg-bg-inverse-raised text-text-on-inverse" : "text-text-on-inverse/85 hover:bg-bg-inverse-raised hover:text-text-on-inverse")}>
              <Icon name={it.icon} size={20} />{it.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function AdminShell({ groups, name, role, signOut, children }: { groups: AdminNavGroup[]; name: string; role: string; signOut: () => void; children: ReactNode }) {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const brand = <Link href="/admin" className="flex items-center gap-2.5 px-3"><Logo tone="white" className="h-5 w-[74px]" /><span className="t-body-m text-text-on-inverse-muted">Admin</span></Link>;
  const who = (
    <div className="flex flex-col gap-2 px-3">
      <div><p className="t-label-m text-text-on-inverse">{name}</p><p className="t-caption text-text-on-inverse-muted">{role} · MFA on</p></div>
      <form action={signOut}><button className="t-label-s flex items-center gap-2 text-text-on-inverse-muted hover:text-text-on-inverse"><Icon name="log-out" size={16} />Sign out</button></form>
    </div>
  );
  return (
    <div className="bdp bdp-admin flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col overflow-y-auto bg-bg-inverse px-3 py-6 lg:flex">
        {brand}
        <div className="mt-6 flex-1"><Nav groups={groups} path={path} /></div>
        <div className="pt-6">{who}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-bg-inverse px-2 lg:hidden">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open admin menu" className="flex size-11 items-center justify-center rounded-ds-md text-text-on-inverse"><Icon name="menu" size={22} /></button>
          {brand}
        </header>
        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/60 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Admin menu" className="absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col overflow-y-auto bg-bg-inverse px-3 py-5">
            <div className="flex items-center justify-between">{brand}<button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="flex size-11 items-center justify-center text-text-on-inverse"><Icon name="x" size={20} /></button></div>
            <div className="mt-4 flex-1"><Nav groups={groups} path={path} /></div>
            <div className="pt-6">{who}</div>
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
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0"><h1 className="t-h1 text-text-primary">{title}</h1>{lead && <p className="t-body-m mt-1 max-w-[720px] text-text-secondary">{lead}</p>}{sub}</div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
