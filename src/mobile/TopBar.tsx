"use client";
// Top bar: logo (or back) on the left, notifications and profile on the right. The screen title fades in once the
// large title has scrolled away, like a native large-title navigation bar (approximation for the installed web app).
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronLeft } from "lucide-react";

export function TopBar({ title, back, unread = 0, initials, avatar, right, tone }: { title: string; back?: string; unread?: number; initials: string; avatar: string | null; right?: ReactNode; tone?: "dark" }) {
  const [scrolled, setScrolled] = useState(false);
  const [live, setLive] = useState<number | null>(null); // fresher count from the app heartbeat
  useEffect(() => { setLive(null); }, [unread]);
  useEffect(() => {
    const on = (e: Event) => setLive((e as CustomEvent<{ notes: number }>).detail.notes);
    window.addEventListener("becci:counts", on);
    return () => window.removeEventListener("becci:counts", on);
  }, []);
  const count = live ?? unread;
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 48);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="topbar" data-scrolled={scrolled} data-tone={tone}>
      {back ? (
        <Link prefetch={false} href={back} className="iconbtn press -ml-3" aria-label="Back"><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="BECCI" width={92} height={24} className="logo-light h-6 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {tone && <img src="/logo-white.svg" alt="BECCI" width={92} height={24} className="logo-dark h-6 w-auto" />}
        </>
      )}
      <span className="t-title min-w-0 flex-1 truncate pl-2" aria-hidden>{title}</span>
      {right}
      <Link prefetch={false} href="/m/notifications" className="iconbtn press" aria-label={count ? `Notifications, ${count} unread` : "Notifications"}>
        <Bell size={22} strokeWidth={1.75} aria-hidden />
        {count > 0 && <span className="badge num" aria-hidden>{count > 9 ? "9+" : count}</span>}
      </Link>
      <Link prefetch={false} href="/m/profile" className="iconbtn press -mr-1" aria-label="Profile">
        <Face name={initials} src={avatar} size={36} />
      </Link>
    </header>
  );
}

export function Face({ name, src, size = 44, ring }: { name: string; src: string | null; size?: number; ring?: boolean }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "B";
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  const cls = `inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ${ring ? "ring-2 ring-[#C6A15B] ring-offset-2 ring-offset-[#0A2352]" : ""}`;
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" width={size} height={size} className={`${cls} object-cover`} style={style} />;
  return <span className={`${cls} bg-[#E6EDF5] text-[#0A2352]`} style={style} aria-hidden>{letters}</span>;
}
