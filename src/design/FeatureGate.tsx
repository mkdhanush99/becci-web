// Closes a member section that BECCI has switched off in System configuration, or that the member's membership
// level does not include (membership policy). Used by each section's own layout, so the check runs on every visit
// (shared layouts are not re-run on client navigation).
import type { ReactNode } from "react";
import { getOff } from "@/lib/visibility-server";
import { FEATURE_GROUPS } from "@/lib/visibility";
import { getMember } from "@/lib/auth";
import { levelFor, memberLevel } from "@/lib/levels-server";
import { LEVEL_LABEL, levelRank, upgradeHref } from "@/lib/levels";
import { ButtonLink, EmptyState } from "./ui";

export async function FeatureGate({ feature, children }: { feature: string; children: ReactNode }) {
  const off = await getOff();
  const label = FEATURE_GROUPS.flatMap((g) => g.items).find((i) => i.key === feature)?.label ?? "This section";
  if (off.has(feature)) return (
    <div className="mx-auto w-full max-w-[640px] px-4 py-16" data-feature-off={feature}>
      <EmptyState icon="eye-off" title={`${label} is not available right now`} action={<ButtonLink href="/dashboard">Go to dashboard</ButtonLink>}>
        BECCI has switched this section off for now. Your saved information is kept.
      </EmptyState>
    </div>
  );
  const need = await levelFor(feature);
  const m = need ? await getMember() : null;
  if (need && m) {
    const have = await memberLevel(m);
    // Approved-but-unpaid members get the upgrade lock; other statuses: invoices and quotations have their own closed page that explains the membership status and its next step.
    const ownPage = have === "free" && need === "affiliate" && m.status !== "APPROVED" && (feature === "/invoices" || feature === "/quotes");
    if (!ownPage && levelRank(have) < levelRank(need)) return (
      <div className="mx-auto w-full max-w-[640px] px-4 py-16" data-level-locked={feature} data-need={need}>
        <EmptyState icon="lock" title={`${label} is part of ${LEVEL_LABEL[need]} membership`}
          action={<ButtonLink href={upgradeHref(need)}>{need === "bizconnect" ? "Apply for Biz Connect" : "Upgrade your membership"}</ButtonLink>}>
          {need === "bizconnect"
            ? "Biz Connect is BECCI's chapter-based business networking membership for business owners. Apply, and a Membership Officer will contact you."
            : `Your current level is ${LEVEL_LABEL[have]}. Become an ${LEVEL_LABEL[need]} member or above to use ${label}.`}
        </EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}
