import "server-only";
// Small in-process rate limiter (sliding window). No new dependency, no schema change.
// Hostinger runs one Node process per site, so an in-memory window is enough; it resets on restart.
const hits = new Map<string, number[]>();
let sweep = 0;

/** true = allowed. Records the hit when allowed. */
export function allow(key: string, max: number, windowMs: number, now = Date.now()) {
  if (now - sweep > 60_000) {
    sweep = now;
    for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3_600_000) hits.delete(k);
  }
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now);
  hits.set(key, list);
  return true;
}

/** Standard 429 JSON response with Retry-After. */
export function tooMany(retryAfterS = 60) {
  return Response.json({ error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterS), "Cache-Control": "no-store" } });
}
