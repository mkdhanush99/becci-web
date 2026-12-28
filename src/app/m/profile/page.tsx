// Mobile Profile tab: the membership card is the hero (navy card on the light page), then membership facts,
// documents with their real state, account links. Unfinished features are labelled Pending, never shown as working.
import type { Metadata } from "next";
import Link from "next/link";
import { Award, Bell, BookUser, ChevronRight, IdCard, Languages, LifeBuoy, LogOut, ShieldCheck, UserRoundPen } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { TopBar } from "@/mobile/TopBar";
import { Pass } from "@/mobile/Pass";
import { passFor, shell } from "@/mobile/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

type Row = { href: string; label: string; note?: string; tone?: "ok" | "muted"; Icon: typeof IdCard; well: string };

function List({ rows, label }: { rows: Row[]; label: string }) {
  return (
    <ul className="group mt-3" aria-label={label}>
      {rows.map(({ href, label, note, tone, Icon, well }) => (
        <li key={href}><Link href={href} className="row press">
          <span className={`grid size-10 shrink-0 place-items-center rounded-[12px] ${well}`}><Icon size={20} strokeWidth={1.9} aria-hidden /></span>
          <span className="min-w-0 flex-1 font-medium">{label}</span>
          {note && <span className={`mx-pill ${tone === "ok" ? "mx-pill-ok" : "mx-pill-muted"}`}>{note}</span>}
          <ChevronRight size={20} className="shrink-0 text-[#5E6878]" aria-hidden />
        </Link></li>
      ))}
    </ul>
  );
}

export default async function MobileProfile() {
  const m = await requireMember();
  const [sh, pass] = await Promise.all([shell(m), passFor(m)]);
  const facts: [string, string][] = [
    ["Plan", pass.plan], ["Status", pass.status], ["Valid", pass.validity],
    ...(pass.since ? [["Member since", pass.since] as [string, string]] : []),
  ];
  const documents: Row[] = [
    { href: "/profile/card", label: "Membership card and QR", Icon: IdCard, well: "well-blue" },
    { href: "/certificate", label: "Certificate", note: pass.certificate ? "Issued" : "Not issued", tone: pass.certificate ? "ok" : "muted", Icon: Award, well: "well-gold" },
    { href: "/verification", label: "KYC and KYB", note: pass.verified ? "Verified" : "Not verified", tone: pass.verified ? "ok" : "muted", Icon: ShieldCheck, well: "well-blue" },
    { href: "/passport", label: "Digital Passport", note: pass.passportLive ? "Live" : "Not live", tone: pass.passportLive ? "ok" : "muted", Icon: BookUser, well: "well-sand" },
  ];
  const account: Row[] = [
    { href: "/m/profile/edit", label: "Edit profile and photo", Icon: UserRoundPen, well: "well-sand" },
    { href: "/m/notifications", label: "Notifications", note: sh.unread ? `${sh.unread > 99 ? "99+" : sh.unread} unread` : undefined, Icon: Bell, well: "well-sand" },
    { href: "/settings", label: "Settings and sign out", Icon: LogOut, well: "well-sand" },
  ];

  return (
    <>
      <TopBar title="Profile" {...sh} />
      <div className="stagger">
        <section className="gutter pt-2" aria-labelledby="pf-h">
          <h1 id="pf-h" className="serif text-[30px] leading-[36px]">Profile</h1>
          <div className="mt-5" data-profile-card><Pass d={pass} /></div>
        </section>

        <section className="gutter mt-8" aria-labelledby="mem-h" data-profile-facts>
          <div className="sec-h"><h2 id="mem-h">Membership</h2></div>
          <dl className="group mt-3">
            {facts.map(([k, v]) => <div key={k} className="row"><dt className="flex-1 text-[#4A5568]">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}
          </dl>
        </section>

        <section className="gutter mt-8" aria-labelledby="doc-h" data-profile-documents>
          <div className="sec-h"><h2 id="doc-h">Documents and identity</h2></div>
          <List rows={documents} label="Documents and identity" />
        </section>

        <section className="gutter mt-8" aria-labelledby="acc-h">
          <div className="sec-h"><h2 id="acc-h">Account</h2></div>
          <List rows={account} label="Account" />
        </section>

        <section className="gutter mt-8" aria-labelledby="soon-h" data-profile-pending>
          <div className="sec-h"><h2 id="soon-h">Coming later</h2></div>
          <dl className="group mt-3">
            {([["Telugu language", Languages], ["Support contact", LifeBuoy]] as const).map(([k, Icon]) => (
              <div key={k} className="row">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] well-sand"><Icon size={20} strokeWidth={1.9} aria-hidden /></span>
                <dt className="flex-1 font-medium">{k}</dt><dd className="mx-pill mx-pill-warn">Pending</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
