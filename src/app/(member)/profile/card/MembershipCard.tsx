"use client";
// The BECCI membership card presentation: a card that rises out of a dark sleeve, settles, catches one pass
// of light, then shows the member's details. The reveal is pure CSS (runs without JavaScript, rests under
// reduced motion); JavaScript only flips the card and prints it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, Logo, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export type CardData = {
  active: boolean;
  name: string;
  photo?: string | null; // members-only profile photo
  memberNo: string | null; // "BECCI-TS-000184", only for an active membership
  registrationId: string; // "BDP-TS-2026-000184"
  category: string | null;
  statusLabel: string;
  statusMsg: string;
  registeredSince: string;
  asOf: string;
  validUntil: string | null; // active term end, e.g. "31 Mar 2027"
  passport: { url: string; qrSvg: string } | null; // only a live, shareable Passport
};

const ORG = "Bahujan Entrepreneurs Chamber for Commerce & Industry";

/* Sizes are in container units, so the card scales as one object from 300px phones to print (85.6 mm). */
function Front({ d }: { d: CardData }) {
  return (
    <div className={cx("absolute inset-0 flex flex-col justify-between p-[6.5cqw] leading-[1.3] text-text-on-inverse", d.active ? "mc-finish" : "mc-finish-muted")}>
      <div className="mc-sheen" aria-hidden />
      <div className="relative flex items-start justify-between">
        <Logo tone="white" className="h-[6.2cqw] w-auto" />
        <p className={cx("mc-detail font-semibold uppercase tracking-[0.22em] text-[max(9px,2.7cqw)]", d.active ? "text-signature-gold" : "text-text-on-inverse-muted")} style={{ ["--i" as string]: 0 }}>
          {d.active ? "Member" : "Applicant"}
        </p>
      </div>
      <div className="relative flex items-end gap-[4cqw]">
      {d.photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.photo} alt="" className={cx("mc-detail size-[17cqw] shrink-0 rounded-full object-cover ring-[0.5cqw]", d.active ? "ring-signature-gold" : "ring-text-on-inverse-muted/60")} style={{ ["--i" as string]: 1 }} data-card-photo />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-[1.6cqw]">
        <span aria-hidden className={cx("h-[0.35cqw] w-[11cqw]", d.active ? "bg-signature-gold" : "bg-text-on-inverse-muted/50")} />
        <p className="mc-detail font-[family-name:var(--font-serif4)] font-semibold leading-[1.1] text-[7.4cqw]" style={{ ["--i" as string]: 1 }}>{d.name}</p>
        <p className="mc-detail text-text-on-inverse-muted text-[max(11px,3.1cqw)]" style={{ ["--i" as string]: 2 }}>
          {[d.category ? (/membership$/i.test(d.category) ? d.category : `${d.category} membership`) : null, d.validUntil ? `Valid until ${d.validUntil}` : `Registered ${d.registeredSince}`].filter(Boolean).join(" · ")}
        </p>
      </div>
      </div>
      <div className="mc-detail relative flex items-end justify-between gap-[3cqw]" style={{ ["--i" as string]: 3 }}>
        <div className="min-w-0">
          <p className="uppercase tracking-[0.16em] text-text-on-inverse-muted text-[max(9px,2.3cqw)]">{d.memberNo ? "Membership no." : "Registration ID"}</p>
          <p className="font-medium tabular-nums tracking-[0.06em] text-[max(14px,4.4cqw)]">{d.memberNo ?? d.registrationId}</p>
        </div>
        <p className="flex shrink-0 items-center gap-[1.4cqw] text-[max(11px,3cqw)]">
          <span aria-hidden className={cx("size-[1.8cqw] rounded-full", d.active ? "bg-signature-gold" : "bg-text-on-inverse-muted")} />
          {d.statusLabel}
        </p>
      </div>
    </div>
  );
}

function Back({ d }: { d: CardData }) {
  return (
    <div className={cx("absolute inset-0 flex gap-[5cqw] p-[6.5cqw] leading-[1.3] text-text-on-inverse", d.active ? "mc-finish" : "mc-finish-muted")}>
      {d.passport && (
        <div className="flex shrink-0 flex-col items-center gap-[1.6cqw]">
          {/* Server-generated QR; encodes only the Passport link. White tile + quiet zone keep it scannable. */}
          <div className="rounded-[1.6cqw] bg-white p-[1.4cqw] [&>svg]:block [&>svg]:size-[26cqw]" dangerouslySetInnerHTML={{ __html: d.passport.qrSvg }} />
          <p className="text-center text-text-on-inverse-muted text-[max(9px,2.2cqw)]">Digital Passport</p>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex flex-col gap-[1.2cqw]">
          <p className="font-semibold uppercase tracking-[0.1em] text-signature-gold text-[max(9px,2.3cqw)]"><span className="@max-sm:hidden">{ORG}</span><span className="@sm:hidden">BECCI</span></p>
          <p className="font-[family-name:var(--font-serif4)] italic text-text-on-inverse-muted text-[max(11px,3.1cqw)] @max-sm:hidden">Building Businesses • Building Bharat.</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-[3cqw] gap-y-[0.8cqw] text-[max(10px,2.6cqw)]">
          <dt className="text-text-on-inverse-muted">Holder</dt><dd className="truncate">{d.name}</dd>
          <dt className="text-text-on-inverse-muted">Registration</dt><dd className="tabular-nums [overflow-wrap:anywhere]">{d.registrationId}</dd>
          {d.validUntil && <><dt className="text-text-on-inverse-muted">Valid until</dt><dd className="tabular-nums">{d.validUntil}</dd></>}
          <dt className="text-text-on-inverse-muted">Status</dt><dd>{d.statusLabel}, as of {d.asOf}</dd>
        </dl>
        <p className="text-text-on-inverse-muted text-[max(9px,2.1cqw)] @max-sm:hidden">The status shown is BECCI&apos;s record on the date above.</p>
      </div>
    </div>
  );
}

export function MembershipCard({ d, children }: { d: CardData; children?: ReactNode }) {
  const [flipped, setFlipped] = useState(false);
  // Replay: a new key remounts the stage, so its CSS animations run again from the start.
  const [take, setTake] = useState(0);
  const replay = useCallback(() => { setFlipped(false); setTake((t) => t + 1); }, []);
  const qr = useRef<HTMLDialogElement>(null);

  // Print: only the card (front and back), via the print rules in globals.css.
  const print = useCallback(() => {
    const html = document.documentElement;
    html.classList.add("mc-printing");
    const done = () => { html.classList.remove("mc-printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  }, []);
  useEffect(() => () => document.documentElement.classList.remove("mc-printing"), []);
  const tap = () => { try { navigator.vibrate?.(8); } catch { /* not supported */ } };

  return (
    <>
    <section aria-labelledby="mc-title" className="mx-auto grid w-full max-w-[1100px] grid-cols-1 gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-12" data-membership>
      <div className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <p className="t-label-m text-text-secondary">{d.active ? "BECCI member" : "BECCI applicant"}</p>
            <h1 id="mc-title" className="font-[family-name:var(--font-serif4)] text-[30px] font-semibold leading-[36px] text-text-primary">Membership</h1>
          </div>
          <button type="button" onClick={replay} className="t-label-m inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-text-secondary hover:text-text-accent motion-reduce:hidden" aria-label="Replay the card animation"><Icon name="refresh" size={16} />Replay</button>
        </div>

        {/* The card itself, at ID-1 proportions. It rises into place once, then flips on tap. */}
        <div key={take} className="mc-play mc-stage">
          <div className="mc-rise relative w-full [container-type:inline-size]">
            <button type="button" onClick={() => { tap(); setFlipped((f) => !f); }} aria-pressed={flipped}
              aria-label={`${d.active ? "BECCI membership card" : "BECCI card"} for ${d.name}. ${flipped ? "Showing the reverse; press to show the front." : "Press to show the reverse."}`}
              className="mc-card relative block w-full rounded-[16px] text-left shadow-[0_28px_56px_-24px_rgba(8,26,48,0.6),0_6px_14px_-6px_rgba(8,26,48,0.35)] outline-none focus-visible:shadow-[0_0_0_3px_#F7F5EF,0_0_0_5px_#174A78]" data-flipped={flipped}>
              <span className="mc-face" aria-hidden={flipped}><Front d={d} /></span>
              <span className="mc-face mc-back" aria-hidden={!flipped}><Back d={d} /></span>
            </button>
          </div>
        </div>

        {/* Front / Back: a segmented control, so flipping never depends on discovering the tap. */}
        <div role="group" aria-label="Card side" className="mx-auto grid w-full max-w-[280px] grid-cols-2 rounded-full bg-bg-muted p-1" data-card-side>
          {(["Front", "Back"] as const).map((side) => {
            const on = (side === "Back") === flipped;
            return <button key={side} type="button" aria-pressed={on} onClick={() => { tap(); setFlipped(side === "Back"); }} className={cx("t-label-m min-h-11 rounded-full transition-[background,color,box-shadow] duration-200", on ? "bg-bg-surface text-text-primary shadow-[0_1px_3px_rgba(8,26,48,0.16)]" : "text-text-secondary")}>{side}</button>;
          })}
        </div>

        {/* Card actions: labelled round buttons. */}
        <div className="grid grid-cols-3 gap-2" data-card-actions>
          <CardAction icon="qr-code" label="Show QR" onClick={() => { tap(); qr.current?.showModal(); }} disabled={!d.passport} hint={d.passport ? undefined : "After your Passport is live"} />
          {d.passport ? <ShareAction title={`${d.name} · BECCI Digital Passport`} url={d.passport.url} /> : <CardAction icon="share" label="Share" disabled hint="After your Passport is live" />}
          <CardAction icon="download" label="Print" onClick={print} />
        </div>
        {!d.passport && <p className="t-body-s -mt-2 text-center text-text-secondary" data-qr-hint>{d.active ? <>QR and sharing open once your Digital Passport is live. <a href="/passport" className="font-medium text-text-accent underline underline-offset-2">Set it up</a></> : "QR and sharing open once your membership is active."}</p>}
      </div>

      <div className="flex min-w-0 flex-col gap-6">{children}</div>
      <p className="sr-only" aria-live="polite">{flipped ? "Showing the reverse of the card." : ""}</p>
    </section>

    {/* QR: full-screen-style bottom sheet with the Passport link QR, large enough to scan across a table. */}
    {d.passport && (
      <dialog ref={qr} className="app-sheet" aria-labelledby="qr-title" onClick={(e) => { if (e.target === e.currentTarget) qr.current?.close(); }} data-qr-sheet>
        <div className="flex flex-col items-center gap-5 px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-border-default" />
          <div className="flex w-full items-center justify-between">
            <h2 id="qr-title" className="t-h3 text-text-primary">Scan to view {d.name.split(" ")[0]}&rsquo;s Passport</h2>
            <button type="button" onClick={() => qr.current?.close()} className="flex size-12 items-center justify-center rounded-full bg-bg-muted text-text-primary" aria-label="Close"><Icon name="x" size={20} /></button>
          </div>
          <div className="w-full max-w-[320px] rounded-[24px] border border-border-subtle bg-white p-5 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: d.passport.qrSvg }} />
          <p className="t-body-s text-center text-text-secondary">The QR opens your public Passport. It shows only what you chose to make public. Membership status is BECCI&rsquo;s record as of {d.asOf}.</p>
        </div>
      </dialog>
    )}

    {/* Print sheet: both faces at ID-1 size (85.6 × 54 mm). Hidden on screen. */}
    <div id="mc-print" className="hidden" aria-hidden>
      <div className="mc-print-face [container-type:inline-size]"><Front d={d} /></div>
      <div className="mc-print-face [container-type:inline-size]"><Back d={d} /></div>
    </div>
    </>
  );
}

function CardAction({ icon, label, onClick, disabled, hint }: { icon: IconName; label: string; onClick?: () => void; disabled?: boolean; hint?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-describedby={hint ? `h-${label}` : undefined}
      className="app-press group flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-border-subtle bg-bg-surface px-2 py-3 disabled:opacity-55" data-card-action={label}>
      <span className="flex size-10 items-center justify-center rounded-full bg-bg-accent-soft text-action-primary group-disabled:bg-bg-muted group-disabled:text-text-tertiary" aria-hidden><Icon name={icon} size={20} /></span>
      <span className="t-label-m text-text-primary">{label}</span>
      {hint && <span id={`h-${label}`} className="sr-only">{hint}</span>}
    </button>
  );
}

function ShareAction({ title, url }: { title: string; url: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); }
    } catch { /* cancelled */ }
  };
  return <CardAction icon={done ? "check" : "share"} label={done ? "Copied" : "Share"} onClick={share} />;
}
