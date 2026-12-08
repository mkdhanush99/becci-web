import "server-only";
// CIN verification — IDSPay "Company CIN Verification" (endpoint and response mapping in src/lib/idspay.ts).
import { CIN_RE, mapCin, verifyCin } from "../idspay";
import { present, runCheck, type ServiceSpec } from "./core";

export const cinSpec: ServiceSpec = {
  type: "cin",
  normalize: (raw) => raw.replace(/\s+/g, "").toUpperCase(),
  valid: CIN_RE,
  formatHint: "21-character CIN, for example U94110TS2026NPL222589",
  call: verifyCin,
  map: (data) => {
    const i = mapCin(data);
    if (!i) return null;
    return { name: i.companyName, fields: present([
      ["CIN", i.cin], ["Company name", i.companyName], ["Company status", i.companyStatus], ["Registration date", i.incorporated],
      ["Company category", [i.category, i.subCategory].filter(Boolean).join(" · ")], ["Company class", i.companyClass],
      ["Registered office address", i.registeredAddress], ["ROC", i.rocCode],
    ]) };
  },
};

export const cinVerificationService = {
  verify: (cin: unknown, actor: { id: string; role: string }) => runCheck(cinSpec, cin, actor),
};
