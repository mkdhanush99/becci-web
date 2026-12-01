import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { MemberPage } from "@/design/ui";
import { DeleteForm } from "../forms";

export const metadata: Metadata = { title: "Deactivate or delete" };
export default async function Delete() {
  await requireMember();
  return <MemberPage crumb="Settings" back="/settings" title="Deactivate or delete" lead="This is a request. Nothing is removed until BECCI reviews it."><DeleteForm /></MemberPage>;
}
