"use client";
// One chapter: hero, stats, upcoming meetings, announcements, office-bearers, members;
// office-bearers also answer join requests and post announcements.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar, Button, ButtonLink, Icon, StatusPill } from "@/design/ui";
import { Dialog, Toast, Toggle } from "@/design/interactive";
import { KpiNumber } from "@/design/KpiNumber";
import type { detail } from "@/lib/chapters";
import { answerRequest, leaveChapter, makeHome, postToChapter, removePost, withdrawRequest } from "../actions";
import { JoinDialog } from "../ChaptersClient";

type D = NonNullable<Awaited<ReturnType<typeof detail>>>;
const ROLE: Record<string, string> = { president: "President", vice_president: "Vice president", secretary: "Secretary", treasurer: "Treasurer", coordinator: "Coordinator", member: "Member" };
const LEVEL: Record<string, string> = { state: "State chapter", district: "District chapter", city: "City chapter" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const tile = (iso: string) => {
  const d = new Date(iso);
  return { d: d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" }), m: d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short" }).toUpperCase() };
};

export function ChapterClient({ d, meId }: { d: D; meId: string }) {
  const router = useRouter();
  const c = d.chapter;
  const member = d.mine?.status === "active";
  const [toast, setToast] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [composer, setComposer] = useState(false);
  const [declining, setDeclining] = useState<D["pending"][number] | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<object>, ok: string) => start(async () => {
    const r = await fn();
    if ("error" in r) setToast(String((r as { error: string }).error)); else { setToast(ok); router.refresh(); }
  });
  const place = [c.city, c.district, c.state].filter(Boolean).join(", ");

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-6 lg:px-8">
      <Link href="/chapters" className="t-label-m inline-flex w-fit items-center gap-1 text-text-accent hover:underline"><Icon name="arrow-left" size={16} />All chapters</Link>

      {/* Hero */}
      <section className="hero-finish relative overflow-hidden rounded-ds-lg bg-[#081A30] p-6 text-white md:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="t-overline text-[#C6A15B]">{LEVEL[c.level] ?? "Chapter"}{d.parent && <> · part of <Link href={`/chapters/${d.parent.slug}`} className="underline">{d.parent.name}</Link></>}</p>
            <h1 className="page-title mt-1">{c.name}</h1>
            <p className="t-body-s mt-1 flex items-center gap-1 text-white/75"><Icon name="map-pin" size={16} />{place}</p>
            {c.description && <p className="t-body-m mt-3 max-w-[620px] text-white/85">{c.description}</p>}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-white/75">
              {c.rhythm && <span className="t-body-s flex items-center gap-1.5"><Icon name="calendar" size={16} />Meets {c.rhythm}</span>}
              {c.venue && member && <span className="t-body-s flex items-center gap-1.5"><Icon name="building" size={16} />{c.venue}</span>}
              {c.status === "forming" && <span className="t-body-s flex items-center gap-1.5 text-signature-gold"><Icon name="clock" size={16} />Forming — first meetings being planned</span>}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {!d.mine || ["declined", "left"].includes(d.mine.status) ? (
              d.canJoin
                ? <button type="button" onClick={() => setJoining(true)} className="t-label-m min-h-11 rounded-ds-md bg-[#C6A15B] px-5 font-semibold text-[#081A30] active:scale-[0.98]">{c.joinMode === "open" ? "Join chapter" : "Ask to join"}</button>
                : <span className="t-caption max-w-[220px] text-white/70">You&apos;re in the maximum number of chapters. Leave one to join this one.</span>
            ) : d.mine.status === "pending" ? (
              <>
                <span className="t-label-m inline-flex min-h-11 items-center gap-2 rounded-ds-md bg-white/10 px-4"><Icon name="clock" size={18} />Request sent</span>
                <button type="button" disabled={pending} onClick={() => run(() => withdrawRequest(c.id), "Request withdrawn")} className="t-label-m min-h-11 rounded-ds-md px-4 text-white/80 hover:bg-white/10">Withdraw</button>
              </>
            ) : d.mine.status === "removed" ? (
              <span className="t-caption max-w-[240px] text-white/70">You were removed from this chapter. Contact the BECCI Secretariat if you think this is a mistake.</span>
            ) : (
              <>
                {d.mine.home
                  ? <span className="t-label-m inline-flex min-h-11 items-center gap-2 rounded-ds-md bg-[#C6A15B] px-4 font-semibold text-[#081A30]"><Icon name="home" size={18} />Home chapter</span>
                  : <button type="button" disabled={pending} onClick={() => run(() => makeHome(c.id), `${c.name} is now your home chapter`)} className="t-label-m min-h-11 rounded-ds-md border border-white/30 px-4 hover:bg-white/10">Make home chapter</button>}
                <button type="button" onClick={() => setConfirmLeave(true)} className="t-label-m min-h-11 rounded-ds-md px-4 text-white/80 hover:bg-white/10">Leave</button>
              </>
            )}
          </div>
        </div>
        {d.mine?.status === "declined" && d.mine.note && <p className="t-body-s mt-4 rounded-ds-md bg-white/10 p-3 text-white/85">Your last request was declined: {d.mine.note}</p>}
      </section>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Members", value: d.stats.members },
          { label: "Meetings held", value: d.stats.eventsHeld },
          { label: "Attendance", value: d.stats.attendance, suffix: "%" },
          { label: "1:1s between members", value: d.stats.oneToOnes },
        ].map((s) => (
          <div key={s.label} className="rounded-ds-lg border border-border-default bg-bg-surface p-4">
            <p className="t-h2 font-serif4 text-text-primary">{s.value === null ? "—" : <><KpiNumber value={s.value} />{s.suffix ?? ""}</>}</p>
            <p className="t-caption text-text-secondary">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Join requests (office-bearers) */}
          {d.lead && d.pending.length > 0 && (
            <section aria-label="Join requests" className="rounded-ds-lg border-2 border-[#C6A15B] bg-bg-surface p-5">
              <h2 className="t-h3 text-text-primary">Join requests ({d.pending.length})</h2>
              <ul className="mt-3 flex flex-col divide-y divide-border-subtle">
                {d.pending.map((p) => (
                  <li key={p.cmId} className="flex flex-col gap-2 py-3 md:flex-row md:items-center" data-request={p.name}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={p.name} src={p.photo} />
                      <div className="min-w-0"><p className="t-label-m text-text-primary">{p.name}</p><p className="t-caption text-text-secondary">{p.business || "BECCI member"} · asked {day(p.requestedAt)}</p>{p.message && <p className="t-body-s mt-1 text-text-primary">“{p.message}”</p>}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" disabled={pending} onClick={() => run(() => answerRequest(p.cmId, true, ""), `${p.name} added to the chapter`)}>Approve</Button>
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => setDeclining(p)}>Decline</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Upcoming meetings */}
          <section aria-label="Upcoming meetings" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="t-h3 text-text-primary">Upcoming meetings</h2>
              {member && d.upcoming.length > 0 && <Link href="/meetings?tab=calendar" className="t-label-m text-text-accent hover:underline">Open calendar</Link>}
            </div>
            {d.upcoming.length === 0 ? <p className="t-body-s mt-2 text-text-secondary">No meetings scheduled yet.{c.rhythm ? ` The chapter usually meets ${c.rhythm}.` : ""}</p> : (
              <ul className="mt-3 flex flex-col gap-3">
                {d.upcoming.map((e) => {
                  const t = tile(e.date);
                  return (
                    <li key={e.id} className="flex items-center gap-4">
                      <span className="flex w-14 shrink-0 flex-col items-center rounded-ds-md bg-[#10365C] py-1.5 text-white"><span className="t-h3 leading-6">{t.d}</span><span className="text-[10px] font-semibold tracking-wider text-[#C6A15B]">{t.m}</span></span>
                      <div className="min-w-0 flex-1">
                        <p className="t-label-m text-text-primary">{e.title}</p>
                        <p className="t-caption text-text-secondary">{when(e.date)}{e.location ? ` · ${e.location}` : ""} · {e.going} going</p>
                      </div>
                      {member && (e.myRsvp === "GOING" ? <StatusPill tone="success">You&apos;re going</StatusPill> : <ButtonLink href="/meetings?tab=calendar" variant="secondary">Register</ButtonLink>)}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Announcements */}
          <section aria-label="Announcements" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="t-h3 text-text-primary">Announcements</h2>
              {d.lead && <Button type="button" variant="secondary" iconLeft="plus" onClick={() => setComposer(true)}>Post</Button>}
            </div>
            {!member ? (
              <p className="t-body-s mt-2 flex items-center gap-2 text-text-secondary"><Icon name="lock" size={16} />Announcements are for chapter members.</p>
            ) : d.announcements.length === 0 ? (
              <p className="t-body-s mt-2 text-text-secondary">No announcements yet.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {d.announcements.map((a) => (
                  <li key={a.id} id={`post-${a.id}`} className={a.pinned ? "rounded-ds-md border-l-4 border-[#C6A15B] bg-bg-subtle p-4" : "rounded-ds-md bg-bg-subtle p-4"}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {a.pinned && <p className="t-overline text-text-gold">Pinned</p>}
                        <h3 className="t-h4 text-text-primary">{a.title}</h3>
                        <p className="t-caption text-text-secondary">{a.author} · {day(a.at)}</p>
                      </div>
                      {(d.lead || a.mine) && <button type="button" aria-label={`Remove ${a.title}`} disabled={pending} onClick={() => run(() => removePost(a.id), "Announcement removed")} className="rounded-ds-sm p-1.5 text-text-tertiary hover:bg-bg-muted"><Icon name="trash" size={16} /></button>}
                    </div>
                    <p className="t-body-m mt-2 whitespace-pre-wrap text-text-primary">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          {/* Office-bearers */}
          <section aria-label="Office-bearers" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 text-text-primary">Office-bearers</h2>
            {d.officers.length === 0 ? <p className="t-body-s mt-2 text-text-secondary">To be appointed by the BECCI Secretariat.</p> : (
              <ul className="mt-3 flex flex-col gap-3">
                {d.officers.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <Avatar name={p.name} src={p.photo} />
                    <div className="min-w-0 flex-1"><p className="t-label-m truncate text-text-primary">{p.name}</p><p className="t-caption text-text-gold">{ROLE[p.role]}</p></div>
                    {member && p.id !== meId && <Link href={`/messages?to=${p.id}`} aria-label={`Message ${p.name}`} className="rounded-ds-md p-2 text-text-accent hover:bg-bg-subtle"><Icon name="message" size={18} /></Link>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Members */}
          <section aria-label="Members" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 text-text-primary">Members ({d.memberCount})</h2>
            {!member ? (
              <p className="t-body-s mt-2 flex items-center gap-2 text-text-secondary"><Icon name="lock" size={16} />Join to see who&apos;s in the chapter.</p>
            ) : (
              <ul className="mt-3 flex max-h-[420px] flex-col gap-2 overflow-y-auto">
                {d.members.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-1" data-member={p.name}>
                    <Avatar name={p.name} src={p.photo} size="s" />
                    <div className="min-w-0 flex-1"><p className="t-label-m truncate text-text-primary">{p.name}{p.id === meId ? " (you)" : ""}</p><p className="t-caption truncate text-text-secondary">{p.business || "BECCI member"}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {d.children.length > 0 && (
            <section aria-label="Chapters within" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <h2 className="t-h4 text-text-primary">Chapters within {c.name}</h2>
              <ul className="mt-2 flex flex-col gap-1">{d.children.map((x) => <li key={x.slug}><Link href={`/chapters/${x.slug}`} className="t-body-s text-text-accent hover:underline">{x.name}</Link></li>)}</ul>
            </section>
          )}
        </aside>
      </div>

      <JoinDialog c={joining ? c : null} onClose={() => setJoining(false)} onDone={(m) => { setJoining(false); setToast(m); router.refresh(); }} />
      <Dialog open={confirmLeave} onClose={() => setConfirmLeave(false)} tone="destructive" title={`Leave ${c.name}?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirmLeave(false)}>Stay</Button><Button type="button" variant="danger" disabled={pending} onClick={() => { setConfirmLeave(false); run(() => leaveChapter(c.id), `You left ${c.name}`); }}>Leave chapter</Button></>}>
        You&apos;ll stop seeing members and announcements.{d.mine?.role && d.mine.role !== "member" ? ` You'll also stop being ${ROLE[d.mine.role]}.` : ""} You can ask to join again later.
      </Dialog>
      <DeclineDialog p={declining} onClose={() => setDeclining(null)} onDone={(name) => { setDeclining(null); setToast(`Declined ${name}'s request`); router.refresh(); }} />
      <Composer open={composer} chapterId={c.id} onClose={() => setComposer(false)} onDone={(n) => { setComposer(false); setToast(`Posted. ${n} member${n === 1 ? "" : "s"} notified.`); router.refresh(); }} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function DeclineDialog({ p, onClose, onDone }: { p: { cmId: number; name: string } | null; onClose: () => void; onDone: (name: string) => void }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!p} onClose={onClose} tone="destructive" title={p ? `Decline ${p.name}?` : ""}
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Go back</Button><Button type="button" variant="danger" disabled={pending} onClick={() => start(async () => {
        if (!p) return;
        const r = await answerRequest(p.cmId, false, note);
        if ("error" in r) setErr(r.error); else { setNote(""); setErr(null); onDone(p.name); }
      })}>Decline</Button></>}>
      <div className="flex flex-col gap-2">
        <label htmlFor="ch-decline" className="t-label-m text-text-primary">Reason (the member sees this)</label>
        <textarea id="ch-decline" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300} className="t-body-m rounded-ds-md border border-border-default bg-bg-surface p-3 text-text-primary outline-none focus:border-[#10365C]" />
        {err && <p role="alert" className="t-body-s text-status-error">{err}</p>}
      </div>
    </Dialog>
  );
}

function Composer({ open, chapterId, onClose, onDone }: { open: boolean; chapterId: number; onClose: () => void; onDone: (told: number) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [err, setErr] = useState<{ error: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const input = "t-body-m w-full rounded-ds-md border border-border-default bg-bg-surface p-3 text-text-primary outline-none focus:border-[#10365C]";
  return (
    <Dialog open={open} onClose={onClose} title="Post an announcement"
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" disabled={pending} onClick={() => start(async () => {
        const r = await postToChapter(chapterId, title, body, pinned);
        if ("error" in r) setErr(r); else { setTitle(""); setBody(""); setPinned(false); setErr(null); onDone(r.told); }
      })}>Post</Button></>}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5"><label htmlFor="ch-title" className="t-label-m text-text-primary">Title</label><input id="ch-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input} /></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="ch-body" className="t-label-m text-text-primary">Announcement</label><textarea id="ch-body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={2000} className={input} /></div>
        <Toggle label="Pin to the top" checked={pinned} onChange={setPinned} />
        <p className="t-caption text-text-secondary">Chapter members get an in-app notification. No emails or SMS are sent.</p>
        {err && <p role="alert" className="t-body-s text-status-error">{err.error}</p>}
      </div>
    </Dialog>
  );
}
