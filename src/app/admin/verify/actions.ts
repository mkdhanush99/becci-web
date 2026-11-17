"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { CIN_RE, GSTIN_RE, UDYAM_RE, mapCin, mapGst, mapUdyam, verifyCin, verifyGst, verifyUdyam, type IdspayResult } from "@/lib/idspay";

// One shape for every verification so admin UI and member records stay uniform.
export type Verified = { title: string; status: string; active: boolean; fields: [string, string][]; people: string[]; peopleLabel: string };
export type VerifyKind = "cin" | "gst" | "udyam";
export type VerifyState = { error?: string; result?: Verified; cached?: boolean; at?: string } | null;

const KINDS: Record<VerifyKind, { re: RegExp; hint: string; endpoint: string; cost: number; call: (v: string) => Promise<IdspayResult>; map: (d: unknown) => Verified | null }> = {
  cin: { re: CIN_RE, hint: "21-character CIN, e.g. U94110TS2026NPL222589", endpoint: "company-cin", cost: 150, call: verifyCin, map: (d) => {
    const i = mapCin(d); if (!i) return null;
    return { title: i.companyName, status: i.companyStatus, active: /active/i.test(i.companyStatus), peopleLabel: "Directors",
      people: i.directors.map((x) => `${x.name} (DIN ${x.din}) ${x.start}${x.end ? ` – ${x.end}` : " – current"}`),
      fields: [["CIN", i.cin], ["Category", [i.category, i.subCategory].filter(Boolean).join(" · ")], ["Class", i.companyClass], ["Incorporated", i.incorporated], ["ROC", i.rocCode],
        ["Authorised / paid-up capital", [i.authorizedCapital, i.paidUpCapital].filter(Boolean).join(" / ")], ["Last AGM / balance sheet", [i.lastAgm, i.lastBs].filter(Boolean).join(" / ")],
        ["Listed", i.listed], ["Registered address", i.registeredAddress]] };
  } },
  gst: { re: GSTIN_RE, hint: "15-character GSTIN, e.g. 36AAAAA0000A1Z5", endpoint: "gst-advance", cost: 200, call: verifyGst, map: (d) => {
    const i = mapGst(d); if (!i) return null;
    return { title: i.legalName + (i.tradeName && i.tradeName !== i.legalName ? ` (${i.tradeName})` : ""), status: i.status, active: /active/i.test(i.status), peopleLabel: "Members / partners",
      people: i.members,
      fields: [["GSTIN", i.gstin], ["Constitution", i.constitution], ["Registered", i.regDate], ["Cancelled", i.cancelDate], ["Taxpayer type", i.taxpayerType],
        ["Turnover slab", [i.turnoverSlab, i.turnoverFY && `FY ${i.turnoverFY}`].filter(Boolean).join(" · ")], ["Late filings (overall)", String(i.filingDelays)],
        ["E-invoice mandated", i.einvoice], ["Nature of business", i.natureOfBusiness.join(", ")], ["Principal place", i.address]] };
  } },
  udyam: { re: UDYAM_RE, hint: "UDYAM-XX-00-0000000", endpoint: "udyam-basic", cost: 240, call: verifyUdyam, map: (d) => {
    const i = mapUdyam(d); if (!i) return null;
    return { title: i.enterpriseName, status: i.enterpriseType ? `${i.enterpriseType} enterprise` : "Registered", active: true, peopleLabel: "", people: [],
      fields: [["Udyam no.", i.udyamNo], ["Registered on", i.regDate], ["Activity", i.majorActivity], ["Organisation type", i.constitution], ["Social category (Udyam record)", i.socialCategory],
        ["Incorporated", i.incorporationDate], ["NIC", i.nic], ["DIC", i.dic], ["Address", [i.address, i.district, i.state].filter(Boolean).join(", ")]] };
  } },
};

export async function checkVerification(kind: VerifyKind, _: VerifyState, fd: FormData): Promise<VerifyState> {
  const admin = await requireAdmin();
  const k = KINDS[kind];
  const value = String(fd.get("value") || "").trim().toUpperCase();
  const memberId = String(fd.get("memberId") || "");
  if (!k.re.test(value)) return { error: `Enter a valid ${k.hint}.` };

  let result: Verified | null = null, cached = false, at = new Date();
  const hit = fd.get("fresh") === "1" ? null : await db.apiUsage.findFirst({ where: { provider: "idspay", endpoint: k.endpoint, key: value, status: 200, at: { gt: new Date(Date.now() - 30 * 86400_000) } }, orderBy: { at: "desc" } });
  if (hit?.result) {
    try { result = k.map(JSON.parse(hit.result)); cached = !!result; at = hit.at; } catch { result = null; }
  }
  if (!result) {
    try {
      const r = await k.call(value);
      result = r.ok ? k.map(r.data) : null;
      // Store the raw-but-mapped-later payload only on success; cost per IDSpay billing (200/422).
      await db.apiUsage.create({ data: { provider: "idspay", endpoint: k.endpoint, key: value, ip: admin.id, status: result ? 200 : r.httpStatus,
        costPaise: r.httpStatus === 200 || r.httpStatus === 422 ? k.cost : 0, result: result ? JSON.stringify(r.data) : "" } });
      if (!result) return { error: `IDSpay: ${r.message} (code ${r.httpStatus})` };
    } catch (e) { return { error: (e as Error).message }; }
  }
  await audit(admin.id, `idspay:${kind}${cached ? ":cached" : ""}`, `${value}${memberId ? ` for ${memberId}` : ""}`);
  if (memberId) {
    const m = await db.member.findUnique({ where: { id: memberId } });
    if (m) {
      const d = JSON.parse(m.data);
      d.verifications = { ...(d.verifications ?? {}), [kind]: { value, title: result.title, status: result.status, at: at.toISOString(), by: admin.id } };
      await db.member.update({ where: { id: memberId }, data: { data: JSON.stringify(d) } });
      revalidatePath(`/admin/m/${memberId}`);
    }
  }
  return { result, cached, at: at.toISOString() };
}
