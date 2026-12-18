// Figma 05 · B2 Aspirations — Desktop (9:374) / Mobile (30:1002)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { ASPIRATION_GROUPS, roleTitle, type RoleKey } from "@/lib/bdp";
import { currentRegistration, saveAspirations } from "../../register/actions";
import AspirationsForm from "./AspirationsForm";
import { getOff } from "@/lib/visibility-server";
import { onboardingAfter } from "@/lib/visibility";

export const metadata: Metadata = { title: "What would help you most?" };

export default async function Aspirations() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const roles: RoleKey[] = r.bdp.roles ?? [];
  if (!roles.length) redirect("/onboarding/profession");
  const off = await getOff();
  if (off.has("onb:aspirations")) redirect(onboardingAfter("aspirations", off, r.bdp.primaryRole ?? ""));
  const groups = ASPIRATION_GROUPS.filter((g) => g.roles === "all" || g.roles.some((x) => roles.includes(x)));
  const names = roles.map(roleTitle);
  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar phase={4} mobileTitle="Aspirations" backHref="/onboarding/profession" progress={50} />
      <FlowColumn overline="Your roles · Aspirations" title="What would help you most from BECCI?"
        lead={`Pick any. Options shown are for ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}. Skip if unsure.`}>
        <AspirationsForm action={saveAspirations} groups={groups.map((g) => ({ title: g.title, options: g.options }))} initial={r.bdp.aspirations ?? []} other={r.bdp.aspirationsOther ?? ""} />
      </FlowColumn>
    </div>
  );
}
