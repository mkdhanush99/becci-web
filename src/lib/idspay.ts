// IDSpay client — per IDSpay "Company CIN Verification" technical document v1.0.
// Base: https://javabackend.idspay.in/api/v1/{uat|prod}; credentials travel in the JSON body.
// Server-only use: keys never reach the browser. Every call is logged to ApiUsage with its cost.

import { cashfreeDigilockerFetch, cashfreeDigilockerStart, cashfreeVerifyCin, cashfreeFor } from "./cashfree-verification";

const DEFAULT_BASE = "https://javabackend.idspay.in/api/v1";
// IDSPAY_BASE_URL exists only so tests can point at a local mock provider. Anything other than HTTPS, or plain
// HTTP to the local machine, is refused so credentials never travel unencrypted.
function baseUrl() {
  const b = process.env.IDSPAY_BASE_URL?.replace(/\/+$/, "");
  if (!b) return DEFAULT_BASE;
  if (/^https:\/\//.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(b + "/")) return b;
  throw new Error("IDSPAY_BASE_URL must use https");
}

/** httpStatus: provider code (status.code / http_response_code, else HTTP status). transportStatus: real HTTP status.
 *  ref: the provider's transaction reference when the response carries one (request_id, client_ref_num or data.client_id). */
export type IdspayResult = { httpStatus: number; transportStatus: number; ok: boolean; message: string; data: unknown; ref: string };

// Credentials: IDSPAY_API_ID + IDSPAY_API_KEY (shared); optional per-service overrides.
export type IdspayService = "CIN" | "GST" | "UDYAM" | "DIGILOCKER";

export async function idspayCall(service: IdspayService, endpoint: string, body: Record<string, string>): Promise<IdspayResult> {
  const env_ = process.env;
  // IDSpay requires the token_id field; accounts without a generated token use the literal "undefined"
  // (verified against prod on 2026-11-17). Set IDSPAY_<SERVICE>_TOKEN_ID if the dashboard issues one.
  // One key covers all services (verified 2026-11-17); IDSPAY_<SERVICE>_API_KEY overrides per service if ever needed.
  const api_id = env_.IDSPAY_API_ID, api_key = env_[`IDSPAY_${service}_API_KEY`] || env_.IDSPAY_API_KEY;
  const token_id = env_[`IDSPAY_${service}_TOKEN_ID`] || env_.IDSPAY_TOKEN_ID || "undefined";
  if (!api_id || !api_key) throw new Error("IDSpay is not configured in .env (IDSPAY_API_ID, IDSPAY_API_KEY)");
  const env = process.env.IDSPAY_ENV === "prod" ? "prod" : "uat";
  const res = await fetch(`${baseUrl()}/${env}${endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ api_id, api_key, token_id, ...body }),
    signal: AbortSignal.timeout(Number(process.env.IDSPAY_TIMEOUT_MS) || 20_000),
    cache: "no-store",
  });
  // Two documented shapes: {status:{code,type}, data} (CIN, Udyam, DigiLocker) and
  // {http_response_code, result_code: 101, result} (GST Advance).
  const json = (await res.json().catch(() => ({}))) as { status?: { code?: number; type?: string; message?: string }; message?: string; data?: unknown;
    http_response_code?: number; result_code?: number; result?: unknown; request_id?: string; client_ref_num?: string };
  const code = json.status?.code ?? json.http_response_code ?? res.status;
  const ok = json.status ? code === 200 && json.status.type === "success" : json.result_code === 101;
  const data = json.data ?? json.result ?? null;
  const d = (data && typeof data === "object" ? data : {}) as { client_id?: unknown; request_id?: unknown };
  const ref = String(json.request_id || json.client_ref_num || d.request_id || d.client_id || "").slice(0, 120);
  return { httpStatus: code, transportStatus: res.status, ok, message: json.status?.message || json.message || (json.result_code ? `result_code ${json.result_code}` : `HTTP ${res.status}`), data, ref };
}

/** The provider's status message, safe to log: credentials masked, long digit runs (IDs, numbers) cut, length capped. */
export function safeProviderMessage(msg: string) {
  let m = String(msg || "").replace(/\s+/g, " ").slice(0, 200);
  for (const k of [process.env.IDSPAY_API_KEY, process.env.IDSPAY_TOKEN_ID, process.env.IDSPAY_API_ID, process.env.CASHFREE_SECUREID_CLIENT_SECRET, process.env.CASHFREE_SECUREID_CLIENT_ID]) if (k && k.length > 3) m = m.split(k).join("***");
  return m.replace(/\d{6,}/g, "#");
}

// ---------- Company CIN ----------
export const CIN_RE = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;

export type CinInfo = {
  cin: string; companyName: string; companyStatus: string; category: string; subCategory: string; companyClass: string;
  incorporated: string; rocCode: string; registeredAddress: string; email: string; authorizedCapital: string; paidUpCapital: string;
  lastAgm: string; lastBs: string; listed: string;
  directors: { din: string; name: string; start: string; end: string }[];
};

const str = (v: unknown) => (v === null || v === undefined || v === "-" ? "" : String(v).replace(/\s+/g, " ").trim());

export function mapCin(data: unknown): CinInfo | null {
  const d = data as { company_name?: string; details?: { company_info?: Record<string, unknown>; directors?: Record<string, unknown>[] } } | null;
  const ci = d?.details?.company_info;
  if (!d?.company_name || !ci) return null;
  return {
    cin: str(ci.cin), companyName: str(d.company_name), companyStatus: str(ci.company_status), category: str(ci.company_category),
    subCategory: str(ci.company_sub_category), companyClass: str(ci.class_of_company), incorporated: str(ci.date_of_incorporation),
    rocCode: str(ci.roc_code), registeredAddress: str(ci.registered_address), email: str(ci.email_id),
    authorizedCapital: str(ci.authorized_capital), paidUpCapital: str(ci.paid_up_capital), lastAgm: str(ci.last_agm_date),
    lastBs: str(ci.last_bs_date), listed: str(ci.listed_status),
    directors: (d.details?.directors ?? []).map((x) => ({ din: str(x.din_number), name: str(x.director_name), start: str(x.start_date), end: str(x.end_date) })),
  };
}

// Cashfree Secure ID runs CIN checks when its keys are set (see cashfree-verification.ts); IDSPay otherwise.
export const verifyCin = (cin: string) => (cashfreeFor("CIN") ? cashfreeVerifyCin(cin) : idspayCall("CIN", "/verify/company-cin", { cin }));

// ---------- Udyam Basic (/srv2/validation/kyb/udyam/basic) ----------
export type UdyamInfo = {
  udyamNo: string; regDate: string; enterpriseName: string; enterpriseType: string; majorActivity: string; constitution: string;
  socialCategory: string; incorporationDate: string; nic: string; address: string; district: string; state: string; dic: string;
};
export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
export function mapUdyam(data: unknown): UdyamInfo | null {
  const d = data as { udyam_reg_no?: string; date_of_reg?: string; district_industries_center?: string; profile?: Record<string, unknown>;
    official_address?: Record<string, unknown>; industry?: Record<string, unknown>[] } | null;
  const p = d?.profile;
  if (!d || !p?.enterprise_name) return null;
  const a = d.official_address ?? {};
  return {
    udyamNo: str(d.udyam_reg_no), regDate: str(d.date_of_reg), enterpriseName: str(p.enterprise_name), enterpriseType: str(p.enterprise_type),
    majorActivity: str(p.major_activity), constitution: str(p.organization_type), socialCategory: str(p.social_category),
    incorporationDate: str(p.date_of_incorporation || p.date_of_commencement),
    nic: (d.industry ?? []).map((x) => [str(x.nic_code), str(x.activity_description)].filter(Boolean).join(" ")).join("; "),
    address: ["flat", "premises", "village", "road", "block", "city", "pincode"].map((k) => str(a[k])).filter(Boolean).join(", "),
    district: str(a.district), state: str(a.state), dic: str(d.district_industries_center),
  };
}
export const verifyUdyam = (udyam: string) => idspayCall("UDYAM", "/srv2/validation/kyb/udyam/basic", { udyam_registration_no: udyam });

// ---------- GST Advance (/srv2/validation/kyb/gst-advance) ----------
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export type GstInfo = {
  gstin: string; legalName: string; tradeName: string; status: string; constitution: string; regDate: string; cancelDate: string;
  taxpayerType: string; turnoverSlab: string; turnoverFY: string; natureOfBusiness: string[]; members: string[]; address: string;
  filingDelays: number; einvoice: string;
};
export function mapGst(data: unknown): GstInfo | null {
  const r = data as { taxpayerDetails?: Record<string, unknown>; gst_filing_delay_summary?: { gst_delay_count_overall?: number };
    business_places?: { pradr?: { adr?: string } }; taxpayerReturnDetails?: unknown } | null;
  const t = r?.taxpayerDetails;
  if (!r || !t?.gstin) return null;
  const pr = (r.business_places?.pradr ?? (t.pradr as { adr?: string } | undefined)) ?? {};
  return {
    gstin: str(t.gstin), legalName: str(t.lgnm), tradeName: str(t.tradeNam), status: str(t.sts), constitution: str(t.ctb),
    regDate: str(t.rgdt), cancelDate: str(t.cxdt), taxpayerType: str(t.dty), turnoverSlab: str(t.aggreTurnOver), turnoverFY: str(t.aggreTurnOverFY),
    natureOfBusiness: Array.isArray(t.nba) ? t.nba.map(str) : [], members: Array.isArray(t.mbr) ? t.mbr.map(str) : [],
    address: str(pr.adr), filingDelays: Number(r.gst_filing_delay_summary?.gst_delay_count_overall ?? 0), einvoice: str(t.mandatedeInvoice),
  };
}
export const verifyGst = (gstin: string) => idspayCall("GST", "/srv2/validation/kyb/gst-advance", { gstin });

// ---------- DigiLocker Digital KYC (/srv2/validation/digilocker-digital-kyc) ----------
// Per IDSPay "Digi Locker Digital KYC" v1.0 and the API dashboard: one endpoint, two methods.
//   generateToken { redirectUrl*, logoUrl*, aadhaar_number (optional, never sent by BECCI) }
//     → data { client_id, token, url, expiry_seconds }  — the member completes DigiLocker at `url`, then returns to redirectUrl.
//   fetchDetails  { client_id } → the member's DigiLocker KYC details (shape not in the document; mapped by mapAadhaar).
const DIGILOCKER = "/srv2/validation/digilocker-digital-kyc";
// Cashfree Secure ID runs DigiLocker when its keys are set (same result shapes); IDSPay otherwise.
export const digilockerStart = (redirectUrl: string, logoUrl: string) =>
  cashfreeFor("DIGILOCKER") ? cashfreeDigilockerStart(redirectUrl) : idspayCall("DIGILOCKER", DIGILOCKER, { methodName: "generateToken", redirectUrl, logoUrl });
export const digilockerFetch = (clientId: string) =>
  cashfreeFor("DIGILOCKER") ? cashfreeDigilockerFetch(clientId) : idspayCall("DIGILOCKER", DIGILOCKER, { methodName: "fetchDetails", client_id: clientId });
/** generateToken response → where to send the member. Real production response (2026-12-08):
 *  data { client_id: "<uuid>", token: "<hex>", url: "https://javabackend.idspay.in/api/v1/prod/srv2/v1/digilocker/start/<client_id>", expiry_seconds: 1800 }
 *  The url already identifies the session, so it is used exactly as returned; the token is not needed by BECCI. */
export function digilockerSession(data: unknown): { clientId: string; url: string; expires: number } | null {
  const d = data as { client_id?: string; token?: string; url?: string; expiry_seconds?: number } | null;
  const local = !!(process.env.IDSPAY_BASE_URL || process.env.CASHFREE_SECUREID_BASE_URL) && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(d?.url ?? ""); // mock provider in tests
  if (!d?.client_id || !d.url || !(/^https:\/\//.test(d.url) || local)) return null;
  return { clientId: String(d.client_id), url: d.url, expires: Math.min(Math.max(Number(d.expiry_seconds) || 1800, 300), 3600) };
}

// Aadhaar e-KYC (DigiLocker fetchDetails) → only demographic fields permitted for prefill.
// Fields per IDSpay DigiLocker doc (fetchDetails): name, gender M/F/T, dob DD-MM-YYYY, careOf "S/O: X", address{house,street,landmark,loc,po,dist,subdist,vtc,pc,state}.
// maskedAdharNumber, image and xmlResponse are deliberately never mapped or stored.
export type AadhaarPrefill = { firstName: string; lastName: string; dob: string; gender: string; relationName: string; house: string; street: string; landmark: string; city: string; mandal: string; postOffice: string; district: string; addrState: string; pincode: string };
// Depth-first search for the first non-empty string/number under any of the keys (case-insensitive).
function find(obj: unknown, keys: string[]): string {
  const want = keys.map((k) => k.toLowerCase());
  const stack: unknown[] = [obj];
  while (stack.length) {
    const cur = stack.pop();
    if (Array.isArray(cur)) { stack.push(...cur); continue; }
    if (cur && typeof cur === "object") {
      for (const [k, v] of Object.entries(cur)) if (want.includes(k.toLowerCase()) && (typeof v === "string" || typeof v === "number") && String(v).trim()) return String(v);
      stack.push(...Object.values(cur));
    }
  }
  return "";
}
// Try keys in priority order (e.g. vtc before loc).
const pick = (d: unknown, keys: string[]) => (keys.map((k) => find(d, [k])).find(Boolean) || "").trim();
export function mapAadhaar(d: unknown): AadhaarPrefill | null {
  const full = pick(d, ["name", "full_name", "fullName", "name_as_per_aadhaar"]);
  if (!full) return null;
  const parts = full.split(/\s+/);
  const rawDob = pick(d, ["dob", "date_of_birth", "dateOfBirth"]);
  const m = rawDob.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const g = pick(d, ["gender"]).toUpperCase();
  return {
    firstName: parts.slice(0, -1).join(" ") || parts[0], lastName: parts.length > 1 ? parts[parts.length - 1] : parts[0],
    dob: m ? `${m[3]}-${m[2]}-${m[1]}` : /^\d{4}-\d{2}-\d{2}$/.test(rawDob) ? rawDob : "",
    gender: g.startsWith("M") ? "Male" : g.startsWith("F") ? "Female" : g.startsWith("T") || g.startsWith("O") ? "Others" : "",
    relationName: pick(d, ["care_of", "careof", "co", "father_name", "fatherName"]).replace(/^(S\/O|D\/O|W\/O|C\/O)[:\s]*/i, ""),
    house: pick(d, ["house", "house_number"]), street: pick(d, ["street"]), landmark: pick(d, ["landmark"]),
    city: pick(d, ["vtc", "city", "locality", "loc"]), mandal: pick(d, ["subdist", "sub_district"]), postOffice: pick(d, ["po", "post_office"]),
    district: pick(d, ["dist", "district"]), addrState: pick(d, ["state"]),
    pincode: pick(d, ["pc", "pincode", "zip", "pin"]).replace(/\D/g, "").slice(0, 6),
  };
}

// Self-check: node src/lib/idspay.ts — uses the documented CIN response shape.
if (import.meta.url === `file://${process.argv[1]}`) {
  const sample = { client_id: "company_x", company_id: "U94110TS2026NPL222589", company_type: "Company", company_name: "TEST CO", details: {
    company_info: { cin: "U94110TS2026NPL222589", roc_code: "RoC-Hyderabad", company_category: "Company limited by guarantee", class_of_company: "Private", date_of_incorporation: "2026-01-01", registered_address: "Begumpet", company_status: "Active", address_other_than_ro: "-", active_compliance: null },
    directors: [{ din_number: "01234567", director_name: "A B", start_date: "2026-01-01", end_date: null, surrendered_din: null }], charges: [] } };
  const m = mapCin(sample);
  const fail = (msg: string) => { throw new Error(msg); };
  if (!m) fail("mapCin returned null");
  if (m!.companyName !== "TEST CO" || m!.companyStatus !== "Active" || m!.directors[0].din !== "01234567" || m!.directors[0].end !== "") fail("mapCin fields");
  if (mapCin({ company_name: null, details: [] }) !== null) fail("error shape should map to null");
  if (!CIN_RE.test("U94110TS2026NPL222589") || CIN_RE.test("U9411TS2026NPL222589")) fail("CIN regex");
  const u = mapUdyam({ udyam_reg_no: "UDYAM-AP-08-0000093", date_of_reg: "07/07/2020", district_industries_center: "KRISHNA", profile: { enterprise_name: "GOWRI WORKS", enterprise_type: "Micro", major_activity: "Services", organization_type: "Private Limited Company", social_category: "OBC", date_of_incorporation: "20/08/2022" },
    official_address: { flat: "57/4", city: "PEDAPUDI", pincode: "521333", state: "ANDHRA PRADESH", district: "KRISHNA" }, industry: [{ nic_code: "74909", activity_description: "Other technical activities" }] });
  if (u?.enterpriseName !== "GOWRI WORKS" || u.socialCategory !== "OBC" || u.district !== "KRISHNA" || !u.nic.startsWith("74909") || u.address !== "57/4, PEDAPUDI, 521333") fail("mapUdyam");
  const g = mapGst({ taxpayerDetails: { gstin: "27AAACR5055K1Z7", lgnm: "RELIANCE INDUSTRIES LIMITED", tradeNam: "RELIANCE", sts: "Active", ctb: "Public Limited Company", rgdt: "01/07/2017", cxdt: "", dty: "Regular", aggreTurnOver: "Slab: Rs. 500 Cr. and above", nba: ["Retail Business"], mbr: ["A B"] },
    gst_filing_delay_summary: { gst_delay_count_overall: 1 }, business_places: { pradr: { adr: "Navi Mumbai" } } });
  if (g?.legalName !== "RELIANCE INDUSTRIES LIMITED" || g.status !== "Active" || g.filingDelays !== 1 || g.address !== "Navi Mumbai" || g.members[0] !== "A B") fail("mapGst");
  if (!GSTIN_RE.test("27AAACR5055K1Z7") || GSTIN_RE.test("27AAACR5055K1Y7")) fail("GSTIN regex");
  if (!UDYAM_RE.test("UDYAM-TS-02-0012345")) fail("Udyam regex");
  const k = mapAadhaar({ status: "s", maskedAdharNumber: "xxxxxxxx6198", name: "Ravi Kumar Test", gender: "M", dob: "05-08-1997", careOf: "S/O: Abrahom Test",
    address: { house: "631 B", street: "Victory First Street", landmark: "Ext", loc: "abc", po: "Cheyyar", dist: "Warangal", subdist: "Hanamkonda", vtc: "Kazipet", pc: "506003", state: "Telangana", country: "India" }, image: "BASE64", xmlResponse: "<xml/>" });
  if (!k || k.firstName !== "Ravi Kumar" || k.lastName !== "Test" || k.dob !== "1997-08-05" || k.gender !== "Male" || k.relationName !== "Abrahom Test"
    || k.city !== "Kazipet" || k.mandal !== "Hanamkonda" || k.postOffice !== "Cheyyar" || k.district !== "Warangal" || k.pincode !== "506003" || k.addrState !== "Telangana") fail("mapAadhaar " + JSON.stringify(k));
  if (JSON.stringify(k).includes("6198") || JSON.stringify(k).includes("BASE64")) fail("mapAadhaar leaked Aadhaar number/image");
  // Real production fetchDetails shape (2026-12-08), dummy values.
  const k2 = mapAadhaar({ client_id: "x", digilocker_metadata: { name: "Asha Rao", gender: "F", dob: "26-08-2004" },
    aadhaar_xml_data: { full_name: "Asha Rao", care_of: "C/O: Ravi Rao", dob: "26-08-2004", zip: "509321", profile_image: "BASE64", gender: "F", masked_aadhaar: "xxxxxxxx6143",
      full_address: "C/O: Ravi Rao, Khanapur, K.v. Rangareddy, Telangana, 509321", address: { country: "India", dist: "K.v. Rangareddy", state: "Telangana", po: "Khanapur", subdist: "Talakondapalle", vtc: "Khanapur" } }, xml_url: null });
  if (!k2 || k2.firstName !== "Asha" || k2.lastName !== "Rao" || k2.dob !== "2004-08-26" || k2.gender !== "Female" || k2.relationName !== "Ravi Rao"
    || k2.city !== "Khanapur" || k2.pincode !== "509321" || k2.addrState !== "Telangana" || k2.district !== "K.v. Rangareddy" || k2.mandal !== "Talakondapalle") fail("mapAadhaar real shape " + JSON.stringify(k2));
  if (JSON.stringify(k2).includes("6143") || JSON.stringify(k2).includes("BASE64")) fail("mapAadhaar leaked (real shape)");
  console.log("idspay.ts: all checks passed");
}
