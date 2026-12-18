import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "25mb" }, // up to 4 docs × 5 MB
    // Shared hosting caps processes per account (EAGAIN on spawn): build with a single worker.
    cpus: 1,
    workerThreads: false,
  },
  // The Passport PDF renderer reads its fonts and logos from disk; include them in the traced server output.
  outputFileTracingIncludes: {
    "/api/passport/pdf": ["./src/lib/pdf/fonts/**", "./public/brand/*.png"],
    "/p/[slug]/pdf": ["./src/lib/pdf/fonts/**", "./public/brand/*.png"],
    "/p/[slug]/opengraph-image": ["./src/lib/pdf/fonts/**", "./public/brand/*.png"],
    "/api/membership/certificate": ["./src/lib/pdf/fonts/**", "./public/brand/*.png"],
    "/api/membership/receipt/[id]": ["./src/lib/pdf/fonts/**", "./public/brand/*.png"],
    // Membership certificates are rendered (and emailed) from admin actions, the payment webhook and member pages,
    // so every server route carries the certificate fonts and seal.
    "/**": ["./src/lib/pdf/fonts/**", "./src/lib/pdf/assets/**", "./public/brand/*.png"],
  },
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    ];
    return [
      // The owner's PDF preview (S6) is framed by /passport/pdf on the same origin; everything else may not be framed.
      { source: "/api/passport/pdf", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, ...common] },
      { source: "/((?!api/passport/pdf$).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }, ...common] },
    ];
  },
};
export default nextConfig;
