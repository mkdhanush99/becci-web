import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { FEATURES } from "@/lib/org";

// Phase 2 modules: route + permission gate exist now; the module bodies come next.
export default async function Feature({ params }: { params: Promise<{ feature: string }> }) {
  const { feature } = await params;
  const m = await requireMember();
  if (!FEATURES[feature] || !can(m, feature)) notFound();
  return (
    <div className="card">
      <h1 className="text-2xl">{FEATURES[feature]}</h1>
      <p className="mt-2 text-slate">This module is coming in the next phase. You have access through your {m.category?.name ?? "admin"} membership.</p>
    </div>
  );
}
