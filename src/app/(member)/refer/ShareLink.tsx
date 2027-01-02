"use client";
// The member's invite link with share buttons. Each button opens the member's own app (WhatsApp, SMS, email…);
// nothing is sent by BECCI.
import { useState } from "react";
import { Button, Icon } from "@/design/ui";

export function ShareLink({ link, first }: { link: string; first: string }) {
  const [copied, setCopied] = useState(false);
  const text = `${first} here. Join me on BECCI, the Bahujan Entrepreneurs Chamber for Commerce & Industry. Registration is free, takes a minute, no documents needed: ${link}`;
  const t = encodeURIComponent(text), u = encodeURIComponent(link);
  const targets = [
    { k: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${t}` },
    { k: "sms", label: "SMS", href: `sms:?&body=${t}` },
    { k: "email", label: "Email", href: `mailto:?subject=${encodeURIComponent("Join me on BECCI")}&body=${t}` },
    { k: "telegram", label: "Telegram", href: `https://t.me/share/url?url=${u}&text=${encodeURIComponent(text.replace(`: ${link}`, ""))}` },
    { k: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { k: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { k: "x", label: "X", href: `https://x.com/intent/post?text=${t}` },
  ];
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } };
  const share = async () => { try { await navigator.share({ title: "Join me on BECCI", text, url: link }); } catch { /* cancelled */ } };
  return (
    <div className="flex flex-col gap-4" data-share>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input readOnly value={link} aria-label="Your invite link" onFocus={(e) => e.currentTarget.select()} data-ref-link
          className="t-body-m min-h-11 w-full min-w-0 rounded-ds-md border border-border-default bg-bg-subtle px-3 text-text-primary" />
        <Button type="button" onClick={copy} icon={copied ? "check" : "link"} className="shrink-0">{copied ? "Copied" : "Copy link"}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={share} className="t-label-m flex min-h-11 items-center gap-2 rounded-ds-md border border-border-default bg-bg-surface px-4 text-text-primary hover:bg-bg-subtle sm:hidden"><Icon name="share" size={16} />Share</button>
        {targets.map((x) => (
          <a key={x.k} href={x.href} target={x.k === "sms" || x.k === "email" ? undefined : "_blank"} rel="noopener noreferrer" data-share-to={x.k}
            className="t-label-m flex min-h-11 items-center rounded-ds-md border border-border-default bg-bg-surface px-4 text-text-primary hover:bg-bg-subtle">{x.label}</a>
        ))}
      </div>
    </div>
  );
}
