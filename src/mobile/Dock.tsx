"use client";
// Bottom navigation for the mobile app: five labelled destinations, safe-area aware. MOBILE-DESIGN.md §6.
// A tapped tab shows a thin progress line until its screen arrives (useLinkStatus). A route-level loading.tsx was
// tried instead and dropped: its Suspense boundary left server-action transitions (Discover save) pending.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LinkPending } from "@/design/register-client";
import { Briefcase, Compass, House, UserRound, UsersRound } from "lucide-react";

const TABS = [
  { href: "/m", label: "Home", Icon: House },
  { href: "/m/discover", label: "Discover", Icon: Compass },
  { href: "/m/business", label: "Business", Icon: Briefcase },
  { href: "/m/network", label: "Network", Icon: UsersRound },
  { href: "/m/profile", label: "Profile", Icon: UserRound },
] as const;

/** Presence heartbeat for the app (the website shell has its own): every 30 s while the app is in front it keeps
 *  "online / last seen" fresh and marks messages delivered, then shares the unread counts with the top bar. */
function useHeartbeat() {
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/presence", { method: "POST", cache: "no-store" });
          if (r.ok && !stop) { const j = await r.json(); window.dispatchEvent(new CustomEvent("becci:counts", { detail: { unread: j.unread ?? 0, notes: j.notes ?? 0 } })); }
        } catch { /* offline */ }
        if (!stop) t = setTimeout(beat, 30_000);
      }
    };
    t = setTimeout(beat, 30_000); // the screen itself just rendered fresh counts
    const wake = () => { if (document.visibilityState === "visible" && !stop) { clearTimeout(t); beat(); } };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("becci:presence", wake);
    return () => { stop = true; clearTimeout(t); document.removeEventListener("visibilitychange", wake); window.removeEventListener("becci:presence", wake); };
  }, []);
}

export function Dock() {
  const path = usePathname();
  useHeartbeat();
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
