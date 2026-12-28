// Edit profile in the app: photo (the website's own cropper and upload), then contact, address and privacy.
// Each change uses the website's existing, verified flows (mobile and email changes need an OTP there).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { avatarUrl } from "@/lib/avatar";
import { ProfilePhoto } from "@/design/PhotoCropper";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit profile" };
const VIS: Record<string, string> = { public: "Public", members: "Members only", request: "On request", masked: "Masked", approval: "On approval", private: "Only you" };

export default async function MobileEditProfile() {
  const me = await requireMember();
  const m = await db.member.findUnique({ where: { id: me.id } });
  if (!m) notFound();
  const reg = (() => { try { return JSON.parse(m.data || "{}").reg ?? {}; } catch { return {}; } })() as Record<string, string>;
  const address = [reg.address1, reg.address2, reg.city, reg.district, reg.state, reg.pincode].filter(Boolean).join(", ");
  const rows: { label: string; value: string; note?: string; href: string; action: string }[] = [
    { label: "Mobile", value: m.mobile, note: VIS[m.mobileVis] ?? m.mobileVis, href: "/settings/mobile", action: "Change" },
    { label: "Email", value: m.email || "Not added", note: m.email ? VIS[m.emailVis] ?? m.emailVis : undefined, href: "/settings/email", action: m.email ? "Change" : "Add" },
    { label: "Address", value: address || "Not added", note: "Only you and BECCI officers", href: "/app", action: "Update" },
  ];
  return (
    <div className="pb-6">
      <header className="topbar">
        <Link href="/m/profile" className="iconbtn press -ml-3" aria-label="Profile"><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">Edit profile</span>
      </header>
      <section className="gutter pt-2" aria-labelledby="ep-h">
        <h1 id="ep-h" className="serif text-[30px] leading-[36px]">Edit profile</h1>
        <div className="mx-card mt-5 px-4 py-5" data-edit-photo>
          <h2 className="text-[17px] font-semibold">Photo</h2>
          <p className="mt-1 text-[15px] leading-[22px] text-[#4A5568]">Shown on your membership card and Passport.</p>
          <div className="mt-4"><ProfilePhoto name={m.name} initialUrl={avatarUrl(m.id, m.data)} /></div>
        </div>
        <dl className="group mt-6" data-edit-fields>
          <div className="row"><dt className="w-20 shrink-0 text-[#4A5568]">Name</dt><dd className="min-w-0 flex-1 font-semibold">{m.name}</dd></div>
          {rows.map((r) => (
            <div key={r.label}>
              <Link href={r.href} className="row press">
                <dt className="w-20 shrink-0 text-[#4A5568]">{r.label}</dt>
                <dd className="flex min-w-0 flex-1 flex-col">
                  <span className="break-words font-semibold">{r.value}</span>
                  {r.note && <span className="text-[13px] text-[#5E6878]">{r.note}</span>}
                </dd>
                <span className="flex shrink-0 items-center text-[15px] font-semibold text-[#174A78]">{r.action}<ChevronRight size={18} aria-hidden /></span>
              </Link>
            </div>
          ))}
        </dl>
        <ul className="group mt-6">
          <li><Link href="/settings/privacy" className="row press"><span className="flex-1">Who can see my details</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link></li>
          <li><Link href="/profile?tab=profile" className="row press"><span className="flex-1">Full profile and verification</span><ChevronRight size={18} className="text-[#5E6878]" aria-hidden /></Link></li>
        </ul>
      </section>
    </div>
  );
}
