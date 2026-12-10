// Hand-off to GroMo IndiaSales. Signed-in active members only, same-origin form post, explicit consent.
// The IndiaSales access token appears only in the Location header of the 303; it is never logged or stored.
import { NextResponse } from "next/server";
import { audit, getMember } from "@/lib/auth";
import { gromoHandoff } from "@/lib/gromo";
import { sameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const back = (req: Request, q: string) => NextResponse.redirect(new URL(`/financial-services?${q}`, req.url), 303);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });
  const me = await getMember();
  if (!me) return NextResponse.redirect(new URL("/sign-in", req.url), 303);
  if (me.status !== "ACTIVE") return back(req, "e=membership");
  const form = await req.formData().catch(() => null);
  if (form?.get("consent") !== "yes") return back(req, "e=consent");
  const r = await gromoHandoff(me, new Date());
  if (!r.ok) return back(req, `e=${r.reason}`);
  await audit(me.id, "partner.gromo.handoff", me.id);
  const res = NextResponse.redirect(r.url, 303);
  res.headers.set("cache-control", "no-store");
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
