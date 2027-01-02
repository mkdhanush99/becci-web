// Onboarding step 3 · Digital presence, inside the onboarding flow chrome (same data and actions as /presence).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { onboardingDone } from "@/lib/journey";
import { readBdp } from "@/lib/member-data";
import { PresenceView } from "../../(member)/presence/PresenceView";
import { loadPresence } from "../../(member)/presence/data";
import { getOff } from "@/lib/visibility-server";
import { onboardingAfter, railOff } from "@/lib/visibility";


export const metadata: Metadata = { title: "Your links · BECCI Digital Passport" };

export default async function OnboardingPresence() {
  const me = await getMember();
  if (!me) redirect("/sign-in");
  const primary = (readBdp(me.data).primaryRole as string | undefined) ?? "";
  const off = await getOff();
  if (off.has("onb:presence")) redirect(onboardingAfter("presence", off, primary));
  const [{ rows, owners }, done] = await Promise.all([loadPresence(me), onboardingDone(me)]);
  const back = primary && primary !== "business" ? `/onboarding/${primary}` : "/onboarding/profession";
  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar off={railOff(off)} phase={5} mobileTitle="Your links" backHref={back} done={done} />
      <FlowColumn wide title="Where can people find you?" lead="Add your website and social links. They appear on your Passport only when you choose. We check the link format; we do not connect to your accounts.">
        <PresenceView onboarding rows={rows} owners={owners} backHref={back} nextHref={onboardingAfter("presence", off, primary)} />
      </FlowColumn>
    </div>
  );
}
