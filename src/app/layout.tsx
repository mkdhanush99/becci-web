import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Playfair_Display } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PublicChrome from "@/components/PublicChrome";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["600", "700", "800"] });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", style: "italic" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "BECCI — Bahujan Entrepreneurs Chamber for Commerce & Industry", template: "%s · BECCI" },
  description: "A Section 8 non-profit advancing entrepreneurship and enterprise among OBC/BC communities. Building Businesses • Building Bharat.",
  openGraph: { images: "/og-image.png" },
  icons: { apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${playfair.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <PublicChrome><Header /></PublicChrome>
        <main className="flex-1">{children}</main>
        <PublicChrome><Footer /></PublicChrome>
      </body>
    </html>
  );
}
