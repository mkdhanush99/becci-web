// Cookie-authenticated POST routes accept only requests from our own pages (blocks cross-site form posts).
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** For routes that also serve non-browser clients: refuse only when a browser says the request came from another site.
 * Browsers always send Origin on cross-site POST/DELETE, so this blocks cross-site form and fetch posts. */
export function crossSite(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return !sameOrigin(req);
}
