// Apply → official portal. Records a "redirect" event for the signed-in member, then sends them to the scheme's
// official link. A redirect does not mean an application was made.
import { NextResponse } from "next/server";
import { getMember } from "@/lib/auth";
import { recordSchemeEvent, redirectTarget, schemeIdOf } from "@/lib/scheme-tracking";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const schemeId = schemeIdOf(decodeURIComponent((await params).id));
  const target = schemeId ? await redirectTarget(schemeId) : null;
  if (!schemeId || !target) return new NextResponse("Not found", { status: 404 });
  const me = await getMember();
  if (me) {
    const u = new URL(req.url);
    await recordSchemeEvent({ memberId: me.id, schemeId, type: "redirect", eventId: u.searchParams.get("e") ?? undefined, source: u.searchParams.get("src") ?? undefined, ua: req.headers.get("user-agent") });
  }
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
