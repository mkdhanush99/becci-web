// Figma S1 Configure Passport + live preview (18:1132 desktop, 41:3380 mobile).
import { roleTitle } from "@/lib/bdp";
import { getPassportConfig, getPassportPreviewViews } from "@/lib/passport";
import { SECTION_ADD } from "@/lib/passport-filter";
import { ConfigureClient } from "./ConfigureClient";

export const metadata = { title: "Configure Passport · BECCI Digital Passport" };

export default async function ConfigurePassport() {
  const [config, views] = await Promise.all([getPassportConfig(), getPassportPreviewViews()]);
  return <ConfigureClient initial={config} views={{ public: views.public, member: views.member }} roles={views.roles.map((r) => ({ value: r, label: roleTitle(r) }))} add={SECTION_ADD} />;
}
