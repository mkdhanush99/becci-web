import "server-only";
// Server-side jurisdiction checks. A record outside the administrator's scope is answered as "not found", so its
// existence is not disclosed. Every refusal is audited.
import { notFound } from "next/navigation";
import { db } from "./db";
import { audit } from "./auth";
import { inScope, memberWhere, type Scope } from "./jurisdiction";

type ScopedAdmin = { id: string; scope: Scope };

export async function memberInScope(a: ScopedAdmin, memberId: string | null | undefined): Promise<boolean> {
  if (a.scope.national) return true;
  if (!memberId) return false;
  const m = await db.member.findUnique({ where: { id: memberId }, select: { state: true, district: true, role: true } });
  return !!m && m.role === "member" && inScope(a.scope, m);
}

/** For pages: 404 when the member is outside the scope. */
export async function assertMemberInScope(a: ScopedAdmin, memberId: string | null | undefined, what = "member") {
  if (await memberInScope(a, memberId)) return;
  await audit(a.id, "jurisdiction:denied", String(memberId ?? ""), what);
  notFound();
}

/** For actions and routes: returns an error string instead of throwing. */
export async function scopeError(a: ScopedAdmin, memberId: string | null | undefined, what = "member"): Promise<string | null> {
  if (await memberInScope(a, memberId)) return null;
  await audit(a.id, "jurisdiction:denied", String(memberId ?? ""), what);
  return "Not found.";
}

/** IDs of members inside the scope (null = national, no restriction). */
export async function scopedMemberIds(scope: Scope): Promise<string[] | null> {
  if (scope.national) return null;
  return (await db.member.findMany({ where: { role: "member", ...memberWhere(scope) }, select: { id: true } })).map((m) => m.id);
}
