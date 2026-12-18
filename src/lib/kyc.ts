// KYC (identity, Aadhaar via DigiLocker) and KYB (business, Udyam via IDSPay or an officer-verified registration).
// Status is read from Member.data: KYC = data.reg.kyc.verified || data.kyc.verified (as journey.ts and the admin
// review already read it); KYB = data.kyb.verified, or any verified registration on one of the member's businesses.
// A KYC-verified member gets the verified tick next to their name on the profile and the Passport.
// Aadhaar number, photo and documents are never stored: only demographic fields and the fact KYC was done.
import type { AadhaarPrefill } from "./idspay";
import { DISTRICTS, INDIAN_STATES } from "./regform";

type Data = { reg?: { kyc?: { verified?: boolean; at?: string; via?: string } }; kyc?: { verified?: boolean; at?: string }; kyb?: Kyb };
export type Kyb = { verified: boolean; via: "udyam" | "registration"; number?: string; name?: string; at?: string };
export type KycStatus = { kyc: boolean; kycAt: string | null; kyb: boolean; kybVia: string | null; kybName: string | null; kybNumber: string | null; kybAt: string | null };

const parse = (d: string | Record<string, unknown> | null | undefined): Data => {
  if (!d) return {};
  if (typeof d !== "string") return d as Data;
  try { return JSON.parse(d) as Data; } catch { return {}; }
};

export function isKycVerified(data: string | Record<string, unknown> | null | undefined) {
  const d = parse(data);
  return !!(d.reg?.kyc?.verified || d.kyc?.verified);
}

/** `bizData`: the data JSON of the member's businesses; a verified registration on any of them also counts as KYB. */
export function kycStatus(data: string | Record<string, unknown> | null | undefined, bizData: string[] = []): KycStatus {
  const d = parse(data);
  const kyc = !!(d.reg?.kyc?.verified || d.kyc?.verified);
  const kycAt = d.reg?.kyc?.at ?? d.kyc?.at ?? null;
  if (d.kyb?.verified) return { kyc, kycAt, kyb: true, kybVia: d.kyb.via, kybName: d.kyb.name ?? null, kybNumber: d.kyb.number ?? null, kybAt: d.kyb.at ?? null };
  for (const raw of bizData) {
    let b: { regs?: Record<string, { masked?: string; verified?: { at?: string } }> } = {};
    try { b = JSON.parse(raw || "{}"); } catch { /* skip */ }
    const hit = Object.entries(b.regs ?? {}).find(([, r]) => r?.verified);
    if (hit) return { kyc, kycAt, kyb: true, kybVia: "registration", kybName: null, kybNumber: hit[1].masked ?? null, kybAt: hit[1].verified?.at ?? null };
  }
  return { kyc, kycAt, kyb: false, kybVia: null, kybName: null, kybNumber: null, kybAt: null };
}

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
// Aadhaar district names often carry prefixes ("K.v. Rangareddy"); pick the longest form-list district contained in it.
function matchDistrict(list: string[], raw: string) {
  const r = squash(raw);
  if (!r) return "";
  return list.filter((d) => r === squash(d) || r.includes(squash(d))).sort((a, b) => b.length - a.length)[0] ?? "";
}

/** DigiLocker demographic prefill → registration field values (empty ones dropped). */
export function prefillValues(p: AadhaarPrefill): Record<string, string> {
  const state = INDIAN_STATES.find((s) => s.toLowerCase() === p.addrState.trim().toLowerCase()) ?? "";
  const district = state && DISTRICTS[state] ? matchDistrict(DISTRICTS[state], p.district) : title(p.district);
  const values: Record<string, string> = {
    parentName: title(p.relationName), dob: p.dob, gender: p.gender === "Transgender" ? "Others" : p.gender,
    address1: [p.house, p.street].filter(Boolean).join(", "), address2: p.landmark, city: title(p.city), pincode: p.pincode, state, district,
  };
  for (const k of Object.keys(values)) if (!values[k]) delete values[k];
  return values;
}

/**
 * Member.data after a successful DigiLocker KYC. `overwrite` (onboarding) replaces the registration fields with the
 * Aadhaar values, as before. Otherwise (profile, verification) only empty fields are filled: a registered member's
 * address, state and district are never changed by KYC, so their jurisdiction stays as registered.
 */
export function withKyc(rawData: string | null | undefined, values: Record<string, string>, overwrite: boolean) {
  const data = JSON.parse(rawData || "{}");
  const reg = data.reg ?? {};
  const fill: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) if (overwrite || !String(reg[k] ?? "").trim()) fill[k] = v;
  const at = new Date().toISOString();
  data.reg = { ...reg, ...fill, kyc: { verified: true, at, via: "digilocker" } };
  data.kyc = { verified: true, at };
  return { data, dob: fill.dob ?? null };
}
