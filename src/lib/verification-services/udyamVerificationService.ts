import "server-only";
// Udyam verification — IDSPay "UDYAM Verification Basic": POST {base}/srv2/validation/kyb/udyam/basic with
// { api_id, api_key, token_id, udyam_registration_no }. Mapping in src/lib/idspay.ts (mapUdyam). Contact details,
// gender, DOB and social category in the response are never mapped, shown or stored.
import { UDYAM_RE, mapUdyam, verifyUdyam } from "../idspay";
import { present, runCheck, type ServiceSpec } from "./core";

export const udyamSpec: ServiceSpec = {
  type: "udyam",
  // Accepts "udyam-ts-02-0012345", "UDYAM TS 02 0012345" or "UDYAMTS020012345".
  normalize: (raw) => {
    const s = raw.toUpperCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
    const m = s.replace(/-/g, "").match(/^UDYAM([A-Z]{2})(\d{2})(\d{7})$/);
    return m ? `UDYAM-${m[1]}-${m[2]}-${m[3]}` : s;
  },
  valid: UDYAM_RE,
  formatHint: "Udyam Registration Number, for example UDYAM-TS-02-0012345",
  call: verifyUdyam,
  map: (data) => {
    const i = mapUdyam(data);
    if (!i) return null;
    return { name: i.enterpriseName, fields: present([
      ["Udyam Registration Number", i.udyamNo], ["Enterprise name", i.enterpriseName], ["Organisation type", i.constitution],
      ["Enterprise type", i.enterpriseType], ["Major activity", i.majorActivity], ["Registration date", i.regDate],
      ["Business address", i.address], ["District", i.district], ["State", i.state],
    ]) };
  },
};

export const udyamVerificationService = {
  verify: (udyam: unknown, actor: { id: string; role: string }) => runCheck(udyamSpec, udyam, actor),
};
