// Figma S0 Passport hub (18:648 desktop, 41:3057 mobile) with S4 share (40:2633 / 17:601) and S5 QR (40:2745 / 17:661).
// One purpose: the Passport itself — identity, completion, what visitors see, sharing and privacy.
// Membership status lives on /apply; the onboarding checklist on the dashboard.
import { getPassportHub } from "@/lib/passport";
import { requireMember } from "@/lib/auth";
import { loadJourney } from "@/lib/journey";
import { HubClient } from "./HubClient";

export const metadata = { title: "Passport · BECCI Digital Passport" };

export default async function PassportHubPage() {
  const [hub, me] = await Promise.all([getPassportHub(), requireMember()]);
  const j = await loadJourney(me);
  return <HubClient hub={hub} completion={j.completion} next={j.next?.href ? { href: j.next.href, title: j.next.title } : null} />;
}
