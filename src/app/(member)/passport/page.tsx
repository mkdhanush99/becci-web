// Figma S0 Passport hub (18:648 desktop, 41:3057 mobile) with S4 share (40:2633 / 17:601) and S5 QR (40:2745 / 17:661),
// plus the Passport journey: membership call-to-action and six-step completion.
import { getPassportHub } from "@/lib/passport";
import { requireMember } from "@/lib/auth";
import { loadJourney } from "@/lib/journey";
import { JourneyCard, MembershipBanner } from "@/design/journey-panel";
import { HubClient } from "./HubClient";

export const metadata = { title: "Passport · BECCI Digital Passport" };

export default async function PassportHubPage({ searchParams }: { searchParams: Promise<{ applied?: string }> }) {
  const [hub, me, sp] = await Promise.all([getPassportHub(), requireMember(), searchParams]);
  const j = await loadJourney(me);
  return (
    <HubClient hub={hub} completion={j.completion} journey={<>
      <MembershipBanner state={j.membership} appRef={me.appRef} applied={sp.applied === "1"} statusNote={me.statusNote} />
      <JourneyCard completion={j.completion} steps={j.steps} next={j.next} remaining={j.remaining} primary={j.membership !== "not_applied"} />
    </>} />
  );
}
