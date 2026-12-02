// Figma S0 Passport hub (18:648 desktop, 41:3057 mobile) with S4 share (40:2633 / 17:601) and S5 QR (40:2745 / 17:661).
import { getPassportHub } from "@/lib/passport";
import { HubClient } from "./HubClient";

export const metadata = { title: "Passport · BECCI Digital Passport" };

export default async function PassportHubPage() {
  const hub = await getPassportHub();
  return <HubClient hub={hub} />;
}
