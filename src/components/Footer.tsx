import Link from "next/link";
import { ORG } from "@/lib/org";

export default function Footer() {
  const social = Object.entries(ORG.social).filter(([, u]) => u);
  return (
    <footer className="mt-16 bg-midnight text-white/80">
      <div className="wrap grid gap-8 py-12 sm:grid-cols-3">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo: a vector file, nothing for the image optimiser to resize */}
          <img src="/logo-white.svg" alt="BECCI" className="h-8 w-auto" />
          <p className="mt-3 text-sm">{ORG.name}</p>
          <p className="mt-1 text-sm text-lift">{ORG.tagline}</p>
        </div>
        <nav className="grid grid-cols-2 gap-2 text-sm">
          {[["About Us", "/about"], ["Leadership", "/leadership"], ["Membership", "/membership"], ["Contact", "/contact"], ["Privacy Policy", "/privacy"], ["Terms", "/terms"]].map(([l, h]) => (
            <Link key={h} href={h} className="py-1 hover:text-white">{l}</Link>
          ))}
        </nav>
        <div className="text-sm">
          <p>{ORG.address}</p>
          <p className="mt-2">{ORG.phone} · <a href={`mailto:${ORG.email}`} className="underline">{ORG.email}</a></p>
          <p className="mt-2 text-white/60">CIN {ORG.cin}</p>
          {social.length > 0 && <div className="mt-3 flex gap-3">{social.map(([n, u]) => <a key={n} href={u} className="underline">{n}</a>)}</div>}
        </div>
      </div>
      <p className="border-t border-white/10 py-4 text-center text-xs text-white/50">© {new Date().getFullYear()} BECCI. {ORG.entity}. Non-political.</p>
    </footer>
  );
}
