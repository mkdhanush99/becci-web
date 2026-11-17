import Link from "next/link";
import { startAadhaar } from "./actions";
import Symbol3D from "@/components/Symbol3D";
export const metadata = { title: "Membership Registration" };

export default async function JoinStart({ searchParams }: { searchParams: Promise<{ err?: string; saved?: string }> }) {
  const { err, saved } = await searchParams;
  return (
    <div className="wrap max-w-4xl py-12">
      <div className="text-center">
        <Symbol3D className="mx-auto h-32 w-56" />
        <p className="kicker mt-2">Membership registration</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">Welcome to BECCI Membership Registration</h1>
        <p className="mt-3 text-lg text-slate">Become a part of the entrepreneurial ecosystem. Connect, learn, grow and create opportunities.</p>
      </div>
      {saved && <p className="mt-6 rounded-md bg-teal/10 p-3 text-center text-sm text-teal">Your application is saved on this device. Open “Fill the form manually” to continue where you left off.</p>}
      {err === "aadhaar" && <p role="alert" className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-800">Aadhaar verification is unavailable right now. Please fill the form manually.</p>}
      {err === "consent" && <p role="alert" className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-800">Please tick the consent box to use Aadhaar verification.</p>}
      <h2 className="mt-10 text-center text-xl">How would you like to complete your registration?</h2>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Link href="/join/form" className="card flex flex-col transition-shadow hover:border-navy hover:shadow-pop">
          <h3 className="text-xl">Fill the form manually</h3>
          <p className="mt-2 flex-1 text-sm text-slate">Enter your details yourself. Your progress saves automatically on this device.</p>
          <span className="btn mt-5">Start application</span>
        </Link>
        <form action={startAadhaar} className="card flex flex-col transition-shadow hover:shadow-pop">
          <h3 className="text-xl">Verify with Aadhaar (DigiLocker)</h3>
          <p className="mt-2 text-sm text-slate">Optional. We prefill your name, date of birth, gender and address from DigiLocker. You can edit them.</p>
          <p className="mt-2 text-xs text-slate">You sign in on the DigiLocker page — BECCI never sees your Aadhaar OTP and does not store your Aadhaar number.</p>
          <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" name="consent" className="mt-1 size-4" />I consent to Aadhaar-based verification through DigiLocker for my BECCI registration.</label>
          <button className="btn-teal mt-4">Verify with DigiLocker</button>
        </form>
      </div>
      <p className="mt-8 text-center text-sm text-slate">Already applied? <Link href="/login" className="font-semibold text-bluetext">Log in with your mobile</Link> to track or update your application.</p>
    </div>
  );
}
