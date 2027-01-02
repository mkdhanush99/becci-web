// Invite people to BECCI: the member's own link, share buttons, a QR code and who joined through it.
// Every member can invite (free, Affiliate, Associate and Biz Connect).
import type { Metadata } from "next";
import QRCode from "qrcode";
import { requireMember } from "@/lib/auth";
import { myReferrals } from "@/lib/member-referral";
import { Card, KpiRow, MemberPage, StatusPill } from "@/design/ui";
import { ShareLink } from "./ShareLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invite to BECCI" };

const d2 = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function Refer() {
  const m = await requireMember();
  const r = await myReferrals(m.id);
  const qr = await QRCode.toDataURL(r.link, { margin: 1, width: 320, color: { dark: "#0b1b33", light: "#ffffff" } });
  return (
    <MemberPage crumb="My BECCI" title="Invite to BECCI" wide
      lead="Share your invite link. People who open it can join free with just their name and mobile number, and you can see who joined.">
      <div className="flex flex-col gap-8">
        <KpiRow items={[
          { label: "Link opens", value: r.opens, note: "once per person a day" },
          { label: "Joined", value: r.joined },
          { label: "Became paid members", value: r.paid },
        ]} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
          <Card as="section" aria-labelledby="ref-share" className="flex flex-col gap-4 p-5">
            <h2 id="ref-share" className="t-h4 text-text-primary">Your invite link</h2>
            <ShareLink link={r.link} first={m.name.split(/\s+/)[0]} />
          </Card>
          <Card as="section" aria-labelledby="ref-qr" className="flex flex-col items-center gap-3 p-5">
            <h2 id="ref-qr" className="t-label-m self-start text-text-secondary">QR code</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code for your invite link" width={180} height={180} className="rounded-ds-md" data-ref-qr />
            <a href={qr} download="becci-invite-qr.png" className="t-label-m text-text-accent hover:underline">Download QR</a>
          </Card>
        </div>
        <section aria-labelledby="ref-people" className="flex flex-col gap-3">
          <h2 id="ref-people" className="t-h4 text-text-primary">People who joined</h2>
          {!r.rows.length ? <p className="t-body-s text-text-secondary">No one yet. Share your link on WhatsApp or in your business groups.</p> : (
            <ul className="divide-y divide-border-subtle rounded-ds-lg border border-border-default bg-bg-surface" data-ref-people>
              {r.rows.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="t-body-m min-w-0 flex-1 truncate text-text-primary">{p.name}</span>
                  <span className="t-caption text-text-secondary">Joined {d2(p.joined)}</span>
                  <StatusPill tone={p.paid ? "success" : "neutral"}>{p.level}</StatusPill>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </MemberPage>
  );
}
