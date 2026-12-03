// Figma Q1 · Send an enquiry (39:994 desktop, 21:656 mobile). Public; the member's contact details stay private.
import type { Metadata } from "next";
import Link from "next/link";
import { getMember } from "@/lib/auth";
import { getPassportView } from "@/lib/passport";
import { Icon } from "@/design/ui";
import { MembersOnlyGate, NotAvailable, PublicShell } from "@/design/passport/PassportDocument";
import { EnquiryForm } from "./EnquiryForm";
import { sendEnquiry } from "./actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ about?: string }> };
export const metadata: Metadata = { title: "Send an enquiry · BECCI Digital Passport", robots: { index: false, follow: false } };

export default async function EnquirePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const viewer = await getMember();
  const r = await getPassportView(slug);
  if (r.kind === "members-only") return <PublicShell signedIn={!!viewer}><MembersOnlyGate next={`/p/${slug}`} /></PublicShell>;
  if (r.kind === "not-available" || r.view.status !== "live" || !r.view.enquiryHref) return <PublicShell signedIn={!!viewer}><NotAvailable /></PublicShell>;
  const v = r.view;
  const items = (v.catalogue?.items ?? []).map((x) => x.name);
  const askedAbout = (await searchParams).about ?? "";
  const about = items.includes(askedAbout) ? askedAbout : "";
  const first = v.person.name.split(" ")[0];
  const to = [v.person.name, v.enterprise?.name].filter(Boolean).join(" · ");
  return (
    <PublicShell signedIn={!!viewer} skipLabel="Skip to the enquiry form">
      <main className="mx-auto flex max-w-[960px] flex-col gap-6 px-4 py-8 md:px-8 lg:flex-row-reverse lg:items-start lg:gap-10 lg:py-12">
        <aside className="flex flex-col gap-3 rounded-ds-lg bg-bg-inverse p-6 text-text-on-inverse lg:sticky lg:top-6 lg:w-[300px] lg:shrink-0">
          <p className="t-overline text-text-on-inverse-muted">You are contacting</p>
          <p className="t-display-m">{v.person.name}</p>
          <p className="t-body-s text-text-on-inverse-muted">{[v.person.headline, v.person.place].filter(Boolean).join(" · ")}</p>
          <p className="t-body-s text-text-on-inverse-muted">Their phone and email stay private. BECCI delivers your message; they decide how to reply.</p>
          <Link href={`/p/${slug}`} className="t-label-m mt-1 flex min-h-11 items-center gap-1 text-text-on-inverse hover:underline"><Icon name="arrow-left" size={16} />Back to {first}&apos;s Passport</Link>
        </aside>
        <section aria-labelledby="enq-h" className="min-w-0 flex-1 rounded-ds-lg border border-border-default bg-bg-surface p-5 md:p-8">
          <h1 id="enq-h" className="t-display-m mb-4 text-text-primary">Send an enquiry</h1>
          {r.owner
            ? <p className="t-body-m text-text-secondary">This is your own Passport. Enquiries people send you are in <Link href="/enquiries" className="font-medium text-text-accent hover:underline">Enquiries</Link>.</p>
            : <EnquiryForm action={sendEnquiry.bind(null, slug)} to={to} about={about} items={items} defaults={{ name: viewer?.role === "member" ? viewer.name : "", email: viewer?.role === "member" ? viewer.email : "" }} />}
        </section>
      </main>
    </PublicShell>
  );
}
