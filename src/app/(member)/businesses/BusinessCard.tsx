"use client";
// G0 business row + "more" sheet (make primary · edit · visibility · archive). Dialog renders as a bottom sheet on mobile.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink, Icon, StatusPill, cx } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { archiveBusiness, makePrimary, restoreBusiness, setBusinessVisibility } from "./actions";

type B = { id: string; name: string; primary: boolean; initials: string; visibility: "public" | "members"; archived: boolean; meta: string; detail: string | null; pct: number };

export function BusinessCard({ b }: { b: B }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); setOpen(false); setConfirm(false); router.refresh(); });
  const item = "t-body-m ds-motion flex min-h-12 w-full items-center gap-3 rounded-ds-md px-3 text-left text-text-primary hover:bg-bg-subtle disabled:opacity-60";
  return (
    <div className={cx("flex flex-wrap items-center gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:flex-nowrap md:gap-5 md:p-6", b.archived && "opacity-80")}>
      <span aria-hidden className="t-h3 hidden size-14 shrink-0 items-center justify-center rounded-ds-md bg-bg-inverse text-text-on-inverse sm:flex">{b.initials}</span>
      <div className="flex min-w-0 flex-1 basis-[calc(100%-0px)] flex-col gap-1.5 sm:basis-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="t-h3 text-text-primary">{b.name}</h2>
          {b.primary && <span className="t-label-s inline-flex items-center gap-1 rounded-ds-sm bg-bg-accent-soft px-2 py-[2px] text-text-accent"><Icon name="star" size={12} />Primary</span>}
        </div>
        {b.meta && <p className="t-body-s text-text-secondary">{b.meta}</p>}
        <div className="flex flex-wrap gap-2">
          {b.archived ? <StatusPill tone="neutral">Archived</StatusPill>
            : b.visibility === "public" ? <StatusPill tone="success">Public</StatusPill> : <StatusPill tone="info">BECCI members only</StatusPill>}
          {b.detail && <StatusPill tone="neutral">{b.detail}</StatusPill>}
        </div>
      </div>
      {!b.archived && (
        <div className="flex flex-1 flex-col items-start gap-1.5 md:flex-none md:items-end">
          <span className="t-label-m text-text-primary">{b.pct}% complete</span>
          <span className="h-1.5 w-[120px] overflow-hidden rounded-[3px] bg-border-subtle md:w-[160px]" role="progressbar" aria-valuenow={b.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${b.name} profile completion`}>
            <span className="block h-full rounded-[3px] bg-action-primary" style={{ width: `${b.pct}%` }} />
          </span>
        </div>
      )}
      {!b.archived && <ButtonLink href={`/businesses/${b.id}/identity`} variant="secondary">Open</ButtonLink>}
      <button type="button" onClick={() => setOpen(true)} aria-label={`More actions for ${b.name}`} aria-haspopup="dialog" className="flex size-11 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="more" size={20} /></button>

      <Dialog open={open && !confirm} onClose={() => setOpen(false)} title={b.name}>
        <div className="-mx-3 flex flex-col">
          {b.archived ? (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => restoreBusiness(b.id))}><Icon name="refresh" size={20} />Restore business</button>
          ) : (<>
            {!b.primary && <button type="button" className={item} disabled={pending} onClick={() => run(() => makePrimary(b.id))}><Icon name="star" size={20} />Make primary business</button>}
            <a href={`/businesses/${b.id}/identity`} className={item}><Icon name="pencil" size={20} />Edit</a>
            <a href={`/businesses/${b.id}/catalogue`} className={item}><Icon name="package" size={20} />Catalogue</a>
            <a href={`/businesses/${b.id}/hours`} className={item}><Icon name="clock" size={20} />Operating hours</a>
            <a href={`/businesses/${b.id}/locations`} className={item}><Icon name="map-pin" size={20} />Locations & service area</a>
            <a href={`/businesses/${b.id}/gallery`} className={item}><Icon name="image" size={20} />Gallery</a>
            <a href={`/businesses/${b.id}/documents`} className={item}><Icon name="file-text" size={20} />Documents and rate cards</a>
            <button type="button" className={item} disabled={pending} onClick={() => run(() => setBusinessVisibility(b.id, b.visibility === "public" ? "members" : "public"))}>
              <Icon name="eye" size={20} />{b.visibility === "public" ? "Visibility: show to BECCI members only" : "Visibility: make public"}
            </button>
            <button type="button" className={item} disabled={pending} onClick={() => setConfirm(true)}><Icon name="package" size={20} />Archive (nothing is deleted)</button>
          </>)}
        </div>
        <p className="t-caption mt-3 text-text-secondary">Your primary business leads your Passport and PDF cover.</p>
      </Dialog>
      <Dialog open={confirm} onClose={() => { setConfirm(false); setOpen(false); }} title={`Archive ${b.name}?`} tone="destructive"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => { setConfirm(false); setOpen(false); }}>Keep</Button>
          <Button type="button" variant="danger" disabled={pending} onClick={() => run(() => archiveBusiness(b.id))}>{pending ? "Archiving…" : "Archive"}</Button>
        </>}>
        It disappears from your Passport. Nothing is deleted — you can restore it from My businesses.
      </Dialog>
    </div>
  );
}
