"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { ADMIN_ROLES, isAdminRole, isScopedRole } from "@/lib/admin-roles";
import { parseScopeInput } from "@/lib/jurisdiction";
import { DISTRICTS, INDIAN_STATES } from "@/lib/regform";
import { LOGIN_ID, hashPassword, staffMobile, tempPassword } from "@/lib/staff-login";

// `secret`: a temporary password, shown once on the Super admin's screen. It is never stored in plain text or logged.
export type AdminState = { error?: string; done?: string; secret?: string; loginId?: string; values?: Record<string, string> } | null;

/** Admin accounts are separate from member accounts: a number already used by a member cannot be made an admin. */
export async function inviteAdmin(_: AdminState, fd: FormData): Promise<AdminState> {
  const a = await requireAdmin("admins");
  const name = String(fd.get("name") || "").trim().slice(0, 80), role = String(fd.get("role") || "");
  const how = fd.get("how") === "id" ? "id" : "mobile";
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  const loginId = String(fd.get("loginId") || "").trim().toLowerCase();
  const values = { name, mobile, role, how, loginId };
  if (name.length < 2) return { error: "Enter the admin's name.", values };
  if (!isAdminRole(role)) return { error: "Choose a role.", values };
  if (how === "id") {
    // Super admins always sign in with their own mobile number.
    if (role === "super_admin") return { error: "Super admins sign in with their mobile number. Choose another role for a staff ID.", values };
    if (!LOGIN_ID.test(loginId)) return { error: "Staff ID: 4 to 31 characters, starting with a letter; letters, numbers, dot, dash or underscore.", values };
    if (await db.member.findFirst({ where: { OR: [{ loginId }, { mobile: staffMobile(loginId) }] } })) return { error: "This staff ID is taken. Choose another.", values };
    const pw = tempPassword();
    const m = await db.member.create({ data: { mobile: staffMobile(loginId), loginId, passwordHash: hashPassword(pw), passwordTemp: true, name, email: "", dob: "", type: "INDIVIDUAL", status: "ACTIVE", role: "admin", adminRole: role } });
    await audit(a.id, "adminuser:invited", m.id, `${name} as ${ADMIN_ROLES[role]} (staff ID ${loginId})`);
    revalidatePath("/admin/users");
    return { done: `${name} can sign in with staff ID and the temporary password below. They choose their own password and set up an authenticator at first sign-in.`, secret: pw, loginId };
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: "Enter a valid 10-digit mobile number.", values };
  const existing = await db.member.findUnique({ where: { mobile } });
  if (existing && existing.role !== "admin") return { error: "This number belongs to a member account. Use a separate number for admin access.", values };
  if (existing) return { error: "This number already has admin access.", values };
  const m = await db.member.create({ data: { mobile, name, email: "", dob: "", type: "INDIVIDUAL", status: "ACTIVE", role: "admin", adminRole: role } });
  await audit(a.id, "adminuser:invited", m.id, `${name} as ${ADMIN_ROLES[role]}`);
  revalidatePath("/admin/users");
  return { done: `${name} can now sign in at the admin sign-in with this mobile number and set up an authenticator.` };
}

async function target(id: string, actorId: string) {
  if (id === actorId) return { error: "You cannot change your own access. Ask another Super admin." };
  const t = await db.member.findUnique({ where: { id } });
  if (!t || t.role !== "admin") return { error: "Admin not found." };
  return { t };
}
async function keepsSuperAdmin(exceptId: string) {
  return (await db.member.count({ where: { role: "admin", adminActive: true, adminRole: { in: ["super_admin", ""] }, id: { not: exceptId } } })) > 0;
}

export async function updateAdmin(_: AdminState, fd: FormData): Promise<AdminState> {
  const a = await requireAdmin("admins");
  const id = String(fd.get("id") || ""), op = String(fd.get("op") || "");
  const r = await target(id, a.id);
  if ("error" in r) return { error: r.error };
  const t = r.t;
  if (op === "role") {
    const role = String(fd.get("role") || "");
    if (!isAdminRole(role)) return { error: "Choose a role." };
    if (role !== "super_admin" && ["super_admin", ""].includes(t.adminRole) && !(await keepsSuperAdmin(t.id))) return { error: "At least one active Super admin is required." };
    await db.member.update({ where: { id }, data: { adminRole: role } });
    await audit(a.id, "adminuser:role_changed", id, `${ADMIN_ROLES[isAdminRole(t.adminRole) ? t.adminRole : "super_admin"]} → ${ADMIN_ROLES[role]}`);
  } else if (op === "scope") {
    if (!isScopedRole(t.adminRole)) return { error: "Only state and district administrators have a jurisdiction. Change the role first." };
    const p = parseScopeInput(t.adminRole, String(fd.get("scope") || ""), INDIAN_STATES, DISTRICTS);
    if ("error" in p) return { error: p.error };
    const before = t.adminRole === "state_admin" ? t.adminStates : t.adminDistricts;
    await db.member.update({ where: { id }, data: { adminStates: JSON.stringify(p.states), adminDistricts: JSON.stringify(p.districts) } });
    // Applies at once: the jurisdiction is read from the database on every request.
    await audit(a.id, "adminuser:scope_changed", id, `${before} → ${JSON.stringify(t.adminRole === "state_admin" ? p.states : p.districts)}`);
  } else if (op === "deactivate" || op === "reactivate") {
    if (op === "deactivate" && ["super_admin", ""].includes(t.adminRole) && !(await keepsSuperAdmin(t.id))) return { error: "At least one active Super admin is required." };
    await db.member.update({ where: { id }, data: { adminActive: op === "reactivate" } });
    if (op === "deactivate") await db.session.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(a.id, `adminuser:${op}d`, id, t.name);
  } else if (op === "reset_mfa") {
    await db.member.update({ where: { id }, data: { mfaSecret: "", mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null } });
    await db.session.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(a.id, "adminuser:mfa_reset", id, `${t.name} must set up the authenticator again`);
  } else if (op === "set_login") {
    // Staff ID and a new temporary password (not for Super admins, who sign in with their mobile number).
    if (["super_admin", ""].includes(t.adminRole)) return { error: "Super admins sign in with their mobile number." };
    const loginId = String(fd.get("loginId") || t.loginId || "").trim().toLowerCase();
    if (!LOGIN_ID.test(loginId)) return { error: "Staff ID: 4 to 31 characters, starting with a letter; letters, numbers, dot, dash or underscore." };
    if (await db.member.findFirst({ where: { loginId, id: { not: id } } })) return { error: "This staff ID is taken. Choose another." };
    const pw = tempPassword();
    await db.member.update({ where: { id }, data: { loginId, passwordHash: hashPassword(pw), passwordTemp: true, pwFails: 0, pwLockedUntil: null } });
    await db.session.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(a.id, "adminuser:password_set", id, `${t.name}: staff ID ${loginId}, temporary password issued`);
    revalidatePath("/admin/users");
    return { done: `Staff ID ${loginId} with a new temporary password. Give it to ${t.name} in person; they change it at sign-in.`, secret: pw, loginId };
  } else return { error: "Unknown action." };
  revalidatePath("/admin/users");
  return { done: "Saved and recorded in the audit log." };
}
