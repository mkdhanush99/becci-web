// The caller's address for per-connection limits. X-Forwarded-For is a list: each proxy appends the address it saw,
// and anything to the left of our own proxies can be invented by the caller.
// TRUSTED_PROXY_HOPS = how many proxies in front of the app append to the list (see /api/egress-ip, admins only).
// Set, the address is counted from the right, where the caller cannot write. Unset, the first entry is used, which a
// caller can forge; the whole-site limits below still hold then.
type Get = { get(name: string): string | null };
export function clientIp(h: Get, hops = Number(process.env.TRUSTED_PROXY_HOPS)): string {
  const chain = (h.get("x-forwarded-for") || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!chain.length) return "local";
  const i = Number.isInteger(hops) && hops >= 1 ? Math.max(0, chain.length - hops) : 0;
  return chain[i].slice(0, 64);
}

const cap = (name: string, fallback: number) => { const n = Number(process.env[name]); return Number.isInteger(n) && n > 0 ? n : fallback; };
/** Whole-site limits for callers who are not signed in. They bound cost and disk use whatever address is claimed. */
export const SITE_CAPS = {
  newNumberSmsHour: () => cap("CAP_NEW_NUMBER_SMS_HOUR", 300),
  anonUploadsHour: () => cap("CAP_ANON_UPLOADS_HOUR", 300),
  anonChecksDay: () => cap("CAP_ANON_CHECKS_DAY", 300),
};
