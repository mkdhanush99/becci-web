import Link from "next/link";
import { getMember } from "@/lib/auth";
import { ORG } from "@/lib/org";

export const NAV = [
  ["About Us", "/about"], ["Leadership", "/leadership"], ["Wings & Chapters", "/wings"], ["Membership", "/membership"],
  ["Schemes", "/schemes"], ["Events", "/events"], ["News", "/news"], ["Knowledge", "/knowledge"], ["Contact", "/contact"],
];

export default async function Header() {
  const m = await getMember();
  return (
    <header className="sticky top-0 z-40 border-b border-mist bg-white/95 backdrop-blur">
      <div className="wrap flex items-center gap-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="BECCI home">
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo: a vector file, nothing for the image optimiser to resize */}
          <img src="/logo.svg" alt="BECCI" className="h-7 w-auto sm:h-9" />
          <span className="hidden border-l border-mist pl-3 text-xs leading-tight text-slate lg:block">
            {ORG.entity}<br /><span className="pill mt-1">Exclusively for OBC Communities</span>
          </span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {m ? (
            <Link href={m.role === "admin" ? "/admin" : "/app"} className="btn text-sm">{m.role === "admin" ? "Admin" : "My Account"}</Link>
          ) : (<>
            <Link href="/login" className="btn-ghost hidden text-sm sm:inline-flex">Member Login</Link>
            <Link href="/join" className="btn text-sm">Join BECCI</Link>
          </>)}
          <details className="relative lg:hidden">
            <summary className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-md border border-mist" aria-label="Menu">☰</summary>
            <nav className="absolute right-0 mt-2 w-[min(15rem,calc(100vw-2rem))] rounded-xl border border-mist bg-white p-2 shadow-lg">
              {[...NAV, ...(m ? [] : [["Member Login", "/login"]])].map(([l, h]) => (
                <Link key={h} href={h} className="block rounded-md px-3 py-3 text-ink hover:bg-tint">{l}</Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
      <nav className="wrap hidden gap-1 pb-2 lg:flex">
        {NAV.map(([l, h]) => <Link key={h} href={h} className="rounded-md px-3 py-1.5 text-sm text-slate hover:bg-tint hover:text-navy">{l}</Link>)}
      </nav>
    </header>
  );
}
