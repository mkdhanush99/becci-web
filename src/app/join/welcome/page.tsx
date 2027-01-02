import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { STATUS, fmtTemp } from "@/lib/org";
import ClearDraft from "./ClearDraft";
import Symbol3D from "@/components/Symbol3D";

export default async function Welcome() {
  const m = await requireMember();
  return (
    <div className="wrap max-w-2xl py-12">
      <ClearDraft />
      <div className="card text-center shadow-pop">
        <Symbol3D className="mx-auto h-28 w-48" />
        <p className="kicker mt-2">Application received</p>
        <h1 className="mt-2 text-3xl">Thank You for Registering!</h1>
        <p className="mt-2 text-slate">{m.status === "APPROVED" ? "Your membership application is approved. Choose your plan and pay to activate it." : "Your membership application has been submitted successfully and is now in review."}</p>
        <dl className="mx-auto mt-6 grid max-w-md gap-3 text-left text-sm">
          {[["Temporary Registration ID", fmtTemp(m.tempNo)], ["Applicant name", m.name], ["Mobile number", `••••••${m.mobile.slice(-4)}`],
            ["Submitted on", (m.submittedAt ?? m.createdAt).toLocaleDateString("en-IN", { dateStyle: "long" })], ["Status", STATUS[m.status]?.label ?? m.status]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-slate">{k}</dt><dd className="break-all text-right font-semibold text-navy">{v}</dd></div>))}
        </dl>
        <p className="mt-4 text-xs text-slate">This temporary ID is not a membership number. Your membership number is issued when your membership is activated. Log in any time with your mobile number and OTP to track your application.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {m.status === "APPROVED" ? <Link href="/upgrade" className="btn">Choose a plan and pay</Link> : <Link href="/app" className="btn">Track application</Link>}
          <Link href="/app/acknowledgement" className="btn-ghost">Download acknowledgement</Link>
        </div>
      </div>
    </div>
  );
}
