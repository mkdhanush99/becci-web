import { ErrorReporter } from "@/components/ErrorReporter";
import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans, Playfair_Display, Onest, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Toaster } from "@/design/interactive";
import PublicChrome from "@/components/PublicChrome";
import { PwaManager } from "@/components/PwaManager";

// Legacy public-page fonts: not preloaded, so portal and Passport pages (Onest + Source Serif 4) do not download them.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", preload: false });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["600", "700", "800"], preload: false });
const onest = Onest({ subsets: ["latin"], variable: "--font-onest-var", weight: ["400", "500", "600"] });
const serif4 = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif4-var", weight: ["400", "600"], style: ["normal", "italic"] });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", style: "italic", preload: false });

export const viewport: Viewport = {
  themeColor: "#081A30",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "BECCI — Bahujan Entrepreneurs Chamber for Commerce & Industry", template: "%s · BECCI" },
  description: "A Section 8 non-profit advancing entrepreneurship and enterprise among OBC/BC communities. Building Businesses • Building Bharat.",
  openGraph: { images: "/og-image.png" },
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "BECCI" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${playfair.variable} ${onest.variable} ${serif4.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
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
