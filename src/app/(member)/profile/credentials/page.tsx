// Figma M1 · Credentials and achievements (37:2537 desktop, 12:1391 mobile).
import { requireMember } from "@/lib/auth";
import { readBdp } from "@/lib/member-data";
import type { Credential } from "@/lib/presence";
import { CredentialsForm } from "./CredentialsForm";

export const metadata = { title: "Credentials · BECCI Digital Passport" };

export default async function Credentials() {
  const me = await requireMember();
  return <CredentialsForm initial={(readBdp(me.data).credentials as Credential[] | undefined) ?? []} />;
}
