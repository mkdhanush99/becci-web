import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { MemberPage } from "@/design/ui";
import { CommunicationForm } from "../forms";
import { updateCommunication } from "../actions";

export const metadata: Metadata = { title: "Communication" };
export default async function Communication() {
  const m = await requireMember();
  const on = JSON.parse(m.data || "{}").reg?.consentComms === "on";
  return <MemberPage crumb="Settings" back="/settings" title="Communication"><CommunicationForm on={on} action={updateCommunication} /></MemberPage>;
}
