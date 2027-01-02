import "server-only";
// DigiLocker hand-off shared by every flow: start (generateToken → redirect) and finish (fetchDetails on return).
// The DigiLocker client_id lives only in an httpOnly cookie on this browser; Aadhaar number, photo and XML are never
// requested, mapped or stored. Each call is logged to ApiUsage (no personal data).
import { cookies, headers } from "next/headers";
import { clientIp, SITE_CAPS } from "./client-ip";
import { db } from "./db";
import { digilockerFetch, digilockerSession, digilockerStart, mapAadhaar, type AadhaarPrefill } from "./idspay";
import { cashfreeFor } from "./cashfree-verification";
const dlProvider = () => (cashfreeFor("DIGILOCKER") ? "cashfree" : "idspay");

const COOKIE = "becci_dl";
export const DIGILOCKER_COOKIE = COOKIE;
// IDSPay accepts only the return address registered on the account; every flow comes back through it and is routed on.
const RETURN_PATH = "/register/digilocker/return";
export const DIGILOCKER_RETURNS: Record<string, string> = { onboard: "/onboarding/verify/digilocker", kyc: "/app/kyc/done", join: "/join/aadhaar", member: "/kyc/digilocker" };
// "member" flow (KYC from My Profile or Verification): where to land afterwards. Only these pages are accepted.
export const KYC_BACK_COOKIE = "becci_kyc_back";
const KYC_BACKS = ["/profile", "/verification"];
export const kycBack = (v: string | undefined) => (v && KYC_BACKS.includes(v) ? v : "/profile");
export const setKycBack = async (v: string) => (await cookies()).set(KYC_BACK_COOKIE, kycBack(v), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 3600 });
// The provider's own status message, made safe to log: credentials are masked and long digit runs (IDs) are cut.
function why(msg: string) {
  let m = String(msg || "").replace(/\s+/g, " ").slice(0, 200);
  for (const k of [process.env.IDSPAY_API_KEY, process.env.IDSPAY_TOKEN_ID, process.env.IDSPAY_API_ID, process.env.CASHFREE_SECUREID_CLIENT_SECRET, process.env.CASHFREE_SECUREID_CLIENT_ID]) if (k && k.length > 3) m = m.split(k).join("***");
  return m.replace(/\d{6,}/g, "#");
}
const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const DIGILOCKER_LOGO = () => `${site()}/brand/becci-logo-navy.png`;

async function actorKey() {
  const ip = clientIp(await headers());
  return `ip:${ip}`;
}

/** Returns the DigiLocker URL to redirect to, or an error code. `returnPath` must be a route on this site. */
export async function startDigilocker(returnPath: string, opts: { key?: string; flow: string }): Promise<{ url: string } | { error: "limit" | "start" | "config" }> {
  const key = opts.key ?? (await actorKey());
  const [hour, day] = await Promise.all([
    db.apiUsage.count({ where: { provider: { in: ["idspay", "cashfree"] }, endpoint: "digilocker-token", ip: key, at: { gt: new Date(Date.now() - 3600_000) } } }),
    db.apiUsage.count({ where: { provider: { in: ["idspay", "cashfree"] }, endpoint: "digilocker-token", ip: key, at: { gt: new Date(Date.now() - 86400_000) } } }),
  ]);
  const all = key.startsWith("ip:") ? await db.apiUsage.count({ where: { endpoint: "digilocker-token", ip: { startsWith: "ip:" }, at: { gt: new Date(Date.now() - 86400_000) } } }) : 0;
  if (hour >= 5 || day >= 10 || all >= SITE_CAPS.anonChecksDay()) return { error: "limit" };
  try {
    if (DIGILOCKER_RETURNS[opts.flow] !== returnPath) throw new Error(`unknown DigiLocker flow ${opts.flow}`);
    const r = await digilockerStart(`${site()}${RETURN_PATH}`, DIGILOCKER_LOGO());
    const s = r.ok ? digilockerSession(r.data) : null;
    await db.apiUsage.create({ data: { provider: dlProvider(), endpoint: "digilocker-token", key: opts.flow, ip: key, status: s ? 200 : r.httpStatus, costPaise: 0 } });
    if (!s) { console.error(`[digilocker] ${dlProvider()} start failed: ${r.httpStatus} (http ${r.transportStatus}) ${why(r.message)}`); return { error: "start" }; }
    (await cookies()).set(COOKIE, JSON.stringify({ c: s.clientId, f: opts.flow }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: s.expires });
    return { url: s.url };
  } catch (e) {
    console.error(`[digilocker] generateToken error: ${(e as Error).name}`);
    return { error: /not configured/i.test((e as Error).message) ? "config" : "start" };
  }
}

/** On return from DigiLocker: fetch the details once, clear the cookie, return the permitted demographic fields. */
export async function finishDigilocker(flow: string): Promise<{ prefill: AadhaarPrefill; clientId: string } | { error: "missing" | "fetch" }> {
  const jar = await cookies();
  let st: { c?: string; f?: string } = {};
  try { st = JSON.parse(jar.get(COOKIE)?.value || "{}"); } catch { /* ignore */ }
  if (!st.c || st.f !== flow) return { error: "missing" };
  try { jar.delete(COOKIE); } catch { /* read-only in a page render; the cookie expires on its own */ }
  try {
    const r = await digilockerFetch(st.c);
    const prefill = r.ok ? mapAadhaar(r.data) : null;
    await db.apiUsage.create({ data: { provider: dlProvider(), endpoint: "digilocker-fetch", key: flow, ip: await actorKey(), status: prefill ? 200 : r.httpStatus, costPaise: r.ok ? 230 : 0 } });
    if (!prefill) { console.error(`[digilocker] ${dlProvider()} fetch: ${r.httpStatus}${r.ok ? " (no readable details)" : ` ${why(r.message)}`}`); return { error: "fetch" }; }
    return { prefill, clientId: st.c };
  } catch (e) {
    console.error(`[digilocker] fetchDetails error: ${(e as Error).name}`);
    return { error: "fetch" };
  }
}
