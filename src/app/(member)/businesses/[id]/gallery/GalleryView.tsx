"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon, cx, type Vis } from "@/design/ui";
import { Chip, VisibilityMenu } from "@/design/interactive";
import type { Photo } from "@/lib/business";
import { addPhotos, createAlbum, setPhotoVisibility } from "./actions";

type A = { id: string; name: string; photos: Photo[] };
type Up = { key: string; name: string; state: "uploading" | "failed"; error?: string };
const ALLOWED: Vis[] = ["public", "members", "private"];

export function GalleryView({ bizId, albums }: { bizId: string; crumb: string; albums: A[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [ups, setUps] = useState<Up[]>([]);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const all = albums.flatMap((a) => a.photos.map((p) => ({ ...p, album: a })));
  const shown = filter === "all" ? all : all.filter((p) => p.album.id === filter);
  const target = filter === "all" ? albums[0]?.id : filter;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, 12);
    const done: string[] = [];
    await Promise.all(list.map(async (f, i) => {
      const key = `${Date.now()}-${i}`;
      if (!["image/jpeg", "image/png"].includes(f.type) || f.size > 5 * 1024 * 1024) {
        setUps((u) => [...u, { key, name: f.name, state: "failed", error: f.size > 5 * 1024 * 1024 ? "File is over 5 MB." : "Photos must be JPG or PNG." }]); return;
      }
      setUps((u) => [...u, { key, name: f.name, state: "uploading" }]);
      const fd = new FormData(); fd.append("file", f); fd.append("kind", "gallery_photo");
      const r = await fetch("/api/upload", { method: "POST", body: fd }).then((x) => x.json()).catch(() => ({}));
      if (r.id) { done.push(r.id); setUps((u) => u.filter((x) => x.key !== key)); }
      else setUps((u) => u.map((x) => (x.key === key ? { ...x, state: "failed", error: r.error || "Upload failed." } : x)));
    }));
    if (input.current) input.current.value = "";
    if (done.length && target) start(async () => { await addPhotos(bizId, target, done); router.refresh(); });
  }

  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <Link href={`/businesses/${bizId}/identity`} className="t-label-s flex items-center gap-1 text-text-tertiary hover:text-text-accent lg:hidden"><Icon name="chevron-left" size={16} />Business</Link>
          <h1 className="page-title">Gallery and portfolio</h1>
          <p className="t-body-m text-text-secondary">Photos of products, facilities, events and awards. Videos are added as links.</p>
        </div>
        <span className="hidden flex-1 lg:block" />
        <div className="flex gap-3">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => start(() => createAlbum(bizId))}>New album</Button>
          <label className="inline-flex"><input ref={input} type="file" accept="image/jpeg,image/png" multiple className="sr-only" aria-label="Upload photos" onChange={(e) => upload(e.target.files)} />
            <span className="t-label-m ds-motion inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-ds-md bg-action-primary px-6 text-text-on-inverse hover:bg-action-primary-hover">Upload photos</span></label>
        </div>
      </header>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Albums">
        <Chip label={`All (${all.length})`} selected={filter === "all"} onToggle={() => setFilter("all")} />
        {albums.map((a) => <Chip key={a.id} label={`${a.name} (${a.photos.length})`} selected={filter === a.id} onToggle={() => setFilter(a.id)} />)}
      </div>
      {filter !== "all" && <Link href={`/businesses/${bizId}/gallery/${filter}`} className="t-label-m -mt-2 self-start text-text-accent hover:underline">Edit album, captions and video</Link>}
      {shown.length === 0 && ups.length === 0 ? (
        <p className="t-body-s text-text-secondary">No photos yet. Upload JPG or PNG photos up to 5 MB each{filter === "all" ? "" : " into this album"}.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {shown.map((p) => (
            <li key={p.doc} className="flex flex-col gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- private member media (/api/media checks the session); the image optimiser fetches without the member's cookie */}
              <Link href={`/businesses/${bizId}/gallery/${p.album.id}`} className="block aspect-[4/3] overflow-hidden rounded-ds-md bg-bg-muted"><img src={`/api/media/${p.doc}`} alt={p.caption || `Photo in ${p.album.name}`} className="size-full object-cover" /></Link>
              <div className="flex flex-wrap items-center gap-2"><span className="t-body-s min-w-0 flex-1 truncate text-text-primary">{p.caption || p.album.name}</span>
                <VisibilityMenu key={`${p.doc}-${p.vis}`} value={p.vis} allowed={ALLOWED} onChange={(v) => start(async () => { await setPhotoVisibility(bizId, p.doc, v as Photo["vis"]); router.refresh(); })} /></div>
            </li>
          ))}
          {ups.map((u) => (
            <li key={u.key} className={cx("flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-ds-md border p-4 text-center", u.state === "failed" ? "border-status-error bg-status-error-bg" : "border-border-strong bg-bg-subtle")}>
              <Icon name={u.state === "failed" ? "alert-circle" : "refresh"} size={24} className={u.state === "failed" ? "text-status-error" : "animate-spin text-text-accent"} />
              <span className={cx("t-label-s", u.state === "failed" ? "text-status-error" : "text-text-primary")}>{u.state === "failed" ? "Upload failed" : "Uploading…"}</span>
              <span className="t-caption truncate text-text-secondary">{u.error ?? u.name}</span>
              {u.state === "failed" && <button type="button" onClick={() => setUps(ups.filter((x) => x.key !== u.key))} className="t-caption text-text-accent">Dismiss</button>}
            </li>
          ))}
        </ul>
      )}
      <p className="t-caption text-text-secondary">Photos are checked before they appear publicly. Until then they are visible only to you.</p>
    </main>
  );
}
