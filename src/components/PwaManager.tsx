"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const PORTAL_PREFIXES = ["/dashboard", "/discover", "/messages", "/chapters", "/businesses", "/notifications", "/settings", "/verification", "/profile", "/networking", "/opportunities", "/marketplace", "/innovation-hub"];

export function PwaManager() {
  const path = usePathname() ?? "";
  const inPortal = PORTAL_PREFIXES.some((p) => path.startsWith(p));

  const [offline, setOffline] = useState(false);
  const [updateReady, setUpdateReady] = useState<ServiceWorker | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const onOff = () => setOffline(true);
    const onOn = () => setOffline(false);
    window.addEventListener("offline", onOff);
    window.addEventListener("online", onOn);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then((reg) => {
        if (reg.waiting) setUpdateReady(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              setUpdateReady(nw);
            }
          });
        });
      }).catch(() => {});

      const hadController = !!navigator.serviceWorker.controller;
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !refreshing) { refreshing = true; window.location.reload(); }
      });
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      try {
        if (sessionStorage.getItem("becci_install_dismissed") === "1") setDismissedInstall(true);
      } catch {}
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    return () => {
      window.removeEventListener("offline", onOff);
      window.removeEventListener("online", onOn);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  const applyUpdate = () => {
    updateReady?.postMessage({ type: "SKIP_WAITING" });
  };

  const installApp = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    if (res.outcome === "accepted") setInstallEvent(null);
  };

  const dismissInstall = () => {
    setDismissedInstall(true);
    try { sessionStorage.setItem("becci_install_dismissed", "1"); } catch {}
  };

  return (
    <>
      {offline && (
        <div role="status" className="sticky top-0 z-50 flex items-center justify-between gap-3 bg-[#081A30] px-4 py-2.5 text-sm text-white">
          <span>You are offline. Submissions require an active connection.</span>
          <button type="button" onClick={() => window.location.reload()} className="min-h-9 rounded px-3 py-1 text-xs font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {updateReady && (
        <div role="status" className="sticky top-0 z-50 flex items-center justify-between gap-3 bg-[#174A78] px-4 py-2.5 text-sm text-white">
          <span>A new version of BECCI is ready.</span>
          <button type="button" onClick={applyUpdate} className="min-h-9 rounded bg-white px-3 py-1 text-xs font-semibold text-[#081A30]">
            Update now
          </button>
        </div>
      )}

      {inPortal && installEvent && !dismissedInstall && (
        <div role="region" aria-label="Install BECCI app" className="fixed bottom-20 right-4 z-30 flex max-w-xs items-center gap-3 rounded-xl border border-[#C6A15B]/50 bg-[#081A30] p-3 text-white shadow-lg lg:bottom-6">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Install BECCI App</p>
            <p className="text-xs text-white/80">Quick access from your home screen.</p>
          </div>
          <button type="button" onClick={installApp} className="min-h-10 rounded-lg bg-[#C6A15B] px-3 py-1.5 text-xs font-semibold text-[#081A30]">
            Install
          </button>
          <button type="button" onClick={dismissInstall} aria-label="Dismiss install prompt" className="min-h-10 px-2 text-xs text-white/75 hover:text-white">
            ✕
          </button>
        </div>
      )}
    </>
  );
}
