import Link from "next/link";
import { MEMBER_TYPES } from "@/lib/regform";
import { startAadhaar } from "../actions";

export default async function Method({ searchParams }: { searchParams: Promise<{ type?: string; err?: string }> }) {
  const { type = "INDIVIDUAL", err } = await searchParams;
  const t = MEMBER_TYPES.find((x) => x.key === type) ?? MEMBER_TYPES[0];
  return (
    <div className="wrap max-w-3xl py-12">
      <Link href="/join" className="text-sm text-bluetext">← Change membership type</Link>
      <p className="mt-4 pill">{t.title}</p>
      <h1 className="mt-3 text-3xl">How would you like to complete your registration?</h1>
      {t.key !== "INDIVIDUAL" && <p className="mt-2 text-slate">First we’ll take the authorised representative’s personal details, then the organisation’s details in Phase 2.</p>}
      {err === "aadhaar" && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">Aadhaar verification is unavailable right now. Please fill the form manually.</p>}
      {err === "consent" && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">Please tick the consent box to use Aadhaar verification.</p>}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Link href={`/join/form?type=${t.key}`} className="card flex flex-col hover:border-horizon">
          <h2 className="text-xl">Fill the form manually</h2>
          <p className="mt-2 flex-1 text-sm text-slate">Enter your details yourself. Takes about 5 minutes.</p>
          <span className="btn mt-5">Continue manually</span>
        </Link>
        <form action={startAadhaar} className="card flex flex-col">
          <input type="hidden" name="type" value={t.key} />
          <h2 className="text-xl">Verify with Aadhaar (DigiLocker)</h2>
          <p className="mt-2 text-sm text-slate">Optional. We prefill your name, date of birth, gender and address from your DigiLocker Aadhaar. You can edit them.</p>
          <p className="mt-2 text-xs text-slate">You sign in on the DigiLocker page — BECCI never sees your Aadhaar OTP and does not store your Aadhaar number.</p>
          <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" name="consent" className="mt-1 size-4" />I consent to Aadhaar-based verification through DigiLocker for my BECCI registration.</label>
          <button className="btn-teal mt-4">Verify with DigiLocker</button>
        </form>
      </div>
    </div>
  );
}
