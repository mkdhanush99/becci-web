// Membership number format (pure, usable on client and server).
// Clients: BECCI-TS-000001 upward. Demo accounts (no fee, no expiry) hold 900001+ and show as BECCI-TS-DEMO-01.
export const MEMBER_NO_PREFIX = "BECCI-TS-";
export const DEMO_MEMBER_BASE = 900000;
export const isDemoMemberNo = (n: number | null | undefined) => !!n && n > DEMO_MEMBER_BASE && n < DEMO_MEMBER_BASE + 100;
export const formatMemberNo = (n: number | null | undefined) =>
  !n ? null : isDemoMemberNo(n) ? `${MEMBER_NO_PREFIX}DEMO-${String(n - DEMO_MEMBER_BASE).padStart(2, "0")}` : `${MEMBER_NO_PREFIX}${String(n).padStart(6, "0")}`;
/** Parses BECCI-TS-000001, BECCI-000001, TS-1, DEMO-01 or a bare number. */
export function parseMemberNo(q: string): number | null {
  const s = q.trim().toUpperCase().replace(/^BECCI-?/, "").replace(/^TS-?/, "");
  const demo = /^DEMO-?(\d{1,2})$/.exec(s);
  if (demo) return DEMO_MEMBER_BASE + Number(demo[1]);
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}
