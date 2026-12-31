"use client";
// Bottom navigation for the mobile app: five labelled destinations, safe-area aware. MOBILE-DESIGN.md §6.
// A tapped tab shows a thin progress line until its screen arrives (useLinkStatus). A route-level loading.tsx was
// tried instead and dropped: its Suspense boundary left server-action transitions (Discover save) pending.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPending } from "@/design/register-client";
import { Briefcase, Compass, House, UserRound, UsersRound } from "lucide-react";

const TABS = [
  { href: "/m", label: "Home", Icon: House },
  { href: "/m/discover", label: "Discover", Icon: Compass },
  { href: "/m/business", label: "Business", Icon: Briefcase },
  { href: "/m/network", label: "Network", Icon: UsersRound },
  { href: "/m/profile", label: "Profile", Icon: UserRound },
] as const;

export function Dock() {
  const path = usePathname();
  if (path.startsWith("/m/business/invoice/new")) return null; // full-screen task: its own close button
  const active = (href: string) => (href === "/m" ? path === "/m" : path === href || path.startsWith(`${href}/`));
  return (
    <nav className="dock" aria-label="Main">
      {TABS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className="press" aria-current={active(href) ? "page" : undefined} data-tab={label}>
          <span className="ind" aria-hidden><Icon size={22} strokeWidth={1.75} aria-hidden /></span>
          {label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}
