"use client";
// Global header controls: the notification bell (popover anchored to the bell), help, and the member's avatar menu.
// Desktop: popovers hang from their trigger, right-aligned. Phones: the same panel spans the screen under the header.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar, Icon, cx } from "./ui";
import type { IconName } from "./icon-data";

type Note = { id: number; title: string; body: string; link: string; unread: boolean; at: string };

/** Open state that closes on outside click, Escape (focus returns to the trigger) and route change. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return { open, setOpen, wrap, btn };
}

const panel = "elev-overlay z-50 overflow-hidden border border-border-default bg-bg-surface max-sm:fixed max-sm:inset-x-2 max-sm:top-[60px] sm:absolute sm:right-0 sm:top-[calc(100%+8px)] rounded-[14px] animate-[ds-rise_160ms_ease-out]";
const iconBtn = "relative flex size-10 items-center justify-center rounded-ds-md text-text-secondary ds-motion hover:bg-bg-subtle hover:text-text-primary aria-expanded:bg-bg-subtle aria-expanded:text-text-primary max-lg:size-11 max-lg:text-text-primary";

const when = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const noteIcon = (t: string): IconName => /enquir/i.test(t) ? "message" : /privacy|visib/i.test(t) ? "lock" : /pdf|invoice/i.test(t) ? "file-text" : /mobile|sign/i.test(t) ? "smartphone" : /registration|membership|application|verif/i.test(t) ? "shield" : /referr/i.test(t) ? "share" : /meeting|event/i.test(t) ? "calendar" : "bell";

export function NotificationsMenu() {
  const { open, setOpen, wrap, btn } = usePopover();
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Note[] | null>(null);
  const [failed, setFailed] = useState(false);
  const path = usePathname();
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const j = await r.json();
      setUnread(j.unread ?? 0); setItems(j.items ?? []); setFailed(false);
    } catch { setFailed(true); }
  }, []);
  // Count refreshes on each page change and when the tab comes back to the front.
  useEffect(() => { load(); }, [load, path]);
  useEffect(() => {
    const wake = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", wake);
    return () => document.removeEventListener("visibilitychange", wake);
  }, [load]);
  const toggle = () => { setOpen((o) => !o); if (!open) load(); };
  const markAll = async () => {
    const r = await fetch("/api/notifications", { method: "POST" });
    if (r.ok) { setUnread(0); setItems((l) => l?.map((n) => ({ ...n, unread: false })) ?? l); }
  };
  return (
    <div ref={wrap} className="sm:relative">
      <button ref={btn} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-controls="hdr-notes"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className={iconBtn} data-bell>
        <Icon name="bell" size={20} />
        {unread > 0 && <span className="t-caption absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-signature-gold px-1 text-[10px] font-semibold leading-none text-bg-inverse ring-2 ring-bg-surface" aria-hidden data-unread={unread}>{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div id="hdr-notes" role="dialog" aria-label="Notifications" className={cx(panel, "sm:w-[400px]")} data-notes-panel>
          <div className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
            <h2 className="t-label-m flex-1 font-semibold text-text-primary">Notifications</h2>
            {unread > 0 && <button type="button" onClick={markAll} className="t-label-s rounded-ds-sm px-2 py-1 text-text-accent hover:bg-bg-subtle">Mark all as read</button>}
          </div>
          <div className="max-h-[min(420px,60dvh)] overflow-y-auto">
            {failed && !items ? <p className="t-body-s px-4 py-6 text-text-secondary" role="status">Couldn’t load notifications. Check your connection and try again.</p>
              : items === null ? <p className="t-body-s px-4 py-6 text-text-secondary" role="status">Loading…</p>
              : items.length === 0 ? (
                <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
                  <span className="mb-1 flex size-10 items-center justify-center rounded-full bg-bg-subtle text-text-secondary"><Icon name="bell" size={18} /></span>
                  <p className="t-label-m text-text-primary">You’re all caught up</p>
                  <p className="t-caption max-w-[260px] text-text-secondary">Updates about your membership, enquiries and account appear here.</p>
                </div>
              ) : (
                <ul className="divide-y divide-border-subtle" role="list">
                  {items.map((n) => {
                    const body = (
                      <>
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-bg-subtle text-text-secondary"><Icon name={noteIcon(n.title)} size={16} /></span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className={cx("t-body-s text-text-primary", n.unread && "font-semibold")}>{n.title}</span>
                          {n.body && <span className="t-caption line-clamp-2 text-text-secondary">{n.body}</span>}
                          <span className="t-caption text-text-tertiary">{when(n.at)}</span>
                        </span>
                        {n.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-signature-gold" aria-label="Unread" />}
                      </>
                    );
                    const cls = "flex items-start gap-3 px-4 py-3";
                    return <li key={n.id}>{n.link ? <Link href={n.link} className={cx(cls, "ds-motion hover:bg-bg-subtle")}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
                  })}
                </ul>
              )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle px-4 py-2.5">
            <Link href="/notifications" className="t-label-s text-text-accent hover:underline">View all notifications</Link>
            <Link href="/settings/communication" className="t-label-s text-text-secondary hover:text-text-primary">Alert settings</Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function HelpLink() {
  return (
    <Link href="/support" aria-label="Help and support" title="Help and support" className={cx(iconBtn, "max-sm:hidden")}>
      <Icon name="info" size={20} />
    </Link>
  );
}

function MenuItem({ href, icon, children }: { href: string; icon: IconName; children: ReactNode }) {
  return (
    <Link href={href} role="menuitem" className="t-label-m flex h-10 items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle focus-visible:bg-bg-subtle">
      <Icon name={icon} size={18} className="text-text-secondary" />{children}
    </Link>
  );
}

export function ProfileMenu({ name, subtitle, avatar, signOut }: { name: string; subtitle: string; avatar: string | null; signOut: () => void }) {
  const { open, setOpen, wrap, btn } = usePopover();
  return (
    <div ref={wrap} className="sm:relative">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-controls="hdr-profile" aria-label={`Account menu, ${name}`}
        className="ds-motion flex h-10 items-center gap-2 rounded-full p-0.5 pr-0.5 hover:bg-bg-subtle aria-expanded:bg-bg-subtle lg:pr-2" data-profile-trigger>
        <Avatar name={name} src={avatar} className="!size-9 !text-[13px]" />
        <Icon name="chevron-down" size={14} className="text-text-secondary max-lg:hidden" />
      </button>
      {open && (
        <div id="hdr-profile" role="menu" aria-label="Account" className={cx(panel, "p-1.5 sm:w-[288px]")} data-profile-menu>
          <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
            <Avatar name={name} src={avatar} className="!size-10" />
            <span className="flex min-w-0 flex-col"><span className="t-label-m truncate text-text-primary">{name}</span><span className="t-caption truncate text-text-secondary" data-member-subtitle>{subtitle}</span></span>
          </div>
          <div className="flex flex-col border-t border-border-subtle pt-1.5">
            <MenuItem href="/profile?tab=profile" icon="user">My profile</MenuItem>
            <MenuItem href="/profile" icon="id-card">Membership</MenuItem>
            <MenuItem href="/profile?tab=account" icon="sliders">Account settings</MenuItem>
            <MenuItem href="/support" icon="info">Help and support</MenuItem>
          </div>
          <form action={signOut} className="mt-1.5 border-t border-border-subtle pt-1.5">
            <button role="menuitem" className="t-label-m flex h-10 w-full items-center gap-3 rounded-ds-md px-3 text-text-primary hover:bg-bg-subtle focus-visible:bg-bg-subtle"><Icon name="log-out" size={18} className="text-text-secondary" />Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
