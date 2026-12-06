"use client";
// Member portal shell. Desktop (≥1024px): grouped, collapsible sidebar with an icon-rail mode, plus a slim top bar
// (where am I, quick create, rail toggle). Below 1024px: app header, bottom tab bar and a grouped "More" sheet.
// Every item links to an existing route; nothing here adds product scope.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar, Icon, Logo, cx } from "./ui";
import type { IconName } from "./icon-data";

export type NavItem = { label: string; href: string; icon: IconName; ready: boolean };
export type NavGroup = { id: string; section: string; items: NavItem[] };
const it = (label: string, href: string, icon: IconName): NavItem => ({ label, href, icon, ready: true });
export const NAV: NavGroup[] = [
  { id: "workspace", section: "Workspace", items: [
    it("Dashboard", "/dashboard", "home"), it("Profile & membership", "/profile", "user"),
  ] },
  { id: "inbox", section: "Inbox", items: [
    it("Messages", "/messages", "message"), it("Enquiries", "/enquiries", "mail"), it("Notifications", "/notifications", "bell"),
  ] },
  { id: "network", section: "Business network", items: [
    it("Biz Connect", "/biz-connect", "dashboard"), it("Networking", "/networking", "users"), it("Connections", "/connections", "link"),
    it("Community", "/community", "message"), it("Chapters", "/chapters", "map-pin"),
  ] },
  { id: "growth", section: "Business growth", items: [
    it("Growth Tracker", "/growth-tracker", "award"), it("Referrals", "/referrals", "share"), it("Requirements", "/requirements", "search"),
    it("Partnerships", "/partnerships", "users"), it("Opportunities", "/opportunities", "briefcase"), it("Marketplace", "/marketplace", "package"),
    it("Businesses", "/businesses", "building"), it("Innovation hub", "/innovation-hub", "star"),
  ] },
  { id: "operations", section: "Business operations", items: [
    it("Invoices", "/invoices", "file-text"), it("Meetings & events", "/meetings", "calendar"), it("Visitors", "/visitors", "user"),
  ] },
  { id: "identity", section: "Digital identity", items: [
    it("Digital Passport", "/passport", "id-card"), it("Digital presence", "/presence", "globe"), it("Privacy", "/settings/privacy", "lock"),
  ] },
  { id: "account", section: "Account", items: [
    it("Verification", "/verification", "shield"), it("Support", "/support", "info"), it("Settings", "/settings", "sliders"),
  ] },
];
const ALL = NAV.flatMap((g) => g.items);
const TABS: { label: string; href: string; icon: IconName }[] = [
  { label: "Home", href: "/dashboard", icon: "home" }, { label: "Biz Connect", href: "/biz-connect", icon: "dashboard" },
  { label: "Passport", href: "/passport", icon: "id-card" }, { label: "Enquiries", href: "/enquiries", icon: "mail" },
];
// Quick create: each opens an existing create flow.
export const QUICK: { label: string; href: string; icon: IconName }[] = [
  { label: "Create an invoice", href: "/invoices/new", icon: "file-text" },
  { label: "Post a requirement", href: "/requirements?new=1", icon: "search" },
  { label: "Give a referral", href: "/referrals?new=1", icon: "share" },
  { label: "Request a 1:1 meeting", href: "/meetings", icon: "calendar" },
  { label: "Find members to connect", href: "/community", icon: "users" },
  { label: "Add a business", href: "/businesses/new", icon: "building" },
];
// Sub-pages that belong to another section (T2 completion is reached from the dashboard).
const SECTION_OF: Record<string, string> = { "/profile/completion": "/dashboard", "/profile/credentials": "/dashboard" };
const ALL_HREFS = ALL.map((i) => i.href);
const matches = (p: string, href: string) => p === href || (href !== "/dashboard" && p.startsWith(`${href}/`));
// Active = the most specific nav item that matches (so /settings/privacy lights Privacy, not Settings).
const isActive = (path: string, href: string) => {
  const p = SECTION_OF[path] ?? path;
  if (!matches(p, href)) return false;
  return !ALL_HREFS.some((h) => h !== href && h.length > href.length && matches(p, h));
};
const groupOf = (path: string) => NAV.find((g) => g.items.some((i) => isActive(path, i.href)));

const Badge = ({ n, className }: { n: number; className?: string }) => n > 0
  ? <span className={cx("t-caption flex h-5 min-w-5 items-center justify-center rounded-full bg-signature-gold px-1.5 font-semibold text-bg-inverse", className)} aria-label={`${n} unread`} data-unread={n}>{n > 99 ? "99+" : n}</span>
  : null;

// Per-browser layout preferences only (no member data): rail mode and closed groups.
const PREF = "becci.nav";
const readPref = (): { rail?: boolean; closed?: string[] } => { try { return JSON.parse(localStorage.getItem(PREF) || "{}"); } catch { return {}; } };
const writePref = (v: { rail: boolean; closed: string[] }) => { try { localStorage.setItem(PREF, JSON.stringify(v)); } catch { /* storage blocked */ } };

function NavLink({ item, path, badge = 0, rail = false }: { item: NavItem; path: string; badge?: number; rail?: boolean }) {
  const active = isActive(path, item.href);
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} aria-label={rail ? item.label : undefined} title={rail ? item.label : undefined}
      className={cx("t-label-m ds-motion relative flex h-9 items-center gap-3 rounded-ds-md",
        rail ? "justify-center px-0" : "px-3",
        active ? "bg-bg-accent-soft text-text-accent before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-signature-gold" : "text-text-primary hover:bg-bg-subtle")}>
      <Icon name={item.icon} size={18} className={active ? "text-text-accent" : "text-text-secondary"} />
      {!rail && <span className="truncate">{item.label}</span>}
      {badge > 0 && (rail ? <span className="absolute right-1.5 top-1 size-2 rounded-full bg-signature-gold" aria-hidden /> : <Badge n={badge} className="ml-auto" />)}
    </Link>
  );
}

function NavGroups({ path, badge, rail, closed, toggle }: { path: string; badge: (h: string) => number; rail: boolean; closed: string[]; toggle: (id: string) => void }) {
  return (
    <>
      {NAV.map((g) => {
        const hasActive = g.items.some((i) => isActive(path, i.href));
        const open = rail || hasActive || !closed.includes(g.id);
        const count = g.items.reduce((n, i) => n + badge(i.href), 0);
        return (
          <div key={g.id} className={cx("flex flex-col gap-0.5", rail ? "border-t border-border-subtle pt-2 first:border-0 first:pt-0" : "pt-3 first:pt-0")}>
            {!rail && (
              <button type="button" onClick={() => toggle(g.id)} aria-expanded={open} aria-controls={`nav-${g.id}`} disabled={hasActive}
                className="t-overline group flex h-7 items-center gap-2 rounded-ds-sm px-3 text-left text-text-tertiary hover:text-text-secondary disabled:cursor-default disabled:hover:text-text-tertiary">
                <span className="flex-1">{g.section}</span>
                {!open && count > 0 && <span className="size-1.5 rounded-full bg-signature-gold" aria-label={`${count} unread`} />}
                {!hasActive && <Icon name="chevron-down" size={14} className={cx("ds-motion", !open && "-rotate-90")} />}
              </button>
            )}
            {open && <div id={`nav-${g.id}`} className="flex flex-col gap-0.5">{g.items.map((i) => <NavLink key={i.href} item={i} path={path} badge={badge(i.href)} rail={rail} />)}</div>}
          </div>
        );
      })}
    </>
  );
}

function CreateMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="t-label-m ds-motion flex h-9 items-center gap-2 rounded-ds-md bg-action-primary px-3.5 text-text-on-inverse hover:bg-action-primary-hover">
        <Icon name="plus" size={16} />Create<Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <div role="menu" aria-label="Create" className="elev-overlay absolute right-0 top-11 z-40 w-64 rounded-ds-lg border border-border-default bg-bg-surface p-1.5">
          {QUICK.map((q) => (
            <Link key={q.href} role="menuitem" href={q.href} className="t-label-m flex h-10 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle focus-visible:bg-bg-subtle">
              <Icon name={q.icon} size={18} className="text-text-secondary" />{q.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function MemberShell({ name, subtitle, children, signOut }: { name: string; subtitle: string; children: ReactNode; signOut: () => void }) {
  const path = usePathname() ?? "";
  const [more, setMore] = useState(false);
  const [quick, setQuick] = useState(false);
  const [rail, setRail] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => { const p = readPref(); setRail(!!p.rail); setClosed(Array.isArray(p.closed) ? p.closed : []); }, []);
  const save = (r: boolean, c: string[]) => { setRail(r); setClosed(c); writePref({ rail: r, closed: c }); };
  const toggleGroup = (id: string) => save(rail, closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id]);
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
  const group = groupOf(path);
  const here = ALL.find((i) => isActive(path, i.href));

  return (
    <div className="bdp flex min-h-screen">
      <aside className={cx("sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border-default bg-bg-surface lg:flex", rail ? "w-[72px] px-2" : "w-[248px] px-3")} data-rail={rail || undefined}>
        <Link href="/dashboard" className={cx("flex h-16 shrink-0 items-center gap-2.5", rail ? "justify-center" : "pl-3")} aria-label="BECCI Digital Passport, dashboard">
          {rail ? <span className="flex size-9 items-center justify-center rounded-ds-md bg-bg-inverse font-serif4 text-[15px] font-semibold text-signature-gold" aria-hidden>B</span>
            : <><Logo className="h-5 w-[84px]" /><span className="t-caption text-text-secondary">Digital Passport</span></>}
        </Link>
        <Link href="/profile" title={rail ? `${name} · ${subtitle}` : undefined} aria-label={rail ? `${name}, ${subtitle}` : undefined}
          className={cx("ds-motion mb-3 flex shrink-0 items-center gap-2.5 rounded-ds-md border border-border-default bg-bg-subtle hover:border-border-strong", rail ? "justify-center p-1.5" : "p-2.5")}>
          <Avatar name={name} className="!size-8 !rounded-[6px] !bg-action-primary !text-text-on-inverse" />
          {!rail && <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m truncate text-text-primary">{name}</span><span className="t-caption truncate text-text-secondary" data-member-subtitle>{subtitle}</span></span>}
        </Link>
        <nav aria-label="Member" className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-3">
          <NavGroups path={path} badge={badge} rail={rail} closed={closed} toggle={toggleGroup} />
        </nav>
        <div className={cx("flex shrink-0 flex-col gap-0.5 border-t border-border-subtle py-2", rail && "items-center")}>
          <form action={signOut} className="w-full"><button title={rail ? "Sign out" : undefined} aria-label={rail ? "Sign out" : undefined} className={cx("t-label-m ds-motion flex h-9 w-full items-center gap-3 rounded-ds-md text-text-secondary hover:bg-bg-subtle", rail ? "justify-center" : "px-3")}><Icon name="log-out" size={18} />{!rail && "Sign out"}</button></form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[64px] lg:pb-0">
        {/* Desktop top bar: where am I, quick create, sidebar mode */}
        <div className="sticky top-0 z-20 hidden h-14 items-center gap-3 border-b border-border-default bg-bg-surface/95 px-6 backdrop-blur lg:flex xl:px-8" data-topbar>
          <button type="button" onClick={() => save(!rail, closed)} aria-pressed={rail} aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} title={rail ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-9 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle hover:text-text-primary">
            <Icon name={rail ? "chevron-right" : "chevron-left"} size={18} />
          </button>
          <p className="t-label-s flex min-w-0 items-center gap-1.5 text-text-tertiary" data-crumb>
            {group ? <span className="truncate">{group.section}</span> : <span>BECCI member portal</span>}
          </p>
          <span className="flex-1" />
          <CreateMenu />
        </div>
        {/* Mobile app header — below 1024px */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border-default bg-bg-surface/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2"><Logo className="h-5 w-[82px] shrink-0" />{here && here.href !== "/dashboard" && <span className="t-caption truncate border-l border-border-default pl-2 text-text-secondary">{here.label}</span>}</Link>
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
        <div className="bdp-content flex min-w-0 flex-1 flex-col">{children}</div>
      </div>

      {/* Mobile tab bar — below 1024px */}
      <nav aria-label="Member" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-border-default bg-bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map((t) => {
          const active = isActive(path, t.href);
          return <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cx("t-caption flex flex-1 flex-col items-center justify-center gap-1", active ? "text-text-accent" : "text-text-secondary")}><Icon name={t.icon} size={22} />{t.label}</Link>;
        })}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className={cx("relative t-caption flex flex-1 flex-col items-center justify-center gap-1", more ? "text-text-accent" : "text-text-secondary")}><Icon name="menu" size={22} />More</button>
      </nav>

      {quick && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setQuick(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quick actions" className="elev-overlay absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-ds-lg bg-bg-surface p-4 pb-8 animate-[ds-rise_180ms_ease-out]">
            <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <p className="t-overline px-3 pb-2 text-text-tertiary">Create</p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK.map((q) => (
                <Link key={q.href} href={q.href} className="t-label-m flex min-h-[72px] flex-col justify-center gap-1.5 rounded-ds-md border border-border-default px-3 py-2 text-text-primary hover:bg-bg-subtle">
                  <Icon name={q.icon} size={20} className="text-text-accent" />{q.label}
                </Link>
              ))}
            </div>
            <p className="t-overline px-3 pb-2 pt-5 text-text-tertiary">Shortcuts</p>
            <div className="flex flex-col gap-1">
              <Link href="/notifications" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="bell" size={20} />Notification centre</Link>
              <Link href="/settings/communication" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="sliders" size={20} />Push &amp; alert settings</Link>
              <Link href="/verification" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="shield" size={20} />Verification status</Link>
            </div>
          </div>
        </div>
      )}

      {more && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMore(false)}>
          <div role="dialog" aria-modal="true" aria-label="More" className="elev-overlay absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-ds-lg bg-bg-surface p-4 pb-8 animate-[ds-rise_180ms_ease-out]">
            <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <Link href="/profile" className="mb-2 flex items-center gap-3 rounded-ds-md px-3 py-2 hover:bg-bg-subtle"><Avatar name={name} /><span className="flex min-w-0 flex-col"><span className="t-label-m">{name}</span><span className="t-caption truncate text-text-secondary">{subtitle}</span></span></Link>
            <div className="flex flex-col">
              <NavGroups path={path} badge={badge} rail={false} closed={closed} toggle={toggleGroup} />
            </div>
            <form action={signOut} className="mt-4 border-t border-border-subtle pt-2"><button className="t-label-m flex h-11 w-full items-center gap-3 px-3 text-text-secondary"><Icon name="log-out" size={20} />Sign out</button></form>
          </div>
        </div>
      )}
    </div>
  );
}
