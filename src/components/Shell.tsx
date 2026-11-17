"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, Briefcase, Building2, Calendar, FileText, Fingerprint, Handshake, Inbox, Landmark, LayoutDashboard, LifeBuoy,
  LogOut, Network, Newspaper, ScrollText, ShieldCheck, Smartphone, Store, Tags, UserPlus, UserRound, Users,
} from "lucide-react";

const ICONS = {
  overview: LayoutDashboard, bell: Bell, directory: Users, networking: Network, marketplace: Store, schemes: Landmark,
  support: LifeBuoy, events: Calendar, invite: UserPlus, requests: Handshake, profile: UserRound, kyc: Fingerprint,
  devices: Smartphone, apps: Inbox, categories: Tags, castes: Users, verify: ShieldCheck, content: Newspaper,
  audit: ScrollText, business: Building2, docs: FileText, work: Briefcase,
};
export type NavLink = { label: string; href: string; icon: keyof typeof ICONS; badge?: number };

export default function Shell({ links, title, subtitle, logout, children }: {
  links: NavLink[]; title: string; subtitle: string; logout: (fd: FormData) => void | Promise<void>; children: React.ReactNode;
}) {
  const path = usePathname() ?? "";
  // Longest matching href wins so "/app" isn't active on "/app/profile".
  const active = links.map((l) => l.href).filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  const item = (l: NavLink, compact = false) => {
    const Icon = ICONS[l.icon];
    const on = l.href === active;
    return (
      <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
        className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${on ? "bg-navy text-white shadow-sm" : "text-slate hover:bg-canvas hover:text-navy"} ${compact ? "border border-line" : ""}`}>
        <Icon size={18} aria-hidden className="shrink-0" />
        <span className={compact ? "whitespace-nowrap" : "flex-1"}>{l.label}</span>
        {!!l.badge && <span className={`rounded-full px-2 text-xs font-bold ${on ? "bg-white text-navy" : "bg-teal text-white"}`}>{l.badge}</span>}
      </Link>
    );
  };
  return (
    <div className="min-h-screen bg-canvas print:bg-white">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col justify-between border-r border-line bg-white p-5 lg:flex print:hidden">
        <div className="flex min-h-0 flex-col gap-5">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-navy"><img src="/logo-white.svg" alt="" className="h-4" /></span>
            <span><span className="block font-display text-lg font-bold leading-tight text-navy">BECCI</span><span className="block text-xs text-slate">Building Businesses • Building Bharat</span></span>
          </Link>
          <div className="rounded-lg bg-canvas px-3 py-2"><p className="truncate font-display text-sm font-bold text-navy">{title}</p><p className="truncate text-xs text-slate">{subtitle}</p></div>
          <nav aria-label="Primary" className="-mx-1 flex min-h-0 flex-col gap-1 overflow-y-auto px-1">
            {links.map((l) => item(l))}
            <form action={logout}><button className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate hover:bg-canvas hover:text-navy"><LogOut size={18} aria-hidden />Log out</button></form>
          </nav>
        </div>
        <div className="mt-4 rounded-xl bg-canvas p-4">
          <p className="font-quote text-sm italic text-navy">“Bahujana Hitāya, Bahujana Sukhāya”</p>
          <p className="mt-1 text-xs text-slate">Telangana &amp; Andhra Pradesh</p>
        </div>
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur lg:hidden print:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex min-h-11 items-center gap-2"><img src="/logo-symbol.svg" alt="" className="h-6" /><span className="font-display font-bold text-navy">BECCI</span></Link>
          <p className="min-w-0 truncate text-right text-xs text-slate"><span className="font-semibold text-navy">{title}</span><br />{subtitle}</p>
        </div>
        <nav aria-label="Primary" className="flex gap-2 overflow-x-auto px-4 pb-2">
          {links.map((l) => item(l, true))}
          <form action={logout}><button className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-line px-3 text-sm font-medium text-slate"><LogOut size={18} aria-hidden />Log out</button></form>
        </nav>
      </header>

      <div className="lg:pl-72 print:pl-0"><div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</div></div>
    </div>
  );
}
