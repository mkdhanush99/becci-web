// Member portal (member.becci.in) — every page in this group requires a session and uses the member shell.
import { requireMember } from "@/lib/auth";
import { MemberShell } from "@/design/shell";
import { membershipLabel } from "@/lib/member-view";
import { formatMemberNo } from "@/lib/membership";
import { signOut } from "./actions";
import { avatarUrl } from "@/lib/avatar";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  if (m.status === "OTP_PENDING") return null; // unreachable: sessions start only after OTP
  // Sidebar identity line: the real membership state, with the membership number once BECCI has issued one.
  const no = formatMemberNo(m.memberNo);
  const subtitle = [membershipLabel(m.status).label, no].filter(Boolean).join(" · ");
  return <MemberShell name={m.name} subtitle={subtitle} avatar={avatarUrl(m.id, m.data)} signOut={signOut}>{children}</MemberShell>;
}
