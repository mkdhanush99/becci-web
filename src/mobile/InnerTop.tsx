"use client";
// Top bar for inner app screens: back on the left, the screen title once the navy head has scrolled away, and an
// optional action on the right. Same look as the tab screens' bar (white icons on navy, page colour once scrolled).
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

export function InnerTop({ back, backLabel = "Back", title, right }: { back: string; backLabel?: string; title: string; right?: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="topbar" data-scrolled={scrolled} data-tone="dark">
      <Link prefetch={false} href={back} className="iconbtn press -ml-3" aria-label={backLabel}><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></Link>
      <span className="t-title min-w-0 flex-1 truncate" aria-hidden>{title}</span>
      {right}
    </header>
  );
}

// The navy head every inner screen opens with: a gold overline, a serif title and one line of context.
export function InnerHead({ over, title, id, children }: { over: string; title: string; id: string; children?: ReactNode }) {
  return (
    <section className="band band-inner" aria-labelledby={id}>
      <p className="over text-[#C6A15B]">{over}</p>
      <h1 id={id} className="serif mt-1 text-[30px] leading-[36px]">{title}</h1>
      {children && <div className="mt-1 text-[15px] leading-[22px] text-[#AAB8C8]">{children}</div>}
    </section>
  );
}
