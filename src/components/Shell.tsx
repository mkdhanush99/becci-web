"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell, Briefcase, Building2, Calendar, FileText, Fingerprint, Handshake, Inbox, Infinity as InfinityIcon, Landmark, LayoutDashboard, LifeBuoy,
  LogOut, Menu, Network, Newspaper, ScrollText, ShieldCheck, Smartphone, Store, Tags, UserPlus, UserRound, Users, Headset, Landmark as Bank, X,
} from "lucide-react";

const ICONS = {
  overview: LayoutDashboard, bell: Bell, directory: Users, networking: Network, marketplace: Store, schemes: Landmark,
  support: LifeBuoy, events: Calendar, invite: UserPlus, requests: Handshake, profile: UserRound, kyc: Fingerprint,
  devices: Smartphone, apps: Inbox, categories: Tags, castes: Users, verify: ShieldCheck, content: Newspaper,
  audit: ScrollText, business: Building2, docs: FileText, work: Briefcase,
};
export type NavLink = { label: string; href: string; icon: keyof typeof ICONS; badge?: number };

export default function Shell({ links, title, subtitle, logout, helpHref, children }: {
  links: NavLink[]; title: string; subtitle: string; logout: (fd: FormData) => void | Promise<void>; helpHref: string; children: React.ReactNode;
}) {
  const path = usePathname() ?? "";
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [path]);
  // Longest matching href wins so "/app" isn't active on "/app/profile".
  const active = links.map((l) => l.href).filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  const initials = title.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const item = (l: NavLink, compact = false) => {
    const Icon = ICONS[l.icon];
    const on = l.href === active;
    return (
      <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
        className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-4 text-sm font-medium transition-colors ${on ? "bg-navy font-bold text-white shadow-sm" : "text-slate hover:bg-tint hover:text-ink"} ${compact ? "border border-line px-3" : ""}`}>
        <Icon size={20} aria-hidden className="shrink-0" />
        <span className={compact ? "whitespace-nowrap" : "flex-1"}>{l.label}</span>
        {!!l.badge && <span className={`rounded-full px-2 text-xs font-bold ${on ? "bg-white text-navy" : "bg-teal text-white"}`}>{l.badge}</span>}
      </Link>
    );
  };
  const Brand = (
    <Link href="/" className="flex items-center gap-2">
      <span className="flex size-10 items-center justify-center rounded-lg bg-navy text-white shadow-sm"><InfinityIcon size={24} aria-hidden /></span>
      <span className="flex flex-col">
        <span className="flex items-baseline gap-1"><span className="font-display text-xl font-bold leading-tight tracking-tight text-navy">BECCI</span><span className="text-xs font-semibold text-horizon">AP &amp; TG</span></span>
        <span className="text-xs font-medium text-slate">Building Businesses • Bharat</span>
      </span>
    </Link>
  );
  return (
    <div className="min-h-screen bg-canvas print:bg-white">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-72 flex-col justify-between bg-white p-6 shadow-[0_1px_8px_rgba(0,0,0,0.04)] lg:flex print:hidden">
        <div className="flex min-h-0 flex-col gap-6">
          {Brand}
          <div className="flex items-center gap-1.5 rounded-lg bg-[#F1F3FF] px-2 py-2"><Bank size={16} className="text-horizon" aria-hidden /><span className="text-xs font-medium text-ink">Section 8 Chamber</span></div>
          <nav aria-label="Primary" className="-mx-1 flex min-h-0 flex-col gap-1 overflow-y-auto px-1">
            {links.map((l) => item(l))}
            <form action={logout}><button className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-sm font-medium text-slate hover:bg-tint hover:text-ink"><LogOut size={20} aria-hidden />Log out</button></form>
          </nav>
        </div>
        <div className="mt-4 flex flex-col gap-2 rounded-xl bg-[#F1F3FF] p-4">
          <p className="font-quote text-sm font-medium italic text-navy">“Bahujana Hitāya, Bahujana Sukhāya”</p>
          <span className="text-xs font-semibold text-slate">TG &amp; AP Regional Chapters</span>
        </div>
      </aside>

      {/* Desktop status bar */}
      <header className="fixed inset-x-0 left-72 top-0 z-40 hidden h-16 items-center justify-between bg-white/90 px-6 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl lg:flex print:hidden">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-[#E8EEFF] px-3 py-1 text-xs font-semibold text-ink"><span aria-hidden className="size-2 rounded-full bg-horizon" />{subtitle}</span>
          <span className="hidden text-xs font-semibold text-slate xl:inline">Section 8 Company • Telangana &amp; Andhra Pradesh</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href={helpHref} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-[#E8EEFF] px-3 text-xs font-semibold text-ink hover:bg-tint"><Headset size={16} className="text-horizon" aria-hidden />Help desk</Link>
          <span title={title} className="flex size-9 items-center justify-center rounded-full bg-deep text-xs font-bold text-white">{initials}</span>
        </div>
      </header>

      {/* Mobile */}
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur lg:hidden print:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2">
          {Brand}
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open admin menu"
              className="flex size-11 items-center justify-center rounded-lg border border-line text-navy hover:bg-tint">
              <Menu size={20} aria-hidden />
            </button>
            <span title={title} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-deep text-xs font-bold text-white">{initials}</span>
          </div>
        </div>
        <nav aria-label="Primary" className="flex gap-2 overflow-x-auto px-4 pb-2">
          {links.map((l) => item(l, true))}
          <form action={logout}><button className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-line px-3 text-sm font-medium text-slate"><LogOut size={18} aria-hidden />Log out</button></form>
        </nav>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMenuOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Admin menu" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold text-navy">{title}</span>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu" className="flex size-10 items-center justify-center rounded-lg text-slate hover:bg-tint"><X size={20} /></button>
            </div>
            <nav className="flex flex-col gap-1">
              {links.map((l) => item(l))}
              <form action={logout} className="mt-2 border-t border-line pt-2"><button className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-sm font-medium text-slate hover:bg-tint"><LogOut size={20} aria-hidden />Log out</button></form>
            </nav>
          </div>
        </div>
      )}

      <div className="lg:pl-72 lg:pt-16 print:p-0"><div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</div></div>
    </div>
  );
}
