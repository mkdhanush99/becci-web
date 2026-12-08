import Link from "next/link";
import { finishDigilocker } from "@/lib/digilocker";
import ApplyClient from "../ApplyClient";

// Return page from DigiLocker. Fetch server-side by our stored transaction id; pass only permitted
// demographic fields to the form. Nothing Aadhaar-specific is stored except the transaction ref + status.
export default async function AadhaarReturn() {
  const r = await finishDigilocker("join");
  const prefill = "prefill" in r ? r.prefill : null;
  const txn = "clientId" in r ? r.clientId : "";
  if (!prefill) return (
    <div className="wrap max-w-xl py-16 text-center">
      <h1 className="text-2xl">Aadhaar verification didn’t complete</h1>
      <p className="mt-2 text-slate">No problem — you can register by filling the form manually.</p>
      <Link href="/join/form" className="btn mt-6">Fill the form manually</Link>
    </div>);
  const kyc = { verified: true, ref: txn, at: new Date().toISOString(), method: "digilocker" };
  return <div className="wrap py-10"><h1 className="mb-6 text-center text-2xl">BECCI membership application</h1>
    <ApplyClient prefill={{ ...Object.fromEntries(Object.entries(prefill).filter(([, v]) => v)), kyc }} /></div>;
}
