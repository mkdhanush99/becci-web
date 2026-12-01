"use client";
// Page frame for the Business builder (Figma G1–G6): breadcrumb + H1 + lead, Cancel/Save top right on desktop;
// on mobile a top bar (back · title · Save) and a full-width primary button above the tab bar (G1 mobile 11:1002).
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, ButtonLink, Icon, cx } from "@/design/ui";
import { SECTIONS, type SectionKey } from "@/lib/business";

export function BizFrame({ crumb, title, lead, mobileTitle, cancelHref = "/businesses", formId, pending, setup, saveLabel = "Save", mobileLabel, sections, children, width = "md" }: {
  crumb: string; title: ReactNode; lead?: ReactNode; mobileTitle: string; cancelHref?: string; formId: string; pending?: boolean; setup?: boolean;
  saveLabel?: string; mobileLabel?: string; sections?: { id: string; current: SectionKey | "catalogue" | "hours" | "locations" | "gallery" | "documents" }; children: ReactNode; width?: "md" | "lg";
}) {
  const busy = pending ? "Saving…" : saveLabel;
  return (
    <main className="flex flex-col pb-40 lg:pb-16">
      <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border-default bg-bg-surface px-2 lg:hidden">
        <Link href={cancelHref} aria-label="Back" className="flex size-11 items-center justify-center text-text-primary"><Icon name="arrow-left" size={24} /></Link>
        <span className="t-label-m flex-1 truncate text-text-secondary">{mobileTitle}</span>
        <button type="submit" form={formId} disabled={pending} className="t-label-m px-3 text-text-accent disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
      </div>
      <div className="flex gap-12 px-4 pt-6 lg:px-12 lg:pt-8">
        <div className={cx("flex min-w-0 flex-1 flex-col gap-6", width === "lg" ? "max-w-[900px]" : "max-w-[720px]")}>
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
            <div className="flex flex-col gap-1.5">
              <p className="t-label-s hidden text-text-tertiary lg:block">{crumb}</p>
              <h1 className="t-h1 text-text-primary">{title}</h1>
              {lead && <p className="t-body-m max-w-[640px] text-text-secondary">{lead}</p>}
            </div>
            <span className="hidden flex-1 lg:block" />
            <div className="hidden shrink-0 gap-4 lg:flex">
              {!setup && <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>}
              <Button type="submit" form={formId} disabled={pending}>{busy}</Button>
            </div>
          </header>
          {children}
        </div>
        {sections && (
          <nav aria-label="Business sections" className="sticky top-8 hidden h-fit w-[200px] shrink-0 flex-col gap-1 xl:flex">
            <p className="t-overline pb-1 text-text-tertiary">Sections</p>
            {[...SECTIONS, { key: "catalogue" as const, label: "Catalogue" }, { key: "hours" as const, label: "Operating hours" }, { key: "locations" as const, label: "Locations" }, { key: "gallery" as const, label: "Gallery" }, { key: "documents" as const, label: "Documents" }].map((s) => (
              <Link key={s.key} href={`/businesses/${sections.id}/${s.key}`} aria-current={s.key === sections.current ? "page" : undefined}
                className={cx("t-body-s ds-motion rounded-ds-md px-3 py-2", s.key === sections.current ? "bg-bg-accent-soft text-text-accent" : "text-text-secondary hover:bg-bg-subtle")}>{s.label}</Link>
            ))}
          </nav>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-border-default bg-bg-surface p-4 lg:hidden">
        <Button type="submit" form={formId} disabled={pending} icon={pending ? undefined : "arrow-right"} className="w-full">{pending ? "Saving…" : mobileLabel ?? (setup ? "Save and continue" : "Save")}</Button>
      </div>
    </main>
  );
}

export const panel = "flex flex-col gap-6 md:rounded-ds-lg md:border md:border-border-default md:bg-bg-surface md:p-8"; // card on desktop, flat on mobile (G1 mobile)
