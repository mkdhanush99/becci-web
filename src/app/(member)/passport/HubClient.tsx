"use client";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PassportHub } from "@/lib/passport-types";
import { regeneratePassportLink, setPassportAudience, setPassportStatus, setPublicPdf } from "@/lib/passport-actions";
import { Button, Icon, TrustNote, btnClass, cx } from "@/design/ui";
import { Dialog, Radio, Toast, Toggle } from "@/design/interactive";
import { MiniPassport } from "@/design/passport/PassportDocument";
import type { IconName } from "@/design/icon-data";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null);
const short = (u: string) => u.replace(/^https?:\/\//, "");

export function HubClient({ hub, journey, completion }: { hub: PassportHub; journey?: ReactNode; completion?: number }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "share" | "qr" | "who" | "regen">(null);
  const close = useCallback(() => setDialog(null), []);
  const clearToast = useCallback(() => setToast(null), []);
  const [pending, start] = useTransition();
  const v = hub.view;
  const s = hub.settings;
  const active = v.status === "live";

  const shareText = `My BECCI Digital Passport${v.person.name ? ` — ${v.person.name}` : ""}: ${v.url}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const li = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(v.url)}`;
  const native = async () => {
    try { if (navigator.share) { await navigator.share({ title: "My BECCI Digital Passport", url: v.url }); return; } } catch { return; }
    setDialog("share");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(v.url); setToast("Link copied"); } catch { setToast("Copy failed — select the link and copy it"); }
  };
  const run = (fn: () => Promise<unknown>, msg: string, after?: () => void) => start(async () => { await fn(); after?.(); router.refresh(); setToast(msg); });

  const title = !active ? "Your Passport is not active" : s.status === "hidden" ? "Your Passport is hidden" : s.audience === "members" ? "Shared with BECCI members" : "Your Passport is live";
  const lead = !active
    ? v.status === "suspended" ? "Your account is on hold, so your Passport link shows a “not available” page. Contact BECCI support for help." : "Your Passport becomes shareable once your registration is complete and active."
    : s.status === "hidden" ? "Anyone opening your link sees a “not available” page until you show it again."
      : `Showing the ${s.audience === "members" ? "BECCI-members" : "Public"} view. ${hub.sharedCount} item${hub.sharedCount === 1 ? "" : "s"} shared${hub.privateCount ? ` · ${hub.privateCount} kept private` : ""}. Last changed ${fmt(hub.lastChanged)}.`;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-12 lg:pt-8">
      <section className="flex flex-col gap-6 rounded-ds-lg bg-bg-inverse p-6 text-text-on-inverse md:flex-row md:items-center md:justify-between md:p-10">
        <div className="flex max-w-[560px] flex-col gap-3">
          <p className="t-overline text-text-on-inverse-muted">Your Digital Passport</p>
          <h1 className="page-title !text-text-on-inverse">{title}</h1>
          <p className="t-body-m text-text-on-inverse-muted">{lead}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href={`/p/${v.slug}`} target="_blank" className={btnClass("secondary", "!border-transparent")}>Preview as visitor</Link>
            <Button type="button" variant="secondary" className="!border-transparent" onClick={() => setDialog("share")} disabled={!active}>Share</Button>
          </div>
        </div>
        <button type="button" onClick={() => setDialog("qr")} className="hidden flex-col items-center gap-2 rounded-ds-lg bg-bg-surface p-4 text-text-secondary md:flex" aria-label="Open QR code">
          <span className="size-[120px] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: v.qrSvg }} />
          <span className="t-caption">Your QR code</span>
        </button>
      </section>

      {journey}

      {active && s.status === "live" && (
        <section aria-labelledby="share-h" data-share-nudge className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <div className="flex max-w-[520px] flex-col gap-1">
            <h2 id="share-h" className="t-h3 text-text-primary">Share your Passport</h2>
            <p className="t-body-m text-text-secondary">{completion !== undefined && completion < 60 ? "Share it now and keep adding details — your link always shows the latest version." : "Send your Passport to customers and contacts instead of a visiting card."}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <a href={wa} target="_blank" rel="noopener noreferrer" className={btnClass("primary")}><Icon name="message" size={18} />WhatsApp</a>
            <a href={li} target="_blank" rel="noopener noreferrer" className={btnClass("secondary")}>LinkedIn</a>
            <Button type="button" variant="secondary" onClick={copy}><Icon name="copy" size={18} />Copy link</Button>
            <Button type="button" variant="secondary" onClick={native}>More…</Button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <ul className="flex flex-col self-start divide-y divide-border-default overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
          <Row icon="link" title="Profile link" sub={short(v.url)} action={<RowBtn onClick={copy}>Copy</RowBtn>} />
          <Row icon="qr-code" title="QR code" sub="Opens your Passport · contains only the link" action={<RowBtn onClick={() => setDialog("qr")}>Open</RowBtn>} />
          <Row icon="file-text" title="PDF Passport" sub={hub.pdf.lastGenerated ? `Last generated ${fmt(hub.pdf.lastGenerated)} · ${hub.pdf.pages} page${hub.pdf.pages === 1 ? "" : "s"} · v${hub.pdf.version}` : "Not generated yet"} action={<RowLink href="/passport/pdf">{hub.pdf.lastGenerated ? "Open" : "Generate"}</RowLink>} />
          <Row icon="eye" title="Who can see it" sub={s.status === "hidden" ? "Hidden — nobody can open your link" : s.audience === "members" ? "Signed-in BECCI members only" : hub.audienceSummary} action={<RowBtn onClick={() => setDialog("who")}>Change</RowBtn>} />
          <Row icon="sliders" title="Sections and order" sub={`${hub.sectionsOn} of ${hub.sectionsTotal} sections on`} action={<RowLink href="/passport/configure">Configure</RowLink>} />
          <Row icon="lock" title="Field visibility" sub="Choose Public, BECCI members or Private for each detail" action={<RowLink href="/settings/privacy">Privacy</RowLink>} />
          <Row icon="shield" title="Verification & badge" sub="Verified business registrations show a BECCI Verified badge; everything else is self-declared" action={<RowLink href="/verification">Verify</RowLink>} />
        </ul>
        <div className="flex flex-col gap-3">
          <p className="t-label-m text-text-secondary">Preview · Public view</p>
          <MiniPassport view={v} />
        </div>
      </div>

      {/* S4 Share controls */}
      <Dialog open={dialog === "share"} onClose={close} title="Share your Passport">
        <div className="flex flex-col gap-4">
          <div className="flex min-h-11 items-center gap-2 rounded-ds-md border border-border-default bg-bg-subtle px-3">
            <span className="t-body-s min-w-0 flex-1 truncate text-text-primary" data-testid="share-link">{short(v.url)}</span>
            <button type="button" onClick={copy} className="flex size-10 items-center justify-center text-text-accent" aria-label="Copy link"><Icon name="copy" size={18} /></button>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            <Tile icon="copy" label="Copy link" onClick={copy} />
            <Tile icon="message" label="WhatsApp" href={wa} />
            <Tile icon="link" label="LinkedIn" href={li} />
            <Tile icon="mail" label="Email" href={`mailto:?subject=${encodeURIComponent("My BECCI Digital Passport")}&body=${encodeURIComponent(v.url)}`} />
            <Tile icon="qr-code" label="Show QR" onClick={() => setDialog("qr")} />
          </div>
          <p className="t-body-s text-text-secondary">Viewers see: {s.audience === "members" ? "BECCI-members view (sign-in required)" : "Public view"}</p>
          <Toggle label="Allow public PDF download" checked={s.publicPdf} onChange={(on) => run(() => setPublicPdf(on), on ? "Visitors can download a PDF" : "Public PDF download turned off")} />
          <TrustNote>Anyone with this link sees only the fields you allowed for them. To stop old links and QR codes working, regenerate the link.</TrustNote>
          <button type="button" onClick={() => setDialog("regen")} className="t-label-m mx-auto flex min-h-11 items-center text-text-accent hover:underline">Regenerate link…</button>
        </div>
      </Dialog>

      <Dialog open={dialog === "regen"} onClose={close} tone="destructive" title="Regenerate your Passport link?"
        actions={<>
          <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
          <Button type="button" variant="danger" disabled={pending} onClick={() => run(regeneratePassportLink, "New link created — old links and QR codes no longer work", close)}>Regenerate link</Button>
        </>}>
        Your current link and every QR code you have printed or shared will stop working immediately. You will need to share the new link and download a new QR code.
      </Dialog>

      {/* S5 QR */}
      {dialog === "qr" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg-inverse/50 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <QrDialog hub={hub} onClose={close} />
        </div>
      )}

      <Dialog open={dialog === "who"} onClose={close} title="Who can see your Passport">
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Who can open your link">
          <Radio name="who" value="public" label="Anyone with the link or QR" sub="They see only your Public fields" checked={s.status === "live" && s.audience === "public"} onChange={() => run(async () => { await setPassportAudience("public"); if (s.status === "hidden") await setPassportStatus("live"); }, "Anyone with the link can open your Passport", close)} />
          <Radio name="who" value="members" label="Signed-in BECCI members only" sub="Visitors are asked to sign in" checked={s.status === "live" && s.audience === "members"} onChange={() => run(async () => { await setPassportAudience("members"); if (s.status === "hidden") await setPassportStatus("live"); }, "Only BECCI members can open your Passport", close)} />
          <Radio name="who" value="hidden" label="Hidden" sub="Your link shows “not available” to everyone" checked={s.status === "hidden"} onChange={() => run(() => setPassportStatus("hidden"), "Your Passport is hidden", close)} />
        </div>
      </Dialog>

      <Toast message={toast} onDone={clearToast} />
    </main>
  );
}

// Stable callback ref: focuses the dialog when it mounts, never again on re-render.
const focusOnce = (el: HTMLDivElement | null) => { el?.focus(); };

function QrDialog({ hub, onClose }: { hub: PassportHub; onClose: () => void }) {
  const v = hub.view;
  return (
    <div role="dialog" aria-modal="true" aria-label="Your Passport QR code" className="elev-overlay flex w-full flex-col items-center gap-5 rounded-t-ds-lg bg-bg-inverse p-6 text-text-on-inverse md:w-[440px] md:rounded-ds-lg"
      ref={focusOnce} tabIndex={-1} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <p className="t-overline text-text-on-inverse-muted">Scan to view my Passport</p>
      <div className="flex flex-col items-center gap-3 rounded-ds-lg bg-bg-surface p-5 text-text-primary">
        <span className="size-60 md:size-[280px] [&>svg]:size-full" data-testid="qr-svg" dangerouslySetInnerHTML={{ __html: v.qrSvg }} />
        <p className="t-body-m-strong">{v.person.name}</p>
        <p className="t-caption text-text-secondary">{short(v.url)}</p>
      </div>
      <p className="t-body-s text-center text-text-on-inverse-muted">Contains only a link — no personal details. Regenerating the link stops old codes working.</p>
      <div className="flex w-full flex-wrap items-center justify-center gap-3">
        <a href="/api/passport/qr?format=png" download className={btnClass("secondary", "!border-transparent")}>Download PNG</a>
        <a href="/api/passport/qr" download className={btnClass("secondary", "!border-transparent")}>Download SVG</a>
        <button type="button" onClick={onClose} className="t-label-m min-h-11 px-4 text-text-on-inverse-muted hover:text-text-on-inverse">Done</button>
      </div>
    </div>
  );
}

function Row({ icon, title, sub, action }: { icon: IconName; title: string; sub: string; action: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4 px-5 py-4 md:px-6">
      <Icon name={icon} size={22} className="text-text-secondary" />
      <div className="flex min-w-0 flex-1 flex-col"><p className="t-body-m-strong text-text-primary">{title}</p><p className="t-body-s truncate text-text-secondary">{sub}</p></div>
      {action}
    </li>
  );
}
const rowAction = "t-label-m flex min-h-11 items-center rounded-ds-md px-3 text-text-accent hover:bg-bg-muted";
const RowBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} className={rowAction}>{children}</button>;
const RowLink = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className={rowAction}>{children}</Link>;
function Tile({ icon, label, onClick, href }: { icon: IconName; label: string; onClick?: () => void; href?: string }) {
  const cls = cx("t-caption flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-ds-md border border-border-default text-text-primary hover:bg-bg-muted");
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}><Icon name={icon} size={20} />{label}</a>
    : <button type="button" onClick={onClick} className={cls}><Icon name={icon} size={20} />{label}</button>;
}

