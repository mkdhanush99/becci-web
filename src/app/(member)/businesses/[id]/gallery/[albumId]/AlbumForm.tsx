"use client";
import { useState, useTransition } from "react";
import { Alert, Button, Icon, TextField, cx, type Vis } from "@/design/ui";
import { Dialog, VisibilityMenu } from "@/design/interactive";
import type { Album } from "@/lib/business";
import { BizFrame, panel } from "../../../BizFrame";
import { deleteAlbum, saveAlbum } from "../actions";

const ALLOWED: Vis[] = ["public", "members", "private"];

export function AlbumForm({ bizId, crumb, album }: { bizId: string; crumb: string; album: Album }) {
  const [name, setName] = useState(album.name);
  const [video, setVideo] = useState(album.video);
  const [vis, setVis] = useState<Vis>(album.vis);
  const [captions, setCaptions] = useState<Record<string, string>>(Object.fromEntries(album.photos.map((p) => [p.doc, p.caption])));
  const [remove, setRemove] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(album.photos[0]?.doc ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const photos = album.photos.filter((p) => !remove.includes(p.doc));
  const submit = (e: React.FormEvent) => { e.preventDefault(); start(async () => { const r = await saveAlbum(bizId, album.id, { name, video, vis, captions, remove }); if (r?.errors) setErrors(r.errors as Record<string, string>); }); };
  return (
    <BizFrame crumb={crumb} title={`Album: ${album.name}`} mobileTitle="Album" formId="album-form" pending={pending} cancelHref={`/businesses/${bizId}/gallery`}>
      <form id="album-form" onSubmit={submit} className={panel} noValidate>
        {Object.keys(errors).length > 0 && <Alert tone="error" title="Check the highlighted field">{Object.values(errors).join(" ")}</Alert>}
        {photos.length ? (
          <div className="flex flex-wrap gap-2" role="listbox" aria-label="Photos">
            {photos.map((p, i) => (
              <button key={p.doc} type="button" role="option" aria-selected={sel === p.doc} onClick={() => setSel(p.doc)}
                className={cx("relative size-20 overflow-hidden rounded-ds-md bg-bg-muted", sel === p.doc && "ring-2 ring-border-focus ring-offset-2")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- private member media (/api/media checks the session); the image optimiser fetches without the member's cookie */}
                <img src={`/api/media/${p.doc}`} alt={captions[p.doc] || `Photo ${i + 1}`} className="size-full object-cover" />
              </button>
            ))}
          </div>
        ) : <p className="t-body-s text-text-secondary">No photos in this album yet. Upload them from the gallery.</p>}
        <TextField id="name" label="Album name" value={name} maxLength={60} error={errors.name} onChange={(e) => setName(e.target.value)} />
        {sel && !remove.includes(sel) && (
          <div className="flex flex-col gap-2">
            <TextField id="caption" label="Caption for selected photo" required={false} value={captions[sel] ?? ""} maxLength={120} onChange={(e) => setCaptions({ ...captions, [sel]: e.target.value })} />
            <button type="button" onClick={() => { setRemove([...remove, sel]); setSel(photos.find((p) => p.doc !== sel)?.doc ?? null); }} className="t-label-s flex items-center gap-1 self-start text-status-error"><Icon name="trash" size={14} />Remove this photo</button>
          </div>
        )}
        <TextField id="video" label="Video link (YouTube)" required={false} placeholder="https://" value={video} error={errors.video} inputMode="url" onChange={(e) => setVideo(e.target.value)} />
        <div className="flex items-center gap-3"><span className="t-body-s text-text-secondary">Album visibility</span><VisibilityMenu value={vis} allowed={ALLOWED} onChange={setVis} /></div>
        <Button type="button" variant="danger" onClick={() => setConfirm(true)} className="self-start">Delete album</Button>
      </form>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Delete ${album.name}?`} tone="destructive"
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Keep</Button><Button type="button" variant="danger" disabled={pending} onClick={() => start(() => deleteAlbum(bizId, album.id))}>Delete album</Button></>}>
        The album and its {album.photos.length} photo{album.photos.length === 1 ? "" : "s"} are removed from your gallery.
      </Dialog>
    </BizFrame>
  );
}
