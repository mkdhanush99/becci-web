"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import type { HubInvestor, HubMentor, HubProgramme, HubStartup } from "@/lib/innovation-hub";
import { applyProgramme, requestMentorship } from "./actions";

type HubTab = "directory" | "programmes" | "mentors" | "investors";

export function InnovationHubClient({
  initialTab, startups, programmes, mentors, investors, appliedIds, mentorReqIds,
}: {
  initialTab: HubTab; startups: HubStartup[]; programmes: HubProgramme[]; mentors: HubMentor[];
  investors: HubInvestor[]; appliedIds: string[]; mentorReqIds: string[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [q, setQ] = useState("");
  const [track, setTrack] = useState("");
  const [progTarget, setProgTarget] = useState<HubProgramme | null>(null);
  const [progNote, setProgNote] = useState("");
  const [mentorTarget, setMentorTarget] = useState<HubMentor | null>(null);
  const [mentorTopic, setMentorTopic] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return startups.filter((s) => {
      if (track && s.track !== track) return false;
      if (!ql) return true;
      return [s.name, s.sector, s.place, s.summary].join(" ").toLowerCase().includes(ql);
    });
  }, [startups, q, track]);

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="Phase 3 Foundation · Innovation & Manufacturing"
        title="Startup, Innovation & Manufacturing Hub"
        lead="Explore member startups and manufacturing units, incubation programmes, mentors, and investor pathways."
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "directory", label: `Ecosystem & Showcases (${startups.length})` },
            { value: "programmes", label: `Programmes (${programmes.length})` },
            { value: "mentors", label: `Mentors (${mentors.length})` },
            { value: "investors", label: `Investors (${investors.length})` },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Could not complete request">{err}</Alert>}

      {tab === "directory" && (
        <section className="flex flex-col gap-5">
          <div className="grid gap-3 md:grid-cols-[1fr_240px]">
            <TextField id="hub-search" label="Search startups & manufacturers" required={false} placeholder="Name, sector, city or capability"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="hub-track" label="Ecosystem track" required={false} placeholder="All tracks"
              options={[{ value: "manufacturing", label: "Manufacturing" }, { value: "startup", label: "Startups & Services" }, { value: "craft", label: "Textiles & Craft" }]}
              value={track} onChange={(e) => setTrack(e.target.value)} />
          </div>
          {filtered.length === 0 ? (
            <Card><EmptyState icon="building" title="No matching enterprises">Clear your search or track filter.</EmptyState></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((s) => (
                <Card key={s.id} as="article" className="flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone="info">{s.track === "manufacturing" ? "Manufacturing" : s.track === "craft" ? "Craft & Textile" : "Startup"}</StatusPill>
                    {s.isSample && <StatusPill tone="warning">Sample showcase</StatusPill>}
                  </div>
                  <div>
                    <h2 className="t-h4 text-text-primary">
                      <Link href={`/innovation-hub/startups/${encodeURIComponent(s.id)}`} className="hover:text-text-accent hover:underline">{s.name}</Link>
                    </h2>
                    <p className="t-caption text-text-secondary">{s.sector} · {s.place}</p>
                  </div>
                  <p className="t-body-s text-text-secondary">{s.summary}</p>
                  <div className="mt-auto border-t border-border-subtle pt-3">
                    <Link href={`/innovation-hub/startups/${encodeURIComponent(s.id)}`} className="t-label-m text-text-accent hover:underline">
                      Open showcase →
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "programmes" && (
        <section className="grid gap-4 md:grid-cols-2">
          {programmes.map((p) => {
            const applied = appliedIds.includes(p.id);
            return (
              <Card key={p.id} className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="info">{p.kind}</StatusPill>
                  <StatusPill tone="warning">Sample programme</StatusPill>
                </div>
                <h2 className="t-h4 text-text-primary">{p.title}</h2>
                <p className="t-caption text-text-secondary">{p.host} · {p.location} · {p.duration}</p>
                <p className="t-body-s text-text-secondary">{p.focus}</p>
                <div className="mt-auto border-t border-border-subtle pt-3">
                  {applied ? <StatusPill tone="success">Application recorded</StatusPill> : (
                    <Button type="button" variant="secondary" onClick={() => { setProgTarget(p); setProgNote(""); setErr(""); }}>
                      Apply to programme
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {tab === "mentors" && (
        <section className="grid gap-4 md:grid-cols-2">
          {mentors.map((m) => {
            const requested = mentorReqIds.includes(m.id);
            return (
              <Card key={m.id} className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="info">{m.institution}</StatusPill>
                  <StatusPill tone="warning">Sample mentor</StatusPill>
                </div>
                <h2 className="t-h4 text-text-primary">{m.name}</h2>
                <p className="t-caption text-text-secondary">{m.role}</p>
                <p className="t-body-s text-text-secondary">Focus: {m.domain}</p>
                <div className="mt-auto border-t border-border-subtle pt-3">
                  {requested ? <StatusPill tone="success">Intro requested</StatusPill> : (
                    <Button type="button" variant="secondary" onClick={() => { setMentorTarget(m); setMentorTopic(""); setErr(""); }}>
                      Request mentorship
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {tab === "investors" && (
        <section className="grid gap-4 md:grid-cols-2">
          {investors.map((inv) => (
            <Card key={inv.id} className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone="info">{inv.stage}</StatusPill>
                <StatusPill tone="warning">Sample pathway</StatusPill>
              </div>
              <h2 className="t-h4 text-text-primary">{inv.name}</h2>
              <p className="t-label-m text-text-accent">Indicative ticket: {inv.ticket}</p>
              <p className="t-body-s text-text-secondary">{inv.focus}</p>
            </Card>
          ))}
        </section>
      )}

      <Dialog open={!!progTarget} onClose={() => setProgTarget(null)} title={progTarget ? `Apply: ${progTarget.title}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setProgTarget(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => progTarget && start(async () => {
            const r = await applyProgramme(progTarget.id, progNote);
            if ("error" in r && r.error) { setErr(r.error); return; }
            setProgTarget(null); setToast("Programme application recorded"); router.refresh();
          })}>Submit application</Button>
        </>}>
        <textarea rows={3} maxLength={400} value={progNote} onChange={(e) => setProgNote(e.target.value)}
          placeholder="Briefly describe your startup or manufacturing unit…" className={inputClass(false)} />
      </Dialog>

      <Dialog open={!!mentorTarget} onClose={() => setMentorTarget(null)} title={mentorTarget ? `Request intro: ${mentorTarget.name}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setMentorTarget(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => mentorTarget && start(async () => {
            const r = await requestMentorship(mentorTarget.id, mentorTopic);
            if ("error" in r && r.error) { setErr(r.error); return; }
            setMentorTarget(null); setToast("Mentorship request recorded"); router.refresh();
          })}>Send request</Button>
        </>}>
        <textarea rows={3} maxLength={300} value={mentorTopic} onChange={(e) => setMentorTopic(e.target.value)}
          placeholder="What topic or challenge would you like guidance on?" className={inputClass(false)} />
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
