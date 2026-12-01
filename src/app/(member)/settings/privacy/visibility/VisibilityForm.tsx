"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, cx } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { setProfileVisibility } from "../actions";
import { BizFrame } from "../../../businesses/BizFrame";

type Mode = "public" | "members" | "hidden";
const OPTIONS: { value: Mode; label: string; sub: string }[] = [
  { value: "public", label: "Public", sub: "Anyone with your link or QR" },
  { value: "members", label: "BECCI members only", sub: "Visitors are asked to sign in" },
  { value: "hidden", label: "Hidden", sub: "Link and QR show “not available”" },
];

export function VisibilityForm({ initial }: { initial: Mode }) {
  const [mode, setMode] = useState<Mode>(initial);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const apply = () => start(() => setProfileVisibility(mode));
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (mode === "hidden" && initial !== "hidden") setConfirm(true); else apply(); };
  return (
    <BizFrame crumb="Privacy" title="Profile visibility" mobileTitle="Privacy" formId="vis-form" pending={pending} cancelHref="/settings/privacy">
      <form id="vis-form" onSubmit={submit} className="flex flex-col gap-3 md:rounded-ds-lg md:border md:border-border-default md:bg-bg-surface md:p-6">
        <fieldset className="flex flex-col gap-3">
          <legend className="t-body-m mb-3 text-text-secondary">Who can find and open your Passport?</legend>
          {OPTIONS.map((o) => (
            <label key={o.value} className={cx("ds-motion flex cursor-pointer flex-col gap-1 rounded-ds-md border bg-bg-surface p-4", mode === o.value ? "border-2 border-action-primary p-[15px]" : "border-border-default hover:bg-bg-subtle")}>
              <span className="flex items-center gap-3">
                <input type="radio" name="mode" value={o.value} checked={mode === o.value} onChange={() => setMode(o.value)} className="size-5 accent-[var(--color-action-primary)]" />
                <span className="t-body-m-strong text-text-primary">{o.label}</span>
              </span>
              <span className="t-caption pl-8 text-text-secondary">{o.sub}</span>
            </label>
          ))}
        </fieldset>
        <p className="t-body-s text-text-secondary">Per business: choose public or BECCI members for each business in <Link href="/settings/privacy" className="text-text-accent hover:underline">Privacy</Link>.</p>
      </form>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Hide your Passport?" tone="destructive"
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Keep it visible</Button><Button type="button" variant="danger" disabled={pending} onClick={() => { setConfirm(false); apply(); }}>Hide Passport</Button></>}>
        Your link and QR will show “not available”. Enquiries stop. PDFs you already shared cannot be recalled. You can make it visible again any time.
      </Dialog>
    </BizFrame>
  );
}
