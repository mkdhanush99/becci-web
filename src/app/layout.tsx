import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Playfair_Display, Onest, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PublicChrome from "@/components/PublicChrome";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["600", "700", "800"] });
const onest = Onest({ subsets: ["latin"], variable: "--font-onest-var", weight: ["400", "500", "600"] });
const serif4 = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif4-var", weight: ["400", "600"], style: ["normal", "italic"] });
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
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${playfair.variable} ${onest.variable} ${serif4.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <PublicChrome><Header /></PublicChrome>
        <main className="flex-1">{children}</main>
        <PublicChrome><Footer /></PublicChrome>
      </body>
    </html>
  );
}
