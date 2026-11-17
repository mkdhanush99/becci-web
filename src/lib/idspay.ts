// IDSpay Udyam Basic adapter. Server-only use (keys never reach the browser).
// ponytail: endpoint path and response keys are configurable/tolerant because we don't have IDSpay's
// spec in the repo — pin them down against a real response (see README) and delete the fallbacks.

export type UdyamInfo = {
  enterpriseName: string; enterpriseType: string; majorActivity: string; constitution: string;
  socialCategory: string; incorporationDate: string; nic: string; address: string; district: string; state: string;
};

const FIELDS: Record<keyof UdyamInfo, string[]> = {
  enterpriseName: ["enterprise_name", "enterpriseName", "name_of_enterprise", "nameOfEnterprise", "name"],
  enterpriseType: ["enterprise_type", "enterpriseType", "type_of_enterprise", "classification"],
  majorActivity: ["major_activity", "majorActivity", "activity"],
  constitution: ["organisation_type", "organization_type", "organisationType", "type_of_organisation", "constitution"],
  socialCategory: ["social_category", "socialCategory"],
  incorporationDate: ["date_of_incorporation", "incorporation_date", "dateOfIncorporation", "date_of_commencement"],
  nic: ["nic_description", "nic_code", "nic", "nic2digit", "nic_5_digit"],
  address: ["address", "official_address", "officialAddress", "full_address"],
  district: ["district", "dic"],
  state: ["state"],
};

// Depth-first search for the first matching key anywhere in the response (case-insensitive).
function find(obj: unknown, keys: string[]): string {
  const want = keys.map((k) => k.toLowerCase());
  const stack: unknown[] = [obj];
  while (stack.length) {
    const cur = stack.pop();
    if (Array.isArray(cur)) { stack.push(...cur); continue; }
    if (cur && typeof cur === "object") {
      for (const [k, v] of Object.entries(cur)) {
        if (want.includes(k.toLowerCase()) && (typeof v === "string" || typeof v === "number") && String(v).trim()) return String(v).trim();
      }
      stack.push(...Object.values(cur));
    }
  }
  return "";
}

export function mapUdyam(json: unknown): UdyamInfo {
  const out = {} as UdyamInfo;
  for (const [k, keys] of Object.entries(FIELDS)) out[k as keyof UdyamInfo] = find(json, keys);
  if (out.address.startsWith("{")) out.address = "";
  return out;
}

export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

export async function fetchUdyam(udyam: string): Promise<{ status: number; json: unknown }> {
  const base = process.env.IDSPAY_BASE_URL;
  if (!base) throw new Error("IDSPAY_BASE_URL not set");
  const res = await fetch(new URL(process.env.IDSPAY_UDYAM_PATH || "/api/v1/udyam/basic", base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "api-id": process.env.IDSPAY_API_ID || "",
      "api-key": process.env.IDSPAY_API_KEY || "",
      "token-id": process.env.IDSPAY_TOKEN_ID || "",
    },
    body: JSON.stringify({ udyam_number: udyam, udyamNumber: udyam, id_number: udyam }),
    signal: AbortSignal.timeout(15_000),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

// Self-check: node src/lib/idspay.ts
if (import.meta.url === `file://${process.argv[1]}`) {
  const sample = { status: "success", data: { udyam_details: { enterprise_name: "SRI LAKSHMI WEAVERS", enterprise_type: [{ classification: "Micro" }], major_activity: "Manufacturing", organisation_type: "Proprietary", social_category: "OBC", date_of_incorporation: "12/03/2019", nic_code: [{ nic_description: "Weaving of cotton" }], official_address: { address: "1-2, Pochampally", district: "Yadadri", state: "TELANGANA" } } } };
  const m = mapUdyam(sample);
  const want: Partial<UdyamInfo> = { enterpriseName: "SRI LAKSHMI WEAVERS", enterpriseType: "Micro", majorActivity: "Manufacturing", constitution: "Proprietary", socialCategory: "OBC", nic: "Weaving of cotton", district: "Yadadri", state: "TELANGANA" };
  for (const [k, v] of Object.entries(want)) if (m[k as keyof UdyamInfo] !== v) throw new Error(`${k}: got "${m[k as keyof UdyamInfo]}", want "${v}"`);
  if (!UDYAM_RE.test("UDYAM-TS-02-0012345") || UDYAM_RE.test("UDYAM-TS-2-12345")) throw new Error("regex");
  console.log("idspay.ts: all checks passed");
}
