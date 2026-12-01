// Privacy Centre (/settings/privacy) — central control over Passport status, audience and sections.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getPassportConfig, getPassportHub } from "@/lib/passport";
import { MemberPage } from "@/design/ui";
import { PrivacyClient } from "../PrivacyClient";

export const metadata: Metadata = { title: "Passport sections" };

export default async function PrivacyPage() {
  const m = await requireMember();
  const [hub, config] = await Promise.all([getPassportHub(), getPassportConfig()]);
  const roles = (() => {
    try {
      const r = JSON.parse(m.data || "{}").bdp?.roles;
      return Array.isArray(r) ? r.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  })();

  return (
    <MemberPage crumb="Privacy" back="/settings/privacy" title="Passport sections"
      lead="Control who can open your Digital Passport and which sections appear.">
      <PrivacyClient
        slug={hub.view.slug}
        initialStatus={hub.view.status === "hidden" ? "hidden" : "live"}
        initialAudience={hub.view.audience === "member" ? "members" : "public"}
        initialConfig={config}
        roles={roles}
      />
    </MemberPage>
  );
}
