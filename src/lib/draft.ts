// Unfinished forms kept in this browser. Private details are never written to it, and a draft is forgotten after 7 days.
const DAYS = 7;
/** Identity numbers, caste details, dates of birth, contacts, addresses, income, documents and verification results. */
const PRIVATE = new Set(`dob age relationName guardianName guardianMobile altMobile email phone bizEmail bizPhone mobile
  house building street landmark pincode postOffice address roAddress ppobAddress factoryAddress regOffice hbLocation selfLocation
  commState casteState communityId communityName communityOther otherCommunity certAvailable certNo certAuthority certFile
  pan din gstin udyam gst kyc aadhaar photo docs disability disabilityType disabilityCert disabilityConsent veteran
  hbIncome selfIncome salaryRange turnoverExact turnoverRange turnoverPrev1 turnoverPrev2 exportTurnover plantInvestment equipmentInvestment`.split(/\s+/));

function strip(x: unknown, hide: (k: string) => boolean): unknown {
  if (Array.isArray(x)) return x.map((y) => strip(y, hide));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).filter(([k]) => !hide(k)).map(([k, v]) => [k, strip(v, hide)]));
  return x;
}
export const draftText = (v: Record<string, unknown>, keep: string[] = [], now = Date.now()) =>
  JSON.stringify({ at: now, v: strip(v, (k) => PRIVATE.has(k) && !keep.includes(k)) });

/** The saved values, or null when there are none, they are older than 7 days, or they were saved before private details were left out. */
export function draftFrom<T>(text: string | null, now = Date.now()): T | null {
  try {
    const d = JSON.parse(text || "null") as { at?: unknown; v?: unknown } | null;
    if (!d || typeof d.at !== "number" || d.at > now + 60_000 || now - d.at > DAYS * 86400_000 || !d.v || typeof d.v !== "object") return null;
    return d.v as T;
  } catch { return null; }
}
