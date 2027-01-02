import "server-only";
// Who may download a member's certificate or receipts: the member themself, or an admin whose role includes
// membership operations. Everything else is a 404 (no hint that the record exists).
import { getAdmin, getMember } from "./auth";
import { canSee } from "./admin-roles";
import { memberInScope } from "./jurisdiction-server";

export async function membershipViewer(memberId: string): Promise<"self" | "admin" | null> {
  const a = await getAdmin();
  if (a && canSee(a.adminRole, "operations") && (await memberInScope(a, memberId))) return "admin";
  const m = await getMember();
  return m && m.role === "member" && m.id === memberId ? "self" : null;
}
