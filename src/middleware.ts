// Host-based entry points for the one shared app:
//   member.becci.in  → member portal (/dashboard; register / sign in when signed out)
//   admin.becci.in   → admin portal (/admin; admin sign-in when signed out)
// Any other host (local, staging) behaves as before. The public site becci.in is a separate deployment.
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PAGES = ["/about", "/membership", "/leadership", "/wings", "/events", "/news", "/schemes", "/knowledge", "/contact"];

export function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const { pathname } = req.nextUrl;
  const portal = host.startsWith("admin.") ? "/admin" : host.startsWith("member.") ? "/dashboard" : null;
  // The admin console layout needs the path to apply role checks to operations pages.
  const pass = () => { const h = new Headers(req.headers); h.set("x-pathname", pathname); return NextResponse.next({ request: { headers: h } }); };
  // Agents asking for Markdown get the portal summary instead of the HTML sign-in page.
  if (!host.startsWith("admin.") && ["/", "/sign-in", "/register"].includes(pathname) && /\btext\/markdown\b/i.test(req.headers.get("accept") ?? "")) {
    const res = NextResponse.rewrite(new URL("/index.md", req.url)); res.headers.set("Vary", "Accept"); return res;
  }
  if (!portal) return pass();
  // member.becci.in opens on register / sign in when signed out, the dashboard when signed in.
  if (pathname === "/") return NextResponse.redirect(new URL(portal === "/dashboard" && !req.cookies.get("becci_session") ? "/register" : portal, req.url));
  // Marketing pages live on becci.in only.
  if (PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.redirect(`https://becci.in${pathname}`);
  return pass();
}

export const config = { matcher: ["/((?!_next/|api/|favicon|.*\\.(?:svg|png|jpg|jpeg|ico|webp|js|css|txt|json|webmanifest)$).*)"] };
