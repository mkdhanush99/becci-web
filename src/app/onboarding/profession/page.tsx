// Figma 05 · B1 Profession selection (multi-role) — Desktop (9:183) / Mobile (9:749); remove-role dialog (24:2015)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { currentRegistration } from "../../register/actions";
import RolePicker from "./RolePicker";

export const metadata: Metadata = { title: "What do you do?" };

export default async function Profession() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  return (
    <div className="bdp bdp-flow min-h-screen">
      <FlowTopBar phase={4} mobileTitle="Your roles" backHref="/dashboard" progress={30} />
      <FlowColumn wide overline="Your roles" title="What do you do?" lead="Choose all that apply. Then mark one as your primary role — it leads your Passport. You can change this any time.">
        <RolePicker initial={r.bdp.roles ?? []} initialPrimary={r.bdp.primaryRole ?? ""} />
      </FlowColumn>
    </div>
  );
}
