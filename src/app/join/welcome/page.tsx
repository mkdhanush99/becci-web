import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { fmtTemp } from "@/lib/org";
import ClearDraft from "./ClearDraft";

export default async function Welcome() {
  const m = await requireMember();
  return (
    <div className="wrap max-w-2xl py-12">
      <ClearDraft />
      <div className="card text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-3 text-3xl">Thank You for Registering!</h1>
        <p className="mt-2 text-slate">Your basic registration has been successfully completed.</p>
        <dl className="mx-auto mt-6 grid max-w-md gap-3 text-left text-sm">
          {[["Temporary Registration ID", fmtTemp(m.tempNo)], ["Applicant name", m.name], ["Mobile number", `••••••${m.mobile.slice(-4)}`],
            ["Registration date", m.createdAt.toLocaleDateString("en-IN", { dateStyle: "long" })], ["Phase 2", "Pending"]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-mist pb-2"><dt className="text-slate">{k}</dt><dd className="font-semibold text-navy">{v}</dd></div>))}
        </dl>
        <p className="mt-4 text-xs text-slate">This temporary ID is not a confirmed membership number. Log in any time with your mobile number and OTP to continue.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/app/register" className="btn">Continue to Phase 2</Link>
          <Link href="/app" className="btn-ghost">Save and continue later</Link>
        </div>
      </div>
    </div>
  );
}
