import { requireMember } from "@/lib/auth";
import { startKyc } from "./actions";

export default async function Kyc({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const m = await requireMember();
  const { err } = await searchParams;
  const kyc = JSON.parse(m.data).kyc as { verified?: boolean; at?: string } | undefined;
  return (
    <div className="card max-w-2xl space-y-4">
      <h1 className="text-2xl">Verify identity with DigiLocker</h1>
      {kyc?.verified ? <p className="rounded-md bg-teal/10 p-3 text-teal">✓ Identity verified on {new Date(kyc.at!).toLocaleDateString("en-IN")}.</p> : <>
        <p className="text-slate">Optional. Speeds up membership verification. You will sign in to DigiLocker on the government/IDSpay page — BECCI never sees your DigiLocker password or OTP.</p>
        <p className="text-sm text-slate">BECCI keeps only the fact that your identity was verified and the date. Aadhaar number and documents are not stored.</p>
        {err === "consent" && <p role="alert" className="text-sm text-red-800">Please tick the consent box to continue.</p>}
        {err === "start" && <p role="alert" className="text-sm text-red-800">DigiLocker verification couldn’t start right now. Please try later — this step is optional.</p>}
        {err === "fetch" && <p role="alert" className="text-sm text-red-800">We couldn’t confirm the verification. Please try again.</p>}
        <form action={startKyc} className="space-y-3">
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-1 size-4" />I consent to BECCI verifying my identity through DigiLocker via IDSpay for membership verification.</label>
          <button className="btn">Continue to DigiLocker</button>
        </form>
      </>}
    </div>
  );
}
