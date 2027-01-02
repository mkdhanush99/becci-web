"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink, EmptyState, Icon, StatusPill, cx, inputClass, type Tone, type Vis } from "@/design/ui";
import { Chip, Dialog, VisibilityMenu } from "@/design/interactive";
import type { ItemData, ItemKind, ItemVis } from "@/lib/catalogue";
import { deleteItem, moveItem, setItemVisibility, toggleFeatured } from "./actions";
import { ProductDrawer, type ProductForm } from "./ProductDrawer";

export type Row = {
  id: string; kind: ItemKind; name: string; group: string; sub: string; price: string; featured: boolean; visibility: ItemVis;
  status: { label: string; tone: Tone } | null; photo: string | null; form: ProductForm & ItemData;
};
const ALLOWED: Vis[] = ["public", "members", "private"];

export function CatalogueView({ bizId, bizName, tab, rows, groups }: { bizId: string; bizName: string; tab: ItemKind; rows: Row[]; groups: string[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<{ id: string | null; form: Row["form"] | null } | null>(null);
  const [menu, setMenu] = useState<Row | null>(null);
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [pending, start] = useTransition();
  const products = rows.filter((r) => r.kind === "product"), services = rows.filter((r) => r.kind === "service");
  const list = tab === "product" ? products : services;
  const shown = useMemo(() => list.filter((r) => (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())) && (!group || r.group === group)), [list, q, group]);
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); setMenu(null); setConfirm(null); router.refresh(); });
  const base = `/businesses/${bizId}/catalogue`;
  const edit = (r: Row) => r.kind === "product" ? setDrawer({ id: r.id, form: r.form }) : router.push(`${base}/service/${r.id}`);
  const idx = menu ? list.findIndex((r) => r.id === menu.id) : -1;
  const thumb = (r: Row) => (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-ds-md bg-bg-muted text-text-tertiary">
      {/* eslint-disable-next-line @next/next/no-img-element -- private member media (/api/media checks the session); the image optimiser fetches without the member's cookie */}
      {r.photo ? <img src={`/api/media/${r.photo}`} alt="" className="size-full object-cover" /> : <Icon name={r.kind === "product" ? "image" : "briefcase"} size={20} />}
    </span>
  );
  const star = (r: Row) => (
    <button type="button" aria-pressed={r.featured} aria-label={`${r.featured ? "Remove" : "Feature"} ${r.name} on Passport`} onClick={() => run(() => toggleFeatured(bizId, r.id))}
      className={cx("flex size-10 items-center justify-center rounded-ds-md hover:bg-bg-subtle", r.featured ? "text-status-warning" : "text-text-tertiary")}>
      <Icon name="star" size={18} className={r.featured ? "fill-current" : undefined} />
    </button>
  );
  const more = (r: Row) => <button type="button" onClick={() => setMenu(r)} aria-label={`More actions for ${r.name}`} aria-haspopup="dialog" className="flex size-10 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="more" size={20} /></button>;
  const visMenu = (r: Row) => <VisibilityMenu key={`${r.id}-${r.visibility}`} value={r.visibility} allowed={ALLOWED} onChange={(v) => run(() => setItemVisibility(bizId, r.id, v as ItemVis))} />;

  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <Link href={`/businesses/${bizId}/identity`} className="t-label-s flex items-center gap-1 text-text-tertiary hover:text-text-accent lg:hidden"><Icon name="chevron-left" size={16} />{bizName}</Link>
          <h1 className="page-title">Catalogue</h1>
          <p className="t-body-m max-w-[640px] text-text-secondary">Products and services shown on your Passport. Each item can carry an enquiry button.</p>
        </div>
        <span className="hidden flex-1 lg:block" />
        <div className="flex gap-3">
          {tab === "product" && <ButtonLink href={`${base}/manage`} variant="secondary">Manage groups</ButtonLink>}
          {tab === "product" ? <Button type="button" onClick={() => setDrawer({ id: null, form: null })} className="flex-1 lg:flex-none">Add product</Button>
            : <ButtonLink href={`${base}/service/new`} className="flex-1 lg:flex-none">Add service</ButtonLink>}
        </div>
      </header>

      <nav aria-label="Catalogue type" className="flex gap-6 border-b border-border-default">
        {([["product", `Products (${products.length})`, base], ["service", `Services (${services.length})`, `${base}?tab=services`]] as const).map(([k, label, href]) => (
          <Link key={k} href={href} aria-current={tab === k ? "page" : undefined} className={cx("t-label-m -mb-px border-b-2 pb-2", tab === k ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary")}>{label}</Link>
        ))}
      </nav>

      {list.length > 0 && (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative md:w-[320px]"><span className="sr-only">Search {tab === "product" ? "products" : "services"}</span>
            <Icon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tab === "product" ? "products" : "services"}`} className={cx(inputClass(false), "pl-11")} />
          </label>
          {tab === "product" && groups.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Chip label="All groups" selected={!group} onToggle={() => setGroup(null)} />
              {groups.map((g) => <Chip key={g} label={g} selected={group === g} onToggle={() => setGroup(group === g ? null : g)} />)}
            </div>
          )}
        </div>
      )}

      {list.length === 0 ? (
        <div className="rounded-ds-lg border border-border-default bg-bg-surface">
          <EmptyState icon={tab === "product" ? "package" : "briefcase"} title={tab === "product" ? "No products yet" : "No services yet"}
            action={tab === "product" ? <Button type="button" iconLeft="plus" onClick={() => setDrawer({ id: null, form: null })}>Add product</Button> : <ButtonLink href={`${base}/service/new`} iconLeft="plus">Add service</ButtonLink>}>
            Add what you sell or offer. You choose what is public, for BECCI members, or private.
          </EmptyState>
        </div>
      ) : shown.length === 0 ? <p className="t-body-s text-text-secondary">Nothing matches your search.</p> : (
        <>
          <div className="hidden overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface lg:block">
            <table className="w-full text-left">
              <thead className="t-label-s bg-bg-subtle text-text-secondary">
                <tr><th className="w-12 py-3 pl-5"><span className="sr-only">Order</span></th><th className="px-2 py-3 font-medium">Item</th><th className="w-[160px] px-2 py-3 font-medium">Price</th>
                  {tab === "product" && <th className="w-[150px] px-2 py-3 font-medium">Availability</th>}<th className="w-[90px] px-2 py-3 font-medium">Featured</th><th className="w-[180px] px-2 py-3 font-medium">Visibility</th><th className="w-14 pr-4"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-border-subtle">
                    <td className="py-3 pl-5 text-text-tertiary"><Icon name="grip" size={20} /></td>
                    <td className="px-2 py-3"><button type="button" onClick={() => edit(r)} className="flex items-center gap-3 text-left">{thumb(r)}<span className="flex flex-col gap-0.5"><span className="t-body-m-strong text-text-primary hover:text-text-accent">{r.name}</span>{r.sub && <span className="t-caption text-text-secondary">{r.sub}</span>}</span></button></td>
                    <td className={cx("t-body-m px-2 py-3", /request|hidden/.test(r.price) ? "text-text-secondary" : "text-text-primary")}>{r.price}</td>
                    {tab === "product" && <td className="px-2 py-3">{r.status && <StatusPill tone={r.status.tone}>{r.status.label}</StatusPill>}</td>}
                    <td className="px-2 py-3">{star(r)}</td>
                    <td className="px-2 py-3">{visMenu(r)}</td>
                    <td className="pr-4 text-right">{more(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 lg:hidden">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => edit(r)} className="flex min-w-0 flex-1 items-center gap-3 text-left">{thumb(r)}<span className="flex min-w-0 flex-col gap-0.5"><span className="t-body-m-strong truncate text-text-primary">{r.name}</span><span className="t-body-s text-text-secondary">{r.price}</span></span></button>
                  {star(r)}{more(r)}
                </div>
                <div className="flex flex-wrap items-center gap-2">{r.status && <StatusPill tone={r.status.tone}>{r.status.label}</StatusPill>}{visMenu(r)}</div>
              </li>
            ))}
          </ul>
          <p className="t-caption text-text-secondary">Use the ⋯ menu → Move up / Move down to reorder{tab === "product" ? ", or Manage groups" : ""}.</p>
        </>
      )}

      <Dialog open={!!menu && !confirm} onClose={() => setMenu(null)} title={menu?.name ?? ""}>
        {menu && (
          <div className="-mx-3 flex flex-col">
            {[
              { icon: "pencil" as const, label: "Edit", fn: () => { setMenu(null); edit(menu); }, show: true },
              { icon: "arrow-left" as const, label: "Move up", fn: () => run(() => moveItem(bizId, menu.id, -1)), show: idx > 0, rotate: true },
              { icon: "arrow-right" as const, label: "Move down", fn: () => run(() => moveItem(bizId, menu.id, 1)), show: idx < list.length - 1, rotate: true },
              { icon: "trash" as const, label: "Delete", fn: () => setConfirm(menu), show: true },
            ].filter((x) => x.show).map((x) => (
              <button key={x.label} type="button" disabled={pending} onClick={x.fn} className="t-body-m ds-motion flex min-h-12 w-full items-center gap-3 rounded-ds-md px-3 text-left text-text-primary hover:bg-bg-subtle disabled:opacity-60">
                <Icon name={x.icon} size={20} className={x.rotate ? "rotate-90" : undefined} />{x.label}
              </button>
            ))}
          </div>
        )}
      </Dialog>
      <Dialog open={!!confirm} onClose={() => { setConfirm(null); setMenu(null); }} title={`Delete ${confirm?.name ?? ""}?`} tone="destructive"
        actions={<><Button type="button" variant="secondary" onClick={() => { setConfirm(null); setMenu(null); }}>Keep</Button><Button type="button" variant="danger" disabled={pending} onClick={() => confirm && run(() => deleteItem(bizId, confirm.id))}>{pending ? "Deleting…" : "Delete"}</Button></>}>
        It is removed from your catalogue and Passport. This cannot be undone.
      </Dialog>
      {drawer && <ProductDrawer bizId={bizId} itemId={drawer.id} initial={drawer.form} groups={groups} onClose={() => setDrawer(null)} onSaved={() => { setDrawer(null); router.refresh(); }}
        onDelete={drawer.id ? () => { const r = rows.find((x) => x.id === drawer.id); setDrawer(null); if (r) setConfirm(r); } : undefined} />}
    </main>
  );
}
