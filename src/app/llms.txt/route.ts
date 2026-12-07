import { isAdminHost, portalMarkdown, siteOrigin } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET() {
  if (await isAdminHost()) return new Response("Not found", { status: 404 });
  return new Response(portalMarkdown(await siteOrigin()), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
