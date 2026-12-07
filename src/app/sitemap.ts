import type { MetadataRoute } from "next";
import { PUBLIC_ROUTES, isAdminHost, siteOrigin } from "@/lib/agent";

export const dynamic = "force-dynamic";

// Public pages only. Member Passports (/p/…) stay out until BECCI decides on indexing (they are noindex).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (await isAdminHost()) return [];
  const origin = await siteOrigin();
  return [
    ...PUBLIC_ROUTES.map((r) => ({ url: `${origin}${r.path}`, changeFrequency: "monthly" as const, priority: r.path === "/sign-in" ? 1 : 0.6 })),
    { url: `${origin}/llms.txt`, changeFrequency: "monthly" as const, priority: 0.3 },
  ];
}
