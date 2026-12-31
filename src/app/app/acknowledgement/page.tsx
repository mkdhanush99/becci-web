import { requireMember } from "@/lib/auth";
import { ORG, STATUS, fmtTemp } from "@/lib/org";
import PrintButton from "@/components/PrintButton";

export default async function Ack() {
  const m = await requireMember();
  const reg = JSON.parse(m.data).reg ?? {};
  const rows: [string, string][] = [["Application reference", m.appRef ?? "Not yet submitted"], ["Temporary registration ID", fmtTemp(m.tempNo)],
    ["Membership type", m.memberType], ["Applicant name", m.name], ["Mobile", `••••••${m.mobile.slice(-4)}`], ["Email", m.email],
    ["Profession", m.profession], ["District / State", [reg.district, reg.addrState].filter(Boolean).join(", ")],
    ["Businesses", ((reg.businesses ?? []) as { name?: string }[]).map((b) => b.name).filter(Boolean).join(", ") || "—"],
    ["Submitted on", m.submittedAt ? m.submittedAt.toLocaleString("en-IN") : "—"], ["Current status", STATUS[m.status]?.label ?? m.status]];
  return (
    <div className="card mx-auto max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo: a vector file, nothing for the image optimiser to resize */}
        <img src="/logo.svg" alt="BECCI" className="h-8" /><PrintButton /></div>
      <h1 className="mt-6 text-2xl">Membership application acknowledgement</h1>
      <p className="text-sm text-slate">{ORG.name} · CIN {ORG.cin}</p>
      <dl className="mt-6 divide-y divide-mist text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
      <p className="mt-6 text-xs text-slate">This acknowledgement confirms receipt of the application only. Submission does not guarantee membership approval. Generated {new Date().toLocaleString("en-IN")}.</p>
    </div>
  );
}
