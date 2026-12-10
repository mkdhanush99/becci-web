// GroMo IndiaSales (server-only). BECCI is the agency partner; members are customers.
//
// Members apply as customers on BECCI's IndiaSales storefront: {STOREFRONT}/{category-slug}. GroMo's own form
// collects the customer's name, mobile, email and pincode and their consent; BECCI shares nothing. Leads are
// credited to BECCI's partner account (GROMO_REPORTING_TO_MOBILE). Production: API https://api.indiasales.club, web https://www.indiasales.club (GroMo integration guide).
//
// Admins open BECCI's own IndiaSales dashboard (leads and sales) through the agency API:
//   POST /api/v1/agency/auth/transfer-token {phoneNumber, iv}, header x-api-key; phoneNumber AES-256-CBC encrypted
//   with the agency encryption key (UTF-8, 32 bytes) and a random 16-character IV, Base64 then URL-encoded.
//   Success → {success:true, data:{accessToken, tokenType, expiredIn:"3600 seconds"}}; then {WEB_BASE}/link/{accessToken}.
// Never logged or stored: the API key, encryption key, IV, ciphertext, phone number or access token.
import "server-only";
import crypto from "node:crypto";
import { db } from "@/lib/db";

export type GromoEnv = "staging" | "production";

// Settings pasted into a hosting panel can carry spaces or quotes; read them leniently.
const val = (k: string) => (process.env[k] || "").trim().replace(/^(['"])(.*)\1$/, "$2").trim();

// Plain HTTP is accepted only for a local mock provider (tests); everything else must be HTTPS.
const safeUrl = (u: string | undefined) => {
  const b = (u || "").trim().replace(/^(['"])(.*)\1$/, "$2").trim().replace(/\/+$/, "");
  if (!b) return "";
  if (/^https:\/\/[^\s]+$/.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^\s]*)?$/.test(b)) return b;
  return "";
};

const isProd = (v: string) => /^(production|prod|live)$/i.test(v);

function gromoEnv(): { env: GromoEnv; P: string } | null {
  const env: GromoEnv = isProd(val("GROMO_ENV")) ? "production" : "staging";
  // Production settings are used only on a production deployment.
  if (env === "production" && !isProd(val("APP_ENV"))) return null;
  return { env, P: env === "production" ? "GROMO_PRODUCTION_" : "GROMO_STAGING_" };
}

/** BECCI's customer storefront, e.g. https://agency-stg.gromo.in/FCYD3234/FCYD3234, or null when not set up. */
export function storefront(): { env: GromoEnv; base: string } | null {
  const g = gromoEnv();
  const base = g && safeUrl(process.env[`${g.P}STOREFRONT_URL`]);
  return g && base ? { env: g.env, base } : null;
}

/** Why the storefront isn't available, for the admin page. Names settings only; never shows their values. */
export function storefrontProblem(): string | null {
  if (storefront()) return null;
  const want = isProd(val("GROMO_ENV")) ? "production" : "staging";
  if (want === "production" && !isProd(val("APP_ENV"))) return "GROMO_ENV is production but APP_ENV on this server is not “production”, so production settings stay off.";
  const k = want === "production" ? "GROMO_PRODUCTION_STOREFRONT_URL" : "GROMO_STAGING_STOREFRONT_URL";
  if (!val(k)) return `${k} is missing${want === "staging" && process.env.GROMO_ENV ? " (GROMO_ENV is not read as “production”, so the staging settings are used)" : ""}.`;
  return `${k} is not a valid https:// address.`;
}

// Product categories on the storefront (paths confirmed on staging and production, 2026-12-10; UPI has no
// products on production). Admins choose which ones members see.
export const FINANCE_CATEGORIES = [
  { slug: "business-loan", label: "Business loan", icon: "briefcase", blurb: "Funding for working capital and growing your business." },
  { slug: "credit-line", label: "Credit line", icon: "refresh", blurb: "A revolving limit you draw on when you need it." },
  { slug: "personal-loan", label: "Personal loan", icon: "user", blurb: "Unsecured loans for personal needs." },
  { slug: "credit-card", label: "Credit card", icon: "id-card", blurb: "Compare cards from leading banks." },
  { slug: "saving-account", label: "Savings account", icon: "building", blurb: "Open a savings account online." },
  { slug: "demat-account", label: "Demat account", icon: "dashboard", blurb: "Open an account to invest in shares." },
  { slug: "investment", label: "Investments", icon: "award", blurb: "Fixed deposits and other investment products." },
] as const;
export type FinanceSlug = (typeof FINANCE_CATEGORIES)[number]["slug"];
export const isFinanceSlug = (s: string): s is FinanceSlug => FINANCE_CATEGORIES.some((c) => c.slug === s);
export const DEFAULT_FINANCE: FinanceSlug[] = ["business-loan", "credit-line", "personal-loan", "credit-card", "saving-account"];

/** Categories members see, in the admin's order. Defaults apply until an admin saves a selection. */
export async function enabledFinance(): Promise<FinanceSlug[]> {
  const rows = await db.financeCategory.findMany({ orderBy: { sort: "asc" } });
  if (!rows.length) return DEFAULT_FINANCE;
  return rows.filter((r) => r.enabled && isFinanceSlug(r.slug)).map((r) => r.slug as FinanceSlug);
}

/** Indian mobile as 10 digits, or null. */
export function normalisePhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** Link that signs an admin in to BECCI's own IndiaSales dashboard, or why not. */
export async function partnerDashboardLink(adminId: string): Promise<{ ok: true; url: string } | { ok: false; reason: "unconfigured" | "provider" }> {
  const g = gromoEnv();
  if (!g) return { ok: false, reason: "unconfigured" };
  const e = process.env;
  const apiBase = safeUrl(e[`${g.P}API_BASE_URL`]), webBase = safeUrl(e[`${g.P}WEB_BASE_URL`]);
  const apiKey = val(`${g.P}API_KEY`), encKey = val(`${g.P}ENCRYPTION_KEY`);
  const phone = normalisePhone(val("GROMO_REPORTING_TO_MOBILE"));
  if (!apiBase || !webBase || !apiKey || Buffer.byteLength(encKey, "utf8") !== 32 || !phone) return { ok: false, reason: "unconfigured" };

  const iv = crypto.randomBytes(8).toString("hex"); // 16 characters
  const c = crypto.createCipheriv("aes-256-cbc", Buffer.from(encKey, "utf8"), Buffer.from(iv, "utf8"));
  const phoneNumber = encodeURIComponent(Buffer.concat([c.update(JSON.stringify(phone), "utf8"), c.final()]).toString("base64"));
  let status = 0, msg = "", token = "";
  try {
    const res = await fetch(`${apiBase}/api/v1/agency/auth/transfer-token`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ phoneNumber, iv }),
      signal: AbortSignal.timeout(Number(e.GROMO_TIMEOUT_MS) || 10_000),
      cache: "no-store",
    });
    status = res.status;
    const j = (await res.json().catch(() => ({}))) as { msg?: unknown; success?: boolean; data?: { accessToken?: unknown } };
    msg = typeof j.msg === "string" ? j.msg.slice(0, 120) : "";
    if (res.ok && j.success !== false && typeof j.data?.accessToken === "string") token = j.data.accessToken;
  } catch (err) {
    msg = (err as Error).name === "TimeoutError" ? "timeout" : "network";
  }
  await db.apiUsage.create({ data: { provider: "gromo", endpoint: `${g.env}:transfer-token`, key: adminId, status, result: token ? "token" : msg.replace(/\d{6,}/g, "…") } }).catch(() => {});
  return token ? { ok: true, url: `${webBase}/link/${encodeURIComponent(token)}` } : { ok: false, reason: "provider" };
}
