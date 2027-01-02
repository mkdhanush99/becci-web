"use client";
// The BECCI membership card presentation: a card that rises out of a dark sleeve, settles, catches one pass
// of light, then shows the member's details. The reveal is pure CSS (runs without JavaScript, rests under
// reduced motion); JavaScript only flips the card and prints it.
import { useCallback, useEffect, useState } from "react";
import { Button, Logo, cx } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";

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

export function MembershipCard({ d }: { d: CardData }) {
  const [flipped, setFlipped] = useState(false);
  // Replay: a new key remounts the stage, so its CSS animations run again from the start.
  const [take, setTake] = useState(0);
  const replay = useCallback(() => { setFlipped(false); setTake((t) => t + 1); }, []);
  const flip = useCallback(() => setFlipped((f) => !f), []);

  // Print: only the card (front and back), via the print rules in globals.css.
  const print = useCallback(() => {
    const html = document.documentElement;
    html.classList.add("mc-printing");
    const done = () => { html.classList.remove("mc-printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  }, []);
  useEffect(() => () => document.documentElement.classList.remove("mc-printing"), []);

  return (
    <>
    <section key={take} aria-labelledby="mc-title" className="mc-play w-full max-w-[1320px] overflow-hidden rounded-ds-lg bg-bg-inverse text-text-on-inverse">
      <div className="grid min-h-[min(760px,calc(100svh-112px))] grid-cols-1 items-center gap-10 px-6 py-10 md:px-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6 lg:py-12 xl:px-14">
        {/* Copy */}
        <div className="order-2 flex flex-col gap-5 lg:order-1">
          <p className="mc-copy t-overline text-text-on-inverse-muted" style={{ ["--i" as string]: 0 }}>Membership credential</p>
          <h1 id="mc-title" className="mc-copy t-display-l max-md:text-[30px] max-md:leading-[38px]" style={{ ["--i" as string]: 1 }}>
            {d.active ? "Your BECCI membership card" : "Your BECCI card"}
          </h1>
          <p className="mc-copy t-body-m max-w-[440px] text-text-on-inverse-muted" style={{ ["--i" as string]: 2 }}>{d.statusMsg}</p>
          <div className="mc-copy flex flex-wrap gap-3 pt-2" style={{ ["--i" as string]: 3 }}>
            <Button type="button" variant="secondary" className="!border-transparent" aria-pressed={flipped} onClick={flip} iconLeft="refresh">
              {flipped ? "Show front" : "Show reverse"}
            </Button>
            <Button type="button" variant="secondary" className="!border-transparent" onClick={print} iconLeft="download">Print card</Button>
            <Button type="button" variant="ghost" className="!text-text-on-inverse hover:!bg-bg-inverse-raised motion-reduce:hidden" onClick={replay} iconLeft="refresh">Replay</Button>
            {d.passport && <ShareButton title={`${d.name} · BECCI Digital Passport`} url={d.passport.url} label="Share Passport" />}
          </div>
          <p className="mc-copy font-[family-name:var(--font-serif4)] t-quote text-text-on-inverse-muted" style={{ ["--i" as string]: 4 }}>Building Businesses · Building Bharat</p>
        </div>

        {/* Stage: the card rises out of the sleeve. Overflow is clipped at the sleeve's lower edge. */}
        <div className="mc-stage order-1 flex justify-center lg:order-2">
          <div className="relative flex w-full max-w-[520px] flex-col items-center overflow-hidden px-[4%] pt-8">
            <div className="mc-rise relative z-10 w-full [container-type:inline-size]">
              <button type="button" onClick={flip} aria-pressed={flipped}
                aria-label={`${d.active ? "BECCI membership card" : "BECCI card"} for ${d.name}. ${flipped ? "Showing the reverse; press to show the front." : "Press to show the reverse."}`}
                className="mc-card mc-shadow relative block w-full rounded-[16px] text-left outline-none focus-visible:shadow-[0_0_0_3px_#081A30,0_0_0_5px_#C6A15B]" data-flipped={flipped}>
                <span className="mc-face" aria-hidden={flipped}><Front d={d} /></span>
                <span className="mc-face mc-back" aria-hidden={!flipped}><Back d={d} /></span>
              </button>
            </div>
            {/* Sleeve: the dark holder the card came out of. */}
            <div className="mc-sleeve relative z-20 -mt-1.5 flex h-[clamp(56px,14cqw,76px)] w-[108%] items-center justify-center rounded-b-[22px] rounded-t-[8px] border-t border-signature-gold/50 bg-gradient-to-b from-action-primary to-bg-inverse shadow-[0_-12px_24px_-12px_rgba(0,0,0,0.6)]" aria-hidden>
              <span className="text-[10px] font-semibold uppercase tracking-[0.32em] text-signature-gold/80 sm:text-[11px]">BECCI · Membership</span>
            </div>
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{flipped ? "Showing the reverse of the card." : ""}</p>
    </section>
    {/* Print sheet: both faces at ID-1 size (85.6 × 54 mm). Hidden on screen. */}
      <div id="mc-print" className="hidden" aria-hidden>
        <div className="mc-print-face [container-type:inline-size]"><Front d={d} /></div>
        <div className="mc-print-face [container-type:inline-size]"><Back d={d} /></div>
      </div>

    </>
  );
}
