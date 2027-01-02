// Activities hub (mobile tab): everything in motion for the member, pending actions first. Real counts only; a module
// with nothing in it is not listed as active — it sits in "Start something" as a plain link.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { unreadTotal } from "@/lib/dm";
import { PageHead } from "@/design/page-head";
import { Icon, StatusPill, cx } from "@/design/ui";
import { EmptyLine, MoreLink, RuledList, SectionTitle } from "@/design/register";
import type { IconName } from "@/design/icon-data";
import { PushPrompt } from "@/design/PushPrompt";
import { pushPublicKey, pushReady } from "@/lib/push";
import { RecentServices } from "@/design/services-client";
import { ALL_SERVICES } from "@/lib/services";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";

export const metadata: Metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

type Label = "Action required" | "Pending" | "In progress" | "Completed";
type Row = { key: string; icon: IconName; title: string; sub: string; href: string; label: Label; n: number };
const TONE: Record<Label, "error" | "warning" | "info" | "success"> = { "Action required": "error", Pending: "warning", "In progress": "info", Completed: "success" };
const OPEN_REF = ["SUBMITTED", "ACKNOWLEDGED", "CONTACTED", "DISCUSSION", "POSITIVE"];
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function Activities() {
  const m = await requireMember();
  const off = await getOff();
  const now = new Date();
  const z = <T,>(p: Promise<T>, f: T) => p.catch((e) => { console.error("activities query failed", e instanceof Error ? e.message : e); return f; });
  const [msgs, enq, meetAns, meetUp, refAck, refOpen, refWon, conn, tickets, ticketsDone, notes, events, exResp] = await Promise.all([
    z(unreadTotal(m.id), 0),
    z(db.passportEnquiry.count({ where: { toId: m.id, status: "new" } }), 0),
    z(db.meeting.count({ where: { status: "requested", awaitingId: m.id } }), 0),
    z(db.meeting.count({ where: { status: "accepted", startsAt: { gte: now }, OR: [{ requesterId: m.id }, { inviteeId: m.id }] } }), 0),
    z(db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }), 0),
    z(db.referral.count({ where: { OR: [{ fromId: m.id }, { toId: m.id }], status: { in: OPEN_REF } } }), 0),
    z(db.referral.count({ where: { OR: [{ fromId: m.id }, { toId: m.id }], status: "WON" } }), 0),
    z(db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: now } } }), 0),
    z(db.ticket.count({ where: { memberId: m.id, status: { in: ["pending", "in_progress"] } } }), 0),
    z(db.ticket.count({ where: { memberId: m.id, status: { in: ["resolved", "closed"] } } }), 0),
    z(db.notification.count({ where: { memberId: m.id, readAt: null } }), 0),
    z(db.event.count({ where: { date: { gte: now }, cancelledAt: null } }), 0),
    z(db.opportunity.findMany({ where: { ownerId: m.id }, select: { id: true } }).then((o) => o.length ? db.opportunityResponse.count({ where: { opportunityId: { in: o.map((x) => x.id) }, status: "sent" } }) : 0), 0),
  ]);
  const rows: Row[] = [
    { key: "messages", icon: "message", title: "Messages", sub: `${s(msgs, "unread message")} from members`, href: "/messages", label: "Action required", n: msgs },
    { key: "enquiries", icon: "mail", title: "Passport enquiries", sub: `${s(enq, "new enquiry", "new enquiries")} to reply to`, href: "/enquiries", label: "Action required", n: enq },
    { key: "meet-ans", icon: "calendar", title: "Meeting requests", sub: `${s(meetAns, "request")} to accept, decline or reschedule`, href: "/meetings", label: "Action required", n: meetAns },
    { key: "ref-ack", icon: "share", title: "Referrals received", sub: `${s(refAck, "referral")} to acknowledge`, href: "/referrals", label: "Action required", n: refAck },
    { key: "conn", icon: "users", title: "Connection requests", sub: `${s(conn, "request")} waiting for you`, href: "/community?tab=connections", label: "Action required", n: conn },
    { key: "exchange", icon: "star", title: "Responses to your opportunities", sub: `${s(exResp, "response")} to review`, href: "/exchange?tab=mine", label: "Action required", n: exResp },
    { key: "tickets", icon: "info", title: "Support requests", sub: `${s(tickets, "open request")} with the Secretariat`, href: "/support", label: "Pending", n: tickets },
    { key: "meet-up", icon: "calendar", title: "Upcoming 1:1 meetings", sub: s(meetUp, "meeting") + " ahead", href: "/meetings", label: "In progress", n: meetUp },
    { key: "ref-open", icon: "share", title: "Referrals in progress", sub: s(refOpen, "open referral"), href: "/referrals", label: "In progress", n: refOpen - refAck },
    { key: "events", icon: "map-pin", title: "Chapter events", sub: s(events, "upcoming event"), href: "/meetings?tab=calendar", label: "In progress", n: events },
    { key: "ref-won", icon: "check-circle", title: "Referrals won", sub: s(refWon, "referral") + " closed as business", href: "/referrals?status=WON", label: "Completed", n: refWon },
    { key: "tickets-done", icon: "check-circle", title: "Resolved support requests", sub: s(ticketsDone, "request"), href: "/support", label: "Completed", n: ticketsDone },
  ];
  const live = rows.filter((r) => r.n > 0);
  const groups: Label[] = ["Action required", "Pending", "In progress", "Completed"];
  const action = live.filter((r) => r.label === "Action required").length;
  const START: [IconName, string, string][] = [["calendar", "Request a 1:1 meeting", "/meetings"], ["share", "Give a referral", "/referrals?new=1"], ["search", "Post a requirement", "/requirements?new=1"], ["info", "Ask the Secretariat", "/support"], ["star", "Saved opportunities", "/discover?tab=saved"]];

  return (
    <div data-activities className="mx-auto flex w-full max-w-[880px] flex-col gap-8 px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHead title="Activity" description={action ? `${s(action, "thing needs", "things need")} you. Pending items come first.` : "Nothing needs you right now. Everything in motion is below."}
        actions={<MoreLink href="/notifications">{notes ? `Updates · ${notes} unread` : "Updates"}</MoreLink>} />
      <PushPrompt push={{ ready: pushReady(), key: pushPublicKey() }} />
      {live.length === 0 && <EmptyLine icon="check-circle" title="No activity yet">Meetings, referrals, enquiries and support requests appear here once they start.</EmptyLine>}
      {groups.map((g) => {
        const list = live.filter((r) => r.label === g);
        if (!list.length) return null;
        return (
          <section key={g} aria-labelledby={`g-${g}`} className="flex flex-col gap-2" data-activity-group={g}>
            <SectionTitle id={`g-${g}`} count={list.length}>{g}</SectionTitle>
            <RuledList label={g}>
              {list.map((r) => (
                <li key={r.key}>
                  <Link href={r.href} className="reg-row flex min-h-14 items-center gap-3 px-1 py-3 sm:px-3" data-activity={r.key}>
                    <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-ds-md", g === "Action required" ? "bg-status-error-bg text-status-error" : "bg-bg-subtle text-text-secondary")}><Icon name={r.icon} size={20} /></span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body-m truncate font-medium text-text-primary">{r.title}</span>
                      <span className="t-body-s truncate text-text-secondary">{r.sub}</span>
                    </span>
                    <StatusPill tone={TONE[g]} className="max-sm:hidden">{g}</StatusPill>
                    <Icon name="chevron-right" size={16} className="shrink-0 text-text-secondary" />
                  </Link>
                </li>
              ))}
            </RuledList>
          </section>
        );
      })}
      <RecentServices services={ALL_SERVICES.filter((x) => !linkOff(x.href, off))} />
      <section aria-labelledby="start" className="flex flex-col gap-2">
        <SectionTitle id="start">Start something</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {START.map(([ic, l, h]) => <Link key={h} href={h} className="t-label-m flex min-h-[72px] flex-col justify-center gap-1.5 rounded-ds-md border border-border-default px-3 py-2 text-text-primary hover:bg-bg-subtle"><Icon name={ic} size={20} className="text-text-accent" />{l}</Link>)}
        </div>
      </section>
    </div>
  );
}
