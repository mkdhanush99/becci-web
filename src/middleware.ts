// Host-based entry points for the one shared app:
//   member.becci.in  → member portal (/dashboard; sign-in when signed out)
//   admin.becci.in   → admin portal (/admin; admin sign-in when signed out)
// Any other host (local, staging) behaves as before. The public site becci.in is a separate deployment.
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PAGES = ["/about", "/membership", "/leadership", "/wings", "/events", "/news", "/schemes", "/knowledge", "/contact"];

export function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const { pathname } = req.nextUrl;
  const portal = host.startsWith("admin.") ? "/admin" : host.startsWith("member.") ? "/dashboard" : null;
  if (!portal) return NextResponse.next();
  if (pathname === "/") return NextResponse.redirect(new URL(portal, req.url));
  // Marketing pages live on becci.in only.
  if (PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.redirect(`https://becci.in${pathname}`);
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|api/|favicon|.*\\.(?:svg|png|jpg|jpeg|ico|webp|js|css|txt|json|webmanifest)$).*)"] };
