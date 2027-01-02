// Figma N1 · Digital presence (13:9 desktop, 37:4547 mobile list, 13:653 add-link sheet).
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { PresenceView } from "./PresenceView";
import { loadPresence } from "./data";

export const metadata = { title: "Digital presence · BECCI Digital Passport" };

export default async function Presence({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  // The onboarding step lives in the onboarding flow chrome; old links keep working.
  if ((await searchParams).from === "onboarding") redirect("/onboarding/presence");
  const me = await requireMember();
  const { rows, owners } = await loadPresence(me);
  return <PresenceView rows={rows} owners={owners} />;
}
