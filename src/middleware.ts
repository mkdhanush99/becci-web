// Host-based entry points for the one shared app:
//   member.becci.in  → member portal (/dashboard; register / sign in when signed out)
//   admin.becci.in   → admin portal (/admin; admin sign-in when signed out)
// Any other host (local, staging) behaves as before. The public site becci.in is a separate deployment.
import { NextResponse, type NextRequest } from "next/server";

// Script policy: only scripts carrying this response's one-time nonce run, and whatever those load (Cashfree's checkout).
// CSP_SCRIPTS: "report" (default) lets the browser only report what it would block, to /api/csp-report; "enforce" blocks;
// "off" sends nothing.
// The enforced header replaces the one from next.config.ts on these pages, so it repeats that one's rules.
const scriptPolicy = (nonce: string) => `object-src 'none'; base-uri 'self'; frame-ancestors 'none'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}; worker-src 'self'; report-uri /api/csp-report`;

const PUBLIC_PAGES = ["/about", "/membership", "/leadership", "/wings", "/events", "/news", "/schemes", "/knowledge", "/contact"];

export function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const { pathname } = req.nextUrl;
  const portal = host.startsWith("admin.") ? "/admin" : host.startsWith("member.") ? "/dashboard" : null;
  // The admin console layout needs the path to apply role checks to operations pages.
  const pass = () => {
    const h = new Headers(req.headers); h.set("x-pathname", pathname);
    h.delete("content-security-policy"); h.delete("content-security-policy-report-only"); // never the caller's own
    const mode = process.env.CSP_SCRIPTS === "enforce" ? "content-security-policy" : process.env.CSP_SCRIPTS === "off" ? "" : "content-security-policy-report-only";
    if (!mode) return NextResponse.next({ request: { headers: h } });
    const policy = scriptPolicy(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))));
    h.set(mode, policy); // Next.js reads the nonce from here and puts it on its own scripts
    const res = NextResponse.next({ request: { headers: h } });
    res.headers.set(mode, policy);
    return res;
  };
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
