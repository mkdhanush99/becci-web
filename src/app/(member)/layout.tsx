// Member portal (member.becci.in) — every page in this group requires a session and uses the Figma shell.
import { requireMember } from "@/lib/auth";
import { MemberShell } from "@/design/shell";
import { signOut } from "./actions";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  if (m.status === "OTP_PENDING") return null; // unreachable: sessions start only after OTP
  return <MemberShell name={m.name} subtitle="Personal profile" signOut={signOut}>{children}</MemberShell>;
}
