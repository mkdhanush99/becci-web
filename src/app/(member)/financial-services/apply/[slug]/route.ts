// Apply: opens the chosen category on BECCI's IndiaSales storefront. Signed-in members only; only categories an
// admin has switched on. The click is recorded (member id + category) so admins see interest per category.
// Nothing about the member is sent to IndiaSales: the member enters their own details there.
import { NextResponse } from "next/server";
import { audit, getMember } from "@/lib/auth";
import { enabledFinance, isFinanceSlug, storefront } from "@/lib/gromo";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.url; // behind the host proxy req.url can be internal
  const me = await getMember();
  if (!me) return NextResponse.redirect(new URL("/sign-in", origin), 303);
  const { slug } = await params;
  const sf = storefront();
  if (!sf || !isFinanceSlug(slug) || !(await enabledFinance()).includes(slug)) return NextResponse.redirect(new URL("/financial-services", origin), 303);
  await audit(me.id, "finance.apply", slug);
  const res = NextResponse.redirect(`${sf.base}/${slug}`, 303);
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
