"use client";
import { usePathname } from "next/navigation";

// Public header/footer are hidden inside the member portal and admin console (they have their own shell).
export default function PublicChrome({ children }: { children: React.ReactNode }) {
  const p = usePathname() ?? "";
  if (/^\/(app|admin)(\/|$)/.test(p)) return null;
  return <div className="print:hidden">{children}</div>;
}
