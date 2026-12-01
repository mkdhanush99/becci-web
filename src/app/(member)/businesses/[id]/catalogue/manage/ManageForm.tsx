"use client";
import { useState, useTransition } from "react";
import { Button, FieldShell, Icon, inputClass } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { MAX_GROUPS } from "@/lib/catalogue";
import { BizFrame, panel } from "../../../BizFrame";
import { saveCatalogueOrder } from "../actions";

type It = { id: string; name: string; group: string };

export function ManageForm({ bizId, crumb, groups: g0, items: i0 }: { bizId: string; crumb: string; groups: string[]; items: It[] }) {
  const [groups, setGroups] = useState(g0);
  const [items, setItems] = useState(i0);
  const [menu, setMenu] = useState<It | null>(null);
  const [gMenu, setGMenu] = useState<{ name: string; draft: string } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sections = [...groups.map((g) => ({ key: g, title: g })), { key: "", title: groups.length ? "No group" : "Products" }];
  // Flat order follows the visual order: grouped sections first, then ungrouped.
  const ordered = sections.flatMap((s) => items.filter((x) => x.group === s.key || (s.key === "" && !groups.includes(x.group))));
  const commit = (next: It[]) => setItems(next);
  const move = (it: It, dir: -1 | 1) => {
    const sec = ordered.filter((x) => (groups.includes(it.group) ? x.group === it.group : !groups.includes(x.group)));
    const i = sec.findIndex((x) => x.id === it.id), j = i + dir;
    if (j < 0 || j >= sec.length) return;
    const a = ordered.indexOf(sec[i]), b = ordered.indexOf(sec[j]);
    const next = [...ordered]; [next[a], next[b]] = [next[b], next[a]];
    commit(next); setMenu(null);
  };
  const toGroup = (it: It, group: string) => { commit(ordered.map((x) => (x.id === it.id ? { ...x, group } : x))); setMenu(null); };
  const save = (ev: React.FormEvent) => { ev.preventDefault(); start(() => saveCatalogueOrder(bizId, groups, ordered.map((x) => ({ id: x.id, group: groups.includes(x.group) ? x.group : "" })))); };
  const item = "t-body-m ds-motion flex min-h-12 w-full items-center gap-3 rounded-ds-md px-3 text-left text-text-primary hover:bg-bg-subtle disabled:opacity-50";
  const sec = (it: It) => ordered.filter((x) => (groups.includes(it.group) ? x.group === it.group : !groups.includes(x.group)));

  return (
    <BizFrame crumb={crumb} title="Manage catalogue" lead="Use the ⋯ menu → Move up / Move down, or move items between groups." mobileTitle="Manage catalogue" formId="manage-form" pending={pending}
      cancelHref={`/businesses/${bizId}/catalogue`}>
      <form id="manage-form" onSubmit={save} className={panel}>
        {sections.map((s) => {
          const list = ordered.filter((x) => (s.key ? x.group === s.key : !groups.includes(x.group)));
          if (!s.key && !list.length && groups.length) return null;
          return (
            <section key={s.key || "_none"} className="flex flex-col gap-3" aria-label={s.title}>
              <div className="flex items-center gap-2">
                <h2 className="t-overline flex-1 text-text-tertiary">{s.title}</h2>
                {s.key && <button type="button" onClick={() => setGMenu({ name: s.key, draft: s.key })} className="t-label-s text-text-accent hover:underline">Edit group<span className="sr-only"> {s.title}</span></button>}
              </div>
              {list.length === 0 && <p className="t-body-s text-text-secondary">No items in this group yet.</p>}
              {list.map((it) => (
                <div key={it.id} className="flex min-h-12 items-center gap-3 rounded-ds-md border border-border-default bg-bg-surface px-4 py-2">
                  <Icon name="grip" size={18} className="text-text-tertiary" />
                  <span className="t-body-m flex-1 text-text-primary">{it.name}</span>
                  <button type="button" onClick={() => setMenu(it)} aria-label={`More actions for ${it.name}`} aria-haspopup="dialog" className="flex size-10 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="more" size={20} /></button>
                </div>
              ))}
            </section>
          );
        })}
        {items.length === 0 && <p className="t-body-s text-text-secondary">Add products first; then group and order them here.</p>}
        {adding === null ? (
          groups.length < MAX_GROUPS && <Button type="button" variant="secondary" onClick={() => setAdding("")} className="self-start">Add group</Button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <FieldShell id="new-group" label="Group name" className="flex-1"><input id="new-group" autoFocus value={adding} maxLength={60} onChange={(e) => setAdding(e.target.value)} className={inputClass(false)} /></FieldShell>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setAdding(null)}>Cancel</Button>
              <Button type="button" disabled={!adding.trim() || groups.includes(adding.trim())} onClick={() => { setGroups([...groups, adding.trim()]); setAdding(null); }}>Add</Button>
            </div>
          </div>
        )}
      </form>

      <Dialog open={!!menu} onClose={() => setMenu(null)} title={menu?.name ?? ""}>
        {menu && (
          <div className="-mx-3 flex flex-col">
            <button type="button" className={item} disabled={sec(menu)[0]?.id === menu.id} onClick={() => move(menu, -1)}><Icon name="arrow-left" size={20} className="rotate-90" />Move up</button>
            <button type="button" className={item} disabled={sec(menu).at(-1)?.id === menu.id} onClick={() => move(menu, 1)}><Icon name="arrow-right" size={20} className="rotate-90" />Move down</button>
            {groups.filter((g) => g !== menu.group).map((g) => <button key={g} type="button" className={item} onClick={() => toGroup(menu, g)}><Icon name="package" size={20} />Move to {g}</button>)}
            {groups.includes(menu.group) && <button type="button" className={item} onClick={() => toGroup(menu, "")}><Icon name="x" size={20} />Remove from group</button>}
          </div>
        )}
      </Dialog>
      <Dialog open={!!gMenu} onClose={() => setGMenu(null)} title="Edit group"
        actions={gMenu && <>
          <Button type="button" variant="ghost" className="text-status-error" onClick={() => { setGroups(groups.filter((g) => g !== gMenu.name)); commit(items.map((x) => (x.group === gMenu.name ? { ...x, group: "" } : x))); setGMenu(null); }}>Delete group</Button>
          <Button type="button" disabled={!gMenu.draft.trim() || (gMenu.draft.trim() !== gMenu.name && groups.includes(gMenu.draft.trim()))}
            onClick={() => { const nn = gMenu.draft.trim(); setGroups(groups.map((g) => (g === gMenu.name ? nn : g))); commit(items.map((x) => (x.group === gMenu.name ? { ...x, group: nn } : x))); setGMenu(null); }}>Rename</Button>
        </>}>
        {gMenu && <FieldShell id="group-name" label="Group name"><input id="group-name" value={gMenu.draft} maxLength={60} onChange={(e) => setGMenu({ ...gMenu, draft: e.target.value })} className={inputClass(false)} /></FieldShell>}
        <p className="t-caption mt-3 text-text-secondary">Deleting a group keeps its items; they move to “No group”. Changes apply when you press Save.</p>
      </Dialog>
    </BizFrame>
  );
}
