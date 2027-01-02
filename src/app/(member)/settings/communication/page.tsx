import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { MemberPage } from "@/design/ui";
import { CommunicationForm } from "../forms";
import { updateCommunication, type PushPrefs } from "../actions";
import { PushSetup } from "./PushSetup";
import { pushPublicKey, pushReady } from "@/lib/push";
import { EmailPrefs } from "./EmailPrefs";
import { PREF_CATEGORIES, type EmailPrefs as Prefs } from "@/lib/email/preferences";

export const metadata: Metadata = { title: "Communication" };
export default async function Communication() {
  const m = await requireMember();
  const parsed = JSON.parse(m.data || "{}");
  const on = parsed.reg?.consentComms === "on";
  const pushPrefs: PushPrefs = parsed.bdp?.pushPrefs ?? {
    enabled: false,
    categories: { enquiries: true, membership: true, security: true },
  };
  const emailPrefs: Prefs = parsed.bdp?.emailPrefs ?? {};
  return (
    <MemberPage crumb="Settings" back="/settings" title="Communication">
      <CommunicationForm on={on} action={updateCommunication} />
      <PushSetup initial={pushPrefs} push={{ ready: pushReady(), key: pushPublicKey() }} />
      <EmailPrefs quietHours={!!emailPrefs.quietHours} cats={PREF_CATEGORIES.map((c) => ({ key: c.key, label: c.label, help: c.help, mandatory: c.mandatory,
        on: emailPrefs.categories?.[c.key] ?? c.defaultOn, locked: c.key === "announcements" && !on ? "Turn on communication consent above to receive announcements." : undefined }))} />
    </MemberPage>
  );
}
