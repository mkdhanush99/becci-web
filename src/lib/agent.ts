// Machine-readable description of the member portal for crawlers and AI agents (robots.txt, sitemap, llms.txt,
// Markdown homepage, JSON-LD). Public facts only: organisation details from ORG, public pages only.
import { headers } from "next/headers";
import { ORG } from "./org";

export const PUBLIC_SITE = "https://becci.in";

/** Absolute origin of the host serving this request (member.becci.in in production). */
export async function siteOrigin() {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (host && !host.startsWith("localhost") && !host.startsWith("127.")) return `https://${host}`;
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
export const isAdminHost = async () => ((await headers()).get("x-forwarded-host") ?? (await headers()).get("host") ?? "").startsWith("admin.");

/** Public pages agents may read on the member host. */
export const PUBLIC_ROUTES = [
  { path: "/sign-in", title: "Sign in", desc: "Members sign in with a one-time code sent to their registered mobile number." },
  { path: "/register", title: "Create your Digital Passport", desc: "Register for BECCI membership and create a Digital Business Passport." },
  { path: "/privacy", title: "Privacy Policy", desc: "How BECCI handles member data." },
  { path: "/terms", title: "Terms of Membership", desc: "Terms that apply to BECCI members." },
];

export const tel = `+91${ORG.phone}`;
export const sameAs = () => [PUBLIC_SITE, ...Object.values(ORG.social).filter((u) => /^https:\/\//.test(u))];

export function orgJsonLd(origin: string, page: { path: string; title: string; desc: string }) {
  const orgId = `${PUBLIC_SITE}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NGO",
        "@id": orgId,
        name: ORG.name,
        alternateName: ORG.short,
        description: "A Section 8 non-profit company advancing entrepreneurship and enterprise among OBC/BC communities.",
        slogan: ORG.tagline,
        url: PUBLIC_SITE,
        logo: `${origin}/brand/becci-logo-navy.png`,
        email: ORG.email,
        telephone: tel,
        identifier: { "@type": "PropertyValue", propertyID: "CIN", value: ORG.cin },
        address: { "@type": "PostalAddress", streetAddress: "H No. 1-10-176, AltF Green Tower, Main Road, Begumpet", addressLocality: "Hyderabad", addressRegion: "Telangana", postalCode: "500016", addressCountry: "IN" },
        contactPoint: [{ "@type": "ContactPoint", contactType: "member support", email: ORG.email, telephone: tel, areaServed: "IN", availableLanguage: ["en", "te", "hi"] }],
        sameAs: sameAs(),
      },
      { "@type": "WebSite", "@id": `${origin}/#website`, name: "BECCI Digital Passport — member portal", url: origin, publisher: { "@id": orgId }, inLanguage: "en-IN" },
      { "@type": "WebPage", "@id": `${origin}${page.path}`, url: `${origin}${page.path}`, name: page.title, description: page.desc, isPartOf: { "@id": `${origin}/#website` }, about: { "@id": orgId } },
    ],
  };
}

export function portalMarkdown(origin: string) {
  return `# BECCI Digital Passport — member portal

> ${ORG.name} (${ORG.short}) is a Section 8 non-profit company in Hyderabad, Telangana, advancing entrepreneurship among OBC/BC communities. ${ORG.tagline}.

This site (${origin}) is the members-only portal. Members sign in with a one-time code to manage their Digital Business Passport, referrals, requirements, invoices, meetings and events. Member records are private and are not available to crawlers or agents.

## Public pages

${PUBLIC_ROUTES.map((r) => `- [${r.title}](${origin}${r.path}): ${r.desc}`).join("\n")}

## About BECCI

- [About BECCI](${PUBLIC_SITE}/about)
- [Membership](${PUBLIC_SITE}/membership)
- [Events](${PUBLIC_SITE}/events)
- [Contact](${PUBLIC_SITE}/contact)

## Contact

- Email: [${ORG.email}](mailto:${ORG.email})
- Phone: [${tel}](tel:${tel})
- Office: ${ORG.address}
- CIN: ${ORG.cin}

## Usage

Search indexing of the public pages above is allowed. Use of this site's content for AI model training is not permitted (see /robots.txt).
`;
}
