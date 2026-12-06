"use client";
// Member portal shell — Figma 04: Shell/Sidebar (7:96), Shell/Mobile tab bar (7:345), Nav item (5:157).
// Responsive rule (Figma 14): sidebar at ≥1024px, bottom tab bar below 1024px.
// Modules not built yet are shown as disabled "Soon" items (master prompt §11: clearly marked future navigation).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar, Icon, Logo, cx } from "./ui";
import type { IconName } from "./icon-data";

export type NavItem = { label: string; href: string; icon: IconName; ready: boolean };
export const NAV: { section?: string; items: NavItem[] }[] = [
  { items: [
    { label: "Home", href: "/dashboard", icon: "home", ready: true },
    { label: "My profile", href: "/profile", icon: "user", ready: true },
    { label: "Biz Connect", href: "/biz-connect", icon: "users", ready: true },
    { label: "Chapters", href: "/chapters", icon: "map-pin", ready: true },
    { label: "Growth Tracker", href: "/growth-tracker", icon: "award", ready: true },
    { label: "Requirements", href: "/requirements", icon: "briefcase", ready: true },
    { label: "Partnerships", href: "/partnerships", icon: "users", ready: true },
    { label: "Businesses", href: "/businesses", icon: "building", ready: true },
    { label: "Digital presence", href: "/presence", icon: "link", ready: true },
    { label: "Networking", href: "/networking", icon: "users", ready: true },
    { label: "Community", href: "/community", icon: "message", ready: true },
    { label: "Opportunities", href: "/opportunities", icon: "briefcase", ready: true },
    { label: "Innovation hub", href: "/innovation-hub", icon: "award", ready: true },
    { label: "Marketplace", href: "/marketplace", icon: "package", ready: true },
    { label: "Referrals", href: "/referrals", icon: "award", ready: true },
    { label: "Invoices", href: "/invoices", icon: "file-text", ready: true },
    { label: "Meetings", href: "/meetings", icon: "calendar", ready: true },
    { label: "Visitors", href: "/visitors", icon: "users", ready: true },
    { label: "Connections", href: "/connections", icon: "users", ready: true },
  ] },
  { section: "Share", items: [
    { label: "Passport", href: "/passport", icon: "id-card", ready: true },
    { label: "Privacy", href: "/settings/privacy", icon: "lock", ready: true },
  ] },
  { section: "Inbox", items: [
    { label: "Messages", href: "/messages", icon: "message", ready: true },
    { label: "Enquiries", href: "/enquiries", icon: "message", ready: true },
    { label: "Notifications", href: "/notifications", icon: "bell", ready: true },
    { label: "Support", href: "/support", icon: "message", ready: true },
  ] },
  { section: "Account", items: [
    { label: "Verification", href: "/verification", icon: "shield", ready: true },
    { label: "Settings", href: "/settings", icon: "sliders", ready: true },
  ] },
];
const ALL = NAV.flatMap((g) => g.items);
const TABS: { label: string; href: string; icon: IconName }[] = [
  { label: "Home", href: "/dashboard", icon: "home" }, { label: "Profile", href: "/profile", icon: "user" },
  { label: "Passport", href: "/passport", icon: "id-card" }, { label: "Enquiries", href: "/enquiries", icon: "message" },
];
// Sub-pages that belong to another section in Figma (T2 completion is reached from Home).
const SECTION_OF: Record<string, string> = { "/profile/completion": "/dashboard", "/profile/credentials": "/dashboard" };
const ALL_HREFS = NAV.flatMap((g) => g.items.map((i) => i.href));
const matches = (p: string, href: string) => p === href || (href !== "/dashboard" && p.startsWith(`${href}/`));
// Active = the most specific nav item that matches (so /settings/privacy lights Privacy, not Settings).
const isActive = (path: string, href: string) => {
  const p = SECTION_OF[path] ?? path;
  if (!matches(p, href)) return false;
  return !ALL_HREFS.some((h) => h !== href && h.length > href.length && matches(p, h));
};

const Badge = ({ n, className }: { n: number; className?: string }) => n > 0
  ? <span className={cx("t-caption flex h-5 min-w-5 items-center justify-center rounded-full bg-signature-gold px-1.5 font-semibold text-bg-inverse", className)} aria-label={`${n} unread`} data-unread={n}>{n > 99 ? "99+" : n}</span>
  : null;

function NavLink({ item, path, badge = 0 }: { item: NavItem; path: string; badge?: number }) {
  const active = isActive(path, item.href);
  const cls = "t-label-m ds-motion flex h-10 items-center gap-3 rounded-ds-md px-3 py-2";
  if (!item.ready) return (
    <span aria-disabled="true" className={cx(cls, "cursor-default text-text-tertiary")}>
      <Icon name={item.icon} size={20} />{item.label}<span className="t-caption ml-auto rounded-ds-sm bg-bg-muted px-1.5 text-text-tertiary">Soon</span>
    </span>
  );
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={cx(cls, active ? "bg-bg-accent-soft text-text-accent" : "text-text-primary hover:bg-bg-subtle")}>
      <Icon name={item.icon} size={20} />{item.label}{badge > 0 && <Badge n={badge} className="ml-auto" />}
    </Link>
  );
}

export function MemberShell({ name, subtitle, children, signOut }: { name: string; subtitle: string; children: ReactNode; signOut: () => void }) {
  const path = usePathname() ?? "";
  const [more, setMore] = useState(false);
  const [quick, setQuick] = useState(false);
  useEffect(() => { setMore(false); setQuick(false); }, [path]);
  // Heartbeat while a portal page is in front: keeps "online / last seen" fresh, marks messages delivered, unread badge.
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/presence", { method: "POST", cache: "no-store" });
          if (r.ok && !stop) setUnread((await r.json()).unread ?? 0);
        } catch { /* offline */ }
      }
      if (!stop) t = setTimeout(beat, 30_000);
    };
    beat();
    const wake = () => { if (document.visibilityState === "visible") { clearTimeout(t); beat(); } };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("becci:presence", wake);
    return () => { stop = true; clearTimeout(t); document.removeEventListener("visibilitychange", wake); window.removeEventListener("becci:presence", wake); };
  }, [path]);
  const badge = (href: string) => (href === "/messages" ? unread : 0);
  return (
    <div className="bdp flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-border-default bg-bg-surface px-4 py-6 lg:flex">
        <Link href="/dashboard" className="flex items-center gap-3 pb-5 pl-3"><Logo className="h-6 w-[98px]" /><span className="t-label-m text-text-secondary">Digital Passport</span></Link>
        <div className="flex items-center gap-3 rounded-ds-md border border-border-default bg-bg-subtle p-3">
          <Avatar name={name} className="!size-8 !rounded-[6px] !bg-action-primary !text-text-on-inverse" />
          <div className="flex min-w-0 flex-1 flex-col"><span className="t-label-m truncate text-text-primary">{name}</span><span className="t-caption text-text-secondary">{subtitle}</span></div>
        </div>
        <nav aria-label="Member" className="mt-8 flex flex-col gap-1">
          {NAV.map((g, i) => (
            <div key={i} className="flex flex-col gap-1">
              {g.section && <p className="t-overline pb-1.5 pl-3 pt-5 text-text-tertiary">{g.section}</p>}
              {g.items.map((it) => <NavLink key={it.href} item={it} path={path} badge={badge(it.href)} />)}
            </div>
          ))}
        </nav>
        <span className="flex-1" />
        <form action={signOut}><button className="t-label-m ds-motion flex h-10 w-full items-center gap-3 rounded-ds-md px-3 text-text-secondary hover:bg-bg-subtle"><Icon name="log-out" size={20} />Sign out</button></form>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[64px] lg:pb-0">
        {/* Mobile app header — below 1024px */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border-default bg-bg-surface/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2"><Logo className="h-5 w-[82px]" /></Link>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setQuick(true)} aria-label="Quick actions"
              className="flex size-11 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle">
              <Icon name="plus" size={22} />
            </button>
            <Link href="/messages" aria-label={unread ? `Messages, ${unread} unread` : "Messages"}
              className="relative flex size-11 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle">
              <Icon name="message" size={22} />
              <Badge n={unread} className="absolute right-0.5 top-0.5 h-[18px] min-w-[18px] px-1 text-[10px]" />
            </Link>
            <Link href="/notifications" aria-label="Notifications"
              className="flex size-11 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle">
              <Icon name="bell" size={22} />
            </Link>
          </div>
        </header>
        {children}
      </div>

      {/* Shell/Mobile tab bar — below 1024px */}
      <nav aria-label="Member" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-border-default bg-bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map((t) => {
          const item = ALL.find((x) => x.href === t.href);
          const active = isActive(path, t.href);
          const cls = cx("t-caption flex flex-1 flex-col items-center justify-center gap-1", active ? "text-text-accent" : item?.ready ? "text-text-secondary" : "text-text-tertiary opacity-60");
          return item?.ready
            ? <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cls}><Icon name={t.icon} size={24} />{t.label}</Link>
            : <span key={t.href} aria-disabled="true" className={cls}><Icon name={t.icon} size={24} />{t.label}</span>;
        })}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className={cx("relative t-caption flex flex-1 flex-col items-center justify-center gap-1", more ? "text-text-accent" : "text-text-secondary")}><Icon name="menu" size={24} />More</button>
      </nav>

      {quick && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setQuick(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quick actions" className="elev-overlay absolute inset-x-0 bottom-0 rounded-t-ds-lg bg-bg-surface p-4 pb-8 animate-[ds-rise_180ms_ease-out]">
            <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <p className="t-overline px-3 pb-2 text-text-tertiary">Quick actions</p>
            <div className="flex flex-col gap-1">
              <Link href="/businesses/new" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="building" size={20} />Add a business</Link>
              <Link href="/notifications" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="bell" size={20} />Notification centre</Link>
              <Link href="/settings/communication" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="sliders" size={20} />Push &amp; alert settings</Link>
              <Link href="/verification" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="shield" size={20} />Verification status</Link>
            </div>
          </div>
        </div>
      )}

      {more && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMore(false)}>
          <div role="dialog" aria-modal="true" aria-label="More" className="elev-overlay absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-ds-lg bg-bg-surface p-4 pb-8 animate-[ds-rise_180ms_ease-out]">
            <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <div className="mb-2 flex items-center gap-3 px-3"><Avatar name={name} /><div className="flex flex-col"><span className="t-label-m">{name}</span><span className="t-caption text-text-secondary">{subtitle}</span></div></div>
            {NAV.map((g, i) => (
              <div key={i} className="flex flex-col gap-1">
                {g.section && <p className="t-overline pb-1.5 pl-3 pt-4 text-text-tertiary">{g.section}</p>}
                {g.items.filter((it) => !TABS.some((t) => t.href === it.href)).map((it) => <NavLink key={it.href} item={it} path={path} badge={badge(it.href)} />)}
              </div>
            ))}
            <form action={signOut} className="mt-4 border-t border-border-subtle pt-2"><button className="t-label-m flex h-11 w-full items-center gap-3 px-3 text-text-secondary"><Icon name="log-out" size={20} />Sign out</button></form>
          </div>
        </div>
      )}
    </div>
  );
}
