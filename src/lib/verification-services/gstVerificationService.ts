import "server-only";
// GSTIN verification — IDSPay "GST Advance Srv2": POST {base}/srv2/validation/kyb/gst-advance with { api_id, api_key, token_id, gstin }.
// Mapping in src/lib/idspay.ts (mapGst). Partner / member names, filing history and contact details are never mapped here.
import { GSTIN_RE, mapGst, verifyGst } from "../idspay";
import { present, runCheck, type ServiceSpec } from "./core";

export const gstSpec: ServiceSpec = {
  type: "gst",
  normalize: (raw) => raw.replace(/\s+/g, "").toUpperCase(),
  valid: GSTIN_RE,
  formatHint: "15-character GSTIN, for example 36ABCDE1234F1Z5",
  call: verifyGst,
  map: (data) => {
    const i = mapGst(data);
    if (!i) return null;
    return { name: i.tradeName || i.legalName, fields: present([
      ["GSTIN", i.gstin], ["Legal name", i.legalName], ["Trade name", i.tradeName], ["GST status", i.status],
      ["Constitution of business", i.constitution], ["Registration date", i.regDate], ["Taxpayer type", i.taxpayerType],
      ["Nature of business", i.natureOfBusiness.join(", ")], ["Principal place of business", i.address],
    ]) };
  },
};

export const gstVerificationService = {
  verify: (gstin: unknown, actor: { id: string; role: string }) => runCheck(gstSpec, gstin, actor),
};
