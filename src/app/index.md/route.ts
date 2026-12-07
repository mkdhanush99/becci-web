// Markdown view of the portal's front page, served when an agent sends Accept: text/markdown (see src/middleware.ts).
import { isAdminHost, portalMarkdown, siteOrigin } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET() {
  if (await isAdminHost()) return new Response("Not found", { status: 404 });
  return new Response(portalMarkdown(await siteOrigin()), { headers: { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept", "Cache-Control": "public, max-age=3600" } });
}
