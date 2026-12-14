"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon, TrustNote, VIS, VisibilityPill, type Vis } from "@/design/ui";
import { VisibilityMenu } from "@/design/interactive";
import { savePrivacy, type PrivacyInput } from "./actions";

type Person = { name: string; mobile: string; email: string; roles: number; education: string | null; skills: number; asp: number; networkingSet: boolean; hasPhoto: boolean };
const PASS = { public: { vis: "public" as Vis, text: "Public — anyone with your link or QR." }, members: { vis: "members" as Vis, text: "BECCI members only — visitors are asked to sign in." }, hidden: { vis: "private" as Vis, text: "Hidden — your link and QR show “not available”." } };

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-border-subtle px-4 py-3.5 last:border-0 md:px-5">
      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{title}</span><span className="t-body-s truncate text-text-secondary">{sub}</span></span>
      <span className="flex shrink-0 items-center gap-2">{children}</span>
    </li>
  );
}
const Locked = ({ note = "Locked" }: { note?: string }) => <><span className="t-caption hidden text-text-tertiary sm:inline">{note}</span><VisibilityPill mode="never" chevron={false} /></>;

export function PrivacyForm({ passport, person, initial, businesses }: { passport: keyof typeof PASS; person: Person; initial: PrivacyInput; businesses: { id: string; name: string; regs: number; hasPan: boolean }[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof Omit<PrivacyInput, "businesses">, m: Vis) => { setSaved(false); setV({ ...v, [k]: m }); };
  const setBiz = (id: string, k: "visibility" | "contact", m: Vis) => { setSaved(false); setV({ ...v, businesses: { ...v.businesses, [id]: { ...v.businesses[id], [k]: m } } }); };
  const menu = (k: keyof Omit<PrivacyInput, "businesses">, allowed: Vis[]) => <VisibilityMenu value={v[k]} allowed={allowed} onChange={(m) => set(k, m)} />;
  const save = () => start(async () => { await savePrivacy(v); setSaved(true); router.refresh(); });
  const list = "overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface";
  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex max-w-[680px] flex-col gap-1.5">
          <h1 className="page-title">Privacy</h1>
          <p className="t-body-m text-text-secondary">You decide who sees each part of your profile. Defaults follow BECCI’s privacy rules; sensitive items cannot be made public.</p>
        </div>
        <span className="hidden flex-1 lg:block" />
        <div className="flex items-center gap-3">
          {saved && <span role="status" className="t-caption flex items-center gap-1 text-status-success"><Icon name="check-circle" size={16} />Saved</span>}
          <Button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </header>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6 lg:max-w-[760px]">
          <Link href="/settings/privacy/visibility" className="ds-motion flex items-center gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 hover:bg-bg-subtle md:p-5">
            <Icon name="id-card" size={24} className="text-text-secondary" />
            <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Whole Passport</span><span className="t-body-s text-text-secondary">{PASS[passport].text} Change in Profile visibility.</span></span>
            <VisibilityPill mode={PASS[passport].vis} chevron={false} />
            <Icon name="chevron-right" size={20} className="text-text-tertiary" />
          </Link>
          <Link href="/settings/privacy/sections" className="ds-motion -mt-3 flex items-center gap-2 self-start t-label-m text-text-accent hover:underline">Choose which Passport sections appear<Icon name="chevron-right" size={16} /></Link>
          <section className="flex flex-col gap-2"><h2 className="t-overline text-text-tertiary">Personal</h2>
            <ul className={list}>
              <Row title="Name" sub={person.name}><span className="t-caption hidden text-text-tertiary sm:inline">Always on your Passport</span><VisibilityPill mode="public" chevron={false} /></Row>
              <Row title="Profile photo" sub={person.hasPhoto ? (v.photo === "public" ? "Shown on your public Passport too" : "Shown to signed-in BECCI members") : "Not added"}>{menu("photo", ["public", "members"])}</Row>
              <Row title="Mobile number" sub={person.mobile}>{menu("mobile", ["request", "private"])}</Row>
              <Row title="Email" sub={person.email}>{menu("email", ["request", "private"])}</Row>
              <Row title="Date of birth and age" sub="Used for records only"><Locked /></Row>
              <Row title="Parent’s name" sub="Used for records only"><Locked /></Row>
              <Row title="Residential address" sub="Used for records only"><Locked /></Row>
              <Row title="Community" sub="Declaration for eligibility"><Locked /></Row>
            </ul>
          </section>
          <section className="flex flex-col gap-2"><h2 className="t-overline text-text-tertiary">Work and profile</h2>
            <ul className={list}>
              <Row title="Roles and headline" sub={person.roles ? `${person.roles} role${person.roles === 1 ? "" : "s"}` : "Not added"}>{menu("headline", ["public", "members"])}</Row>
              <Row title="Education" sub={person.education ?? "Not added"}>{menu("education", ["public", "members", "private"])}</Row>
              {person.networkingSet
                ? <Row title="Skills and aspirations" sub="Managed in Networking preferences"><Link href="/networking" className="t-label-m text-text-accent hover:underline">Open</Link></Row>
                : <Row title="Skills and aspirations" sub={`${person.skills} skills, ${person.asp} aspirations`}>{menu("skills", ["public", "members", "private"])}</Row>}
            </ul>
          </section>
          {businesses.map((b) => (
            <section key={b.id} className="flex flex-col gap-2"><h2 className="t-overline text-text-tertiary">{b.name}</h2>
              <ul className={list}>
                <Row title="Business profile" sub="Name, description, category, catalogue"><VisibilityMenu value={v.businesses[b.id].visibility} allowed={["public", "members"]} onChange={(m) => setBiz(b.id, "visibility", m)} /></Row>
                <Row title="Business phone and email" sub="Relayed through enquiries"><VisibilityMenu value={v.businesses[b.id].contact} allowed={["request", "private"]} onChange={(m) => setBiz(b.id, "contact", m)} /></Row>
                <Row title="Registrations (Udyam, FSSAI, PAN)" sub={b.regs ? `${b.regs} added · PAN is never shown` : "None added · PAN is never shown"}><Link href={`/businesses/${b.id}/registrations`} className="t-label-m text-text-accent hover:underline">Manage</Link></Row>
              </ul>
            </section>
          ))}
        </div>
        <aside className="flex flex-col gap-4 lg:w-[300px] lg:shrink-0">
          <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-body-m-strong text-text-primary">What the modes mean</h2>
            {(["public", "members", "request", "private", "never"] as Vis[]).map((m) => <div key={m} className="flex flex-col items-start gap-1"><VisibilityPill mode={m} chevron={false} /><span className="t-caption text-text-secondary">{VIS[m].help}</span></div>)}
          </div>
          <TrustNote>Changes apply to your live Passport and to PDFs you generate afterwards. PDFs you already downloaded or shared cannot be recalled.</TrustNote>
        </aside>
      </div>
    </main>
  );
}
