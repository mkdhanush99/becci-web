import "server-only";
// Membership management: one place for activation, terms, renewal, payments (manual records) and the daily
// expiry / reminder job. Business rules marked PROPOSED need BECCI's confirmation (see docs/BECCI_MEMBERSHIP.md).
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { emailMember, statusEmail } from "./email";
import { notify } from "./people";

/** PROPOSED: a term is 12 months (override with MEMBERSHIP_TERM_MONTHS). */
export const termMonths = () => Math.min(60, Math.max(1, Number(process.env.MEMBERSHIP_TERM_MONTHS) || 12));
/** PROPOSED: reminders 30 and 7 days before the term ends. */
export const REMINDER_DAYS = [30, 7] as const;
export const DUE_DAYS = 30;

export const METHODS = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque", other: "Other", online: "Online (Cashfree)" } as const;
export const PURPOSES = { joining: "Joining fee", renewal: "Renewal", upgrade: "Upgrade to lifetime", other: "Other" } as const;
export type Method = keyof typeof METHODS;
export type Purpose = keyof typeof PURPOSES;

/* Dates are calendar days in India (IST). A term "valid until 31 Mar" includes all of 31 Mar. */
const TZ = "Asia/Kolkata";
export const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
export const fromDay = (s: string) => new Date(`${s}T00:00:00.000Z`); // stored as the UTC midnight of the IST day
export const today = () => fromDay(istDay(new Date()));
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
function addMonths(d: Date, n: number) { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; }
/** Last day of a term that starts on `from`. */
export const termEnd = (from: Date) => addDays(addMonths(from, termMonths()), -1);
export const daysLeft = (validUntil: Date | null, now = today()) => (validUntil ? Math.round((validUntil.getTime() - now.getTime()) / 864e5) : null);

export { formatMemberNo } from "./member-no";
import { formatMemberNo, isDemoMemberNo, stateNumber, STATE_BLOCK } from "./member-no";

export type MembershipState = {
  active: boolean; memberNo: string | null; category: string | null; fee: number | null;
  memberSince: Date | null; validFrom: Date | null; validUntil: Date | null; daysLeft: number | null;
  due: boolean; lapsed: boolean; lifetime: boolean;
};
export function membershipState(m: { status: string; memberNo: number | null; memberSince: Date | null; validFrom: Date | null; validUntil: Date | null; category?: { name: string; fee: number; term?: string } | null }): MembershipState {
  const left = daysLeft(m.validUntil);
  return {
    active: m.status === "ACTIVE", memberNo: formatMemberNo(m.memberNo), category: m.category?.name ?? null, fee: m.category?.fee ?? null,
    memberSince: m.memberSince, validFrom: m.validFrom, validUntil: m.validUntil, daysLeft: left,
    due: m.status === "ACTIVE" && left !== null && left <= DUE_DAYS, lapsed: m.status === "EXPIRED",
    lifetime: m.status === "ACTIVE" && !m.validUntil && (m.category?.term === "lifetime" || isDemoMemberNo(m.memberNo)),
  };
}

/**
 * Client membership numbers: BECCI-<state code>-000001 upward, one counter per state ("member-st-36" for Telangana),
 * from the member's registered state. A number shown the same way by an older (pre per-state) Telangana number is
 * skipped, so no two members ever display the same membership number. Demo numbers are never issued here.
 */
async function nextMemberNo(state: string | null | undefined) {
  const st = stateNumber(state);
  for (;;) {
    const seq = await nextNumber(`member-st-${st}`);
    if (seq >= STATE_BLOCK) throw new Error("Membership number range exhausted");
    const n = st * STATE_BLOCK + seq;
    const clash = await db.member.findFirst({ where: { memberNo: { in: st === 36 ? [n, seq] : [n] } }, select: { id: true } });
    if (!clash) return n;
  }
}

/** Registered state: the member column, else the registration form. */
function memberState(m: { state: string; data: string }) {
  if (m.state) return m.state;
  try { const r = (JSON.parse(m.data || "{}") as { reg?: Record<string, unknown> }).reg ?? {}; return String(r.state ?? r.addrState ?? ""); } catch { return ""; }
}

/**
 * Activation (status → ACTIVE). Issues the membership number once and starts the first term if none is set, then
 * issues the membership certificate if a confirmed payment or approved waiver exists (certificate-server.ts).
 * Idempotent: an already-numbered member with a term is untouched.
 */
export async function activateMembership(memberId: string, actorId: string, opts: { categoryId?: number } = {}) {
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m) throw new Error("Member not found");
  const data: Record<string, unknown> = { status: "ACTIVE" };
  if (opts.categoryId) data.categoryId = opts.categoryId;
  if (!m.memberNo) data.memberNo = await nextMemberNo(memberState(m));
  if (!m.memberSince) data.memberSince = new Date();
  // A lifetime category has no end date: the term starts today and never expires or renews.
  const catId = opts.categoryId ?? m.categoryId;
  const lifetime = catId ? (await db.category.findUnique({ where: { id: catId }, select: { term: true } }))?.term === "lifetime" : false;
  if (lifetime) { if (!m.validFrom) data.validFrom = today(); data.validUntil = null; }
  else if (!m.validUntil) { const from = today(); data.validFrom = from; data.validUntil = termEnd(from); }
  const u = await db.member.update({ where: { id: memberId }, data });
  if (!m.memberNo || !m.validUntil) await audit(actorId, "membership:activate", memberId, `${formatMemberNo(u.memberNo)} · valid ${u.validFrom ? istDay(u.validFrom) : "today"} to ${u.validUntil ? istDay(u.validUntil) : "lifetime"}`);
  // The certificate is issued only with a confirmed basis; otherwise it waits for payment confirmation.
  await (await import("./certificate-server")).maybeIssueCertificate(memberId, actorId);
  return u;
}

/** Renewal: the next term starts the day after the current one ends (or today, if it has lapsed). */
export async function renewMembership(memberId: string, actorId: string, reason: string) {
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m) throw new Error("Member not found");
  if (!["ACTIVE", "EXPIRED"].includes(m.status)) throw new Error("Only an active or expired membership can be renewed.");
  if (m.status === "ACTIVE" && !m.validUntil && m.categoryId && (await db.category.findUnique({ where: { id: m.categoryId }, select: { term: true } }))?.term === "lifetime") throw new Error("A lifetime membership does not need renewal.");
  const t = today();
  const from = m.validUntil && m.validUntil >= t ? addDays(m.validUntil, 1) : t;
  const until = termEnd(from);
  await db.member.update({ where: { id: memberId }, data: { status: "ACTIVE", validFrom: from, validUntil: until, memberNo: m.memberNo ?? (await nextMemberNo(memberState(m))), memberSince: m.memberSince ?? new Date() } });
  await audit(actorId, "membership:renew", memberId, `${istDay(from)} to ${istDay(until)}${reason ? ` · ${reason}` : ""}`);
  if (m.status === "EXPIRED") await statusEmail(m, "ACTIVE", "Your membership has been renewed.", "EXPIRED");
  await notify(memberId, "Membership renewed", `Valid until ${until.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.`, "/profile");
  return { from, until };
}

/** A correction to the term (for example a backdated start, or a member migrated from paper records). */
export async function correctTerm(memberId: string, actorId: string, validFrom: Date, validUntil: Date, reason: string) {
  if (validUntil < validFrom) throw new Error("The end date is before the start date.");
  await db.member.update({ where: { id: memberId }, data: { validFrom, validUntil } });
  await audit(actorId, "membership:correct_term", memberId, `${istDay(validFrom)} to ${istDay(validUntil)} · ${reason}`);
}

export async function recordPayment(memberId: string, actorId: string, p: { amount: number; method: Method; reference: string; paidOn: Date; purpose: Purpose; note: string; periodFrom?: Date | null; periodTo?: Date | null }) {
  const year = istDay(p.paidOn).slice(0, 4);
  const receiptNo = `BECCI-RCPT-${year}-${String(await nextNumber(`receipt-${year}`)).padStart(6, "0")}`;
  // A payment the Secretariat records is confirmed by that admin. An online payment (actor "cashfree") waits for an
  // admin to confirm it before it can lead to a certificate.
  const confirmed = actorId !== "cashfree";
  const pay = await db.payment.create({ data: { memberId, receiptNo, amount: p.amount, method: p.method, reference: p.reference, paidOn: p.paidOn, purpose: p.purpose, note: p.note, periodFrom: p.periodFrom ?? null, periodTo: p.periodTo ?? null, recordedBy: actorId,
    confirmedAt: confirmed ? new Date() : null, confirmedBy: confirmed ? actorId : "" } });
  await audit(actorId, "membership:payment", memberId, `${receiptNo} · ₹${p.amount.toLocaleString("en-IN")} · ${METHODS[p.method]}${p.reference ? ` ${p.reference}` : ""}`);
  emailMember(memberId, "paymentReceipt", { amount: `₹${p.amount.toLocaleString("en-IN")}`, reference: receiptNo, method: p.method === "online" ? METHODS.online : `${METHODS[p.method]} (recorded by the Secretariat)`, date: p.paidOn.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) }, { entity: `receipt:${pay.id}` });
  await notify(memberId, `Payment recorded · ${receiptNo}`, `₹${p.amount.toLocaleString("en-IN")} received. Download the receipt from My Profile & Membership.`, "/profile");
  // Issues when eligible: always for a confirmed payment; for a Cashfree one only if the policy auto-issues online payments.
  await (await import("./certificate-server")).maybeIssueCertificate(memberId, actorId);
  return pay;
}

export async function voidPayment(paymentId: string, actorId: string, reason: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId } });
  if (!p || p.voidedAt) throw new Error("Payment not found or already void.");
  await db.payment.update({ where: { id: paymentId }, data: { voidedAt: new Date(), voidedBy: actorId, voidReason: reason } });
  await audit(actorId, "membership:payment_void", p.memberId, `${p.receiptNo} · ${reason}`);
  return p;
}

/**
 * Daily job (no always-on worker; called by a scheduled request). Marks memberships whose term ended as EXPIRED and
 * sends the 30- and 7-day renewal reminders. Idempotent: reminders carry an idempotency key per term and threshold.
 */
export async function runMembershipJobs(now = today()) {
  const expired = await db.member.findMany({ where: { role: "member", status: "ACTIVE", validUntil: { lt: now } } });
  for (const m of expired) {
    await db.member.update({ where: { id: m.id }, data: { status: "EXPIRED", statusNote: `Term ended ${istDay(m.validUntil!)}` } });
    await statusEmail(m, "EXPIRED", "", "ACTIVE");
    await notify(m.id, "Membership expired", "Your membership term has ended. Renew online in a minute, or go lifetime.", "/upgrade");
    await audit("system", "membership:expire", m.id, `term ended ${istDay(m.validUntil!)}`);
  }
  let reminders = 0;
  for (const d of REMINDER_DAYS) {
    const day = addDays(now, d);
    const due = await db.member.findMany({ where: { role: "member", status: "ACTIVE", validUntil: day }, select: { id: true, validUntil: true } });
    for (const m of due) {
      const until = m.validUntil!;
      emailMember(m.id, "renewal", { expires: until.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) }, { entity: `renewal:${m.id}:${istDay(until)}:${d}` });
      await notify(m.id, `Membership renewal due in ${d} days`, `Your membership is valid until ${istDay(until)}. Renew online, or go lifetime and never renew again.`, "/upgrade");
      reminders++;
    }
  }
  return { expired: expired.length, reminders };
}
