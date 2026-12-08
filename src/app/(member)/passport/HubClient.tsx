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

  const controls: { icon: IconName; hue: string; title: string; sub: string; action: ReactNode }[] = [
    { icon: "link", hue: "sapphire", title: "Profile link", sub: short(v.url), action: <RowBtn onClick={copy}>Copy</RowBtn> },
    { icon: "qr-code", hue: "gold", title: "QR code", sub: "Opens your Passport · contains only the link", action: <RowBtn onClick={() => setDialog("qr")}>Open</RowBtn> },
    { icon: "file-text", hue: "coral", title: "PDF Passport", sub: hub.pdf.lastGenerated ? `Last generated ${fmt(hub.pdf.lastGenerated)} · ${hub.pdf.pages} page${hub.pdf.pages === 1 ? "" : "s"} · v${hub.pdf.version}` : "Not generated yet", action: <RowLink href="/passport/pdf">{hub.pdf.lastGenerated ? "Open" : "Generate"}</RowLink> },
    { icon: "eye", hue: "violet", title: "Who can see it", sub: s.status === "hidden" ? "Hidden — nobody can open your link" : s.audience === "members" ? "Signed-in BECCI members only" : hub.audienceSummary, action: <RowBtn onClick={() => setDialog("who")}>Change</RowBtn> },
    { icon: "sliders", hue: "teal", title: "Sections and order", sub: `${hub.sectionsOn} of ${hub.sectionsTotal} sections on`, action: <RowLink href="/passport/configure">Configure</RowLink> },
    { icon: "lock", hue: "slate", title: "Field visibility", sub: "Choose Public, BECCI members or Private for each detail", action: <RowLink href="/settings/privacy">Privacy</RowLink> },
    { icon: "shield", hue: "emerald", title: "Verification & badge", sub: "Verified business registrations show a BECCI Verified badge; everything else is self-declared", action: <RowLink href="/verification">Verify</RowLink> },
  ];
  const state = !active ? { hue: "slate", label: v.status === "suspended" ? "On hold" : "Not active" } : s.status === "hidden" ? { hue: "slate", label: "Hidden" } : s.audience === "members" ? { hue: "violet", label: "Members only" } : { hue: "emerald", label: "Live" };

  return (
    <main data-ds3 className="flex w-full max-w-[1440px] flex-col gap-7 px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
      {/* Hero: state, the actions that matter, and the document itself */}
      <section className="v3-tint v3-dots grid overflow-hidden !text-[#081A30] lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]" data-hue="sapphire" aria-labelledby="pp-title">
        <div className="flex min-w-0 flex-col justify-center gap-4 p-5 sm:p-8 xl:p-10">
          <p className="v3-over">Your BECCI identity · Digital Business Passport</p>
          <h1 id="pp-title" className="v3-display">{title}.</h1>
          <p className="t-body-m max-w-[560px] text-[#344054]">{lead}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="v3-chip" data-hue={state.hue}><i />{state.label}</span>
            {active && s.status !== "hidden" && <span className="v3-chip" data-hue="sapphire"><i />{hub.sharedCount} shared</span>}
            {active && hub.privateCount > 0 && <span className="v3-chip" data-hue="slate"><i />{hub.privateCount} private</span>}
            {completion !== undefined && <span className="v3-chip" data-hue="gold"><i />{completion}% complete</span>}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className="v3-btn v3-btn-solid" onClick={() => setDialog("share")} disabled={!active}><Icon name="share" size={16} />Share</button>
            <Link href={`/p/${v.slug}`} target="_blank" className="v3-btn v3-btn-line"><Icon name="eye" size={16} />Preview as visitor</Link>
            <button type="button" className="v3-btn v3-btn-line" onClick={() => setDialog("qr")} aria-label="Open QR code"><Icon name="qr-code" size={16} />QR code</button>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3 border-t border-[var(--h-bd)] bg-white/60 p-5 sm:p-8 lg:border-l lg:border-t-0">
          <p className="v3-over">Preview · Public view</p>
          <MiniPassport view={v} />
        </div>
      </section>

      {journey}

      {active && s.status === "live" && (
        <section aria-labelledby="share-h" data-share-nudge className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="share-h" className="v3-over">Share your Passport</h2>
            <p className="t-body-s text-[#667085]">{completion !== undefined && completion < 60 ? "Share it now and keep adding details — your link always shows the latest version." : "Send your Passport to customers and contacts instead of a visiting card."}</p>
          </div>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="list">
            <li><a href={wa} target="_blank" rel="noopener noreferrer" className="v3-node h-full" data-hue="emerald"><span className="v3-ico sm"><Icon name="message" size={16} /></span><span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">Message</span><span className="v3-node-t">WhatsApp</span></span></a></li>
            <li><a href={li} target="_blank" rel="noopener noreferrer" className="v3-node h-full" data-hue="sapphire"><span className="v3-ico sm"><Icon name="link" size={16} /></span><span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">Post</span><span className="v3-node-t">LinkedIn</span></span></a></li>
            <li><button type="button" onClick={copy} className="v3-node h-full w-full text-left" data-hue="slate"><span className="v3-ico sm"><Icon name="copy" size={16} /></span><span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">Link</span><span className="v3-node-t">Copy link</span></span></button></li>
            <li><button type="button" onClick={native} className="v3-node h-full w-full text-left" data-hue="violet"><span className="v3-ico sm"><Icon name="share" size={16} /></span><span className="flex min-w-0 flex-1 flex-col"><span className="v3-node-k">Device</span><span className="v3-node-t">More…</span></span></button></li>
          </ul>
        </section>
      )}

      <section aria-labelledby="pp-controls" className="flex flex-col gap-3">
        <h2 id="pp-controls" className="v3-over">Passport settings</h2>
        <ul className="v3-grid grid-cols-1 md:grid-cols-2 md:[&>li:last-child:nth-child(odd)]:col-span-2" role="list">
          {controls.map((c) => (
            <li key={c.title} className="flex items-center gap-4 px-5 py-4" data-hue={c.hue}>
              <span className="v3-ico"><Icon name={c.icon} size={17} /></span>
              <div className="flex min-w-0 flex-1 flex-col"><p className="t-label-m text-[#081A30]">{c.title}</p><p className="t-body-s truncate text-[#667085]">{c.sub}</p></div>
              {c.action}
            </li>
          ))}
        </ul>
      </section>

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

const rowAction = "t-label-m flex min-h-10 shrink-0 items-center rounded-[10px] border border-[#D0D7E2] bg-white px-3.5 text-[#081A30] hover:border-[#98A2B3] hover:bg-[#F8FAFC]";
const RowBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} className={rowAction}>{children}</button>;
const RowLink = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className={rowAction}>{children}</Link>;
function Tile({ icon, label, onClick, href }: { icon: IconName; label: string; onClick?: () => void; href?: string }) {
  const cls = cx("t-caption flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-ds-md border border-border-default text-text-primary hover:bg-bg-muted");
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}><Icon name={icon} size={20} />{label}</a>
    : <button type="button" onClick={onClick} className={cls}><Icon name={icon} size={20} />{label}</button>;
}

