// Mobile Profile tab: the membership pass and links to identity, certificate and settings. Full redesign is the next phase.
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { TopBar } from "@/mobile/TopBar";
import { Pass } from "@/mobile/Pass";
import { passFor, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

export default async function MobileProfile() {
  const m = await requireMember();
  const [sh, pass] = await Promise.all([shell(m), passFor(m)]);
  const rows = [["/profile/card", "Membership card and QR"], ["/certificate", "Certificate"], ["/verification", "Verification (KYC and KYB)"], ["/passport", "Digital Passport"], ["/profile", "Edit profile"], ["/settings", "Settings and sign out"]];
  return (
    <>
      <TopBar title="Profile" {...sh} />
      <section className="gutter pt-2">
        <h1 className="serif text-[30px] leading-[36px]">Profile</h1>
        <div className="mt-5"><Pass d={pass} /></div>
        <ul className="group mt-6">{rows.map(([href, label]) => <li key={href}><Link href={href} className="row press"><span className="flex-1 font-medium">{label}</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link></li>)}</ul>
        <dl className="group mt-6">
          {[["Telugu language", "Pending"], ["Support contact", "Pending"]].map(([k, v]) => <div key={k} className="row"><dt className="flex-1">{k}</dt><dd className="rounded-full bg-[#F6EEDB] px-2.5 py-0.5 text-[13px] font-medium text-[#8A6516]">{v}</dd></div>)}
        </dl>
      </section>
    </>
  );
}
