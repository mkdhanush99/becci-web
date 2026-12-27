"use client";
// Bottom sheet on a native <dialog>: focus is trapped and Escape closes it for free. MOBILE-DESIGN.md §7.
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Sheet({ open, onClose, title, children, label }: { open: boolean; onClose: () => void; title: string; children: ReactNode; label?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="mx-sheet" aria-label={label ?? title} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="grab" aria-hidden />
      <div className="flex items-center gap-2 px-5 pb-2 pt-3">
        <h2 className="min-w-0 flex-1 text-[20px] font-semibold leading-7">{title}</h2>
        <button type="button" onClick={onClose} className="iconbtn press -mr-3" aria-label="Close"><X size={22} strokeWidth={1.75} aria-hidden /></button>
      </div>
      <div className="max-h-[78dvh] overflow-y-auto overscroll-contain px-5 pb-[calc(24px+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
