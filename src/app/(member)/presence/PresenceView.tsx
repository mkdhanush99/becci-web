"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon, SelectField, TextField, btnClass, cx, type Vis } from "@/design/ui";
import { FlowActions } from "@/design/flow";
import { Dialog, VisibilityMenu } from "@/design/interactive";
import { PLATFORMS, SUGGESTED, platform, type PlatformKey } from "@/lib/presence";
import { removeLink, saveLink, setBusinessWebsiteVisibility, setLinkVisibility } from "./actions";

export type Row = { id: string; platform: PlatformKey; display: string; label: string; belongsTo: string; owner: string; vis: Vis; fromBusiness: boolean; value: string };
type Draft = { id: string | null; platform: string; value: string; belongsTo: string; label: string; vis: Vis };

export function PresenceView({ rows, owners, onboarding = false, backHref, nextHref = "/onboarding/verify" }: { rows: Row[]; owners: { value: string; label: string }[]; onboarding?: boolean; backHref?: string; nextHref?: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [menu, setMenu] = useState<Row | null>(null);
  const [pending, start] = useTransition();
  const missing = SUGGESTED.filter((k) => !rows.some((r) => r.platform === k));
  const open = (platformKey = "", r?: Row) => { setErrors({}); setDraft(r ? { id: r.id, platform: r.platform, value: r.value, belongsTo: r.belongsTo, label: r.label, vis: r.vis } : { id: null, platform: platformKey || "website", value: "", belongsTo: owners[1]?.value ?? "me", label: "", vis: platformKey === "whatsapp" ? "request" : "public" }); };
  const save = () => draft && start(async () => {
    const r = await saveLink(draft.id, draft);
    if (r.errors) { setErrors(r.errors); return; }
    setDraft(null); router.refresh();
  });
  const changeVis = (r: Row, v: Vis) => start(async () => { await (r.fromBusiness ? setBusinessWebsiteVisibility(r.belongsTo, v) : setLinkVisibility(r.id, v)); router.refresh(); });
  const icon = (k: PlatformKey) => <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-muted text-text-secondary"><Icon name={platform(k)?.icon ?? "link"} size={20} /></span>;

  const Wrap = onboarding ? "div" : "main";
  return (
    <Wrap className={onboarding ? "flex flex-col gap-6" : "flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8"}>
      {onboarding ? (
        <Button type="button" variant="secondary" onClick={() => open()} iconLeft="plus" className="self-start">Add link</Button>
      ) : (
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex max-w-[680px] flex-col gap-1.5">
          <h1 className="page-title">Digital presence</h1>
          <p className="t-body-m text-text-secondary">Links appear on your Passport only when you choose. We check the link format; we do not connect to your accounts.</p>
        </div>
        <span className="hidden flex-1 lg:block" />
        <Button type="button" onClick={() => open()} iconLeft="plus" className="self-start lg:self-auto">Add link</Button>
      </header>
      )}

      <ul className="flex max-w-[980px] flex-col overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-4 border-b border-border-subtle px-4 py-4 last:border-0 md:flex-nowrap md:px-6">
            {icon(r.platform)}
            <div className="flex min-w-0 flex-1 flex-col md:w-[360px] md:flex-none">
              <span className="t-body-m-strong text-text-primary">{r.label || platform(r.platform)?.label}</span>
              <span className="t-body-s truncate text-text-secondary">{r.display}</span>
            </div>
            <span className="t-caption hidden flex-1 text-text-secondary md:block">Belongs to: {r.owner}</span>
            <div className="flex w-full items-center gap-2 pl-14 md:w-auto md:pl-0">
              <VisibilityMenu key={`${r.id}-${r.vis}`} value={r.vis} onChange={(v) => changeVis(r, v)} />
              <span className="flex-1 md:hidden" />
              <button type="button" onClick={() => setMenu(r)} aria-label={`More actions for ${r.label || platform(r.platform)?.label}`} aria-haspopup="dialog" className="flex size-11 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="more" size={20} /></button>
            </div>
          </li>
        ))}
        {missing.map((k) => (
          <li key={k} className="flex items-center gap-4 border-b border-border-subtle px-4 py-4 last:border-0 md:px-6">
            {icon(k)}
            <div className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{platform(k)?.label}</span><span className="t-body-s text-text-tertiary">Not added</span></div>
            <button type="button" onClick={() => open(k)} className="t-label-m inline-flex min-h-11 items-center px-2 text-text-accent hover:underline">Add<span className="sr-only"> {platform(k)?.label}</span></button>
          </li>
        ))}
      </ul>

      <Dialog open={!!menu} onClose={() => setMenu(null)} title={menu ? menu.label || platform(menu.platform)?.label || "" : ""}>
        {menu && (
          <div className="-mx-3 flex flex-col">
            {menu.fromBusiness ? (
              <Link href={`/businesses/${menu.belongsTo}/identity`} className="t-body-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 hover:bg-bg-subtle"><Icon name="pencil" size={20} />Edit in business identity</Link>
            ) : (<>
              <button type="button" onClick={() => { setMenu(null); open("", menu); }} className="t-body-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-left hover:bg-bg-subtle"><Icon name="pencil" size={20} />Edit</button>
              <button type="button" disabled={pending} onClick={() => start(async () => { await removeLink(menu.id); setMenu(null); router.refresh(); })} className="t-body-m flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-left text-status-error hover:bg-bg-subtle"><Icon name="trash" size={20} />Remove</button>
            </>)}
          </div>
        )}
      </Dialog>

      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Edit link" : "Add a link"}
        actions={<><Button type="button" variant="secondary" onClick={() => setDraft(null)}>Cancel</Button><Button type="button" onClick={save} disabled={pending} icon={pending ? undefined : "arrow-right"}>{pending ? "Saving…" : draft?.id ? "Save" : "Add link"}</Button></>}>
        {draft && (
          <div className="flex flex-col gap-5">
            <SelectField id="platform" label="Platform" options={PLATFORMS.map((p) => ({ value: p.key, label: p.label }))} value={draft.platform} error={errors.platform}
              onChange={(e) => setDraft({ ...draft, platform: e.target.value, vis: e.target.value === "whatsapp" ? "request" : draft.vis })} />
            <TextField id="value" label={draft.platform === "whatsapp" ? "WhatsApp number" : "Handle or URL"} hint={draft.id && draft.platform === "whatsapp" ? "Enter the number again to change it." : "We check the format and link only to the platform’s own site."}
              placeholder={platform(draft.platform)?.placeholder} value={draft.value} error={errors.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} autoComplete="off" spellCheck={false} inputMode={draft.platform === "whatsapp" ? "tel" : "url"} />
            <SelectField id="belongsTo" label="Belongs to" options={owners} value={draft.belongsTo} error={errors.belongsTo} onChange={(e) => setDraft({ ...draft, belongsTo: e.target.value })} />
            <TextField id="label" label="Custom label" required={false} placeholder={`e.g. Order on ${platform(draft.platform)?.label ?? "Instagram"}`} value={draft.label} maxLength={60} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            <div className={cx("flex items-center gap-3")}><span className="t-body-s text-text-secondary">Who can see it</span><VisibilityMenu key={draft.platform + draft.vis} value={draft.vis} onChange={(v) => setDraft({ ...draft, vis: v })} /></div>
          </div>
        )}
      </Dialog>
      {onboarding && (
        <FlowActions
          back={<Link href={backHref ?? "/onboarding/profession"} className={btnClass("secondary")}>Back</Link>}
          note={rows.length ? undefined : "You can add links later from your profile."}
          primary={<Link href={nextHref} className={btnClass("primary")} data-onboarding-next>Continue<Icon name="arrow-right" size={18} /></Link>} />
      )}
    </Wrap>
  );
}
