import "server-only";
// Server side of the initial fee waiver: the current policy, a member's quote, and recording a waiver.
// A waiver is recorded in FeeWaiver, never as a Payment, so receipts and income figures stay true.
import { db } from "./db";
import { audit } from "./auth";
import { istDay } from "./membership";
import { quote, type Policy, type Quote } from "./fee-waiver";

export const currentPolicy = async (): Promise<Policy | null> => db.feeWaiverPolicy.findFirst({ orderBy: { version: "desc" } });

export async function quoteFor(memberId: string, categoryId: number, fee: number): Promise<Quote> {
  const [p, m, existing] = await Promise.all([
    currentPolicy(),
    db.member.findUnique({ where: { id: memberId }, select: { submittedAt: true, createdAt: true } }),
    db.feeWaiver.findUnique({ where: { memberId } }),
  ]);
  const used = p ? await db.feeWaiver.count({ where: { source: "policy", policyVersion: p.version } }) : 0;
  return quote(p, { categoryId, fee, submittedDay: istDay(m?.submittedAt ?? m?.createdAt ?? new Date()), alreadyWaived: !!existing, usedUnderVersion: used });
}

/** Records the waiver once (memberId is unique, so a second attempt fails instead of waiving twice). */
export async function recordWaiver(actorId: string, w: { memberId: string; source: "policy" | "manual"; policyVersion: number | null; categoryId: number; originalFee: number; waived: number; payable: number; reason: string }) {
  const r = await db.feeWaiver.create({ data: { ...w, appliedBy: actorId } });
  await audit(actorId, `fee_waiver:${w.source}`, w.memberId, `fee ₹${w.originalFee} · waived ₹${w.waived} · payable ₹${w.payable}${w.policyVersion ? ` · policy v${w.policyVersion}` : ""}${w.reason ? ` · ${w.reason}` : ""}`);
  return r;
}
