import "server-only";
// The DigiLocker result of the public join flow travels through the browser form, so it is signed here on the
// server when DigiLocker returns and checked again on submit. A form cannot claim Aadhaar verification on its own.
import { createHmac, timingSafeEqual } from "node:crypto";
import { otpSecret } from "./secrets";

export type JoinKyc = { verified: true; ref: string; at: string; method: "digilocker"; sig: string };
const MAX_AGE_MS = 24 * 3600_000;
const mac = (ref: string, at: string) =>
  createHmac("sha256", otpSecret()).update(`join-kyc:${ref}:${at}`).digest("base64url");

export function signJoinKyc(ref: string, at = new Date().toISOString()): JoinKyc {
  return { verified: true, ref, at, method: "digilocker", sig: mac(ref, at) };
}

/** The verified record when the signature holds and is less than a day old; otherwise null. */
export function checkJoinKyc(v: unknown, now = Date.now()): Omit<JoinKyc, "sig"> | null {
  if (!v || typeof v !== "object") return null;
  const { ref, at, sig } = v as Record<string, unknown>;
  if (typeof ref !== "string" || !ref || typeof at !== "string" || typeof sig !== "string") return null;
  const t = Date.parse(at);
  if (!Number.isFinite(t) || t > now + 60_000 || now - t > MAX_AGE_MS) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(ref, at));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { verified: true, ref, at, method: "digilocker" };
}
