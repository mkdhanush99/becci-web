import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { EDITABLE_STATUSES, STATUS, fmtTemp } from "@/lib/org";
import Phase2Client from "./Phase2Client";

export default async function Register() {
  const m = await requireMember();
  if (!EDITABLE_STATUSES.includes(m.status)) return (
    <div className="card"><h1 className="text-2xl">Membership application</h1>
      <p className="mt-2 text-slate">Status: <b>{STATUS[m.status]?.label}</b>. Your application can’t be edited at this stage.</p>
      <Link href="/app" className="btn-ghost mt-4">Back to dashboard</Link></div>);
  const reg = JSON.parse(m.data).reg ?? {};
  // Start Phase 2 at its first step unless resuming a saved Phase 2 position.
  const initial = { ...reg, _step: reg._phase2Started ? reg._step : 0, _phase2Started: true };
  return (
    <div>
      <p className="mb-2 text-center text-sm text-slate">{fmtTemp(m.tempNo)} · {STATUS[m.status]?.label}</p>
      {m.statusNote && <p className="mx-auto mb-4 max-w-3xl rounded-md bg-tint p-3 text-sm"><b>Note from BECCI:</b> {m.statusNote}</p>}
      <h1 className="mb-6 text-center text-2xl">Phase 2 · Complete your membership application</h1>
      <Phase2Client initial={initial} />
    </div>
  );
}
