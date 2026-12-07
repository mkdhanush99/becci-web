// Organisation JSON-LD plus a plain footer with about, contact and legal links, for the public entry pages
// of the member portal. Text links and mailto:/tel: keep the contact details machine-readable.
import { ORG } from "@/lib/org";
import { PUBLIC_SITE, orgJsonLd, siteOrigin, tel } from "@/lib/agent";

export async function OrgJsonLd({ path, title, desc }: { path: string; title: string; desc: string }) {
  const data = orgJsonLd(await siteOrigin(), { path, title, desc });
  // JSON.stringify output with "<" escaped cannot close the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function PortalFooter({ tone = "light" }: { tone?: "light" | "dark" }) {
  const link = tone === "dark" ? "text-text-on-inverse hover:underline" : "text-text-accent hover:underline";
  const muted = tone === "dark" ? "text-text-on-inverse-muted" : "text-text-secondary";
  return (
    <footer className={`t-caption flex flex-col gap-2 px-6 py-6 ${muted}`} aria-label="About BECCI">
      <nav aria-label="BECCI information" className="flex flex-wrap gap-x-4 gap-y-1">
        <a href={`${PUBLIC_SITE}/about`} className={link}>About BECCI</a>
        <a href={`${PUBLIC_SITE}/contact`} className={link}>Contact</a>
        <a href="/terms" className={link}>Terms of Membership</a>
        <a href="/privacy" className={link}>Privacy Policy</a>
      </nav>
      <p>
        {ORG.name} · <a href={`mailto:${ORG.email}`} className={link}>{ORG.email}</a> · <a href={`tel:${tel}`} className={link}>{tel}</a>
      </p>
    </footer>
  );
}
