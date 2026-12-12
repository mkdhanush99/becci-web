import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BECCI Digital Passport",
    short_name: "BECCI",
    description: "Bahujan Entrepreneurs Chamber for Commerce & Industry — Building Businesses • Building Bharat.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F5EF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo-symbol.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    // Long-press shortcuts on the installed app icon.
    shortcuts: [
      { name: "Activities", url: "/activities", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Digital ID", url: "/profile/card", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Opportunities & Schemes", short_name: "Discover", url: "/discover", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
