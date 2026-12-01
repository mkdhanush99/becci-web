import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { MemberPage } from "@/design/ui";
import { CommunicationForm } from "../forms";
import { updateCommunication, type PushPrefs } from "../actions";
import { PushSetup } from "./PushSetup";

export const metadata: Metadata = { title: "Communication" };
export default async function Communication() {
  const m = await requireMember();
  const parsed = JSON.parse(m.data || "{}");
  const on = parsed.reg?.consentComms === "on";
  const pushPrefs: PushPrefs = parsed.bdp?.pushPrefs ?? {
    enabled: false,
    categories: { enquiries: true, membership: true, security: true },
  };
  return (
    <MemberPage crumb="Settings" back="/settings" title="Communication">
      <CommunicationForm on={on} action={updateCommunication} />
      <PushSetup initial={pushPrefs} />
    </MemberPage>
  );
}
