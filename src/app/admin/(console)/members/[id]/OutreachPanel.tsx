"use client";
// Membership tab · Upgrade and payment links: log a contact, generate an official payment link and send it by
// WhatsApp, SMS or email from the officer's own phone or mail app. The link only works for this member.
import { useActionState, useState } from "react";
import { Button, cx } from "@/design/ui";
import { CHANNELS, DISCUSSED, RESPONSES } from "@/lib/outreach";
import { logContactAction, payLinkAction, type OState } from "./outreach-actions";

const field = "t-body-m min-h-11 w-full rounded-ds-md border border-border-strong bg-bg-surface px-3 text-text-primary";
export type ContactRow = { id: number; at: string; by: string; channel: string; discussed: string; response: string; note: string };

export function OutreachPanel({ memberId, name, mobile, email, kinds, contacts, links }: {
  memberId: string; name: string; mobile: string; email: string; kinds: { kind: string; label: string; ok: boolean; why: string; amount: number }[];
  contacts: ContactRow[]; links: { orderId: string; label: string; amount: number; status: string; at: string; by: string }[];
}) {
  const [c, cAct, cPending] = useActionState<OState, FormData>(logContactAction, null);
  const [l, lAct, lPending] = useActionState<OState, FormData>(payLinkAction, null);
  const [copied, setCopied] = useState(false);
  const first = name.split(" ")[0] || "there";
  const msg = l?.link ? `Dear ${first}, here is your official BECCI payment link for ${l.link.label} (₹${l.link.amount.toLocaleString("en-IN")}): ${l.link.url} . Sign in with your registered mobile to pay. Please pay only through this link. - BECCI` : "";
  const digits = mobile.replace(/\D/g, "").slice(-10);
  return (
    <section aria-labelledby="out-h" className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-outreach>
      <div className="flex flex-col gap-1">
        <h2 id="out-h" className="t-h3 text-text-primary">Upgrade and payment links</h2>
        <p className="t-body-s text-text-secondary">Record every call and send only official payment links. Fees are never collected in a personal account. Membership changes automatically once Cashfree confirms the payment.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={lAct} className="flex flex-col gap-3" data-pay-link-form>
          <h3 className="t-h4 text-text-primary">Generate a payment link</h3>
          <input type="hidden" name="memberId" value={memberId} />
          <fieldset className="flex flex-col gap-2">
            <legend className="t-label-m mb-1 text-text-primary">Link for</legend>
            {kinds.map((k, i) => (
              <label key={k.kind} className={cx("flex items-start gap-3 rounded-ds-md border border-border-default p-3", !k.ok && "opacity-60")}>
                <input type="radio" name="kind" value={k.kind} disabled={!k.ok} defaultChecked={k.ok && kinds.findIndex((x) => x.ok) === i} className="mt-1" />
                <span className="flex flex-col"><span className="t-body-m text-text-primary">{k.label}{k.ok ? ` · ₹${k.amount.toLocaleString("en-IN")}` : ""}</span>{!k.ok && <span className="t-caption text-text-secondary">{k.why}</span>}</span>
              </label>
            ))}
          </fieldset>
          <Button type="submit" disabled={lPending || !kinds.some((k) => k.ok)} className="w-fit">{lPending ? "Creating…" : "Create payment link"}</Button>
          {l?.error && <p role="alert" className="t-body-s text-status-error">{l.error}</p>}
          {l?.link && (
            <div className="flex flex-col gap-2 rounded-ds-md bg-bg-subtle p-3" data-pay-link={l.link.url}>
              <p className="t-body-s break-all text-text-primary">{l.link.url}</p>
              <div className="flex flex-wrap gap-2">
                <a className="t-label-m rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" target="_blank" rel="noopener noreferrer" href={`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`}>WhatsApp</a>
                <a className="t-label-m rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" href={`sms:+91${digits}?body=${encodeURIComponent(msg)}`}>SMS</a>
                {email && <a className="t-label-m rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" href={`mailto:${email}?subject=${encodeURIComponent("Your BECCI payment link")}&body=${encodeURIComponent(msg)}`}>Email</a>}
                <button type="button" className="t-label-m rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" onClick={() => { navigator.clipboard?.writeText(msg).then(() => setCopied(true)); }}>{copied ? "Copied" : "Copy message"}</button>
              </div>
            </div>
          )}
        </form>
        <form action={cAct} className="flex flex-col gap-3" data-contact-form>
          <h3 className="t-h4 text-text-primary">Record a contact</h3>
          <input type="hidden" name="memberId" value={memberId} />
          <label className="flex flex-col gap-1"><span className="t-label-m">How</span><select name="channel" className={field}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="t-label-m">Discussed</span><select name="discussed" className={field}>{Object.entries(DISCUSSED).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="t-label-m">Member&apos;s response</span><select name="response" className={field}>{Object.entries(RESPONSES).filter(([k]) => k !== "link_sent" && k !== "paid").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="t-label-m">Note <span className="font-normal text-text-secondary">(optional)</span></span><textarea name="note" rows={2} maxLength={500} className="t-body-m rounded-ds-md border border-border-strong px-3 py-2" /></label>
          <Button type="submit" variant="secondary" disabled={cPending} className="w-fit">{cPending ? "Saving…" : "Save contact"}</Button>
          {c?.error && <p role="alert" className="t-body-s text-status-error">{c.error}</p>}
          {c?.done && <p role="status" className="t-body-s text-status-success">{c.done}</p>}
        </form>
      </div>
      {(links.length > 0 || contacts.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {links.length > 0 && <div className="flex flex-col gap-2"><h3 className="t-label-m text-text-primary">Payment links</h3>
            <ul className="flex flex-col divide-y divide-border-subtle rounded-ds-md border border-border-default">{links.map((x) => (
              <li key={x.orderId} className="t-body-s flex flex-wrap justify-between gap-2 px-3 py-2"><span>{x.label} · ₹{x.amount.toLocaleString("en-IN")}</span><span className="text-text-secondary">{x.status === "USED" ? "Paid" : x.status === "LINK" ? "Sent" : x.status} · {x.at} · {x.by}</span></li>
            ))}</ul></div>}
          {contacts.length > 0 && <div className="flex flex-col gap-2"><h3 className="t-label-m text-text-primary">Contact history</h3>
            <ul className="flex flex-col divide-y divide-border-subtle rounded-ds-md border border-border-default">{contacts.map((x) => (
              <li key={x.id} className="t-body-s flex flex-col px-3 py-2"><span className="text-text-primary">{x.response} · {x.discussed}</span><span className="text-text-secondary">{x.channel} · {x.at} · {x.by}{x.note ? ` · ${x.note}` : ""}</span></li>
            ))}</ul></div>}
        </div>
      )}
    </section>
  );
}
