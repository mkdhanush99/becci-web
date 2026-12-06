"use client";
// Chapters directory: your chapters, suggested by your district, then every open chapter by state.
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Button, Icon, StatusPill } from "@/design/ui";
import { Chip, Dialog, Toast } from "@/design/interactive";
import type { ChapterCard } from "@/lib/chapters";
import { joinChapter } from "./actions";

const LEVEL: Record<string, string> = { state: "State chapter", district: "District chapter", city: "City chapter" };
const ROLE: Record<string, string> = { president: "President", vice_president: "Vice president", secretary: "Secretary", treasurer: "Treasurer", coordinator: "Coordinator", member: "Member" };
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const place = (c: ChapterCard) => [c.city, c.district, c.state].filter(Boolean).join(", ");

export function ChaptersClient({ chapters, area, max }: { chapters: ChapterCard[]; area: { state: string; district: string }; max: number }) {
  const [filter, setFilter] = useState<"all" | "suggested" | "mine">("all");
  const [q, setQ] = useState("");
  const [joining, setJoining] = useState<ChapterCard | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const mine = chapters.filter((c) => c.mine);
  const used = mine.length;
  const list = useMemo(() => chapters.filter((c) => (filter === "mine" ? !!c.mine : filter === "suggested" ? c.suggested : true)
    && (!q.trim() || `${c.name} ${place(c)}`.toLowerCase().includes(q.trim().toLowerCase()))), [chapters, filter, q]);
  const byState = useMemo(() => {
    const m = new Map<string, ChapterCard[]>();
    for (const c of list) m.set(c.state, [...(m.get(c.state) ?? []), c]);
    return [...m.entries()];
  }, [list]);
  const home = mine.find((c) => c.mine?.home && c.mine.status === "active");

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-6 lg:px-8">
      {/* Hero */}
      <section className="hero-finish relative overflow-hidden rounded-ds-lg bg-[#081A30] p-6 text-white md:p-8">
        <p className="t-overline text-[#C6A15B]">Your local network</p>
        <h1 className="t-display-m font-serif4 mt-1">Chapters</h1>
        <p className="t-body-m mt-2 max-w-[560px] text-white/80">Meet BECCI members in your state, district and city. Chapters hold regular meetings, share announcements and pass business to each other.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {home
            ? <Link href={`/chapters/${home.slug}`} className="t-label-m inline-flex min-h-11 items-center gap-2 rounded-ds-md bg-[#C6A15B] px-4 font-semibold text-[#081A30]"><Icon name="home" size={18} />Your home chapter: {home.name}</Link>
            : <span className="t-body-s text-white/75">{area.district ? `You live in ${area.district}, ${area.state}.` : "Pick a chapter near you."} Join one to see its members and meetings.</span>}
          <span className="t-caption text-white/60">{used} of {max} chapters</span>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          <Chip label={`All (${chapters.length})`} selected={filter === "all"} onToggle={() => setFilter("all")} />
          <Chip label={`Near you (${chapters.filter((c) => c.suggested).length})`} selected={filter === "suggested"} onToggle={() => setFilter("suggested")} />
          <Chip label={`My chapters (${used})`} selected={filter === "mine"} onToggle={() => setFilter("mine")} />
        </div>
        <label className="flex h-11 items-center gap-2 rounded-ds-md border border-border-default bg-bg-surface px-3 md:w-72">
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, district or city" aria-label="Search chapters" className="t-body-s min-w-0 flex-1 bg-transparent text-text-primary outline-none" />
        </label>
      </div>

      {chapters.length === 0 ? (
        <div className="rounded-ds-lg border border-border-default bg-bg-surface p-10 text-center">
          <p className="t-h3 text-text-primary">Chapters are being set up</p>
          <p className="t-body-s mt-1 text-text-secondary">The BECCI Secretariat is forming chapters in Telangana and Andhra Pradesh. You&apos;ll be notified when yours opens.</p>
        </div>
      ) : byState.length === 0 ? (
        <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-8 text-center text-text-secondary">No chapters match. Try another filter.</p>
      ) : byState.map(([state, cs]) => (
        <section key={state} aria-label={state} className="flex flex-col gap-3">
          <h2 className="t-h3 text-text-primary">{state}</h2>
          <div className="ds-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cs.map((c) => (
              <article key={c.id} data-chapter={c.name} className="lift group relative flex flex-col gap-3 overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface p-5">
                {c.mine?.home && <span className="absolute inset-x-0 top-0 h-1 bg-[#C6A15B]" aria-hidden />}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="t-overline text-text-accent">{LEVEL[c.level] ?? "Chapter"}</p>
                    <h3 className="t-h4 mt-0.5 text-text-primary"><Link href={`/chapters/${c.slug}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link></h3>
                    <p className="t-caption flex items-center gap-1 text-text-secondary"><Icon name="map-pin" size={14} />{place(c)}</p>
                  </div>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#10365C] text-[#C6A15B]"><Icon name="users" size={20} /></span>
                </div>
                {c.description && <p className="t-body-s line-clamp-2 text-text-secondary">{c.description}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="t-caption rounded-full bg-bg-subtle px-2.5 py-1 text-text-primary">{c.members} member{c.members === 1 ? "" : "s"}</span>
                  {c.status === "forming" && <StatusPill tone="warning">Forming</StatusPill>}
                  {c.suggested && !c.mine && <StatusPill tone="info">Near you</StatusPill>}
                  {c.mine?.status === "active" && <StatusPill tone="success">{c.mine.home ? "Home chapter" : ROLE[c.mine.role] ?? "Member"}</StatusPill>}
                  {c.mine?.status === "active" && c.mine.home && c.mine.role !== "member" && <StatusPill tone="neutral">{ROLE[c.mine.role]}</StatusPill>}
                  {c.mine?.status === "pending" && <StatusPill tone="warning">Request sent</StatusPill>}
                </div>
                {(c.nextEvent || c.rhythm) && (
                  <p className="t-caption flex items-center gap-1.5 text-text-secondary"><Icon name="calendar" size={14} />{c.nextEvent ? `Next: ${c.nextEvent.title} · ${when(c.nextEvent.date)}` : `Meets ${c.rhythm}`}</p>
                )}
                {!c.mine && (
                  <div className="relative z-10 mt-auto pt-1">
                    <Button type="button" variant="secondary" disabled={used >= max} onClick={() => setJoining(c)} className="w-full">
                      {c.joinMode === "open" ? "Join chapter" : "Ask to join"}
                    </Button>
                    {used >= max && <p className="t-caption mt-1 text-text-tertiary">You&apos;re in {max} chapters. Leave one to join another.</p>}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}

      <JoinDialog c={joining} onClose={() => setJoining(null)} onDone={(m) => { setJoining(null); setToast(m); }} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function JoinDialog({ c, onClose, onDone }: { c: { id: number; name: string; joinMode: string } | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = c?.joinMode === "open";
  return (
    <Dialog open={!!c} onClose={() => { setErr(null); onClose(); }} title={c ? (open ? `Join ${c.name}?` : `Ask to join ${c.name}`) : ""}
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" disabled={pending} onClick={() => start(async () => {
        if (!c) return;
        const r = await joinChapter(c.id, msg);
        if ("error" in r) { setErr(r.error); return; }
        setMsg(""); setErr(null);
        onDone(r.status === "active" ? `You joined ${c.name}` : "Request sent to the office-bearers");
      })}>{open ? "Join" : "Send request"}</Button></>}>
      <div className="flex flex-col gap-2">
        <p>{open ? "You'll see members, announcements and chapter meetings straight away." : "The chapter's office-bearers will review your request. Other members see only your name and business."}</p>
        {!open && <>
          <label htmlFor="ch-msg" className="t-label-m text-text-primary">Note to the office-bearers <span className="text-text-secondary">(optional)</span></label>
          <textarea id="ch-msg" value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} maxLength={300} placeholder="e.g. I run a packaging unit in Kukatpally and attend regularly."
            className="t-body-m rounded-ds-md border border-border-default bg-bg-surface p-3 text-text-primary outline-none focus:border-[#10365C]" />
        </>}
        {err && <p role="alert" className={cx("t-body-s text-status-error")}>{err}</p>}
      </div>
    </Dialog>
  );
}
