"use client";
// Client side of scheme tracking: sends events to /api/scheme-events (the server validates and de-duplicates).
// Nothing is stored in the browser. Each action gets one event id, so a double render or double click is one event.
import { useEffect, useRef } from "react";

type Ev = { schemeId: string; type: "view" | "detail" | "eligibility" | "share" | "apply_click"; source: string; eventId?: string };

export const newEventId = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).replace(/[^A-Za-z0-9_-]/g, "");

export const isSchemeOpp = (id: string) => /^scheme:\d+$/.test(id);

const queue: Required<Ev>[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
function flush() {
  timer = null;
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, 50) });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/scheme-events", new Blob([body], { type: "application/json" }))))
      void fetch("/api/scheme-events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } });
  } catch { /* tracking never breaks the page */ }
  if (queue.length) timer = setTimeout(flush, 400);
}
if (typeof window !== "undefined") window.addEventListener("pagehide", flush);

export function trackScheme(e: Ev) {
  if (!isSchemeOpp(e.schemeId)) return;
  queue.push({ ...e, eventId: e.eventId ?? newEventId() });
  if (e.type === "apply_click") return flush(); // the page may be about to change
  if (!timer) timer = setTimeout(flush, 800);
}

/** One "detail" event per mount (StrictMode double effects share the same id). */
export function useDetailEvent(schemeId: string, source: string) {
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (id.current) return;
    id.current = newEventId();
    trackScheme({ schemeId, type: "detail", source, eventId: id.current });
  }, [schemeId, source]);
}

/** An impression when at least half the card has been on screen for one second; once per mount. */
export function useImpression<T extends Element>(schemeId: string, source: string) {
  const ref = useRef<T>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || done.current || !isSchemeOpp(schemeId) || typeof IntersectionObserver === "undefined") return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !done.current) t = setTimeout(() => { done.current = true; trackScheme({ schemeId, type: "view", source }); io.disconnect(); }, 1000);
      else if (t) { clearTimeout(t); t = null; }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => { io.disconnect(); if (t) clearTimeout(t); };
  }, [schemeId, source]);
  return ref;
}

/** The tracked Apply link: the server records the redirect, then sends the member to the official site. */
export const applyHref = (oppId: string, link: string, source: string, eventId: string) =>
  isSchemeOpp(oppId) ? `/opportunities/go/${encodeURIComponent(oppId)}?src=${source}&e=${eventId}` : link;
