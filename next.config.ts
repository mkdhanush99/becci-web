import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
      { key: "Permissions-Policy", value: "microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), interest-cohort=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    ];
    // No plugins, no <base> hijack, no framing by other sites. Script sources are not restricted yet (Next.js inline
    // scripts need nonces first); see docs/BECCI_SECURITY_ASSESSMENT.md.
    const csp = (frame: string) => ({ key: "Content-Security-Policy", value: `object-src 'none'; base-uri 'self'; frame-ancestors ${frame}` });
    return [
      // The owner's PDF preview (S6) is framed by /passport/pdf on the same origin; everything else may not be framed.
      { source: "/api/passport/pdf", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, csp("'self'"), ...common] },
      { source: "/((?!api/passport/pdf$).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }, csp("'none'"), ...common] },
    ];
  },
};
export default nextConfig;
