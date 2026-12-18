// Figma Q1 · Enquiry sent (39:1071 desktop, 21:735 mobile).
import type { Metadata } from "next";
import Link from "next/link";
import { getMember } from "@/lib/auth";
import { getPassportView } from "@/lib/passport";
import { Icon } from "@/design/ui";
import { PublicShell } from "@/design/passport/PassportDocument";

export const metadata: Metadata = { title: "Enquiry sent · BECCI Digital Passport", robots: { index: false, follow: false } };

export default async function EnquirySent({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ref?: string }> }) {
  const { slug } = await params;
  const ref = (await searchParams).ref ?? "";
  const r = await getPassportView(slug);
  const name = r.kind === "view" ? r.view.person.name.split(" ")[0] : "The member";
  return (
    <PublicShell signedIn={!!(await getMember())}>
      <div className="flex min-h-[calc(100svh-56px)] flex-col items-center bg-bg-inverse px-4 pt-24 text-center text-text-on-inverse md:pt-32">
        <span className="flex size-16 items-center justify-center rounded-full border border-signature-gold"><Icon name="check" size={28} /></span>
        <h1 className="t-display-m mt-6">Enquiry sent</h1>
        <p className="t-body-m mt-3 max-w-[460px] text-text-on-inverse-muted">{name} will see it in their BECCI inbox. If they reply, it comes to the email address you gave.</p>
        {/^ENQ-\d{4}-\d{6}$/.test(ref) && <p className="t-body-s mt-4 text-text-on-inverse-muted">Reference <span className="font-medium tabular-nums text-text-on-inverse">{ref}</span></p>}
        <Link href={`/p/${slug}`} className="t-label-m mt-8 inline-flex min-h-12 items-center rounded-ds-md bg-bg-surface px-6 text-text-primary hover:bg-bg-muted">Back to Passport</Link>
      </div>
    </PublicShell>
  );
}
