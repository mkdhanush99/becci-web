"use client";
import { day } from "@/lib/format";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink, Card, cx, EmptyState, PageHeader, StatusPill } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import type { RsvpChoice } from "@/lib/meetings";
import type { MeetingView } from "@/lib/one-to-one";
import { setEventRsvp } from "./actions";
import { OneToOne } from "./OneToOne";

type CalendarRow = { id: number; title: string; date: string; when: string; location: string; description: string; phase: "upcoming" | "today" | "ended" | "cancelled"; cancelReason: string; myRsvp: RsvpChoice | null; checkedInAt: string | null; goingCount: number; chapter: { name: string; slug: string; mine: boolean } | null };

export function MeetingsClient({
  initialTab, peers, meetings, calendar,
}: {
  initialTab: "one2one" | "calendar"; peers: { id: string; name: string; business: string }[];
  meetings: MeetingView[]; calendar: CalendarRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"one2one" | "calendar">(initialTab);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<CalendarRow | null>(null);
  const [pending, start] = useTransition();

  const rsvp = (eventId: number, choice: RsvpChoice) => start(async () => {
    const r = await setEventRsvp(eventId, choice);
    if ("error" in r && r.error) { setToast(r.error); return; }
    setToast(choice === "GOING" ? "Registered. Your entry pass is ready." : choice === "MAYBE" ? "Saved as maybe" : "Registration cancelled");
    router.refresh();
  });

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="1:1 Meetings & Chapter Calendar"
        lead="Schedule one-to-one business meetings, register for chapter events and show your entry pass at the door."
        actions={tab === "one2one" && peers.length > 0 ? <Button type="button" iconLeft="plus" onClick={() => setOpen(true)}>Request a 1:1</Button> : undefined}
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "one2one", label: `1:1 Meetings (${meetings.filter((m) => m.status === "requested" || m.status === "accepted").length})` },
            { value: "calendar", label: `Chapter Calendar (${calendar.length})` },
          ]}
        />
      </div>

      {tab === "one2one" && <OneToOne meetings={meetings} peers={peers} openRequest={open} setOpenRequest={setOpen} />}

      {tab === "calendar" && (
        calendar.length === 0 ? (
          <Card><EmptyState icon="calendar" title="No upcoming chapter meetings">Scheduled BECCI chapter meetings and events will appear here.</EmptyState></Card>
        ) : (
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
            {calendar.map((e) => {
              const open = e.phase === "upcoming" || e.phase === "today";
              return (
                <li key={e.id} className={cx("flex flex-col gap-3 px-5 py-4", !open && "bg-bg-subtle")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={e.phase === "cancelled" ? "error" : e.phase === "today" ? "warning" : e.phase === "ended" ? "neutral" : "info"}>
                      {e.phase === "cancelled" ? "Cancelled" : e.phase === "today" ? "Today" : e.phase === "ended" ? "Ended" : day(e.date)}
                    </StatusPill>
                    {e.myRsvp === "GOING" && open && <StatusPill tone="success">Registered</StatusPill>}
                    {e.myRsvp === "MAYBE" && open && <StatusPill tone="neutral">Maybe</StatusPill>}
                    {e.checkedInAt && <StatusPill tone="success">Checked in</StatusPill>}
                    {e.chapter && <a href={`/chapters/${e.chapter.slug}`} className="hover:underline"><StatusPill tone={e.chapter.mine ? "info" : "neutral"}>{e.chapter.mine ? `Your chapter · ${e.chapter.name}` : e.chapter.name}</StatusPill></a>}
                    <span className="t-caption ml-auto text-text-secondary">{e.goingCount} going</span>
                  </div>
                  <div>
                    <h2 className={cx("t-h4 text-text-primary", e.phase === "cancelled" && "line-through decoration-1")}>{e.title}</h2>
                    <p className="t-caption text-text-secondary">{e.when} · {e.location}</p>
                  </div>
                  {e.description && <p className="t-body-s text-text-secondary">{e.description}</p>}
                  {e.phase === "cancelled" && <p className="t-body-s text-status-error">Cancelled by the Secretariat{e.cancelReason ? `: ${e.cancelReason}` : "."}</p>}
                  {open && (
                    <div className="flex flex-wrap items-center gap-2">
                      {e.myRsvp === "GOING" ? (
                        <>
                          <ButtonLink href={`/meetings/pass/${e.id}`} iconLeft="qr-code" className="!min-h-10 !px-4">Entry pass</ButtonLink>
                          {!e.checkedInAt && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => setCancelFor(e)}>Cancel registration</Button>}
                        </>
                      ) : (
                        <>
                          <Button type="button" className="!min-h-10 !px-4" disabled={pending} onClick={() => rsvp(e.id, "GOING")}>Register</Button>
                          {e.myRsvp !== "MAYBE" && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => rsvp(e.id, "MAYBE")}>Maybe</Button>}
                          {e.myRsvp !== "DECLINED" && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => rsvp(e.id, "DECLINED")}>Not going</Button>}
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      <Dialog open={!!cancelFor} onClose={() => setCancelFor(null)} title="Cancel your registration?"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setCancelFor(null)}>Keep registration</Button>
          <Button type="button" disabled={pending} onClick={() => { const id = cancelFor!.id; setCancelFor(null); rsvp(id, "DECLINED"); }}>Cancel registration</Button>
        </>}>
        <p className="t-body-m text-text-secondary">Your entry pass for {cancelFor?.title} will stop working. You can register again before the event.</p>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
