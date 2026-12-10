// GroMo IndiaSales — B2B2C agency SSO (server-only).
// Contract confirmed against staging (agency-api-stg.gromo.in), 2026-12-10:
//   POST /api/v1/agency/user/createAndLogin  {phoneNumber, iv, personalDetails:{name}, reportingTo}
//   POST /api/v1/agency/auth/transfer-token   {phoneNumber, iv}
//   header x-api-key; phoneNumber and reportingTo are AES-256-CBC encrypted with the agency encryption key
//   (UTF-8, 32 bytes) and a random 16-character IV sent in `iv`; ciphertext is Base64 then URL-encoded.
//   The member is then sent to {WEB_BASE}/link/{accessToken}.
// Responses confirmed on staging 2026-12-10: success → {success:true, data:{accessToken, tokenType, userId?, expiredIn}};
// a number already on GroMo outside this agency → 400 "A User with this Phone No / Email already exists";
// transfer-token for a user not under this agency → 403 "User not found". The token is valid for 3600 seconds.
// Never logged or stored: the API key, encryption key, IV, ciphertext, phone number or access token.
import "server-only";
import crypto from "node:crypto";
import { db } from "@/lib/db";

export type GromoEnv = "staging" | "production";
export type GromoConfig = { env: GromoEnv; apiBase: string; webBase: string; apiKey: string; encKey: string; reportingTo: string; timeoutMs: number };

// Plain HTTP is accepted only for a local mock provider (tests); everything else must be HTTPS.
const safeUrl = (u: string | undefined) => {
  const b = (u || "").trim().replace(/\/+$/, "");
  if (!b) return "";
  if (/^https:\/\//.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(b)) return b;
  return "";
};

/** Returns the config, or null when GroMo is not set up for this deployment. */
export function gromoConfig(): GromoConfig | null {
  const e = process.env;
  const env: GromoEnv = e.GROMO_ENV === "production" ? "production" : "staging";
  // Production credentials are used only on a production deployment.
  if (env === "production" && e.APP_ENV !== "production") return null;
  const P = env === "production" ? "GROMO_PRODUCTION_" : "GROMO_STAGING_";
  const apiBase = safeUrl(e[`${P}API_BASE_URL`]), webBase = safeUrl(e[`${P}WEB_BASE_URL`]);
  const apiKey = e[`${P}API_KEY`] || "", encKey = e[`${P}ENCRYPTION_KEY`] || "";
  if (!apiBase || !webBase || !apiKey || Buffer.byteLength(encKey, "utf8") !== 32) return null;
  const reportingTo = normalisePhone(e.GROMO_REPORTING_TO_MOBILE || "") || "";
  return { env, apiBase, webBase, apiKey, encKey, reportingTo, timeoutMs: Number(e.GROMO_TIMEOUT_MS) || 10_000 };
}

/** Indian mobile as 10 digits, or null. */
export function normalisePhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

function encryptField(value: string, encKey: string, iv: string) {
  const c = crypto.createCipheriv("aes-256-cbc", Buffer.from(encKey, "utf8"), Buffer.from(iv, "utf8"));
  const out = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]).toString("base64");
  return encodeURIComponent(out);
}

type Call = { status: number; msg: string; token: string; userId: string };

const pick = (o: unknown, keys: string[]): string => {
  if (!o || typeof o !== "object") return "";
  for (const k of keys) { const v = (o as Record<string, unknown>)[k]; if (typeof v === "string" && v) return v; }
  return "";
};
const TOKEN_KEYS = ["accessToken", "access_token", "token", "transferToken", "authToken"];
const USER_KEYS = ["userId", "gromoId", "gpuid", "_id", "id"];

async function call(cfg: GromoConfig, memberId: string, endpoint: "createAndLogin" | "transfer-token", body: Record<string, unknown>): Promise<Call> {
  const path = endpoint === "createAndLogin" ? "/api/v1/agency/user/createAndLogin" : "/api/v1/agency/auth/transfer-token";
  let status = 0, msg = "", token = "", userId = "";
  try {
    const res = await fetch(cfg.apiBase + path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": cfg.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(cfg.timeoutMs),
      cache: "no-store",
    });
    status = res.status;
    const j = (await res.json().catch(() => ({}))) as { msg?: unknown; message?: unknown; success?: boolean; data?: unknown };
    const m = j.msg ?? j.message;
    msg = (Array.isArray(m) ? m.join("; ") : typeof m === "string" ? m : "").slice(0, 200);
    if (res.ok && j.success !== false) {
      token = pick(j.data, TOKEN_KEYS) || pick(j, TOKEN_KEYS);
      userId = pick(j.data, USER_KEYS) || pick((j.data as { user?: unknown })?.user, USER_KEYS);
    }
  } catch (e) {
    msg = (e as Error).name === "TimeoutError" ? "timeout" : "network";
  }
  // Logged by member id only: never the phone, token or provider body. Only the outcome text is kept.
  await db.apiUsage.create({ data: { provider: "gromo", endpoint: `${cfg.env}:${endpoint}`, key: memberId, status, result: token ? "token" : msg.replace(/\d{6,}/g, "…") } }).catch(() => {});
  return { status, msg, token, userId };
}

export type HandoffResult =
  | { ok: true; url: string }
  | { ok: false; reason: "unconfigured" | "no_reporting" | "bad_mobile" | "conflict" | "provider" };

/**
 * Creates the member's IndiaSales account on first use (createAndLogin), otherwise exchanges for a fresh
 * access token (transfer-token), and returns the IndiaSales link to send the member to. No retries on create.
 */
export async function gromoHandoff(member: { id: string; mobile: string; name: string }, consentAt: Date): Promise<HandoffResult> {
  const cfg = gromoConfig();
  if (!cfg) return { ok: false, reason: "unconfigured" };
  const phone = normalisePhone(member.mobile);
  if (!phone) return { ok: false, reason: "bad_mobile" };
  const where = { memberId_provider_environment: { memberId: member.id, provider: "gromo", environment: cfg.env } };
  const link = await db.partnerLink.findUnique({ where });
  if (link?.state === "conflict_409") return { ok: false, reason: "conflict" };

  const iv = crypto.randomBytes(8).toString("hex"); // 16 characters
  const phoneNumber = encryptField(phone, cfg.encKey, iv);

  let r: Call | null = null;
  if (link?.state === "linked") {
    r = await call(cfg, member.id, "transfer-token", { phoneNumber, iv });
    if (r.token) return { ok: true, url: `${cfg.webBase}/link/${encodeURIComponent(r.token)}` };
    if (!/user not found/i.test(r.msg)) return { ok: false, reason: "provider" };
  }

  if (!cfg.reportingTo) return { ok: false, reason: "no_reporting" };
  r = await call(cfg, member.id, "createAndLogin", {
    phoneNumber, iv,
    personalDetails: { name: member.name.trim().slice(0, 100) },
    reportingTo: encryptField(cfg.reportingTo, cfg.encKey, iv),
  });
  if (r.status === 409 || /already exists/i.test(r.msg)) {
    await db.partnerLink.upsert({ where, create: { memberId: member.id, provider: "gromo", environment: cfg.env, state: "conflict_409", consentAt }, update: { state: "conflict_409", consentAt } });
    return { ok: false, reason: "conflict" };
  }
  if (!r.token) return { ok: false, reason: "provider" };
  const data = { state: "linked", partnerUserId: r.userId.slice(0, 64), consentAt, linkedAt: new Date() };
  await db.partnerLink.upsert({ where, create: { memberId: member.id, provider: "gromo", environment: cfg.env, ...data }, update: data });
  return { ok: true, url: `${cfg.webBase}/link/${encodeURIComponent(r.token)}` };
}
