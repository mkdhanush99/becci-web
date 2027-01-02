"use client";
// The membership pass: an ID-1 card at the top of Home. Tap opens the full pass in a sheet. Real data only:
// the verified tick shows only when the backend reports KYC as verified. MOBILE-DESIGN.md §7.
import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, ChevronRight, FileBadge, QrCode } from "lucide-react";
import { Sheet } from "./Sheet";
import { Face } from "./TopBar";

export type PassData = {
  name: string; avatar: string | null; number: string | null; plan: string; validity: string; status: string; active: boolean;
  verified: boolean; since: string | null; passportLive: boolean; certificate: boolean;
};

/** The full ID-1 card face. Decorative container; the parent supplies the accessible name. */
function CardFace({ d }: { d: PassData }) {
  return (
    <span className="absolute inset-0 flex flex-col justify-between p-[6.5cqw]">
      <span className="flex items-center justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.svg" alt="" className="h-[6.4cqw] w-auto" />
        <span className="over text-[#C6A15B]" style={{ fontSize: "3.2cqw", letterSpacing: ".16em" }}>{d.active ? "Member" : "Applicant"}</span>
      </span>
      <span className="flex items-center gap-[4cqw]">
        <Face name={d.name} src={d.avatar} size={56} ring />
        <span className="flex min-w-0 flex-col">
          <span className="serif flex items-center gap-1.5 truncate" style={{ fontSize: "7cqw", lineHeight: 1.15 }}>
            <span className="truncate">{d.name}</span>
            {d.verified && <BadgeCheck className="shrink-0 text-[#C6A15B]" style={{ width: "5.6cqw", height: "5.6cqw" }} aria-label="Identity verified" />}
          </span>
          <span className="truncate text-[#AAB8C8]" style={{ fontSize: "3.6cqw" }}>{d.plan}</span>
        </span>
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="flex flex-col">
          <span className="over text-[#AAB8C8]" style={{ fontSize: "2.8cqw" }}>Membership no.</span>
          <span className="num whitespace-nowrap font-medium tracking-[.06em]" style={{ fontSize: "5.2cqw" }}>{d.number ?? "Not issued yet"}</span>
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap" style={{ fontSize: "3.6cqw" }}>
          <span className={`size-2 rounded-full ${d.active ? "bg-[#4FBF8A]" : "bg-[#C6A15B]"}`} aria-hidden />{d.status}
        </span>
      </span>
    </span>
  );
}

/** Membership pass. `compact` (Home) shows identity in one row; the full card is in the sheet. */
export function Pass({ d, compact = false }: { d: PassData; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const label = `Membership pass. ${d.name}. ${d.number ?? "Number not issued yet"}. ${d.status}. Open the full pass.`;
  return (
    <>
      {compact ? (
        <button type="button" className="pass-strip press rise" onClick={() => setOpen(true)} aria-haspopup="dialog" data-pass aria-label={label}>
          <Face name={d.name} src={d.avatar} size={52} ring />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1.5 text-[17px] font-semibold leading-6">
              <span className="truncate">{d.name}</span>
              {d.verified && <BadgeCheck size={18} className="shrink-0 text-[#C6A15B]" aria-label="Identity verified" />}
            </span>
            <span className="num truncate text-[15px] tracking-[.04em] text-[#D6DEE8]">{d.number ?? "Number not issued yet"}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#AAB8C8]">
              <span className={`size-2 shrink-0 rounded-full ${d.active ? "bg-[#4FBF8A]" : "bg-[#C6A15B]"}`} aria-hidden />
              <span className="truncate">{d.status} · {d.plan}</span>
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-center gap-1 text-[12px] font-semibold text-[#C6A15B]"><QrCode size={24} strokeWidth={1.75} aria-hidden />Card</span>
        </button>
      ) : (
        <button type="button" className="pass press rise" onClick={() => setOpen(true)} aria-haspopup="dialog" data-pass aria-label={label}>
          <CardFace d={d} />
        </button>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Your membership">
        {compact && <div className="pass mb-5" role="img" aria-label={label}><CardFace d={d} /></div>}
        <dl className="group mb-4">
          {[
            ["Member", d.name],
            ["Membership no.", d.number ?? "Not issued yet"],
            ["Plan", d.plan],
            ["Valid", d.validity],
            ["Status", d.status],
            ...(d.since ? [["Member since", d.since]] : []),
            ["Identity (KYC)", d.verified ? "Verified" : "Not verified yet"],
          ].map(([k, v]) => (
            <div key={k} className="row min-h-[52px]"><dt className="flex-1 text-[15px] text-[#4A5568]">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>
          ))}
        </dl>
        <div className="group">
          <Link prefetch={false} href="/profile/card" className="row press"><QrCode size={22} strokeWidth={1.75} className="text-[#174A78]" aria-hidden /><span className="flex-1 font-medium">{d.passportLive ? "Show my QR and card" : "Open my card"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>
          <Link prefetch={false} href="/certificate" className="row press"><FileBadge size={22} strokeWidth={1.75} className="text-[#174A78]" aria-hidden /><span className="flex-1 font-medium">{d.certificate ? "Membership certificate" : "Certificate (after activation)"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>
        </div>
      </Sheet>
    </>
  );
}
