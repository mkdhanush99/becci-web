import "server-only";
// Staff ID + password sign-in for admins who have no mobile number of their own. Super admins always sign in with
// their mobile number. Passwords are stored only as scrypt hashes; a Super admin sets a temporary one that is shown
// once on their screen and must be changed at the next sign-in. The authenticator (MFA) step still follows.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const LOGIN_ID = /^[a-z][a-z0-9._-]{3,30}$/;
/** Placeholder stored in the mobile column for staff without a number: never a phone number, never sent an SMS. */
export const staffMobile = (loginId: string) => `id:${loginId}`;
export const isStaffMobile = (mobile: string) => mobile.startsWith("id:");
export const MIN_PASSWORD = 10;
const OPTS = { N: 16384, r: 8, p: 1 };

export function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 64, OPTS);
  return ["scrypt", salt.toString("base64"), h.toString("base64")].join("$");
}
export function checkPassword(pw: string, stored: string) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = scryptSync(pw, Buffer.from(salt, "base64"), want.length, OPTS);
  return timingSafeEqual(want, got);
}
/** 14 characters from an unambiguous alphabet, with at least one of each group. */
export function tempPassword() {
  const sets = ["ABCDEFGHJKMNPQRSTUVWXYZ", "abcdefghjkmnpqrstuvwxyz", "23456789", "@#%+=?"];
  const all = sets.join("");
  const pick = (s: string) => s[randomBytes(1)[0] % s.length];
  const chars = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) { const j = randomBytes(1)[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}
export function passwordProblem(pw: string, loginId: string) {
  if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return "Use letters and at least one number.";
  if (loginId && pw.toLowerCase().includes(loginId.toLowerCase())) return "Do not include your staff ID in the password.";
  return null;
}
