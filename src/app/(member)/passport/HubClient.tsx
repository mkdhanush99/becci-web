"use client";
import { SharePdfButton } from "@/design/SharePdfButton";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PassportHub } from "@/lib/passport-types";
import { regeneratePassportLink, setPassportAudience, setPassportStatus } from "@/lib/passport-actions";
import { Button, Icon, StatusPill, TrustNote, btnClass, cx } from "@/design/ui";
import { PageHead } from "@/design/page-head";
import { MoreLink, RuledList, SectionTitle } from "@/design/register";
import { Dialog, Radio, Toast } from "@/design/interactive";
import { MiniPassport } from "@/design/passport/PassportDocument";
import type { IconName } from "@/design/icon-data";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null);
const short = (u: string) => u.replace(/^https?:\/\//, "");

export function HubClient({ hub, completion, next, sharePrimary = true }: { hub: PassportHub; completion?: number; next?: { href: string; title: string } | null; sharePrimary?: boolean }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<"success" | "error">("success");
  const say = (msg: string, tone: "success" | "error" = "success") => { setToastTone(tone); setToast(msg); };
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
    try { await navigator.clipboard.writeText(v.url); say("Link copied"); } catch { say("Copy failed — select the link and copy it", "error"); }
  };
  // A failed save says so and keeps the dialog state; nothing is reported as saved unless the server confirmed it.
  const run = (fn: () => Promise<unknown>, msg: string, after?: () => void) => start(async () => {
    try { await fn(); } catch { say("Couldn’t save that change. Check your connection and try again.", "error"); return; }
    after?.(); router.refresh(); say(msg);
  });

  // Hub states: not active · hidden · live but empty · live. Each has exactly one primary action.
  const shownCount = hub.visible.filter((x) => x.state === "shown").length;
  const limitedCount = hub.visible.filter((x) => x.state === "restricted").length;
  const hiddenCount = hub.visible.filter((x) => x.state === "hidden").length;
  const sectionsLine = `${shownCount} of ${hub.visible.length} sections shown${limitedCount ? ` · ${limitedCount} members-only or private` : ""}${hiddenCount ? ` · ${hiddenCount} hidden by you` : ""}`;
  const empty = active && s.status === "live" && shownCount === 0;
  const firstAdd = hub.visible.find((x) => x.state === "empty" || x.state === "restricted");
  const title = !active ? "Your Passport is not active" : s.status === "hidden" ? "Your Passport is hidden" : empty ? "Live, but empty" : s.audience === "members" ? "Shared with BECCI members" : "Your Passport is live";
  const lead = !active
    ? v.status === "suspended" ? "Your account is on hold, so your Passport link shows a “not available” page. Contact BECCI support for help." : "Your Passport becomes shareable once your registration is complete and active."
    : s.status === "hidden" ? "Anyone opening your link sees a “not available” page until you show it again."
      : empty ? "Your link works, but visitors see only your name card. Add what they should see — each section below links to the place you add it."
      : `${s.audience === "members" ? "Signed-in BECCI members" : "Anyone with your link or QR"} sees ${shownCount} of ${hub.visible.length} sections${hub.privateCount ? ` · ${hub.privateCount} detail${hub.privateCount === 1 ? "" : "s"} kept private` : ""}. Last changed ${fmt(hub.lastChanged)}.`;

  // Settings: navigation rows end in a chevron; only "Copy" (an action, not a page) and "Change" stay as buttons.
  const controls: { icon: IconName; title: string; sub: string; href?: string; onClick?: () => void; action?: ReactNode }[] = [
    { icon: "link", title: "Profile link", sub: short(v.url), action: <RowBtn onClick={copy}>Copy</RowBtn> },
    { icon: "eye", title: "Who can see it", sub: s.status === "hidden" ? "Hidden — nobody can open your link" : s.audience === "members" ? "Signed-in BECCI members only" : hub.audienceSummary, action: <RowBtn onClick={() => setDialog("who")}>Change</RowBtn> },
    { icon: "qr-code", title: "QR code", sub: "Opens your Passport · contains only the link", onClick: () => setDialog("qr") },
    { icon: "file-text", title: "PDF Passport", sub: hub.pdf.lastGenerated ? `Last generated ${fmt(hub.pdf.lastGenerated)} · ${hub.pdf.pages} page${hub.pdf.pages === 1 ? "" : "s"} · v${hub.pdf.version}` : "Not generated yet", href: "/passport/pdf" },
    { icon: "sliders", title: "Sections and order", sub: sectionsLine, href: "/passport/configure" },
    { icon: "lock", title: "Field visibility", sub: "Choose Public, BECCI members or Private for each detail", href: "/settings/privacy" },
    { icon: "shield", title: "Verification & badge", sub: "Verified business registrations show a BECCI Verified badge; everything else is self-declared", href: "/verification" },
  ];
  const state = !active ? { live: false, label: v.status === "suspended" ? "On hold" : "Not active" } : s.status === "hidden" ? { live: false, label: "Hidden" } : s.audience === "members" ? { live: true, label: "Members only" } : { live: true, label: "Live" };
  const rowInner = (c: (typeof controls)[number]) => (
    <>
      <Icon name={c.icon} size={18} className="shrink-0 text-text-accent" />
      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m font-medium text-text-primary">{c.title}</span><span className="t-body-s truncate text-text-secondary">{c.sub}</span></span>
    </>
  );
  const rowCls = "reg-row group flex w-full items-center gap-4 px-1 py-3.5 text-left sm:px-3";
  const stateDot = (st: string) => (st === "shown" ? "bg-status-success" : st === "empty" ? "bg-border-strong" : "bg-signature-gold");
  const stateText = (x: (typeof hub.visible)[number]) => x.state === "shown" ? `Shown${x.count ? ` · ${x.count} item${x.count === 1 ? "" : "s"}` : ""}` : x.state === "hidden" ? "Hidden by you" : x.state === "restricted" ? (x.key === "membersOnly" ? "BECCI members only" : "Kept private in Privacy") : "Nothing added yet";

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-passport-hub>
      <PageHead crumbs={[{ label: "My BECCI" }, { label: "Digital Passport" }]} title={<span id="pp-title">{title}.</span>} description={lead}
        meta={<>
          <StatusPill tone={state.live ? "success" : "neutral"}>{state.label}</StatusPill>
          {active && s.status !== "hidden" && <span className="t-label-s rounded-full border border-border-default px-2.5 py-1 text-text-secondary" data-shown-chip>{shownCount} of {hub.visible.length} sections shown</span>}
        </>}
        actions={<>
          {empty && firstAdd && <a href="#visitors-h" className={btnClass("primary")} data-hero-primary>Add what visitors see<Icon name="chevron-down" size={16} /></a>}
          {active && s.status === "hidden" && <Button type="button" variant={sharePrimary ? "primary" : "secondary"} iconLeft="eye" onClick={() => setDialog("who")} data-hero-primary={sharePrimary || undefined}>Show it again</Button>}
          {active && s.status === "live" && shownCount > 0 && <Button type="button" variant={sharePrimary ? "primary" : "secondary"} iconLeft="share" onClick={() => setDialog("share")} data-hero-primary={sharePrimary || undefined}>Share</Button>}
          <Link href={`/p/${v.slug}`} target="_blank" className={btnClass("secondary")}><Icon name="eye" size={16} />Preview as visitor</Link>
        </>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* The document itself: on phones it comes first, on desktop it stays beside the settings. */}
        <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24 lg:order-2 lg:self-start" aria-label="Passport preview">
          <SectionTitle>Preview <span className="font-normal text-text-secondary">· {s.audience === "members" ? "BECCI members view" : "Public view"}</span></SectionTitle>
          <MiniPassport view={v} />
          {completion !== undefined && (
            <div className="flex flex-col gap-2 pt-2" data-completion-block>
              <div className="flex items-baseline justify-between gap-3"><span className="t-label-m text-text-primary">Profile {completion}% complete</span>{next && completion < 100 && <MoreLink href={next.href}>Next: {next.title}</MoreLink>}</div>
              <span className="block h-1.5 overflow-hidden rounded-full bg-bg-muted" role="progressbar" aria-label="Profile completion" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}><span className="block h-full rounded-full bg-action-primary" style={{ width: `${completion}%` }} /></span>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-8 lg:order-1">
          {active && (
            <section aria-labelledby="visitors-h" id="visitors" data-visitors className="flex flex-col gap-2">
              <SectionTitle id="visitors-h" action={<MoreLink href={`/p/${v.slug}`} target="_blank">Preview as visitor</MoreLink>}><span className="scroll-mt-24">What visitors see</span></SectionTitle>
              <p className="t-body-s -mt-1 pb-1 text-text-secondary">{s.audience === "members" ? "Signed-in BECCI members" : "Anyone with your link or QR"} · {sectionsLine}</p>
              <RuledList>
                {hub.visible.map((x) => (
                  <li key={x.key} data-visible={x.key} data-state={x.state}>
                    <Link href={x.href} className={rowCls}>
                      <span className={cx("size-2 shrink-0 rounded-full", stateDot(x.state))} aria-hidden />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-body-m font-medium text-text-primary">{x.label}</span>
                        <span className="t-body-s truncate text-text-secondary">{stateText(x)}</span>
                      </span>
                      <span className={cx("t-label-m inline-flex shrink-0 items-center gap-1", x.state === "shown" ? "text-text-secondary" : "text-text-accent")}>{x.cta}<Icon name="arrow-right" size={14} /></span>
                    </Link>
                  </li>
                ))}
              </RuledList>
            </section>
          )}

          {active && s.status === "live" && shownCount > 0 && (
            <section aria-labelledby="share-h" data-share-nudge className="flex flex-col gap-2">
              <SectionTitle id="share-h">Share your Passport</SectionTitle>
              <p className="t-body-s -mt-1 pb-1 text-text-secondary">{completion !== undefined && completion < 60 ? "Share it now and keep adding details — your link always shows the latest version." : "Send your Passport to customers and contacts instead of a visiting card."}</p>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-border-default bg-border-default sm:grid-cols-4">
                <a href={wa} target="_blank" rel="noopener noreferrer" className={shareCls}><Icon name="message" size={18} className="text-text-accent" />WhatsApp</a>
                <a href={li} target="_blank" rel="noopener noreferrer" className={shareCls}><Icon name="link" size={18} className="text-text-accent" />LinkedIn</a>
                <button type="button" onClick={copy} className={shareCls}><Icon name="copy" size={18} className="text-text-accent" />Copy link</button>
                <button type="button" onClick={native} className={shareCls}><Icon name="share" size={18} className="text-text-accent" />More…</button>
              </div>
            </section>
          )}

          <section aria-labelledby="pp-controls" className="flex flex-col gap-2">
            <SectionTitle id="pp-controls">Passport settings</SectionTitle>
            <RuledList>
              {controls.map((c) => (
                <li key={c.title}>
                  {c.href ? <Link href={c.href} className={rowCls}>{rowInner(c)}<Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" /></Link>
                    : c.onClick ? <button type="button" onClick={c.onClick} className={rowCls} aria-label={c.title === "QR code" ? "Open QR code" : undefined}>{rowInner(c)}<Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" /></button>
                      : <div className="flex w-full items-center gap-4 px-1 py-3.5 sm:px-3">{rowInner(c)}{c.action}</div>}
                </li>
              ))}
            </RuledList>
          </section>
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
          <SharePdfButton href="/api/passport/pdf?view=public" filename="becci-passport.pdf" title="My BECCI Digital Passport" label="Share as PDF" />
          <p className="t-caption text-text-secondary">Visitors can also save your Passport as a PDF. It shows the same fields as the public view, with a link to register with BECCI.</p>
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

      <Toast message={toast} onDone={clearToast} tone={toastTone} />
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

const rowAction = "reg-press t-label-m flex min-h-10 shrink-0 items-center rounded-[6px] border border-border-default bg-bg-surface px-3.5 text-action-primary hover:border-action-primary max-lg:min-h-11";
const shareCls = "reg-press t-label-m flex min-h-14 items-center gap-2.5 bg-bg-surface px-4 text-left text-text-primary hover:bg-bg-subtle";
const RowBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} className={rowAction}>{children}</button>;
function Tile({ icon, label, onClick, href }: { icon: IconName; label: string; onClick?: () => void; href?: string }) {
  const cls = cx("t-caption flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-ds-md border border-border-default text-text-primary hover:bg-bg-muted");
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}><Icon name={icon} size={20} />{label}</a>
    : <button type="button" onClick={onClick} className={cls}><Icon name={icon} size={20} />{label}</button>;
}

