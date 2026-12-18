// Membership number format (pure, usable on client and server).
// Clients: BECCI-<state code>-000001 upward, one sequence per state (BECCI-TS-000001, BECCI-AP-000001 …).
// Stored as one integer: GST state number × 1,000,000 + sequence (Telangana 36 → 36000001 = BECCI-TS-000001).
// Numbers below 1,000,000 were issued before per-state numbering and keep showing as BECCI-TS-<6 digits>;
// demo accounts (no fee, no expiry) hold 900001+ and show as BECCI-TS-DEMO-01.
export const MEMBER_NO_PREFIX = "BECCI-";
export const DEMO_MEMBER_BASE = 900000;
export const STATE_BLOCK = 1_000_000;

/** GST state number → letter code used in the membership number. Never renumber an existing entry. */
export const STATE_CODES: Record<number, { code: string; name: string }> = {
  1: { code: "JK", name: "Jammu and Kashmir" }, 2: { code: "HP", name: "Himachal Pradesh" }, 3: { code: "PB", name: "Punjab" },
  4: { code: "CH", name: "Chandigarh" }, 5: { code: "UK", name: "Uttarakhand" }, 6: { code: "HR", name: "Haryana" }, 7: { code: "DL", name: "Delhi" },
  8: { code: "RJ", name: "Rajasthan" }, 9: { code: "UP", name: "Uttar Pradesh" }, 10: { code: "BR", name: "Bihar" }, 11: { code: "SK", name: "Sikkim" },
  12: { code: "AR", name: "Arunachal Pradesh" }, 13: { code: "NL", name: "Nagaland" }, 14: { code: "MN", name: "Manipur" }, 15: { code: "MZ", name: "Mizoram" },
  16: { code: "TR", name: "Tripura" }, 17: { code: "ML", name: "Meghalaya" }, 18: { code: "AS", name: "Assam" }, 19: { code: "WB", name: "West Bengal" },
  20: { code: "JH", name: "Jharkhand" }, 21: { code: "OD", name: "Odisha" }, 22: { code: "CG", name: "Chhattisgarh" }, 23: { code: "MP", name: "Madhya Pradesh" },
  24: { code: "GJ", name: "Gujarat" }, 26: { code: "DN", name: "Dadra and Nagar Haveli and Daman and Diu" }, 27: { code: "MH", name: "Maharashtra" },
  29: { code: "KA", name: "Karnataka" }, 30: { code: "GA", name: "Goa" }, 31: { code: "LD", name: "Lakshadweep" }, 32: { code: "KL", name: "Kerala" },
  33: { code: "TN", name: "Tamil Nadu" }, 34: { code: "PY", name: "Puducherry" }, 35: { code: "AN", name: "Andaman and Nicobar Islands" },
  36: { code: "TS", name: "Telangana" }, 37: { code: "AP", name: "Andhra Pradesh" }, 38: { code: "LA", name: "Ladakh" }, 97: { code: "OT", name: "Other Territory" },
  99: { code: "IN", name: "" }, // state not recorded
};
const BY_CODE = new Map(Object.entries(STATE_CODES).map(([n, s]) => [s.code, Number(n)]));
const BY_NAME = new Map(Object.entries(STATE_CODES).filter(([, s]) => s.name).map(([n, s]) => [norm(s.name), Number(n)]));
BY_NAME.set("orissa", 21); BY_NAME.set("pondicherry", 34); BY_NAME.set("tg", 36); BY_NAME.set("ts", 36); BY_NAME.set("ap", 37);
BY_NAME.set("dadra and nagar haveli", 26); BY_NAME.set("daman and diu", 26); BY_NAME.set("uttaranchal", 5);
function norm(s: string) { return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim(); }

/** GST state number for a member's state (name or code); 99 when it is not known. */
export function stateNumber(state: string | null | undefined): number {
  const s = String(state ?? "").trim();
  if (!s) return 99;
  if (/^\d{1,2}$/.test(s) && STATE_CODES[Number(s)]) return Number(s);
  return BY_CODE.get(s.toUpperCase()) ?? BY_NAME.get(norm(s)) ?? 99;
}

export const isDemoMemberNo = (n: number | null | undefined) => !!n && n > DEMO_MEMBER_BASE && n < DEMO_MEMBER_BASE + 100;
export const isLegacyMemberNo = (n: number | null | undefined) => !!n && n < STATE_BLOCK;

export const formatMemberNo = (n: number | null | undefined) => {
  if (!n) return null;
  if (isDemoMemberNo(n)) return `BECCI-TS-DEMO-${String(n - DEMO_MEMBER_BASE).padStart(2, "0")}`;
  if (isLegacyMemberNo(n)) return `BECCI-TS-${String(n).padStart(6, "0")}`;
  const st = STATE_CODES[Math.floor(n / STATE_BLOCK)]?.code ?? "IN";
  return `BECCI-${st}-${String(n % STATE_BLOCK).padStart(6, "0")}`;
};

/** Every stored number that BECCI-TS-000001, BECCI-AP-000001, AP-1, DEMO-01 or a bare number may refer to. */
export function parseMemberNos(q: string): number[] {
  const s = q.trim().toUpperCase().replace(/\s+/g, "").replace(/^BECCI-?/, "");
  const demo = /^(?:TS-?)?DEMO-?(\d{1,2})$/.exec(s);
  if (demo) return [DEMO_MEMBER_BASE + Number(demo[1])];
  const withState = /^([A-Z]{2})-?(\d{1,6})$/.exec(s);
  if (withState) {
    const st = BY_CODE.get(withState[1]), seq = Number(withState[2]);
    if (!st || !seq) return [];
    return withState[1] === "TS" ? [st * STATE_BLOCK + seq, seq] : [st * STATE_BLOCK + seq];
  }
  return /^\d{1,9}$/.test(s) && Number(s) > 0 ? [Number(s)] : [];
}
/** First candidate (kept for callers that need a single number). */
export const parseMemberNo = (q: string): number | null => parseMemberNos(q)[0] ?? null;
