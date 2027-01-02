// Figma 12 · T3 Notifications and account activity — Desktop (44:766) / Mobile (22:893)
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ago } from "@/lib/member-view";
import { Card, EmptyState, Icon, MemberPage, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export const metadata: Metadata = { title: "Notifications" };

type Row = { at: Date; title: string; sub: string; icon: IconName; href?: string; unread?: boolean; n?: number };
const iconFor = (t: string): IconName => /enquir/i.test(t) ? "message" : /privacy|visib/i.test(t) ? "lock" : /pdf/i.test(t) ? "file-text" : /mobile|sign/i.test(t) ? "smartphone" : /registration|membership|application/i.test(t) ? "shield" : "bell";
const device = (ua: string) => /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "a browser";

export default async function Notifications({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const m = await requireMember();
  const cat = (await searchParams).cat ?? "";
  const [notes, sessions] = await Promise.all([
    db.notification.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.session.findMany({ where: { memberId: m.id, revokedAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  // Viewing the list marks it read (after we captured which ones were new).
  if (notes.some((n) => !n.readAt)) await db.notification.updateMany({ where: { memberId: m.id, readAt: null }, data: { readAt: new Date() } });

  // Day boundaries in India time (the server runs in UTC).
  const istDay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const startOfDay = new Date(`${istDay}T00:00:00+05:30`);
  const yesterday = new Date(startOfDay.getTime() - 864e5);
  const weekAgo = new Date(startOfDay.getTime() - 7 * 864e5);
  const isAccount = (t: string) => /registration|signed in|mobile number|request received/i.test(t);
  // Repeated identical notices (same title and link, back to back) collapse into one row with a count — no repeated nags.
  const rows: Row[] = [];
  for (const n of notes) {
    const last = rows[rows.length - 1];
    if (last && last.title === n.title && (last.href ?? "") === (n.link || "") && +last.at - +n.createdAt < 7 * 864e5) { last.n = (last.n ?? 1) + 1; last.unread = last.unread || !n.readAt; continue; }
    rows.push({ at: n.createdAt, title: n.title, sub: [n.body, ago(n.createdAt)].filter(Boolean).join(" · "), icon: iconFor(n.title), href: n.link || undefined, unread: !n.readAt });
  }
  const account: Row[] = [
    ...sessions.map((s) => ({ at: s.createdAt, title: "Signed in on a device", sub: `${device(s.device)} · ${ago(s.createdAt)} · Not you? Sign out everywhere`, icon: "smartphone" as IconName, href: "/settings/devices" })),
    ...rows.filter((r) => isAccount(r.title)),
  ].sort((a, b) => +b.at - +a.at);
  const other = rows.filter((r) => !isAccount(r.title));
  const matchCat = (r: Row) => !cat || (cat === "unread" ? !!r.unread : cat === "enquiries" ? r.icon === "message" : cat === "membership" ? r.icon === "shield" : true);
  const groups: [string, Row[]][] = [
    ...(cat === "account" ? [] : [
      ["Today", other.filter((r) => r.at >= startOfDay && matchCat(r))],
      ["Yesterday", other.filter((r) => r.at < startOfDay && r.at >= yesterday && matchCat(r))],
      ["This week", other.filter((r) => r.at < yesterday && r.at >= weekAgo && matchCat(r))],
      ["Earlier", other.filter((r) => r.at < weekAgo && matchCat(r))],
    ]),
    ...(!cat || cat === "account" ? [["Account activity", account.filter(matchCat)]] : []),
  ].filter(([, r]) => r.length) as [string, Row[]][];

  const cats = [["", "All"], ["unread", "Unread"], ["membership", "Membership"], ["enquiries", "Enquiries"], ["account", "Account"]];

  return (
    <MemberPage crumb="Updates" title="Updates" lead="Announcements and alerts about your membership, enquiries and account.">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {cats.map(([k, l]) => (
            <Link key={k} href={k ? `/notifications?cat=${k}` : "/notifications"}
              className={cx("t-label-s inline-flex min-h-11 items-center rounded-full border px-3 py-1", cat === k ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle")}>
              {l}
            </Link>
          ))}
        </div>
        <Link href="/settings/communication" className="t-label-m inline-flex min-h-12 items-center gap-1.5 text-text-accent hover:underline">Notification preferences</Link>
      </div>
      <Card as="section" className="px-4 py-2 sm:px-5">
        {groups.length === 0 ? <EmptyState icon="bell" title="No notifications yet">Updates about your registration, membership and account appear here.</EmptyState> : groups.map(([g, list]) => (
          <div key={g}>
            <h2 className="t-overline px-1 pb-2 pt-4 text-text-tertiary">{g}</h2>
            <ul>
              {list.map((r, i) => {
                const inner = (
                  <>
                    <Icon name={r.icon} size={20} className="mt-0.5 text-text-secondary" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className={cx("t-body-s", r.unread ? "font-medium text-text-primary" : "text-text-primary")}>{r.title}{r.n && r.n > 1 && <span className="font-normal text-text-secondary"> ×{r.n}</span>}</span><span className="t-caption text-text-secondary">{r.sub}</span></span>
                    {r.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-status-info" aria-label="New" />}
                  </>
                );
                const cls = cx("ds-motion flex items-start gap-3 rounded-ds-sm border-b border-border-subtle px-3 py-3 last:border-0", r.unread && "bg-bg-accent-soft");
                return <li key={i}>{r.href ? <Link href={r.href} className={cx(cls, "hover:bg-bg-subtle")}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
              })}
            </ul>
          </div>
        ))}
      </Card>
    </MemberPage>
  );
}
