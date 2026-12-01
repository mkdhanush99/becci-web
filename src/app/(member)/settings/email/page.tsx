import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { MemberPage } from "@/design/ui";
import { EmailForm } from "../forms";

export const metadata: Metadata = { title: "Email" };
export default async function Email() {
  const m = await requireMember();
  return <MemberPage crumb="Settings" back="/settings" title="Email"><EmailForm email={m.email} /></MemberPage>;
}
