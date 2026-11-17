import { cookies } from "next/headers";
import Link from "next/link";
import { db } from "@/lib/db";
import { digilockerFetch, mapAadhaar } from "@/lib/idspay";
import Phase1Client from "../Phase1Client";

// Return page from DigiLocker. Fetch server-side by our stored transaction id; pass only permitted
// demographic fields to the form. Nothing Aadhaar-specific is stored except the transaction ref + status.
export default async function AadhaarReturn() {
  const c = (await cookies()).get("becci_kyc")?.value;
  const { txn, type } = c ? JSON.parse(c) : { txn: "", type: "INDIVIDUAL" };
  let prefill = null;
  if (txn) {
    try {
      const r = await digilockerFetch(txn);
      await db.apiUsage.create({ data: { provider: "idspay", endpoint: "digilocker-fetch", key: "join", status: r.httpStatus, costPaise: r.ok ? 230 : 0 } });
      if (r.ok) prefill = mapAadhaar(r.data);
    } catch { prefill = null; }
  }
  if (!prefill) return (
    <div className="wrap max-w-xl py-16 text-center">
      <h1 className="text-2xl">Aadhaar verification didn’t complete</h1>
      <p className="mt-2 text-slate">No problem — you can register by filling the form manually.</p>
      <Link href={`/join/form?type=${type}`} className="btn mt-6">Fill the form manually</Link>
    </div>);
  const kyc = { verified: true, ref: txn, at: new Date().toISOString(), method: "digilocker" };
  return <div className="wrap py-10"><h1 className="mb-6 text-center text-2xl">Phase 1 · Basic membership registration</h1>
    <Phase1Client memberType={type} prefill={{ ...Object.fromEntries(Object.entries(prefill).filter(([, v]) => v)), kyc }} /></div>;
}
