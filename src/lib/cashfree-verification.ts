// Cashfree Secure ID (verification) client — CIN and DigiLocker (Aadhaar).
// Base: https://api.cashfree.com/verification (CASHFREE_SECUREID_ENV=sandbox → sandbox.cashfree.com); x-api-version 2024-12-01.
// Credentials: CASHFREE_SECUREID_CLIENT_ID / CASHFREE_SECUREID_CLIENT_SECRET (Secure ID dashboard keys, never PG keys), sent only
// from the server. Production 2FA: whitelist the server IP in the Secure ID dashboard, or set CASHFREE_SECUREID_PUBLIC_KEY
// (the PEM from Developers → Two-Factor Authentication → Public Key) and every call carries X-Cf-Signature instead.
// Field names per the official cashfree-verification SDK (CinResponseSchema, DigiLockerVerification*Schema).
// Results are returned in the IDSPay result/data shapes so every existing consumer (mapCin, mapAadhaar, digilockerSession,
// the verification engine, the admin lookup) works unchanged. Aadhaar number (uid), photo and director DOB/addresses are dropped.
import { constants, publicEncrypt, randomBytes } from "node:crypto";
import type { IdspayResult } from "./idspay";

const API_VERSION = "2024-12-01";

const clean = (v: string | undefined) => (v || "").trim().replace(/^["']+|["']+$/g, "").trim();
export const cashfreeVerificationConfigured = () => !!(clean(process.env.CASHFREE_SECUREID_CLIENT_ID) && clean(process.env.CASHFREE_SECUREID_CLIENT_SECRET));

/** Which provider runs a check: VERIFY_PROVIDER_<KIND>=cashfree|idspay, else Cashfree whenever its Secure ID keys are set. */
export function cashfreeFor(kind: "CIN" | "DIGILOCKER") {
  const pinned = clean(process.env[`VERIFY_PROVIDER_${kind}`]).toLowerCase();
  if (pinned === "idspay") return false;
  if (pinned === "cashfree") return true;
  return cashfreeVerificationConfigured();
}

function baseUrl() {
  const b = clean(process.env.CASHFREE_SECUREID_BASE_URL).replace(/\/+$/, "");
  if (b) {
    // Tests only: HTTPS, or plain HTTP to this machine, so the secret never travels unencrypted.
    if (/^https:\/\//.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(b + "/")) return b;
    throw new Error("CASHFREE_SECUREID_BASE_URL must use https");
  }
  return clean(process.env.CASHFREE_SECUREID_ENV).toLowerCase() === "sandbox" ? "https://sandbox.cashfree.com/verification" : "https://api.cashfree.com/verification";
}

/** X-Cf-Signature: RSA-OAEP (SHA-1) of "<clientId>.<unix seconds>" with the dashboard public key, base64. Valid 5 minutes. */
function signature(clientId: string): string | null {
  const pem = clean(process.env.CASHFREE_SECUREID_PUBLIC_KEY).replace(/\\n/g, "\n");
  if (!pem) return null;
  return publicEncrypt({ key: pem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha1" }, Buffer.from(`${clientId}.${Math.floor(Date.now() / 1000)}`)).toString("base64");
}

type CfJson = Record<string, unknown> & { status?: string; message?: string; code?: string; type?: string; reference_id?: number; verification_id?: string };

async function cfCall(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<{ http: number; json: CfJson }> {
  const id = clean(process.env.CASHFREE_SECUREID_CLIENT_ID), secret = clean(process.env.CASHFREE_SECUREID_CLIENT_SECRET);
  if (!id || !secret) throw new Error("Cashfree Secure ID is not configured (CASHFREE_SECUREID_CLIENT_ID, CASHFREE_SECUREID_CLIENT_SECRET)");
  const sig = signature(id);
  const res = await fetch(`${baseUrl()}${path}`, {
    method,
    headers: { "x-client-id": id, "x-client-secret": secret, "x-api-version": API_VERSION, "content-type": "application/json", accept: "application/json", ...(sig ? { "x-cf-signature": sig } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(Number(process.env.CASHFREE_SECUREID_TIMEOUT_MS) || 20_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as CfJson;
  return { http: res.status, json };
}

const errMsg = (j: CfJson, http: number) => [j.code, j.message].filter(Boolean).join(": ") || `HTTP ${http}`;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
/** Unique per request: max 50 chars, alphanumeric . - _ */
export const newVerificationId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${randomBytes(5).toString("hex")}`.slice(0, 50);

// ---------- CIN (POST /cin) ----------
// Response: { verification_id, reference_id, status, cin, company_name, registration_number, incorporation_date, cin_status, email,
//             incorporation_country, director_details[{ dob, designation, address, din, name }] }
export async function cashfreeVerifyCin(cin: string): Promise<IdspayResult> {
  const { http, json: j } = await cfCall("POST", "/cin", { verification_id: newVerificationId("cin"), cin });
  const found = http === 200 && !!str(j.company_name) && !/^INVALID|NOT_FOUND/i.test(str(j.status));
  const dirs = Array.isArray(j.director_details) ? (j.director_details as Record<string, unknown>[]) : [];
  // IDSPay CIN shape for mapCin. Director date of birth and home address are not copied.
  const data = found ? {
    company_name: str(j.company_name), company_id: str(j.cin) || cin,
    details: {
      company_info: { cin: str(j.cin) || cin, company_status: str(j.cin_status), date_of_incorporation: str(j.incorporation_date), email_id: str(j.email), registered_address: "" },
      directors: dirs.map((d) => ({ din_number: str(d.din), director_name: str(d.name), start_date: "", end_date: null, designation: str(d.designation) })),
    },
  } : null;
  const httpStatus = found ? 200 : http === 200 ? 404 : http;
  return { httpStatus, transportStatus: http, ok: found, message: found ? "success" : errMsg(j, http) + (http === 200 ? ` (${str(j.status)})` : ""), data, ref: str(j.reference_id) };
}

// ---------- DigiLocker (POST /digilocker, GET /digilocker, GET /digilocker/document/AADHAAR) ----------
/** Create the consent URL (valid 10 minutes). Returns data in the IDSPay generateToken shape { client_id, url, expiry_seconds }. */
export async function cashfreeDigilockerStart(redirectUrl: string): Promise<IdspayResult> {
  const verification_id = newVerificationId("dl");
  const { http, json: j } = await cfCall("POST", "/digilocker", { verification_id, document_requested: ["AADHAAR"], redirect_url: redirectUrl });
  const url = str(j.url);
  const ok = http === 200 && !!url;
  return { httpStatus: ok ? 200 : http, transportStatus: http, ok, message: ok ? "success" : errMsg(j, http),
    data: ok ? { client_id: str(j.verification_id) || verification_id, url, expiry_seconds: 600 } : null, ref: str(j.reference_id) };
}

/** After the member returns: status must be AUTHENTICATED, then the Aadhaar document is fetched (name, dob, gender, care_of, split_address). */
export async function cashfreeDigilockerFetch(verificationId: string): Promise<IdspayResult> {
  const q = `verification_id=${encodeURIComponent(verificationId)}`;
  const st = await cfCall("GET", `/digilocker?${q}`);
  const status = str(st.json.status).toUpperCase();
  if (st.http !== 200 || status !== "AUTHENTICATED") {
    return { httpStatus: st.http === 200 ? 409 : st.http, transportStatus: st.http, ok: false, message: st.http === 200 ? `DigiLocker status ${status || "unknown"}` : errMsg(st.json, st.http), data: null, ref: str(st.json.reference_id) };
  }
  const doc = await cfCall("GET", `/digilocker/document/AADHAAR?${q}`);
  if (doc.http !== 200) return { httpStatus: doc.http, transportStatus: doc.http, ok: false, message: errMsg(doc.json, doc.http), data: null, ref: str(doc.json.reference_id) };
  const d = doc.json as Record<string, unknown>;
  // Only demographic fields go on; uid (Aadhaar number) and photo_link are never passed along.
  const data = { name: str(d.name), dob: str(d.dob), gender: str(d.gender), care_of: str(d.care_of), split_address: d.split_address ?? {} };
  return { httpStatus: 200, transportStatus: 200, ok: !!data.name, message: data.name ? "success" : "no readable details", data, ref: str(d.reference_id) };
}
