// robots.txt with a Content-Signal policy (contentsignals.org). Admin host: nothing may be crawled.
// Member host: only the public pages are crawlable; everything behind sign-in is disallowed.
import { isAdminHost, siteOrigin } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET() {
  const body = (await isAdminHost())
    ? "User-agent: *\nDisallow: /\n"
    : [
        "# BECCI Digital Passport — member portal. Member records are private.",
        "User-agent: *",
        "Content-Signal: search=yes, ai-input=yes, ai-train=no",
        "Allow: /sign-in",
        "Allow: /register",
        "Allow: /privacy",
        "Allow: /terms",
        "Allow: /llms.txt",
        "Allow: /sitemap.xml",
        "Disallow: /",
        "",
        `Sitemap: ${await siteOrigin()}/sitemap.xml`,
        "",
      ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
