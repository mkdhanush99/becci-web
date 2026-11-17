import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { STATUS, fmtTemp } from "@/lib/org";

export default async function Submitted() {
  const m = await requireMember();
  return (
    <div className="card mx-auto max-w-2xl text-center">
      <p className="text-5xl">✅</p>
      <h1 className="mt-3 text-2xl">Your membership application has been submitted successfully.</h1>
      <dl className="mx-auto mt-6 grid max-w-md gap-3 text-left text-sm">
        {[["Application reference", m.appRef ?? "—"], ["Temporary membership ID", fmtTemp(m.tempNo)], ["Applicant name", m.name],
          ["Submission date", (m.submittedAt ?? new Date()).toLocaleDateString("en-IN", { dateStyle: "long" })], ["Application status", STATUS[m.status]?.label]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-mist pb-2"><dt className="text-slate">{k}</dt><dd className="font-semibold text-navy">{v}</dd></div>))}
      </dl>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/app/acknowledgement" className="btn">Download acknowledgement</Link>
        <Link href="/app" className="btn-ghost">Track application</Link>
      </div>
    </div>
  );
}
