"use client";
import { useEffect, useState, useTransition } from "react";
import { Alert, Button, Card, StatusPill } from "@/design/ui";
import { Toast, Toggle } from "@/design/interactive";
import { savePushPrefs, type PushPrefs } from "../actions";

export function PushSetup({ initial }: { initial: PushPrefs }) {
  const [prefs, setPrefs] = useState<PushPrefs>(initial);
  const [perm, setPerm] = useState<"default" | "granted" | "denied" | "unsupported">("default");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPerm("unsupported");
    } else {
      setPerm(Notification.permission);
    }
  }, []);

  const persist = (next: PushPrefs, msg: string) => start(async () => {
    setPrefs(next);
    await savePushPrefs(next);
    setToast(msg);
  });

  const enablePush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const result = await Notification.requestPermission();
    setPerm(result);
    if (result === "granted") {
      persist({ ...prefs, enabled: true }, "Browser notifications enabled");
      try {
        const reg = await navigator.serviceWorker?.ready;
        await reg?.showNotification("BECCI Digital Passport", {
          body: "Notifications are enabled for your account.",
          icon: "/apple-touch-icon.png",
        });
      } catch {}
    } else {
      persist({ ...prefs, enabled: false }, "Permission not granted");
    }
  };

  return (
    <Card className="mt-6 flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="t-h3 text-text-primary">Device &amp; push alerts</h2>
          <p className="t-body-s text-text-secondary">Receive instant alerts on this device. We never send notifications without your permission.</p>
        </div>
        <StatusPill tone={perm === "granted" && prefs.enabled ? "success" : perm === "denied" ? "error" : "neutral"}>
          {perm === "unsupported" ? "Not supported" : perm === "granted" && prefs.enabled ? "Subscribed" : perm === "denied" ? "Blocked in browser" : "Not enabled"}
        </StatusPill>
      </div>

      {perm === "denied" && (
        <Alert tone="warning" title="Browser permission blocked">
          Enable notifications for this site in your browser or phone settings to turn alerts back on.
        </Alert>
      )}

      {perm !== "unsupported" && perm !== "denied" && (
        <div className="flex flex-wrap items-center gap-3">
          {perm !== "granted" || !prefs.enabled ? (
            <Button type="button" disabled={pending} onClick={enablePush}>Enable device notifications</Button>
          ) : (
            <Button type="button" variant="secondary" disabled={pending} onClick={() => persist({ ...prefs, enabled: false }, "Device notifications paused")}>
              Pause device notifications
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col divide-y divide-border-subtle border-t border-border-subtle pt-2">
        <Toggle label="Enquiries & buyer responses" checked={prefs.categories.enquiries}
          onChange={(v) => persist({ ...prefs, categories: { ...prefs.categories, enquiries: v } }, "Preference saved")} />
        <Toggle label="Membership & verification updates" checked={prefs.categories.membership}
          onChange={(v) => persist({ ...prefs, categories: { ...prefs.categories, membership: v } }, "Preference saved")} />
        <Toggle label="Account security & sign-in alerts" checked={prefs.categories.security}
          onChange={(v) => persist({ ...prefs, categories: { ...prefs.categories, security: v } }, "Preference saved")} />
      </div>

      <p className="t-caption text-text-tertiary">
        Note: Background server push when the app is closed requires VAPID keys to be configured on the server.
      </p>
      <Toast message={toast} onDone={() => setToast(null)} />
    </Card>
  );
}
