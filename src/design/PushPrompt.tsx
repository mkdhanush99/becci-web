"use client";
// A quiet, dismissible offer to turn on push notifications on this device. Shown only when push is available, the
// browser supports it and the device is not subscribed. No repeated nagging: "Not now" hides it on this device.
import { useEffect, useState } from "react";
import { Icon } from "./ui";
import { usePush, type PushConfig } from "./usePush";

const KEY = "becci_push_prompt";
export function PushPrompt({ push }: { push: PushConfig }) {
  const { state, enable } = usePush(push);
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem(KEY) === "hidden"); } catch { setHidden(false); } }, []);
  if (hidden || state !== "off") return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(KEY, "hidden"); } catch { /* storage blocked */ } };
  return (
    <div className="flex items-start gap-3 rounded-ds-md border border-border-default bg-bg-surface px-4 py-3" data-push-prompt>
      <Icon name="bell" size={20} className="mt-0.5 text-text-accent" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="t-body-s text-text-primary"><span className="font-medium">Get alerts on this device</span><span className="block text-text-secondary">Meeting requests, enquiries, referrals and membership updates — even when BECCI is closed.</span></p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { if (await enable()) hide(); }} className="t-label-m inline-flex min-h-11 items-center rounded-ds-md bg-action-primary px-4 text-text-on-inverse">Turn on</button>
          <button type="button" onClick={hide} className="t-label-m inline-flex min-h-11 items-center rounded-ds-md px-3 text-text-secondary hover:bg-bg-subtle">Not now</button>
        </div>
      </div>
    </div>
  );
}
