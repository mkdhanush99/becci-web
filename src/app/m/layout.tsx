// BECCI mobile app shell (MOBILE-DESIGN.md). Its own layout, CSS and navigation; the website is untouched.
// Sign-in and session are shared with the website.
import type { Metadata, Viewport } from "next";
import { requireMember } from "@/lib/auth";
import { Dock } from "@/mobile/Dock";
import "@/mobile/mobile.css";

export const metadata: Metadata = { title: { default: "BECCI", template: "%s · BECCI" } };
export const viewport: Viewport = { themeColor: "#F7F5EF", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default async function MobileLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  if (m.status === "OTP_PENDING") return null;
  return (
    <div className="mx" data-mobile-app>
      {children}
      <Dock />
    </div>
  );
}
