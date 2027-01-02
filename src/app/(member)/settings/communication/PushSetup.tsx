"use client";
import { useState, useTransition } from "react";
import { usePush, type PushConfig } from "@/design/usePush";
import { Alert, Button, Card, StatusPill } from "@/design/ui";
import { Toast, Toggle } from "@/design/interactive";
import { savePushPrefs, type PushPrefs } from "../actions";

export function PushSetup({ initial, push }: { initial: PushPrefs; push: PushConfig }) {
  const [prefs, setPrefs] = useState<PushPrefs>(initial);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { state, enable, disable } = usePush(push);
  const perm = state === "unsupported" || state === "off-site" ? "unsupported" : state === "denied" ? "denied" : state === "on" ? "granted" : "default";

  const persist = (next: PushPrefs, msg: string) => start(async () => {
    setPrefs(next);
    await savePushPrefs(next);
    setToast(msg);
  });

  // Turning on subscribes this device with the browser's push service and saves it for your account; pausing removes it.
  const enablePush = async () => {
    const ok = await enable();
    persist({ ...prefs, enabled: ok }, ok ? "Push notifications are on for this device" : "Permission not granted");
  };
  const pausePush = async () => { await disable(); persist({ ...prefs, enabled: false }, "Push notifications paused on this device"); };

  return (
    <Card className="mt-6 flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="t-h3 text-text-primary">Device &amp; push alerts</h2>
          <p className="t-body-s text-text-secondary">Receive instant alerts on this device. We never send notifications without your permission.</p>
        </div>
        <StatusPill tone={perm === "granted" && prefs.enabled ? "success" : perm === "denied" ? "error" : "neutral"}>
          {state === "off-site" ? "Not available yet" : perm === "unsupported" ? "Not supported" : state === "busy" ? "Checking…" : perm === "granted" && prefs.enabled ? "On for this device" : perm === "denied" ? "Blocked in browser" : "Not enabled"}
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
            <Button type="button" disabled={pending || state === "busy"} onClick={enablePush} data-push-enable>Turn on push notifications</Button>
          ) : (
            <Button type="button" variant="secondary" disabled={pending || state === "busy"} onClick={pausePush}>
              Pause on this device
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
        {state === "off-site" ? "Push notifications are being switched on for BECCI. You can turn them on here once they are available." : "Alerts arrive even when BECCI is closed. Lock-screen alerts show only a short title — never message text, contact details or amounts. On iPhone, add BECCI to your Home Screen first (Share → Add to Home Screen)."}
      </p>
      <Toast message={toast} onDone={() => setToast(null)} />
    </Card>
  );
}
