"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Icon, type Vis } from "@/design/ui";
import { Chip, Toggle, VisibilityMenu } from "@/design/interactive";
import { OFFER, SEEK } from "@/lib/presence";
import { saveOfferSeek } from "./actions";

type N = { offer: string[]; offerOn: boolean; offerVis: Vis; seek: string[]; seekOn: boolean; seekVis: Vis };
const ALLOWED: Vis[] = ["public", "members", "private"];

export function OfferSeekForm({ n, availability, scope }: { n: N; availability: string[]; scope: string | null }) {
  const router = useRouter();
  const [v, setV] = useState(n);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const toggle = (k: "offer" | "seek", x: string) => { setSaved(false); setV({ ...v, [k]: v[k].includes(x) ? v[k].filter((y) => y !== x) : [...v[k], x] }); };
  const save = () => start(async () => { await saveOfferSeek(v); setSaved(true); router.refresh(); });
  const card = (k: "offer" | "seek", title: string, list: string[], on: "offerOn" | "seekOn", vis: "offerVis" | "seekVis") => (
    <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-6" aria-label={title}>
      <div className="flex items-center gap-3"><h2 className="t-body-m-strong flex-1 text-text-primary">{title}</h2><VisibilityMenu value={v[vis]} allowed={ALLOWED} onChange={(m) => { setSaved(false); setV({ ...v, [vis]: m }); }} /></div>
      <div className="flex flex-wrap gap-2">{list.map((x) => <Chip key={x} label={x} selected={v[k].includes(x)} onToggle={() => toggle(k, x)} />)}</div>
      <Toggle label={`Show “${k === "offer" ? "I offer" : "I seek"}” on my Passport`} checked={v[on]} onChange={(c) => { setSaved(false); setV({ ...v, [on]: c }); }} />
    </section>
  );
  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-12 lg:pt-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex max-w-[680px] flex-col gap-1.5">
          <p className="t-label-s hidden text-text-tertiary lg:block">Networking</p>
          <h1 className="t-h1 text-text-primary">Networking preferences</h1>
          <p className="t-body-m text-text-secondary">Shown on your Passport only if you turn them on. Lists come from BECCI master data.</p>
        </div>
        <span className="hidden flex-1 lg:block" />
        <div className="flex items-center gap-3">
          {saved && <span className="t-caption flex items-center gap-1 text-status-success" role="status"><Icon name="check-circle" size={16} />Saved</span>}
          <Button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </header>
      <div className="grid max-w-[1064px] items-start gap-6 md:grid-cols-2">
        {card("offer", "What I offer", OFFER, "offerOn", "offerVis")}
        {card("seek", "What I seek", SEEK, "seekOn", "seekVis")}
      </div>
      <div className="flex max-w-[1064px] flex-col overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
        <Link href="/networking/availability" className="ds-motion flex items-center gap-3 border-b border-border-subtle px-4 py-4 hover:bg-bg-subtle md:px-6">
          <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">What are you open to right now?</span><span className="t-body-s text-text-secondary">{availability.length ? availability.join(" · ") : "Not set"}</span></span><Icon name="chevron-right" size={20} className="text-text-tertiary" />
        </Link>
        <Link href="/networking/scope" className="ds-motion flex items-center gap-3 px-4 py-4 hover:bg-bg-subtle md:px-6">
          <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Where and who</span><span className="t-body-s text-text-secondary">{scope ?? "Scope not set"}</span></span><Icon name="chevron-right" size={20} className="text-text-tertiary" />
        </Link>
      </div>
      <Alert tone="info" title="Directory and matching come later" className="max-w-[1064px]">In this release, preferences appear on your Passport. Searching other members by these preferences is planned for a later phase.</Alert>
    </main>
  );
}
