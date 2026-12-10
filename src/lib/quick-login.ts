import "server-only";
import { createHash } from "node:crypto";
import { ADMIN_ROLES, isAdminRole, type AdminRole } from "./admin-roles";

// Temporary password access (no OTP). OFF unless QUICK_LOGIN is set in the environment, so it never
// weakens a deployment that does not configure it. Credentials live only in the environment (hPanel),
// never in source or Git. Each line is one account:  username|password|role
//   role = member  OR  one of the admin roles (super_admin, membership_officer, moderator,
//                      data_steward, support, auditor)
// Lines may be separated by newlines, commas or semicolons; fields by "|" or ":".
export type QuickRole = "member" | AdminRole;
export type QuickAccount = { username: string; password: string; role: QuickRole };

function parse(): QuickAccount[] {
  const raw = process.env.QUICK_LOGIN || "";
  if (!raw.trim()) return [];
  return raw
    .split(/[\n,;]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [username, password, role] = l.split(/[|:]/).map((s) => (s || "").trim());
      return { username, password, role } as { username: string; password: string; role: string };
    })
    .filter((a) => a.username && a.password && (a.role === "member" || isAdminRole(a.role)))
    .map((a) => ({ username: a.username, password: a.password, role: a.role as QuickRole }));
}

export const quickLoginEnabled = () => parse().length > 0;

/** Returns the matching account, or null. Case-insensitive username; exact password. */
export function quickLoginCheck(username: string, password: string): QuickAccount | null {
  const u = username.trim().toLowerCase();
  return parse().find((a) => a.username.toLowerCase() === u && a.password === password) ?? null;
}

export const quickRoleLabel = (r: QuickRole) => (r === "member" ? "Member" : ADMIN_ROLES[r]);

/** A stable 10-digit placeholder mobile for a quick account (reserved, so it never collides with real ones). */
export function quickMobile(username: string): string {
  const hex = createHash("sha256").update(`quick:${username.toLowerCase()}`).digest("hex").slice(0, 12);
  const n = parseInt(hex, 16) % 900000000;
  return "9" + String(n).padStart(9, "0");
}
