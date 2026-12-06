// GST invoice maths and validation. Pure module (no server imports): used by the editor for the live preview,
// by the server to store totals, by the PDF and by the unit tests, so every place computes the same numbers.
// Money is in paise (integers). Rates are hundredths of a percent (1800 = 18%). Quantities are thousandths.

export const STATES: [code: string, name: string][] = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"],
  ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"],
  ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"],
  ["24", "Gujarat"], ["26", "Dadra and Nagar Haveli and Daman and Diu"], ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"],
  ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"], ["35", "Andaman and Nicobar Islands"],
  ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other Territory"],
];
const STATE_NAME = new Map(STATES);
export const stateName = (code: string) => STATE_NAME.get(code) ?? "";
export const stateLabel = (code: string) => (STATE_NAME.has(code) ? `${stateName(code)} (${code})` : "");
export const stateCodeFromName = (name: string) => STATES.find(([, n]) => n.toLowerCase() === String(name || "").trim().toLowerCase())?.[0] ?? "";

/** GST rate slabs, hundredths of a percent. */
export const GST_RATES = [0, 25, 300, 500, 1200, 1800, 2800, 4000];
export const rateLabel = (r: number) => `${(r / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;

export const UNITS: [string, string][] = [
  ["NOS", "Numbers"], ["PCS", "Pieces"], ["HRS", "Hours"], ["DAY", "Days"], ["MON", "Months"], ["KGS", "Kilograms"], ["GMS", "Grams"],
  ["LTR", "Litres"], ["MTR", "Metres"], ["SQF", "Square feet"], ["SQM", "Square metres"], ["BOX", "Boxes"], ["SET", "Sets"], ["PAC", "Packs"], ["OTH", "Others"],
];

/* ---------- validation ---------- */
const CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const GSTIN_FORMAT = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export function gstinCheckChar(first14: string) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = CH.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CH[(36 - (sum % 36)) % 36];
}
/** Null when valid, else a plain-language problem. */
export function gstinProblem(raw: string): string | null {
  const g = normGstin(raw);
  if (g.length !== 15) return "A GSTIN has 15 characters, like 36AABCU9603R1ZM.";
  if (!GSTIN_FORMAT.test(g)) return "This is not in the GSTIN format (2 digits, 10-character PAN, entity number, Z, check character).";
  if (!STATE_NAME.has(g.slice(0, 2))) return `The first two digits (${g.slice(0, 2)}) are not a GST state code.`;
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return "The last character does not match — check for a typing mistake.";
  return null;
}
export const normGstin = (s: string) => String(s || "").toUpperCase().replace(/[\s-]/g, "");
export const gstinState = (g: string) => normGstin(g).slice(0, 2);
export const gstinPan = (g: string) => normGstin(g).slice(2, 12);

/** HSN (goods): 4, 6 or 8 digits. SAC (services): 6 digits starting 99. */
export function hsnProblem(code: string, kind: "goods" | "service"): string | null {
  const c = String(code || "").trim();
  if (!c) return kind === "service" ? "Enter the SAC code." : "Enter the HSN code.";
  if (kind === "service") return /^99\d{4}$/.test(c) ? null : "A SAC code has 6 digits and starts with 99, like 998314.";
  return /^(\d{4}|\d{6}|\d{8})$/.test(c) ? null : "An HSN code has 4, 6 or 8 digits.";
}

/* ---------- money ---------- */
export const rupees = (paise: number) => {
  const neg = paise < 0, p = Math.abs(paise);
  return `${neg ? "−" : ""}₹${(Math.floor(p / 100)).toLocaleString("en-IN")}.${String(p % 100).padStart(2, "0")}`;
};
/** "1,234.50" → 123450 paise. Returns null when not a valid amount. */
export function parsePaise(s: string | number): number | null {
  const t = String(s ?? "").replace(/[,₹\s]/g, "");
  if (!t) return 0;
  if (!/^\d{1,11}(\.\d{0,2})?$/.test(t)) return null;
  const [i, f = ""] = t.split(".");
  return Number(i) * 100 + Number((f + "00").slice(0, 2));
}
export function parseMilli(s: string | number): number | null {
  const t = String(s ?? "").replace(/[,\s]/g, "");
  if (!/^\d{1,9}(\.\d{0,3})?$/.test(t)) return null;
  const [i, f = ""] = t.split(".");
  return Number(i) * 1000 + Number((f + "000").slice(0, 3));
}
export const fromMilli = (n: number) => (n / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3, useGrouping: false });
export const fromPaise = (n: number) => (n % 100 ? (n / 100).toFixed(2) : String(n / 100));

/* ---------- calculation ---------- */
export type LineIn = { qtyMilli: number; rate: number; discountType: "pct" | "amt"; discountVal: number; gstRate: number };
export type LineOut = { gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number };
export type Totals = { subtotal: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; beforeRound: number; roundOff: number; total: number; interState: boolean; byRate: { rate: number; taxable: number; cgst: number; sgst: number; igst: number }[] };

const half = (n: number) => Math.round(n); // round half away from zero for positives

export function calcLine(l: LineIn, interState: boolean): LineOut {
  const gross = half((l.qtyMilli * l.rate) / 1000);
  const discount = Math.min(gross, Math.max(0, l.discountType === "pct" ? half((gross * Math.min(10000, l.discountVal)) / 10000) : l.discountVal));
  const taxable = gross - discount;
  let cgst = 0, sgst = 0, igst = 0;
  if (interState) igst = half((taxable * l.gstRate) / 10000);
  else { cgst = half((taxable * l.gstRate) / 20000); sgst = cgst; }
  return { gross, discount, taxable, cgst, sgst, igst, amount: taxable + cgst + sgst + igst };
}

/** Intra-state (supplier state = place of supply): CGST + SGST, each half the rate. Otherwise IGST. Total rounded to the rupee. */
export function calcInvoice(lines: LineIn[], supplierState: string, placeOfSupply: string): { lines: LineOut[]; totals: Totals } {
  const interState = !!supplierState && !!placeOfSupply && supplierState !== placeOfSupply;
  const out = lines.map((l) => calcLine(l, interState));
  const sum = (k: keyof LineOut) => out.reduce((a, o) => a + o[k], 0);
  const beforeRound = sum("amount");
  const total = Math.round(beforeRound / 100) * 100;
  const byRateMap = new Map<number, { rate: number; taxable: number; cgst: number; sgst: number; igst: number }>();
  lines.forEach((l, i) => {
    const r = byRateMap.get(l.gstRate) ?? { rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    r.taxable += out[i].taxable; r.cgst += out[i].cgst; r.sgst += out[i].sgst; r.igst += out[i].igst;
    byRateMap.set(l.gstRate, r);
  });
  return {
    lines: out,
    totals: {
      subtotal: sum("gross"), discount: sum("discount"), taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"),
      beforeRound, roundOff: total - beforeRound, total, interState, byRate: [...byRateMap.values()].sort((a, b) => a.rate - b.rate),
    },
  };
}

/* ---------- dates and numbering (Indian time) ---------- */
const IST = 5.5 * 36e5;
export const istDate = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
/** Midnight IST for a YYYY-MM-DD string. */
export const fromIstDate = (s: string) => new Date(new Date(`${s}T00:00:00Z`).getTime() - IST);
/** Financial year April–March: "2026-27". */
export function financialYear(d: Date) {
  const [y, m] = istDate(d).split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
/** PREFIX/26-27/0001 — at most 16 characters (GST rule 46), unique per financial year. */
export const invoiceNumber = (prefix: string, fy: string, seq: number) => `${prefix}/${fy.slice(2)}/${String(seq).padStart(4, "0")}`;
export const PREFIX_RE = /^[A-Z0-9]{1,5}$/;

/* ---------- amount in words (Indian numbering) ---------- */
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function two(n: number) { return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`; }
function three(n: number) { const h = Math.floor(n / 100), r = n % 100; return [h ? `${ONES[h]} Hundred` : "", r ? two(r) : ""].filter(Boolean).join(" "); }
export function inWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), thousand = Math.floor((n % 1e5) / 1e3), rest = n % 1e3;
  if (crore) parts.push(`${inWords(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rest) parts.push(three(rest));
  return parts.join(" ");
}
export function amountInWords(paise: number) {
  const r = Math.floor(paise / 100), p = paise % 100;
  return `Rupees ${inWords(r)}${p ? ` and ${two(p)} Paise` : ""} Only`;
}

export const ACCENTS: Record<string, { label: string; hex: string }> = {
  becci: { label: "BECCI navy and gold", hex: "#0A2352" },
  navy: { label: "Navy", hex: "#10365C" }, teal: { label: "Teal", hex: "#0F5E5A" }, maroon: { label: "Maroon", hex: "#7A1F2B" },
  green: { label: "Green", hex: "#1F5F2E" }, charcoal: { label: "Charcoal", hex: "#2D3340" }, indigo: { label: "Indigo", hex: "#3B2F7A" },
};
export const accentHex = (k: string) => (ACCENTS[k] ?? ACCENTS.becci).hex;
/** The BECCI house style adds gold detailing (header rule, bill-to bar, total edge) to the navy. */
export const BECCI_GOLD = "#C6A15B";
export const accentGold = (k: string) => (k === "becci" || !ACCENTS[k] ? BECCI_GOLD : null);

/** Blank customer for the invoice editor (shared by server and client code). */
export const emptyCustomer = () => ({ name: "", gstin: "", address: "", city: "", stateCode: "", pincode: "", email: "", phone: "" } as { id?: string; name: string; gstin: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string });

/* ---------- credit notes (section 34, CGST Act) ---------- */
export const CREDIT_REASONS: [string, string][] = [
  ["return", "Goods returned"], ["discount", "Discount after sale"], ["deficiency", "Deficiency in goods or services"],
  ["excess", "Excess amount charged"], ["correction", "Correction in invoice"], ["other", "Other"],
];
export const creditReasonLabel = (k: string) => CREDIT_REASONS.find(([x]) => x === k)?.[1] ?? k;
/** Last day to issue a credit note for an invoice of financial year "2026-27": 30 November 2027. */
export const creditDeadline = (fy: string) => `${Number(fy.slice(0, 4)) + 1}-11-30`;
/** Share of a line's taxable value for a returned quantity. */
export const proRata = (taxable: number, qtyMilli: number, ofQtyMilli: number) => (ofQtyMilli > 0 ? Math.round((taxable * qtyMilli) / ofQtyMilli) : 0);
