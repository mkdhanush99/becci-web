// Mobile notifications. Same query, grouping and "viewing marks read" behaviour as /notifications.
import type { Metadata } from "next";
import Link from "next/link";
import { InnerHead, InnerTop } from "@/mobile/InnerTop";
import { Award, BadgeCheck, Bell, ReceiptIndianRupee, FileText, Lock, MessageSquareText, Settings2, ShieldCheck, Smartphone, type LucideIcon, ChevronDown } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ago } from "@/lib/member-view";
import { appHref } from "@/mobile/links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications" };

type Row = { at: Date; title: string; sub: string; kind: string; href?: string; unread?: boolean; n?: number };
// Same categories as the website (membership / enquiries filters keep their meaning); icons only add finer cues.
const kindOf = (t: string) => /enquir/i.test(t) ? "enquiry" : /privacy|visib/i.test(t) ? "privacy" : /pdf|invoice|quotation/i.test(t) ? "doc" : /mobile|sign/i.test(t) ? "device" : /registration|membership|application/i.test(t) ? "membership" : "bell";
const iconOf = (t: string, kind: string) => kind !== "bell" ? kind : /payment|receipt|paid/i.test(t) ? "payment" : /member|welcome|renew/i.test(t) ? "member" : /requirement|response/i.test(t) ? "enquiry" : /certificate/i.test(t) ? "award" : "bell";
const ICON: Record<string, [LucideIcon, string]> = { enquiry: [MessageSquareText, "well-blue"], privacy: [Lock, "well-sand"], doc: [FileText, "well-sand"], device: [Smartphone, "well-sand"], membership: [ShieldCheck, "well-gold"], member: [BadgeCheck, "well-gold"], payment: [ReceiptIndianRupee, "well-gold"], award: [Award, "well-gold"], bell: [Bell, "well-blue"] };
const device = (ua: string) => /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "a browser";
const CATS = [["", "All"], ["unread", "Unread"], ["membership", "Membership"], ["enquiries", "Enquiries"], ["account", "Account"]] as const;

export default async function MobileNotifications({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const m = await requireMember();
  const cat = (await searchParams).cat ?? "";
  const [notes, sessions] = await Promise.all([
    db.notification.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.session.findMany({ where: { memberId: m.id, revokedAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  if (notes.some((n) => !n.readAt)) await db.notification.updateMany({ where: { memberId: m.id, readAt: null }, data: { readAt: new Date() } });

  const istDay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const startOfDay = new Date(`${istDay}T00:00:00+05:30`);
  const yesterday = new Date(startOfDay.getTime() - 864e5);
  const weekAgo = new Date(startOfDay.getTime() - 7 * 864e5);
  const isAccount = (t: string) => /registration|signed in|mobile number|request received/i.test(t);
  const rows: Row[] = [];
  for (const n of notes) {
    const last = rows[rows.length - 1];
    if (last && last.title === n.title && (last.href ?? "") === (n.link ? appHref(n.link) : "") && +last.at - +n.createdAt < 7 * 864e5) { last.n = (last.n ?? 1) + 1; last.unread = last.unread || !n.readAt; continue; }
    rows.push({ at: n.createdAt, title: n.title, sub: [n.body, ago(n.createdAt)].filter(Boolean).join(" · "), kind: kindOf(n.title), href: n.link ? appHref(n.link) : undefined, unread: !n.readAt });
  }
  const account: Row[] = [
    ...sessions.map((s) => ({ at: s.createdAt, title: "Signed in on a device", sub: `${device(s.device)} · ${ago(s.createdAt)} · Not you? Sign out everywhere`, kind: "device", href: "/settings/devices" })),
    ...rows.filter((r) => isAccount(r.title)),
  ].sort((a, b) => +b.at - +a.at);
  const other = rows.filter((r) => !isAccount(r.title));
  const match = (r: Row) => !cat || (cat === "unread" ? !!r.unread : cat === "enquiries" ? r.kind === "enquiry" : cat === "membership" ? r.kind === "membership" : true);
  const groups = ([
    ...(cat === "account" ? [] : [
      ["Today", other.filter((r) => r.at >= startOfDay && match(r))],
      ["Yesterday", other.filter((r) => r.at < startOfDay && r.at >= yesterday && match(r))],
      ["This week", other.filter((r) => r.at < yesterday && r.at >= weekAgo && match(r))],
      ["Earlier", other.filter((r) => r.at < weekAgo && match(r))],
    ]),
    ...(!cat || cat === "account" ? [["Account activity", account.filter(match)]] : []),
  ] as [string, Row[]][]).filter(([, r]) => r.length);

  const item = (r: Row, i: number) => {
                const [Icon, well] = ICON[iconOf(r.title, r.kind)] ?? ICON.bell;
                const inner = (
                  <>
                    <span className={`grid size-10 shrink-0 place-items-center rounded-[12px] ${well}`}><Icon size={20} strokeWidth={1.9} aria-hidden /></span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={`text-[16px] leading-[22px] ${r.unread ? "font-semibold" : "font-medium"}`}>{r.title}{r.n && r.n > 1 ? <span className="font-normal text-[#5E6878]"> ×{r.n}</span> : null}</span>
                      <span className="mt-0.5 text-[14px] leading-5 text-[#4A5568]">{r.sub}</span>
                    </span>
                    {r.unread && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-[#174A78]" aria-label="New" />}
                  </>
                );
                const cls = `flex items-start gap-3 px-4 py-3.5 ${r.unread ? "bg-[#F5F8FC]" : ""}`;
                return <li key={i}>{r.href ? <Link prefetch={false} href={r.href} className={`${cls} press`}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
              };

  return (
    <>
      <InnerTop back="/m" backLabel="Home" title="Notifications"
        right={<Link prefetch={false} href="/settings/communication" className="iconbtn press -mr-2" aria-label="Notification preferences"><Settings2 size={22} strokeWidth={1.75} aria-hidden /></Link>} />
      <InnerHead id="nt-h" over="Updates" title="Notifications">About your membership, enquiries and account.</InnerHead>
      <div className="rise-sheet">
      <nav aria-label="Filter" className="rail py-1" data-notif-chips>
        {CATS.map(([k, l]) => <Link prefetch={false} key={k || "all"} href={k ? `/m/notifications?cat=${k}` : "/m/notifications"} className="chip press" aria-current={cat === k ? "true" : undefined}>{l}</Link>)}
      </nav>
      <div className="gutter mt-2" data-notifications>
        {groups.length === 0 ? (
          <div className="mx-card mt-4 flex flex-col items-start gap-2 px-4 py-5">
            <p className="text-[16px] font-semibold">{cat ? "Nothing here" : "No notifications yet"}</p>
            <p className="text-[15px] leading-[22px] text-[#4A5568]">Updates about your registration, membership and account appear here.</p>
            {cat ? <Link prefetch={false} href="/m/notifications" className="mx-btn mx-btn-soft mx-btn-sm press mt-1">Show all</Link>
              : <Link prefetch={false} href="/settings/communication" className="mx-btn mx-btn-soft mx-btn-sm press mt-1"><Settings2 size={18} aria-hidden />Choose what you get</Link>}
          </div>
        ) : groups.map(([g, list], gi) => gi === 0 ? (
          <section key={g} className="mt-6" aria-label={g}>
            <h2 className="over text-[#5E6878]">{g}</h2>
            <ul className="group mt-2">{list.slice(0, 5).map(item)}</ul>
            {list.length > 5 && (
              <details className="fold mt-3">
                <summary className="press text-[#174A78]">Show {list.length - 5} more<ChevronDown size={18} className="chev" aria-hidden /></summary>
                <ul className="group rounded-t-none">{list.slice(5).map(item)}</ul>
              </details>
            )}
          </section>
        ) : (
          <details key={g} className="fold mt-3" aria-label={g} data-notif-older>
            <summary className="press">{g}<span className="num font-medium text-[#5E6878]">{list.length}</span><ChevronDown size={18} className="chev" aria-hidden /></summary>
            <ul className="group rounded-t-none">{list.map(item)}</ul>
          </details>
        ))}
      </div>
      </div>
    </>
  );
}
