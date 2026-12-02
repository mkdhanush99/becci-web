// Figma S2 / S3 / S2-Pr — the shareable Passport at /p/{slug}. Public route outside the member shell.
// The audience (public or BECCI member) is decided on the server from the session; the view is filtered before rendering.
import type { Metadata } from "next";
import Link from "next/link";
import { getMember } from "@/lib/auth";
import { getPassportView, publicPdfAllowed } from "@/lib/passport";
import { Icon } from "@/design/ui";
import { ShareButton } from "@/design/ShareButton";
import { MembersOnlyGate, NotAvailable, PassportFooter, PassportHeader, PassportSections, PublicTopBar } from "@/design/passport/PassportDocument";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ as?: string }> };

// Not indexed until BECCI decides on search-engine indexing.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getPassportView((await params).slug);
  const robots = { index: false, follow: false };
  if (r.kind !== "view" || r.view.status !== "live") return { title: "BECCI Digital Passport", robots };
  return { title: `${r.view.person.name} · BECCI Digital Passport`, description: r.view.person.headline, robots, openGraph: { title: `${r.view.person.name} · BECCI Digital Passport`, description: r.view.person.headline } };
}

export default async function PassportPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const as = (await searchParams).as === "member" ? "member" : "public";
  const viewer = await getMember();
  const first = await getPassportView(slug);
  // Owner preview: the owner may look at either filtered view of their own Passport.
  const r = first.kind === "view" && first.owner ? await getPassportView(slug, { preview: as }) : first;

  if (r.kind === "members-only") return <Shell signedIn={!!viewer}><MembersOnlyGate next={`/p/${slug}`} /></Shell>;
  if (r.kind === "not-available") return <Shell signedIn={!!viewer}><NotAvailable /></Shell>;
  const v = r.view;
  const pdf = (await publicPdfAllowed(slug)) && v.status === "live";

  return (
    <Shell signedIn={!!viewer}>
      {r.owner && (
        <div className="border-b border-border-default bg-bg-accent-soft">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 md:px-8 py-3 sm:flex-row sm:items-center sm:justify-between xl:px-0">
            <p className="t-body-s flex items-center gap-2 text-text-primary"><Icon name="eye" size={18} className="text-text-accent" />
              {v.status === "live" ? `Your Passport as ${as === "member" ? "a signed-in BECCI member" : "the public"} sees it.` : "Your Passport is not visible to others right now — visitors see a “not available” page."}
            </p>
            <div className="flex flex-wrap gap-4">
              <Link href={`/p/${slug}?as=${as === "member" ? "public" : "member"}`} className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">View as {as === "member" ? "public" : "BECCI member"}</Link>
              <Link href="/passport" className="t-label-m flex min-h-11 items-center text-text-accent hover:underline">Back to Passport</Link>
            </div>
          </div>
        </div>
      )}
      <PassportHeader view={v} />
      <main className="mx-auto flex max-w-[1200px] flex-col gap-14 px-4 md:px-8 py-12 lg:flex-row lg:items-start lg:justify-between lg:gap-16 xl:px-0 lg:py-14">
        <div className="min-w-0 flex-1 lg:max-w-[776px]">
          {v.sections.length ? <PassportSections view={v} /> : <p className="t-body-m text-text-secondary">This member has not shared any details yet.</p>}
        </div>
        <aside aria-labelledby="share-h" className="flex w-full flex-col gap-4 border-t border-border-default pt-10 lg:sticky lg:top-6 lg:w-[360px] lg:border-0 lg:pt-0">
          <h2 id="share-h" className="t-display-m text-text-primary max-md:text-[24px] max-md:leading-[32px] lg:sr-only">Share this Passport</h2>
          {v.enquiryHref && (
            <div className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-6">
              <h2 className="t-h3 text-text-primary">Get in touch</h2>
              <p className="t-body-s text-text-secondary">{v.person.name.split(" ")[0]}’s phone and email are not shown. Your message is delivered through BECCI and they choose how to reply.</p>
              <Link href={v.enquiryHref} className="t-label-m inline-flex min-h-12 items-center justify-center gap-2 rounded-ds-md bg-action-primary px-6 text-text-on-inverse hover:bg-action-primary-hover">Send an enquiry<Icon name="arrow-right" size={18} /></Link>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <ShareButton title={`${v.person.name} · BECCI Digital Passport`} url={v.url} label="Share link" />
            {pdf
              ? <a href={`/p/${slug}/pdf`} className="t-label-m inline-flex min-h-11 items-center justify-center gap-2 rounded-ds-md border border-border-strong bg-bg-surface px-4 text-text-primary hover:bg-bg-muted"><Icon name="download" size={18} />Save PDF</a>
              : <span />}
          </div>
          <div className="flex items-center gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 lg:hidden">
            <div className="size-24 shrink-0 [&>svg]:size-full" role="img" aria-label="QR code for this Passport link" dangerouslySetInnerHTML={{ __html: v.qrSvg }} />
            <p className="t-caption break-all text-text-secondary">{v.url.replace(/^https?:\/\//, "")}</p>
          </div>
        </aside>
      </main>
      <PassportFooter />
    </Shell>
  );
}

function Shell({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  return (
    <div className="bdp flex min-h-screen flex-col bg-bg-page">
      <a href="#passport-main" className="t-label-m sr-only z-50 rounded-ds-md bg-bg-surface px-4 py-3 text-text-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-2">Skip to the Passport</a>
      <PublicTopBar signedIn={signedIn} /><div id="passport-main" tabIndex={-1} className="flex-1 outline-none">{children}</div>
    </div>
  );
}
