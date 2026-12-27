"use client";
// Member portal shell. One placement system on every page:
// Desktop (≥1024px): sidebar = primary navigation only (logo, grouped collapsible sections, icon-rail mode);
// header = breadcrumb, global search, quick create, notification bell (popover), help, account menu.
// Below 1024px: compact header (search, create, bell, account), bottom tab bar and a grouped "More" sheet.
// Every item links to an existing route; nothing here adds product scope.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { GlobalSearch } from "./search";
import { HelpLink, NotificationsMenu, ProfileMenu } from "./header-menus";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { linkOff } from "@/lib/visibility";
import { Avatar, Icon, Logo, cx } from "./ui";
import { LinkPending } from "./register-client";
import type { IconName } from "./icon-data";
import { crumbTrail, type Crumb } from "./crumbs";
import { useRecordService } from "./services-client";

export type NavItem = { label: string; href: string; icon: IconName; ready: boolean };
export type NavGroup = { id: string; section: string; items: NavItem[] };
const it = (label: string, href: string, icon: IconName): NavItem => ({ label, href, icon, ready: true });
// Grouped by what the member is doing. Every existing destination stays reachable; old URLs keep working.
// "Events" is the Meetings page's calendar tab and "Profile" is a tab of Profile & membership, so neither needs its own entry.
export const NAV: NavGroup[] = [
  { id: "home", section: "Home", items: [it("Dashboard", "/dashboard", "home"), it("Discover", "/services", "search"), it("Business", "/business", "briefcase"), it("Network", "/network", "users")] },
  { id: "inbox", section: "Inbox", items: [
    it("Messages", "/messages", "message"), it("Enquiries", "/enquiries", "mail"), it("Updates", "/notifications", "bell"),
  ] },
  { id: "grow", section: "Grow", items: [
    it("Opportunities & Schemes", "/discover", "flag"), it("Biz Connect", "/biz-connect", "dashboard"), it("Referrals", "/referrals", "share"), it("Requirements", "/requirements", "search"),
    it("Opportunity Exchange", "/exchange", "star"), it("Consortiums", "/consortiums", "users"), it("Partnerships", "/partnerships", "briefcase"),
    it("Connections", "/connections", "link"), it("Networking", "/networking", "users"),
  ] },
  { id: "business", section: "My business", items: [
    it("Businesses", "/businesses", "building"), it("Invoices", "/invoices", "file-text"), it("Quotations", "/quotes", "file-text"), it("Meetings & events", "/meetings", "calendar"),
    it("Visitors", "/visitors", "user"), it("Marketplace", "/marketplace", "package"), it("Financial services", "/financial-services", "briefcase"),
  ] },
  { id: "becci", section: "My BECCI", items: [
    it("Digital Passport", "/passport", "id-card"), it("Digital presence", "/presence", "globe"), it("Impact Ledger", "/impact", "check-circle"),
    it("Growth Tracker", "/growth-tracker", "award"), it("Invite to BECCI", "/refer", "share"), it("Profile & membership", "/profile", "user"), it("Membership plans", "/upgrade", "award"), it("Verification", "/verification", "shield"),
  ] },
  // Chamber-wide sections; starts collapsed.
  { id: "community", section: "Community", items: [
    it("Chapters", "/chapters", "map-pin"), it("Community", "/community", "message"), it("BECCI opportunities", "/opportunities", "flag"), it("Innovation hub", "/innovation-hub", "graduation-cap"),
  ] },
  { id: "account", section: "Account", items: [it("Settings", "/settings", "sliders"), it("Support", "/support", "info")] },
];
const ALL = NAV.flatMap((g) => g.items);
// Bottom tab bar (phones and tablets): five destinations. Discover = finding work and leads, Business = the member's
// workspace, Network = people and conversations, Profile = the account sheet. Updates sit behind the header bell.
// `also`: other routes that belong to the tab, so it stays lit on its sub-pages.
const TABS: { label: string; href: string; icon: IconName; also: string[] }[] = [
  { label: "Home", href: "/dashboard", icon: "home", also: [] },
  { label: "Discover", href: "/services", icon: "search", also: ["/discover", "/opportunities", "/exchange", "/biz-connect", "/referrals", "/requirements", "/consortiums", "/partnerships"] },
  { label: "Business", href: "/business", icon: "briefcase", also: ["/businesses", "/invoices", "/quotes", "/marketplace", "/financial-services", "/visitors", "/impact", "/growth-tracker", "/presence", "/innovation-hub"] },
  { label: "Network", href: "/network", icon: "users", also: ["/messages", "/enquiries", "/meetings", "/chapters", "/community", "/connections", "/networking", "/passport"] },
];
const PROFILE_ROUTES = ["/refer", "/profile", "/settings", "/certificate", "/verification", "/upgrade", "/apply", "/notifications", "/support", "/activities"];
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
// Quick create: each opens an existing create flow.
export const QUICK: { label: string; href: string; icon: IconName }[] = [
  { label: "Create an invoice", href: "/invoices/new", icon: "file-text" },
  { label: "Create a quotation", href: "/quotes/new", icon: "file-text" },
  { label: "Post a requirement", href: "/requirements?new=1", icon: "search" },
  { label: "Give a referral", href: "/referrals?new=1", icon: "share" },
  { label: "Request a 1:1 meeting", href: "/meetings", icon: "calendar" },
  { label: "Find members to connect", href: "/community", icon: "users" },
  { label: "Add a business", href: "/businesses/new", icon: "building" },
  { label: "Invite someone to BECCI", href: "/refer", icon: "share" },
];
// Where a URL sits in the menu: profile sub-pages belong to Profile; the Account & privacy tab belongs to Settings.
const locate = (path: string, sp: URLSearchParams): { p: string; sp: URLSearchParams } => {
  if (path === "/profile" && sp.get("tab") === "account") return { p: "/settings", sp: new URLSearchParams() };
  return { p: path, sp };
};
const split = (href: string) => { const [base, qs = ""] = href.split("?"); return { base, qs: new URLSearchParams(qs) }; };
const ALL_HREFS = ALL.map((i) => i.href);
const matches = (p: string, href: string) => p === href || (href !== "/dashboard" && p.startsWith(`${href}/`));
// A query-qualified item (Events = /meetings?tab=calendar) is active only when the URL carries that query.
const queryOk = (href: string, sp: URLSearchParams) => [...split(href).qs].every(([k, v]) => sp.get(k) === v);
// Active = the most specific nav item that matches (so /settings/privacy lights Privacy, not Settings).
const isActive = (path: string, href: string, sp0: URLSearchParams = new URLSearchParams()) => {
  const { p, sp } = locate(path, sp0);
  const { base } = split(href);
  if (!matches(p, base) || !queryOk(href, sp)) return false;
  return !ALL_HREFS.some((h) => {
    if (h === href) return false;
    const o = split(h);
    if (!matches(p, o.base) || !queryOk(h, sp)) return false;
    return o.base.length > base.length || (o.base === base && [...o.qs].length > [...split(href).qs].length);
  });
};
const groupOf = (path: string, sp: URLSearchParams) => NAV.find((g) => g.items.some((i) => isActive(path, i.href, sp)));
const SIDEBAR = NAV.filter((g) => g.id !== "account");
const ACCOUNT = NAV.find((g) => g.id === "account")!.items;

// Features BECCI has switched off in System configuration: their links are left out everywhere in the shell.
const OffCtx = createContext<ReadonlySet<string>>(new Set());
const useOn = () => { const off = useContext(OffCtx); return (href: string) => !linkOff(href, off); };

const Badge = ({ n, className }: { n: number; className?: string }) => n > 0
  ? <span className={cx("t-caption flex h-5 min-w-5 items-center justify-center rounded-full bg-signature-gold px-1.5 font-semibold text-bg-inverse", className)} aria-label={`${n} unread`} data-unread={n}>{n > 99 ? "99+" : n}</span>
  : null;

// Per-browser layout preferences only (no member data): rail mode and closed groups.
const PREF = "becci.nav";
const readPref = (): { rail?: boolean; closed?: string[] } => { try { return JSON.parse(localStorage.getItem(PREF) || "{}"); } catch { return {}; } };
const writePref = (v: { rail: boolean; closed: string[] }) => { try { localStorage.setItem(PREF, JSON.stringify(v)); } catch { /* storage blocked */ } };

function NavLink({ item, path, sp, badge = 0, rail = false }: { item: NavItem; path: string; sp: URLSearchParams; badge?: number; rail?: boolean }) {
  const active = isActive(path, item.href, sp);
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} aria-label={rail ? item.label : undefined} title={rail ? item.label : undefined}
      className={cx("t-label-m relative flex h-9 items-center gap-3 rounded-[6px] transition-colors duration-100 max-lg:h-11",
        rail ? "justify-center px-0" : "px-3",
        active ? "reg-nav-on bg-bg-subtle font-semibold text-text-primary" : "text-[#344054] hover:bg-bg-subtle hover:text-text-primary")}>
      <Icon name={item.icon} size={18} className={active ? "text-action-primary" : "text-text-secondary"} />
      {!rail && <span className="truncate">{item.label}</span>}
      {badge > 0 && (rail ? <span className="absolute right-1.5 top-1 size-2 rounded-full bg-signature-gold" aria-hidden /> : <Badge n={badge} className="ml-auto" />)}
      <LinkPending />
    </Link>
  );
}

function NavGroups({ path, sp, badge, rail, closed, toggle, filter = "", groups: source = SIDEBAR }: { path: string; sp: URLSearchParams; badge: (h: string) => number; rail: boolean; closed: string[]; toggle: (id: string) => void; filter?: string; groups?: NavGroup[] }) {
  const f = filter.trim().toLowerCase();
  const on = useOn();
  const groups = source.map((g) => ({ ...g, items: g.items.filter((i) => on(i.href)) })).map((g) => ({ ...g, items: f ? g.items.filter((i) => i.label.toLowerCase().includes(f) || g.section.toLowerCase().includes(f)) : g.items })).filter((g) => g.items.length > 0);
  if (f && groups.length === 0) return <p className="t-body-s px-3 py-4 text-text-secondary" role="status">No section matches “{filter.trim()}”.</p>;
  return (
    <>
      {groups.map((g) => {
        const hasActive = g.items.some((i) => isActive(path, i.href, sp));
        const open = rail || !!f || hasActive || !closed.includes(g.id);
        const count = g.items.reduce((n, i) => n + badge(i.href), 0);
        const locked = hasActive || !!f;
        return (
          <div key={g.id} className={cx("flex flex-col gap-0.5", rail ? "border-t border-border-subtle pt-2 first:border-0 first:pt-0" : "pt-4 first:pt-0")}>
            {!rail && g.id !== "home" && (
              <button type="button" onClick={() => toggle(g.id)} aria-expanded={open} aria-controls={`nav-${g.id}`} disabled={locked}
                className="group flex h-7 items-center gap-2 rounded-ds-sm px-3 text-left text-[13px] font-medium text-text-secondary hover:text-text-primary disabled:cursor-default disabled:hover:text-text-secondary">
                <span className="flex-1">{g.section}</span>
                {!open && count > 0 && <span className="size-1.5 rounded-full bg-signature-gold" aria-label={`${count} unread`} />}
                {!locked && <Icon name="chevron-down" size={14} className={cx("ds-motion", !open && "-rotate-90")} />}
              </button>
            )}
            {open && <div id={`nav-${g.id}`} className="flex flex-col gap-0.5">{g.items.map((i) => <NavLink key={i.href} item={i} path={path} sp={sp} badge={badge(i.href)} rail={rail} />)}</div>}
          </div>
        );
      })}
    </>
  );
}

function NavFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative mb-2 shrink-0">
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Find a section" aria-label="Find a section in the menu"
        onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
        className="t-body-s h-9 w-full rounded-ds-md border border-border-default bg-bg-surface pl-9 pr-3 text-text-primary placeholder:text-text-tertiary focus:border-border-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-signature-gold/50" />
    </div>
  );
}

function CreateMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const on = useOn();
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
          {QUICK.filter((q) => on(q.href)).map((q) => (
            <Link key={q.href} role="menuitem" href={q.href} className="t-label-m flex h-10 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle focus-visible:bg-bg-subtle">
              <Icon name={q.icon} size={18} className="text-text-secondary" />{q.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function MemberShell({ name, subtitle, avatar: initialAvatar = null, children, signOut, off = [] }: { name: string; subtitle: string; avatar?: string | null; children: ReactNode; signOut: () => void; off?: string[] }) {
  const offSet = useMemo(() => new Set(off), [off]);
  return <OffCtx.Provider value={offSet}><Shell name={name} subtitle={subtitle} avatar={initialAvatar} signOut={signOut}>{children}</Shell></OffCtx.Provider>;
}

function Shell({ name, subtitle, avatar: initialAvatar = null, children, signOut }: { name: string; subtitle: string; avatar?: string | null; children: ReactNode; signOut: () => void }) {
  const on = useOn();
  // The profile photo; updated live when the member changes it on the profile page.
  const [avatar, setAvatar] = useState<string | null>(initialAvatar);
  useEffect(() => {
    const fn = (e: Event) => setAvatar((e as CustomEvent<string | null>).detail);
    window.addEventListener("bdp:avatar", fn);
    return () => window.removeEventListener("bdp:avatar", fn);
  }, []);
  const path = usePathname() ?? "";
  const params = useSearchParams();
  const sp = new URLSearchParams(params?.toString() ?? "");
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState(false);
  const [quick, setQuick] = useState(false);
  const [rail, setRail] = useState(false);
  const [closed, setClosed] = useState<string[]>(["community"]);
  useEffect(() => { const p = readPref(); setRail(!!p.rail); setClosed(Array.isArray(p.closed) ? p.closed.filter((x) => NAV.some((g) => g.id === x)) : ["community"]); }, []);
  const save = (r: boolean, c: string[]) => { setRail(r); setClosed(c); writePref({ rail: r, closed: c }); };
  const toggleGroup = (id: string) => save(rail, closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id]);
  useEffect(() => { setMore(false); setQuick(false); setSearch(false); setFilter(""); }, [path]);
  // ⌘K / Ctrl+K opens global search from anywhere in the portal.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); } };
    const open = () => setSearch(true);
    document.addEventListener("keydown", k);
    window.addEventListener("becci:search", open);
    return () => { document.removeEventListener("keydown", k); window.removeEventListener("becci:search", open); };
  }, []);
  // Heartbeat while a portal page is in front: keeps "online / last seen" fresh, marks messages delivered, unread badge.
  const [unread, setUnread] = useState(0);
  const [notes, setNotes] = useState(0);
  useRecordService(path);
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/presence", { method: "POST", cache: "no-store" });
          if (r.ok && !stop) { const j = await r.json(); setUnread(j.unread ?? 0); setNotes(j.notes ?? 0); }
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
  const group = groupOf(path, sp);
  const here = ALL.find((i) => isActive(path, i.href, sp));
  const trail = useTrail(path, here, group && group.id !== "home" ? group.section : undefined);
  const parent = [...trail].slice(0, -1).reverse().find((c) => c.href);

  return (
    <div className="bdp bdp-member flex min-h-dvh">
      <a href="#content" className="t-label-m sr-only z-50 rounded-ds-md bg-bg-surface px-4 py-3 text-text-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)]">Skip to content</a>
      {/* Sidebar: primary navigation only. Logo, section finder, grouped links, collapse control. */}
      <aside className={cx("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border-default bg-bg-surface lg:flex", rail ? "w-[72px] px-2" : "w-[248px] px-3")} data-rail={rail || undefined}>
        <Link href="/dashboard" className={cx("flex h-16 shrink-0 items-center gap-2.5", rail ? "justify-center" : "pl-3")} aria-label="BECCI Digital Passport, dashboard">
          {rail ? <span className="flex size-9 items-center justify-center rounded-ds-md bg-bg-inverse font-serif4 text-[15px] font-semibold text-signature-gold" aria-hidden>B</span>
            : <><Logo className="h-5 w-[84px]" /><span className="t-caption text-text-secondary">Member portal</span></>}
        </Link>
        {!rail && <NavFilter value={filter} onChange={setFilter} />}
        <nav aria-label="Member" className="flex min-h-0 flex-1 flex-col">
        <div className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-3">
          <NavGroups path={path} sp={sp} badge={badge} rail={rail} closed={closed} toggle={toggleGroup} filter={rail ? "" : filter} />
        </div>
        <div className={cx("flex shrink-0 flex-col gap-0.5 border-t border-border-default py-2", rail ? "items-center" : "")} data-nav-footer>
          {ACCOUNT.filter((i) => rail || !filter.trim() || i.label.toLowerCase().includes(filter.trim().toLowerCase())).map((i) => <NavLink key={i.href} item={i} path={path} sp={sp} rail={rail} />)}
          <button type="button" onClick={() => save(!rail, closed)} aria-pressed={rail} aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} title={rail ? "Expand sidebar" : "Collapse sidebar"}
            className={cx("t-label-m ds-motion flex h-9 items-center gap-3 rounded-[6px] text-text-secondary hover:bg-bg-subtle hover:text-text-primary", rail ? "w-9 justify-center" : "w-full px-3")}>
            <Icon name={rail ? "chevron-right" : "chevron-left"} size={18} />{!rail && "Collapse sidebar"}
          </button>
        </div>
        </nav>
      </aside>

      <div className="reg-tabbar-pad flex min-w-0 flex-1 flex-col">
        {/* Desktop header: where am I · search · create · notifications · help · account */}
        <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b border-border-default bg-bg-surface/95 px-6 backdrop-blur lg:flex xl:px-8" data-topbar>
          <Crumbs trail={trail} />
          <button type="button" onClick={() => setSearch(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
            className="t-body-s ds-motion ml-2 flex h-10 w-full min-w-[180px] max-w-[420px] flex-1 items-center gap-2 rounded-ds-md border border-border-default bg-bg-subtle px-3 text-text-tertiary hover:border-border-strong hover:text-text-secondary">
            <Icon name="search" size={16} /><span className="flex-1 truncate text-left">Search members, invoices, events…</span>
            <kbd className="t-caption rounded-ds-sm border border-border-default bg-bg-surface px-1.5 font-sans text-text-tertiary">Ctrl K</kbd>
          </button>
          <span className="flex-1" />
          <div className="flex items-center gap-1">
            <CreateMenu />
            <span className="mx-1.5 h-6 w-px bg-border-default" aria-hidden />
            <NotificationsMenu />
            <HelpLink />
            <span className="ml-1"><ProfileMenu name={name} subtitle={subtitle} avatar={avatar} signOut={signOut} /></span>
          </div>
        </header>
        {/* Compact header below 1024px: logo and page · search · create · notifications · account */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border-default bg-bg-surface/95 px-3 backdrop-blur sm:px-4 lg:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link href="/dashboard" aria-label="Dashboard" className="shrink-0"><Logo className="h-5 w-[82px]" /></Link>
            {trail.length > 2 && parent ? (
              <Link href={parent.href!} className="t-caption flex min-h-11 min-w-0 items-center gap-0.5 border-l border-border-default pl-2 text-text-secondary hover:text-text-primary" data-crumb-up>
                <Icon name="chevron-left" size={14} className="shrink-0" /><span className="truncate">{parent.label}</span>
              </Link>
            ) : here && here.href !== "/dashboard" && <span className="t-caption truncate border-l border-border-default pl-2 text-text-secondary">{here.label}</span>}
          </div>
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={() => setSearch(true)} aria-label="Search" aria-haspopup="dialog"
              className="flex size-11 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle">
              <Icon name="search" size={21} />
            </button>
            <button type="button" onClick={() => setQuick(true)} aria-label="Quick actions"
              className="flex size-11 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle">
              <Icon name="plus" size={22} />
            </button>
            <NotificationsMenu />
            <span className="ml-1"><ProfileMenu name={name} subtitle={subtitle} avatar={avatar} signOut={signOut} /></span>
          </div>
        </header>
        <div id="content" tabIndex={-1} className="bdp-content flex min-w-0 flex-1 flex-col outline-none">{children}</div>
      </div>

      {/* Mobile tab bar — below 1024px */}
      <nav aria-label="Member" className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(64px+env(safe-area-inset-bottom,0px))] border-t border-border-default bg-bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" data-tabbar>
        {TABS.filter((t) => on(t.href)).map((t) => {
          const active = [t.href, ...t.also].some((h) => under(path, h));
          return <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} data-tab={t.label} className={cx("t-caption relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1", active ? "font-medium text-action-primary" : "text-text-secondary")}>{active && <span aria-hidden className="absolute inset-x-4 top-0 h-[2px] rounded-b bg-action-primary" />}<span className="relative"><Icon name={t.icon} size={22} />{t.label === "Network" && <Badge n={unread} className="absolute -right-2.5 -top-1.5 h-[18px] min-w-[18px] px-1 text-[10px] ring-2 ring-bg-surface" />}</span>{t.label}<LinkPending /></Link>;
        })}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-label="Profile and more" data-tab="Profile" aria-current={!more && PROFILE_ROUTES.some((h) => under(path, h)) ? "page" : undefined} className={cx("relative t-caption flex min-w-0 flex-1 flex-col items-center justify-center gap-1", more || PROFILE_ROUTES.some((h) => under(path, h)) ? "font-medium text-action-primary" : "text-text-secondary")}>
          {!more && PROFILE_ROUTES.some((h) => under(path, h)) && <span aria-hidden className="absolute inset-x-4 top-0 h-[2px] rounded-b bg-action-primary" />}
          <span className="relative"><Avatar name={name} src={avatar} className="!size-[24px] !text-[10px]" /><Badge n={notes} className="absolute -right-2.5 -top-1.5 h-[18px] min-w-[18px] px-1 text-[10px] ring-2 ring-bg-surface" /></span>Profile
        </button>
      </nav>

      {quick && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setQuick(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quick actions" className="elev-overlay absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-ds-lg bg-bg-surface p-4 pb-8 reg-sheet">
            <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <p className="t-overline px-3 pb-2 text-text-tertiary">Create</p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK.filter((q) => on(q.href)).map((q) => (
                <Link key={q.href} href={q.href} className="t-label-m flex min-h-[72px] flex-col justify-center gap-1.5 rounded-ds-md border border-border-default px-3 py-2 text-text-primary hover:bg-bg-subtle">
                  <Icon name={q.icon} size={20} className="text-text-accent" />{q.label}
                </Link>
              ))}
            </div>
            <p className="t-overline px-3 pb-2 pt-5 text-text-tertiary">Shortcuts</p>
            <div className="flex flex-col gap-1">
              <Link href="/notifications" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="bell" size={20} />Notification centre</Link>
              <Link href="/settings/communication" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="sliders" size={20} />Push &amp; alert settings</Link>
              {on("/verification") && <Link href="/verification" className="t-label-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle"><Icon name="shield" size={20} />Verification status</Link>}
            </div>
          </div>
        </div>
      )}

      <GlobalSearch open={search} onClose={() => setSearch(false)} />

      {more && (
        <div className="fixed inset-0 z-40 bg-bg-inverse/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMore(false)}>
          <div role="dialog" aria-modal="true" aria-label="Profile and more" className="elev-overlay absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-ds-lg bg-bg-surface p-4 pb-8 reg-sheet">
            <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-border-default" aria-hidden />
            <Link href="/profile?tab=profile" className="mb-2 flex min-h-12 items-center gap-3 rounded-ds-md px-3 py-2 hover:bg-bg-subtle"><Avatar name={name} src={avatar} /><span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m">{name}</span><span className="t-caption truncate text-text-secondary">{subtitle}</span></span><Icon name="chevron-right" size={18} className="text-text-tertiary" /></Link>
            <div className="mb-3 grid grid-cols-3 gap-2" data-profile-shortcuts>
              {([["Digital ID", "/profile/card", "id-card"], ["Passport", "/passport", "globe"], ["Membership", "/apply", "award"]] as [string, string, IconName][]).filter(([, h]) => on(h)).map(([l, h, ic]) => (
                <Link key={h} href={h} className="t-label-s flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-ds-md border border-border-default px-2 text-center text-text-primary hover:bg-bg-subtle"><Icon name={ic} size={20} className="text-text-accent" />{l}</Link>
              ))}
            </div>
            <NavFilter value={filter} onChange={setFilter} />
            <div className="flex flex-col">
              <NavGroups path={path} sp={sp} badge={badge} rail={false} closed={closed} toggle={toggleGroup} filter={filter} groups={NAV} />
            </div>
            <form action={signOut} className="mt-4 border-t border-border-subtle pt-2"><button className="t-label-m flex h-11 w-full items-center gap-3 px-3 text-text-secondary"><Icon name="log-out" size={20} />Sign out</button></form>
          </div>
        </div>
      )}
    </div>
  );
}

// The trail for this URL; a record's generic label ("Invoice") becomes the page's own heading once it has rendered.
function useTrail(path: string, here: NavItem | undefined, section: string | undefined): Crumb[] {
  const base = useMemo(() => crumbTrail(path, here, section), [path, here, section]);
  const [title, setTitle] = useState<{ path: string; text: string } | null>(null);
  useEffect(() => {
    if (!base[base.length - 1]?.id) return;
    const read = () => {
      const h = document.querySelector("#content h1, main h1");
      const text = h?.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (text && text.length <= 60) setTitle({ path, text });
    };
    const r = requestAnimationFrame(read); const t = setTimeout(read, 600);
    return () => { cancelAnimationFrame(r); clearTimeout(t); };
  }, [base, path]);
  if (!title || title.path !== path) return base;
  return base.map((c, i) => (i === base.length - 1 ? { ...c, label: title.text } : c));
}

function Crumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 shrink" data-crumb>
      <ol className="t-label-m flex min-w-0 items-center gap-1.5">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={i} className={cx("flex min-w-0 items-center gap-1.5", !last && i > 0 && i < trail.length - 2 && "max-xl:hidden")}>
              {i > 0 && <Icon name="chevron-right" size={14} className="shrink-0 text-border-strong" aria-hidden />}
              {last ? <span className="truncate font-semibold text-text-primary" aria-current="page">{c.label}</span>
                : c.href ? <Link href={c.href} className="max-w-[220px] truncate text-text-secondary hover:text-text-primary hover:underline">{c.label}</Link>
                : <span className="truncate text-text-tertiary">{c.label}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
