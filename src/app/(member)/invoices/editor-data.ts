import "server-only";
import { getProfile, listCustomers, profileGaps } from "@/lib/invoices";

type M = Parameters<typeof getProfile>[0];
export async function editorData(m: M) {
  const [p, cs] = await Promise.all([getProfile(m), listCustomers(m)]);
  return {
    profile: p,
    seller: { stateCode: p.stateCode, dueDays: p.dueDays, gaps: profileGaps(p), businessName: p.businessName },
    customers: cs.map((c) => ({ id: c.id, name: c.name, gstin: c.gstin, address: c.address, city: c.city, stateCode: c.stateCode, pincode: c.pincode, email: c.email, phone: c.phone })),
  };
}
