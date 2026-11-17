import "server-only";
import { db } from "./db";
import { CIN_RE, GSTIN_RE, UDYAM_RE, mapCin, mapGst, mapUdyam, verifyCin, verifyGst, verifyUdyam, type IdspayResult } from "./idspay";

// Uniform verification record for admin UI, member form and stored applications.
export type Verified = { title: string; status: string; active: boolean; fields: [string, string][]; people: string[]; peopleLabel: string; prefill: Record<string, string> };
export type VerifyKind = "cin" | "gst" | "udyam";

const KINDS: Record<VerifyKind, { re: RegExp; hint: string; endpoint: string; cost: number; call: (v: string) => Promise<IdspayResult>; map: (d: unknown) => Verified | null }> = {
  cin: { re: CIN_RE, hint: "21-character CIN, e.g. U94110TS2026NPL222589", endpoint: "company-cin", cost: 150, call: verifyCin, map: (d) => {
    const i = mapCin(d); if (!i) return null;
    return { title: i.companyName, status: i.companyStatus, active: /active/i.test(i.companyStatus), peopleLabel: "Directors",
      people: i.directors.map((x) => `${x.name} (DIN ${x.din}) ${x.start}${x.end ? ` – ${x.end}` : " – current"}`),
      fields: [["Company", i.companyName], ["Status", i.companyStatus], ["CIN", i.cin], ["Category", [i.category, i.subCategory].filter(Boolean).join(" · ")], ["Class", i.companyClass], ["Incorporated", i.incorporated], ["ROC", i.rocCode],
        ["Authorised / paid-up capital", [i.authorizedCapital, i.paidUpCapital].filter(Boolean).join(" / ")], ["Last AGM / balance sheet", [i.lastAgm, i.lastBs].filter(Boolean).join(" / ")],
        ["Listed", i.listed], ["Registered address", i.registeredAddress], ["Directors", i.directors.filter((x) => !x.end).map((x) => x.name).join(", ")]],
      prefill: { name: i.companyName, incDate: i.incorporated, regOffice: i.registeredAddress, roAddress: i.registeredAddress } };
  } },
  gst: { re: GSTIN_RE, hint: "15-character GSTIN, e.g. 36AAAAA0000A1Z5", endpoint: "gst-advance", cost: 200, call: verifyGst, map: (d) => {
    const i = mapGst(d); if (!i) return null;
    return { title: i.legalName + (i.tradeName && i.tradeName !== i.legalName ? ` (${i.tradeName})` : ""), status: i.status, active: /active/i.test(i.status), peopleLabel: "Members / partners",
      people: i.members,
      fields: [["Legal name", i.legalName], ["Trade name", i.tradeName], ["GST status", i.status], ["GSTIN", i.gstin], ["Constitution", i.constitution], ["Registered", i.regDate], ["Cancelled", i.cancelDate], ["Taxpayer type", i.taxpayerType],
        ["Late filings (overall)", String(i.filingDelays)], ["Nature of business", i.natureOfBusiness.join(", ")], ["Principal place", i.address]],
      prefill: { name: i.legalName, brand: i.tradeName, roAddress: i.address } };
  } },
  udyam: { re: UDYAM_RE, hint: "UDYAM-XX-00-0000000", endpoint: "udyam-basic", cost: 240, call: verifyUdyam, map: (d) => {
    const i = mapUdyam(d); if (!i) return null;
    const nature = /manufactur/i.test(i.majorActivity) ? "Manufacturing" : /trad/i.test(i.majorActivity) ? "Trading" : /service/i.test(i.majorActivity) ? "Services" : "";
    return { title: i.enterpriseName, status: i.enterpriseType ? `${i.enterpriseType} enterprise` : "Registered", active: true, peopleLabel: "", people: [],
      fields: [["Enterprise", i.enterpriseName], ["MSME classification", i.enterpriseType], ["Udyam no.", i.udyamNo], ["Registered on", i.regDate], ["Major activity", i.majorActivity], ["Organisation type", i.constitution],
        ["Incorporated", i.incorporationDate], ["NIC", i.nic], ["DIC", i.dic], ["Address", [i.address, i.district, i.state].filter(Boolean).join(", ")]],
      // Social category from the Udyam record is admin-only; never prefilled into the form.
      prefill: { name: i.enterpriseName, nature, activity: i.nic, roAddress: [i.address, i.district, i.state].filter(Boolean).join(", "), roDistrict: i.district } };
  } },
};

export const verifyHint = (k: VerifyKind) => KINDS[k].hint;
export const verifyRe = (k: VerifyKind) => KINDS[k].re;

export async function runVerification(kind: VerifyKind, raw: string, actorId: string, fresh = false): Promise<{ result?: Verified; cached?: boolean; at?: Date; error?: string }> {
  const k = KINDS[kind];
  const value = raw.trim().toUpperCase();
  if (!k.re.test(value)) return { error: `Enter a valid ${k.hint}.` };
  const hit = fresh ? null : await db.apiUsage.findFirst({ where: { provider: "idspay", endpoint: k.endpoint, key: value, status: 200, at: { gt: new Date(Date.now() - 30 * 86400_000) } }, orderBy: { at: "desc" } });
  if (hit?.result) {
    try { const r = k.map(JSON.parse(hit.result)); if (r) return { result: r, cached: true, at: hit.at }; } catch { /* re-fetch */ }
  }
  try {
    const r = await k.call(value);
    const result = r.ok ? k.map(r.data) : null;
    await db.apiUsage.create({ data: { provider: "idspay", endpoint: k.endpoint, key: value, ip: actorId, status: result ? 200 : r.httpStatus,
      costPaise: r.httpStatus === 200 || r.httpStatus === 422 ? k.cost : 0, result: result ? JSON.stringify(r.data) : "" } });
    if (!result) return { error: `Could not verify: ${r.message}.` };
    return { result, cached: false, at: new Date() };
  } catch (e) {
    console.error("verify error:", (e as Error).message);
    return { error: "Verification service is unavailable right now." };
  }
}
