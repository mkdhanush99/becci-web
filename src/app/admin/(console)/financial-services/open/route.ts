// Opens BECCI's own IndiaSales dashboard (leads and sales) for an admin. The access token appears only in the
// Location header of the 303; it is never logged or stored.
import { NextResponse } from "next/server";
import { audit, getAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { partnerDashboardLink } from "@/lib/gromo";
import { sameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.url; // behind the host proxy req.url can be internal
  if (!sameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });
  const a = await getAdmin();
  if (!a || !canAct(a.adminRole, "operations") || !a.scope.national) return NextResponse.redirect(new URL("/admin/sign-in", origin), 303);
  const r = await partnerDashboardLink(a.id);
  if (!r.ok) return NextResponse.redirect(new URL(`/admin/financial-services?e=${r.reason}`, origin), 303);
  await audit(a.id, "finance.partner-dashboard", "gromo");
  const res = NextResponse.redirect(r.url, 303);
  res.headers.set("cache-control", "no-store");
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
