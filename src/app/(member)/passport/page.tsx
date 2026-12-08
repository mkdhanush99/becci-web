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
  // One filled button per screen: the membership call-to-action first, then the next completion step, else Share.
  const bannerPrimary = j.membership === "not_applied" || j.membership === "action";
  // A live Passport with nothing shown leads with "Add what visitors see" in the hero instead.
  const emptyLive = hub.view.status === "live" && hub.settings.status === "live" && !hub.visible.some((x) => x.state === "shown");
  const journeyPrimary = !bannerPrimary && !emptyLive && !!j.next?.href;
  const sharePrimary = !bannerPrimary && !journeyPrimary && !emptyLive;
  return (
    <HubClient hub={hub} completion={j.completion} sharePrimary={sharePrimary} journey={<>
      <MembershipBanner state={j.membership} appRef={me.appRef} applied={sp.applied === "1"} statusNote={me.statusNote} />
      <JourneyCard completion={j.completion} steps={j.steps} next={j.next} remaining={j.remaining} primary={journeyPrimary} />
    </>} />
  );
}
