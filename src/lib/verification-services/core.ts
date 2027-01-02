import "server-only";
// Shared engine for the CIN and Udyam verification services: input validation, duplicate-call prevention
// (30-day result reuse + in-flight de-duplication), per-member limits, provider-outcome classification and
// the VerificationHistory record. Credentials stay in src/lib/idspay.ts; nothing here logs a number or a key.
import { db } from "../db";
import { safeProviderMessage, type IdspayResult } from "../idspay";

export type CheckType = "cin" | "udyam" | "gst";
/** verified: provider returned the record. not_verified: provider answered but found no record / rejected the number.
 *  inconclusive: provider said success but the record could not be read. The rest are errors — no result either way. */
export type CheckStatus = "verified" | "not_verified" | "inconclusive" | "invalid_input" | "auth_error" | "provider_error" | "timeout" | "not_configured" | "rate_limited";
export type Field = [label: string, value: string];
export type CheckResult = {
  type: CheckType; status: CheckStatus; verified: boolean; number: string; name: string; fields: Field[];
  ref: string; cached: boolean; checkedAt: string; message: string; historyId: string | null;
};

export const HTTP_FOR: Record<CheckStatus, number> = {
  verified: 200, not_verified: 200, inconclusive: 200, invalid_input: 400, rate_limited: 429,
  auth_error: 502, provider_error: 502, timeout: 504, not_configured: 503,
};

const MESSAGE: Record<CheckStatus, string> = {
  verified: "Record found with the issuing register.",
  not_verified: "The register did not return a record for this number.",
  inconclusive: "The provider answered, but the record could not be read. This is not a verification — try again later.",
  invalid_input: "",
  auth_error: "The verification service rejected BECCI's credentials. No check was made. BECCI has been told.",
  provider_error: "The verification service had an error. No check was made — try again later.",
  timeout: "The verification service did not respond in time. No check was made — try again later.",
  not_configured: "Verification is not set up on this server yet. No check was made.",
  rate_limited: "Daily verification limit reached. Try again tomorrow.",
};

export type ServiceSpec = {
  type: CheckType;
  normalize: (raw: string) => string;
  valid: RegExp;
  formatHint: string;
  call: (n: string) => Promise<IdspayResult>;
  /** Display fields from the provider response. Return null when the response has no usable record. Only fields the
   *  provider actually returned are kept; sensitive fields (contact details, social category, gender, DOB) are never mapped. */
  map: (data: unknown) => { name: string; fields: Field[] } | null;
};

const REUSE_MS = 30 * 86400_000;
const inflight = new Map<string, Promise<CheckResult>>();

function classify(r: IdspayResult): CheckStatus {
  const t = r.transportStatus, c = r.httpStatus;
  if (t === 401 || t === 403 || c === 401 || c === 403) return "auth_error";
  if (t >= 500 || c >= 500) return "provider_error";
  if (r.ok) return "inconclusive"; // success flag without a readable record (caller upgrades to verified)
  if (t >= 400 || (c >= 400 && c < 500)) return "not_verified";
  return "inconclusive";
}

async function record(spec: ServiceSpec, actorId: string, number: string, status: CheckStatus, name = "", fields: Field[] = [], ref = "", httpStatus: number | null = null, cached = false) {
  const row = await db.verificationHistory.create({ data: {
    type: spec.type, number, status, name, providerRef: ref, fields: fields.length ? JSON.stringify(fields) : "", httpStatus, memberId: actorId, cached,
  } });
  return row;
}

const out = (spec: ServiceSpec, status: CheckStatus, number: string, extra: Partial<CheckResult> = {}): CheckResult => ({
  type: spec.type, status, verified: status === "verified", number, name: "", fields: [], ref: "", cached: false,
  checkedAt: new Date().toISOString(), message: MESSAGE[status], historyId: null, ...extra,
});

export async function runCheck(spec: ServiceSpec, raw: unknown, actor: { id: string; role: string }): Promise<CheckResult> {
  if (typeof raw !== "string" || !raw.trim()) return out(spec, "invalid_input", "", { message: `Enter a ${spec.formatHint}.` });
  const number = spec.normalize(raw);
  if (number.length > 40 || !spec.valid.test(number)) {
    const h = await record(spec, actor.id, number.slice(0, 40), "invalid_input");
    return out(spec, "invalid_input", number.slice(0, 40), { message: `That is not a valid ${spec.formatHint}.`, historyId: h.id });
  }

  // Duplicate prevention 1: a verified result for the same number in the last 30 days is reused (no provider call, no charge).
  const prior = await db.verificationHistory.findFirst({ where: { type: spec.type, number, status: "verified", cached: false, createdAt: { gt: new Date(Date.now() - REUSE_MS) } }, orderBy: { createdAt: "desc" } });
  if (prior) {
    const fields = JSON.parse(prior.fields || "[]") as Field[];
    const h = await record(spec, actor.id, number, "verified", prior.name, fields, prior.providerRef, prior.httpStatus, true);
    return out(spec, "verified", number, { name: prior.name, fields, ref: prior.providerRef, cached: true, checkedAt: prior.createdAt.toISOString(), historyId: h.id,
      message: `${MESSAGE.verified} Result from ${prior.createdAt.toISOString().slice(0, 10)}, reused to avoid a repeat charge.` });
  }

  // Per-member limit on real provider calls.
  const limit = actor.role === "member" ? 15 : 100;
  const used = await db.verificationHistory.count({ where: { memberId: actor.id, cached: false, status: { notIn: ["invalid_input", "rate_limited"] }, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
  if (used >= limit) return out(spec, "rate_limited", number);

  // Duplicate prevention 2: concurrent requests for the same number share one provider call.
  const key = `${spec.type}:${number}`;
  const running = inflight.get(key);
  if (running) return running.then((r) => ({ ...r, cached: true }));
  const p = callProvider(spec, number, actor.id).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function callProvider(spec: ServiceSpec, number: string, actorId: string): Promise<CheckResult> {
  let r: IdspayResult;
  try {
    r = await spec.call(number);
  } catch (e) {
    const err = e as Error;
    const status: CheckStatus = /not configured/i.test(err.message) ? "not_configured"
      : err.name === "TimeoutError" || err.name === "AbortError" ? "timeout" : "provider_error";
    console.error(`[verification] ${spec.type} ${status}: ${err.name}`); // no number, no credentials
    const h = await record(spec, actorId, number, status);
    return out(spec, status, number, { historyId: h.id });
  }
  const mapped = r.ok ? spec.map(r.data) : null;
  const status: CheckStatus = mapped ? "verified" : classify(r);
  // Every unsuccessful provider answer is logged with the provider's own reason (no number, credentials masked).
  if (status !== "verified") console.error(`[verification] ${spec.type} ${status}: HTTP ${r.transportStatus}/${r.httpStatus} ${safeProviderMessage(r.message)}`);
  const h = await record(spec, actorId, number, status, mapped?.name ?? "", mapped?.fields ?? [], r.ref, r.httpStatus);
  return out(spec, status, number, { name: mapped?.name ?? "", fields: mapped?.fields ?? [], ref: r.ref, historyId: h.id,
    message: status === "not_verified" && r.message ? `${MESSAGE.not_verified} Provider message: ${r.message.slice(0, 160)}` : MESSAGE[status] });
}

/** Keep only fields the provider actually returned. */
export const present = (rows: [string, string | undefined | null][]): Field[] =>
  rows.filter((x): x is Field => typeof x[1] === "string" && x[1].trim() !== "" && x[1].trim() !== "-").map(([k, v]) => [k, v.trim()]);
