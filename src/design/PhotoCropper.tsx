"use client";
// Profile photo: choose a picture, frame it in a circle (drag, pinch, scroll or slider to zoom, rotate), save.
// The crop is done in the browser and only a 512 × 512 JPEG is uploaded; the original never leaves the device.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar, Button, Icon, cx } from "./ui";

const V = 288; // crop viewport (CSS px)
const OUT = 512; // saved image size
const MAX_IN = 15 * 1024 * 1024;
const MIN_ZOOM = 1, MAX_ZOOM = 4;
type St = { x: number; y: number; z: number; r: number };

export function ProfilePhoto({ name, initialUrl }: { name: string; initialUrl: string | null }) {
  const [url, setUrl] = useState(initialUrl);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const choose = (f: File | undefined | null) => {
    setErr(null);
    if (!f) return;
    if (!/^image\//.test(f.type)) return setErr("Choose a photo (JPG, PNG, WebP or HEIC your browser can open).");
    if (f.size > MAX_IN) return setErr("That photo is over 15 MB. Choose a smaller one.");
    const u = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      if (im.naturalWidth < 128 || im.naturalHeight < 128) { URL.revokeObjectURL(u); return setErr("That photo is too small. Use one at least 128 × 128 pixels."); }
      setImg(im);
    };
    im.onerror = () => { URL.revokeObjectURL(u); setErr("This browser cannot open that file. Try a JPG or PNG."); };
    im.src = u;
  };
  const close = () => { if (img) URL.revokeObjectURL(img.src); setImg(null); if (file.current) file.current.value = ""; };

  const remove = async () => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/profile-photo", { method: "DELETE" });
    setBusy(false);
    if (r.ok) { setUrl(null); window.dispatchEvent(new CustomEvent("bdp:avatar", { detail: null })); } else setErr("Could not remove the photo. Try again.");
  };

  return (
    <div className="flex items-center gap-4" data-profile-photo>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`${name}'s profile photo`} className="size-20 shrink-0 rounded-full object-cover ring-2 ring-signature-gold/60 ring-offset-2 ring-offset-bg-surface" data-avatar-img />
      ) : <Avatar name={name} size="m" className="!size-20" />}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" iconLeft="upload" onClick={() => file.current?.click()} disabled={busy} className="!min-h-10">{url ? "Change photo" : "Add photo"}</Button>
          {url && <Button type="button" variant="ghost" onClick={remove} disabled={busy} className="!min-h-10">Remove</Button>}
        </div>
        <p className="t-caption text-text-tertiary">Visible to signed-in BECCI members. You frame it before it is saved.</p>
        {err && <p className="t-caption text-status-error" role="alert">{err}</p>}
        <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a profile photo" data-photo-input onChange={(e) => choose(e.target.files?.[0])} />
      </div>
      {img && <Cropper img={img} onCancel={close} onSaved={(u) => { setUrl(u); close(); window.dispatchEvent(new CustomEvent("bdp:avatar", { detail: u })); }} />}
    </div>
  );
}

function Cropper({ img, onCancel, onSaved }: { img: HTMLImageElement; onCancel: () => void; onSaved: (url: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [s, setS] = useState<St>({ x: 0, y: 0, z: 1, r: 0 });
  const [drag, setDrag] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const rotated = s.r % 180 !== 0;
  const w = rotated ? img.naturalHeight : img.naturalWidth, h = rotated ? img.naturalWidth : img.naturalHeight;
  const base = Math.max(V / w, V / h); // the photo always covers the circle at zoom 1

  const clamp = useCallback((n: St): St => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, n.z));
    const rw = n.r % 180 !== 0, ww = rw ? img.naturalHeight : img.naturalWidth, hh = rw ? img.naturalWidth : img.naturalHeight;
    const b = Math.max(V / ww, V / hh);
    const mx = Math.max(0, (ww * b * z - V) / 2), my = Math.max(0, (hh * b * z - V) / 2);
    return { r: n.r, z, x: Math.min(mx, Math.max(-mx, n.x)), y: Math.min(my, Math.max(-my, n.y)) };
  }, [img]);

  const draw = useCallback((ctx: CanvasRenderingContext2D, size: number) => {
    const k = size / V;
    ctx.save();
    ctx.fillStyle = "#F7F5EF";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.translate(size / 2 + s.x * k, size / 2 + s.y * k);
    ctx.rotate((s.r * Math.PI) / 180);
    const sc = base * s.z * k;
    ctx.scale(sc, sc);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();
  }, [img, s, base]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = V * dpr; c.height = V * dpr;
    draw(c.getContext("2d")!, V * dpr);
  }, [draw]);

  // Focus the dialog, close on Escape, stop page scroll behind it.
  useEffect(() => {
    dialog.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const zoomTo = (z: number) => setS((o) => clamp({ ...o, x: (o.x * z) / o.z, y: (o.y * z) / o.z, z }));

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: s.z };
    }
    setDrag(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      zoomTo(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
    } else if (pointers.current.size === 1) {
      setS((o) => clamp({ ...o, x: o.x + (e.clientX - prev.x), y: o.y + (e.clientY - prev.y) }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) setDrag(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 20 : 6;
    const map: Record<string, () => void> = {
      ArrowLeft: () => setS((o) => clamp({ ...o, x: o.x - step })), ArrowRight: () => setS((o) => clamp({ ...o, x: o.x + step })),
      ArrowUp: () => setS((o) => clamp({ ...o, y: o.y - step })), ArrowDown: () => setS((o) => clamp({ ...o, y: o.y + step })),
      "+": () => zoomTo(s.z + 0.1), "=": () => zoomTo(s.z + 0.1), "-": () => zoomTo(s.z - 0.1),
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  // Wheel zoom (non-passive so the page does not scroll)
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fn = (e: WheelEvent) => { e.preventDefault(); setS((o) => { const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, o.z * Math.exp(-e.deltaY * 0.0015))); return clamp({ ...o, x: (o.x * z) / o.z, y: (o.y * z) / o.z, z }); }); };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [clamp]);

  // Source pixels inside the crop: warn when the saved photo would be blurry.
  const srcPx = Math.round(V / (base * s.z));
  const lowRes = srcPx < 240;

  const save = async () => {
    setSaving(true); setErr(null);
    const c = document.createElement("canvas");
    c.width = OUT; c.height = OUT;
    draw(c.getContext("2d")!, OUT);
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
    if (!blob) { setSaving(false); return setErr("Could not prepare the photo. Try another one."); }
    const fd = new FormData();
    fd.append("file", new File([blob], "profile.jpg", { type: "image/jpeg" }));
    const r = await fetch("/api/profile-photo", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) return setErr(j.error || "Could not save the photo. Try again.");
    onSaved(j.url);
  };

  // Portal to <body> so no transformed ancestor clips the overlay.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[rgba(8,26,48,0.55)] p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onCancel(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="crop-title" tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape" && !saving) onCancel(); }}
        className="flex max-h-[100dvh] w-full max-w-[440px] flex-col gap-5 overflow-y-auto rounded-t-[20px] bg-bg-surface p-5 shadow-xl outline-none sm:rounded-[20px] sm:p-6" data-cropper>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="crop-title" className="t-h3 text-text-primary">Frame your photo</h2>
            <p className="t-body-s text-text-secondary">Drag to move. Pinch, scroll or use the slider to zoom.</p>
          </div>
          <button type="button" onClick={onCancel} disabled={saving} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-text-secondary hover:bg-bg-subtle"><Icon name="x" size={20} /></button>
        </div>

        <div ref={stage} className="relative mx-auto select-none touch-none" style={{ width: V, height: V }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}
          tabIndex={0} onKeyDown={onKey} role="application" aria-label="Photo framing area. Arrow keys move the photo, plus and minus zoom." data-crop-stage>
          <canvas ref={canvas} className={cx("block rounded-[14px]", drag ? "cursor-grabbing" : "cursor-grab")} style={{ width: V, height: V }} />
          {/* Dim everything outside the circle; thirds grid while moving */}
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[14px]" style={{ background: "radial-gradient(circle at center, transparent 0, transparent calc(50% - 1px), rgba(8,26,48,0.55) 50%)" }} />
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90" />
          <div aria-hidden className={cx("pointer-events-none absolute inset-0 overflow-hidden rounded-full transition-opacity duration-150", drag ? "opacity-100" : "opacity-0")}>
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/50" /><div className="absolute inset-y-0 left-2/3 w-px bg-white/50" />
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/50" /><div className="absolute inset-x-0 top-2/3 h-px bg-white/50" />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" aria-label="Zoom out" onClick={() => zoomTo(s.z - 0.2)} className="grid size-10 shrink-0 place-items-center rounded-full border border-border-default text-text-primary hover:bg-bg-subtle"><span aria-hidden className="t-h4 leading-none">−</span></button>
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={s.z} onChange={(e) => zoomTo(Number(e.target.value))} aria-label="Zoom" className="h-2 flex-1 accent-[#10365C]" data-zoom />
          <button type="button" aria-label="Zoom in" onClick={() => zoomTo(s.z + 0.2)} className="grid size-10 shrink-0 place-items-center rounded-full border border-border-default text-text-primary hover:bg-bg-subtle"><Icon name="plus" size={18} /></button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button type="button" variant="ghost" iconLeft="refresh" onClick={() => setS((o) => clamp({ ...o, r: (o.r + 90) % 360 }))} className="!min-h-10">Rotate</Button>
            <Button type="button" variant="ghost" onClick={() => setS({ x: 0, y: 0, z: 1, r: 0 })} className="!min-h-10">Reset</Button>
          </div>
          {lowRes && <p className="t-caption text-status-warning" data-lowres>Zoomed in a lot: the photo may look soft.</p>}
        </div>
        {err && <p className="t-caption text-status-error" role="alert">{err}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving} data-save-photo>{saving ? "Saving…" : "Save photo"}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
