"use client";
// Service directory pieces that need the browser: recently viewed services (this device only; route keys, nothing
// personal), the Home search trigger that opens the portal's global search, and the searchable directory.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon, cx } from "./ui";
import type { IconName } from "./icon-data";
import { serviceFor, type Service, type ServiceCategory } from "@/lib/services";

const KEY = "becci:recent-services";
const MAX = 8;
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : []; } catch { return []; } };
const write = (v: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, MAX))); } catch { /* storage blocked */ } };

/** Records the service behind the current URL, newest first. Home and the directory are not services. */
export function useRecordService(path: string) {
  useEffect(() => {
    const s = serviceFor(path);
    if (!s) return;
    write([s.key, ...read().filter((k) => k !== s.key)]);
  }, [path]);
}

/** Opens the portal's global search (the shell listens for this event). */
export function SearchTrigger({ label = "Search members, businesses and services" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("becci:search"))} aria-haspopup="dialog" data-home-search
      className="flex min-h-14 w-full items-center gap-3 rounded-ds-md border border-border-strong bg-bg-surface px-4 text-left text-text-secondary shadow-[0_1px_0_rgba(8,26,48,0.04)] hover:border-action-primary focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)]">
      <Icon name="search" size={22} className="shrink-0 text-text-accent" />
      <span className="t-body-m min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

const Tile = ({ s }: { s: Service }) => (
  <Link href={s.href} data-service={s.key} className="reg-row group flex min-h-16 items-center gap-3 rounded-ds-md border border-border-default bg-bg-surface px-3 py-3 hover:border-action-primary">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={s.icon} size={20} /></span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="t-body-m-strong text-text-primary">{s.label}</span>
      <span className="t-body-s text-text-secondary">{s.line}</span>
    </span>
    <Icon name="chevron-right" size={18} className="shrink-0 text-text-tertiary group-hover:text-text-accent" />
  </Link>
);

/** Recently viewed services on this device. Renders nothing until there is something to show. */
export function RecentServices({ services, title = "Recently viewed" }: { services: Service[]; title?: string }) {
  const [keys, setKeys] = useState<string[] | null>(null);
  useEffect(() => setKeys(read()), []);
  const list = (keys ?? []).map((k) => services.find((s) => s.key === k)).filter((s): s is Service => !!s).slice(0, 4);
  if (!list.length) return null;
  return (
    <section aria-labelledby="recent-services" className="flex flex-col gap-3" data-recent-services>
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-services" className="t-h3 text-text-primary">{title}</h2>
        <button type="button" onClick={() => { write([]); setKeys([]); }} className="t-label-m min-h-12 px-2 text-text-accent hover:underline">Clear</button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{list.map((s) => <Tile key={s.key} s={s} />)}</div>
    </section>
  );
}

/** The full directory: search, categories, popular, every category in full, then A to Z. */
export function ServiceDirectory({ categories }: { categories: ServiceCategory[] }) {
  const [q, setQ] = useState("");
  const all = useMemo(() => categories.flatMap((c) => c.services), [categories]);
  const term = q.trim().toLowerCase();
  const hits = term ? all.filter((s) => `${s.label} ${s.line}`.toLowerCase().includes(term)) : [];
  const az = useMemo(() => [...all].sort((a, b) => a.label.localeCompare(b.label)), [all]);
  const letters = useMemo(() => [...new Set(az.map((s) => s.label[0].toUpperCase()))], [az]);
  const popular = all.filter((s) => s.popular);

  return (
    <div className="flex flex-col gap-10" data-service-directory>
      <div className="flex flex-col gap-2">
        <label htmlFor="service-q" className="t-label-m text-text-primary">Search services</label>
        <div className="relative">
          <Icon name="search" size={22} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-accent" />
          <input id="service-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: invoice, tender, meeting" autoComplete="off"
            className="t-body-m min-h-14 w-full rounded-ds-md border border-border-strong bg-bg-surface pl-12 pr-4 text-text-primary placeholder:text-text-tertiary focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)]" />
        </div>
      </div>

      {term ? (
        <section aria-live="polite" aria-labelledby="service-results" className="flex flex-col gap-3">
          <h2 id="service-results" className="t-h3 text-text-primary">{hits.length ? `${hits.length} service${hits.length === 1 ? "" : "s"} found` : "No services match"}</h2>
          {hits.length ? <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{hits.map((s) => <Tile key={s.key} s={s} />)}</div>
            : <p className="t-body-m text-text-secondary">Try a shorter word, browse the categories below, or <Link href="/support" className="text-text-accent underline underline-offset-2">ask Support</Link>.</p>}
        </section>
      ) : (
        <>
          <nav aria-label="Service categories" className="-mx-1 flex flex-wrap gap-2" data-service-cats>
            {categories.map((c) => (
              <a key={c.id} href={`#cat-${c.id}`} className="t-label-m inline-flex min-h-12 items-center gap-2 rounded-full border border-border-default bg-bg-surface px-4 text-text-primary hover:border-action-primary">
                <Icon name={c.icon} size={18} className="text-text-accent" />{c.label}
              </a>
            ))}
          </nav>

          {popular.length > 0 && (
            <section aria-labelledby="popular" className="flex flex-col gap-3" data-popular>
              <h2 id="popular" className="t-h3 text-text-primary">Popular</h2>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{popular.map((s) => <Tile key={s.key} s={s} />)}</div>
            </section>
          )}

          <RecentServices services={all} />

          {categories.map((c) => (
            <section key={c.id} id={`cat-${c.id}`} aria-labelledby={`h-${c.id}`} className="flex scroll-mt-24 flex-col gap-3">
              <div className="flex items-center gap-3 border-b border-border-default pb-2">
                <Icon name={c.icon} size={20} className="text-text-accent" />
                <h2 id={`h-${c.id}`} className="t-h3 text-text-primary">{c.label}</h2>
                <span className="t-body-s text-text-secondary max-sm:hidden">{c.line}</span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{c.services.map((s) => <Tile key={s.key} s={s} />)}</div>
            </section>
          ))}

          <section aria-labelledby="az" className="flex flex-col gap-3" data-az>
            <h2 id="az" className="t-h3 text-text-primary">All services, A to Z</h2>
            <nav aria-label="Jump to letter" className="flex flex-wrap gap-1">
              {letters.map((l) => <a key={l} href={`#az-${l}`} className="t-label-m inline-flex size-12 items-center justify-center rounded-ds-md border border-border-default text-text-primary hover:border-action-primary">{l}</a>)}
            </nav>
            <div className="flex flex-col">
              {letters.map((l) => (
                <div key={l} id={`az-${l}`} className="scroll-mt-24 border-b border-border-subtle py-2">
                  <p className="t-overline pb-1 text-text-tertiary" aria-hidden>{l}</p>
                  <ul className="flex flex-col">
                    {az.filter((s) => s.label[0].toUpperCase() === l).map((s) => (
                      <li key={s.key}><Link href={s.href} className="t-body-m flex min-h-12 items-center justify-between gap-3 text-text-primary hover:text-text-accent">{s.label}<span className="t-body-s text-right text-text-secondary max-sm:hidden">{s.line}</span></Link></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/** Home: one card per category, linking into the directory. */
export function CategoryGrid({ categories }: { categories: { id: string; label: string; icon: IconName; line: string; count: number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3" data-service-grid>
      {categories.map((c) => (
        <Link key={c.id} href={`/services#cat-${c.id}`} data-category={c.id} className={cx("reg-row flex min-h-[120px] flex-col justify-between gap-3 rounded-ds-md border border-border-default bg-bg-surface p-4 hover:border-action-primary")}>
          <span className="flex size-11 items-center justify-center rounded-ds-md bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={c.icon} size={22} /></span>
          <span className="flex flex-col gap-0.5">
            <span className="t-body-m-strong text-text-primary">{c.label}</span>
            <span className="t-body-s text-text-secondary">{c.line}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
