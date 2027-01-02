// The one place that reads the two server secrets. On a real server both must be set: there is no fallback, and the
// start-up check (lib/startup.ts) refuses to start without them. Local and CI runs say so with APP_ENV=development.
import { createHash } from "node:crypto";

type Env = Record<string, string | undefined>;
/** True everywhere except a run that declares itself a development or test one. */
export const strictEnv = (e: Env = process.env) => e.NODE_ENV === "production" && !["development", "test"].includes((e.APP_ENV || "").trim().toLowerCase());

export function otpSecret(): string {
  const s = process.env.OTP_SECRET;
  if (s) return s;
  if (strictEnv()) throw new Error("OTP_SECRET is required");
  return "dev";
}

export function parseDataKey(k: string): Buffer | null {
  const b = Buffer.from(k, k.length === 64 ? "hex" : "base64");
  return b.length === 32 ? b : null;
}
/** 32-byte key for stored private data: registration numbers, authenticator secrets, uploaded files, queued messages. */
export function dataKey(): Buffer {
  const k = process.env.DATA_ENCRYPTION_KEY;
  if (k) { const b = parseDataKey(k); if (b) return b; throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes (hex or base64)"); }
  if (strictEnv() || process.env.APP_ENV === "production") throw new Error("DATA_ENCRYPTION_KEY is required in production");
  return createHash("sha256").update(`becci-dev-only:${process.env.OTP_SECRET || "dev"}`).digest(); // local/dev only
}

/** Names of the settings a real server cannot run safely without. Values are never included. */
export function settingProblems(e: Env = process.env): string[] {
  const out: string[] = [];
  for (const k of ["DATABASE_URL", "UPLOAD_DIR", "NEXT_PUBLIC_SITE_URL", "CRON_SECRET", "OTP_SECRET", "DATA_ENCRYPTION_KEY"]) if (!e[k]?.trim()) out.push(`${k} is not set`);
  if (e.OTP_SECRET?.trim() && e.OTP_SECRET.trim().length < 32) out.push("OTP_SECRET is shorter than 32 characters");
  if (e.DATA_ENCRYPTION_KEY?.trim() && !parseDataKey(e.DATA_ENCRYPTION_KEY)) out.push("DATA_ENCRYPTION_KEY is not 32 bytes (hex or base64)");
  return out;
}
