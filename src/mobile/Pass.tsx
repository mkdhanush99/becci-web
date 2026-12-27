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

export function Pass({ d }: { d: PassData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pass press rise" onClick={() => setOpen(true)} aria-haspopup="dialog" data-pass
        aria-label={`Membership pass. ${d.name}. ${d.number ?? "Number not issued yet"}. ${d.status}. Open the full pass.`}>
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
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Your membership">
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
            <div key={k} className="row min-h-[52px]"><dt className="flex-1 text-[14px] text-[#4A5568]">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>
          ))}
        </dl>
        <div className="group">
          <Link href="/profile/card" className="row press"><QrCode size={22} strokeWidth={1.75} className="text-[#174A78]" aria-hidden /><span className="flex-1 font-medium">{d.passportLive ? "Show my QR and card" : "Open my card"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>
          <Link href="/certificate" className="row press"><FileBadge size={22} strokeWidth={1.75} className="text-[#174A78]" aria-hidden /><span className="flex-1 font-medium">{d.certificate ? "Membership certificate" : "Certificate (after activation)"}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link>
        </div>
      </Sheet>
    </>
  );
}
