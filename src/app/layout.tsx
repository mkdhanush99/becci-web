import { ErrorReporter } from "@/components/ErrorReporter";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Toaster } from "@/design/interactive";
import PublicChrome from "@/components/PublicChrome";
import { PwaManager } from "@/components/PwaManager";

// Self-hosted (src/fonts, latin subset, SIL Open Font License), so the build never fetches Google Fonts.
// Legacy public-page fonts: not preloaded, so portal and Passport pages (Onest + Source Serif 4) do not download them.
const inter = localFont({ src: [{ path: "../fonts/inter-latin-normal.woff2", weight: "100 900", style: "normal" }], variable: "--font-inter", display: "swap", preload: false });
const jakarta = localFont({ src: [{ path: "../fonts/jakarta-latin-normal.woff2", weight: "600 800", style: "normal" }], variable: "--font-jakarta", display: "swap", preload: false });
const onest = localFont({ src: [{ path: "../fonts/onest-latin-normal.woff2", weight: "400 600", style: "normal" }], variable: "--font-onest-var", display: "swap" });
const serif4 = localFont({
  src: [{ path: "../fonts/serif4-latin-normal.woff2", weight: "400 600", style: "normal" }, { path: "../fonts/serif4-latin-italic.woff2", weight: "400 600", style: "italic" }],
  variable: "--font-serif4-var", display: "swap", adjustFontFallback: "Times New Roman",
});
const playfair = localFont({ src: [{ path: "../fonts/playfair-latin-italic.woff2", weight: "400 900", style: "italic" }], variable: "--font-playfair", display: "swap", preload: false, adjustFontFallback: "Times New Roman" });

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const SHARE_DESCRIPTION = "Bahujan Entrepreneurs Chamber for Commerce & Industry · Building Businesses · Building Bharat";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "BECCI — Bahujan Entrepreneurs Chamber for Commerce & Industry", template: "%s · BECCI" },
  description: SHARE_DESCRIPTION,
  // Link previews (WhatsApp, LinkedIn, X…) on every page show this line under the title.
  openGraph: { images: "/og-image.png", description: SHARE_DESCRIPTION, siteName: "BECCI" },
  twitter: { card: "summary_large_image", description: SHARE_DESCRIPTION },
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "BECCI" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${playfair.variable} ${onest.variable} ${serif4.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        <PwaManager />
        <ErrorReporter />
        <PublicChrome><Header /></PublicChrome>
        <main className="flex-1">{children}</main>
        <PublicChrome><Footer /></PublicChrome>
        <Toaster />
      </body>
    </html>
  );
}
