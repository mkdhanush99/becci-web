// Closes a member section that BECCI has switched off in System configuration. Used by each section's own
// layout, so the check runs on every visit to the section (shared layouts are not re-run on client navigation).
import type { ReactNode } from "react";
import { getOff } from "@/lib/visibility-server";
import { FEATURE_GROUPS } from "@/lib/visibility";
import { ButtonLink, EmptyState } from "./ui";

export async function FeatureGate({ feature, children }: { feature: string; children: ReactNode }) {
  const off = await getOff();
  if (!off.has(feature)) return <>{children}</>;
  const label = FEATURE_GROUPS.flatMap((g) => g.items).find((i) => i.key === feature)?.label ?? "This section";
  return (
    <div className="mx-auto w-full max-w-[640px] px-4 py-16" data-feature-off={feature}>
      <EmptyState icon="eye-off" title={`${label} is not available right now`} action={<ButtonLink href="/dashboard">Go to dashboard</ButtonLink>}>
        BECCI has switched this section off for now. Your saved information is kept.
      </EmptyState>
    </div>
  );
}
