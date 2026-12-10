"use server";
// Membership tab actions. Membership operations permission only (Super admin, Membership officer). Every change
// is audited by the membership library; payments are never deleted, only voided with a reason.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { scopeError } from "@/lib/jurisdiction-server";
import type { Scope } from "@/lib/jurisdiction";
import { statusEmail } from "@/lib/email";
import { notify } from "@/lib/people";
import { audit } from "@/lib/auth";
import { METHODS, PURPOSES, activateMembership, correctTerm, fromDay, recordPayment, renewMembership, today, voidPayment, type Method, type Purpose } from "@/lib/membership";

export type MState = { error?: string; done?: string; values?: Record<string, string> } | null;

const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const back = (memberId: string) => { revalidatePath(`/admin/members/${memberId}`); revalidatePath("/profile"); };

async function member(id: string, a: { id: string; scope: Scope }) {
  if (await scopeError(a, id, "membership")) return null;
  const m = await db.member.findUnique({ where: { id }, select: { id: true, role: true, status: true, category: { select: { fee: true, name: true } } } });
  return m && m.role === "member" ? m : null;
}

export async function recordPaymentAction(_: MState, fd: FormData): Promise<MState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40);
  const values = { amount: s(fd, "amount", 12), method: s(fd, "method", 10), reference: s(fd, "reference", 80), paidOn: s(fd, "paidOn", 10), purpose: s(fd, "purpose", 10), note: s(fd, "note", 300), renew: fd.get("renew") ? "1" : "" };
  const fail = (error: string) => ({ error, values });
  const m = await member(memberId, a);
  if (!m) return fail("Member not found.");
  const amount = Number(values.amount.replace(/[,\s₹]/g, ""));
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) return fail("Enter the amount in whole rupees, between 1 and 10,00,000.");
  if (!(values.method in METHODS)) return fail("Choose how it was paid.");
  if (!(values.purpose in PURPOSES)) return fail("Choose what the payment is for.");
  if (!DAY.test(values.paidOn)) return fail("Enter the date the payment was received.");
  const paidOn = fromDay(values.paidOn);
  if (paidOn > today() || paidOn < fromDay("2020-01-01")) return fail("The payment date cannot be in the future.");
  if (["upi", "bank", "cheque"].includes(values.method) && values.reference.length < 4) return fail("Enter the UTR, transaction or cheque number.");
  let period: { from: Date; until: Date } | null = null;
  if (values.renew) {
    if (!["ACTIVE", "EXPIRED"].includes(m.status)) return fail("Only an active or expired membership can be renewed. Activate it from Application review first.");
    period = await renewMembership(memberId, a.id, `with payment of ₹${amount.toLocaleString("en-IN")}`);
  }
  const p = await recordPayment(memberId, a.id, { amount, method: values.method as Method, reference: values.reference, paidOn, purpose: values.purpose as Purpose, note: values.note, periodFrom: period?.from, periodTo: period?.until });
  back(memberId);
  return { done: `Payment recorded as ${p.receiptNo}${period ? " and the membership renewed" : ""}.` };
}

export async function renewAction(_: MState, fd: FormData): Promise<MState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40), reason = s(fd, "reason", 300);
  const m = await member(memberId, a);
  if (!m) return { error: "Member not found." };
  if (!["ACTIVE", "EXPIRED"].includes(m.status)) return { error: "Only an active or expired membership can be renewed." };
  // A fee-paying category is renewed with a recorded payment; renewing without one needs the reason on record.
  if ((m.category?.fee ?? 0) > 0 && reason.length < 5) return { error: `The ${m.category!.name} fee is ₹${m.category!.fee.toLocaleString("en-IN")}. Record the payment with "Renew" ticked, or give the reason it is renewed without one (for example, fee waived by the committee).`, values: { reason } };
  const r = await renewMembership(memberId, a.id, reason);
  back(memberId);
  return { done: `Renewed until ${r.until.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.` };
}

export async function correctTermAction(_: MState, fd: FormData): Promise<MState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40);
  const values = { from: s(fd, "from", 10), until: s(fd, "until", 10), reason: s(fd, "reason", 300) };
  if (!(await member(memberId, a))) return { error: "Member not found.", values };
  if (!DAY.test(values.from) || !DAY.test(values.until)) return { error: "Enter both dates.", values };
  if (values.reason.length < 5) return { error: "Record why the term is corrected (for example, migrated from the paper register).", values };
  try { await correctTerm(memberId, a.id, fromDay(values.from), fromDay(values.until), values.reason); }
  catch (e) { return { error: (e as Error).message, values }; }
  back(memberId);
  return { done: "Term corrected." };
}

export async function voidPaymentAction(_: MState, fd: FormData): Promise<MState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const paymentId = s(fd, "paymentId", 40), reason = s(fd, "reason", 300);
  if (reason.length < 5) return { error: "Record why this payment record is void.", values: { reason } };
  const pay = await db.payment.findUnique({ where: { id: paymentId }, select: { memberId: true } });
  if (!pay || (await scopeError(a, pay.memberId, "void payment"))) return { error: "Payment not found.", values: { reason } };
  try {
    const p = await voidPayment(paymentId, a.id, reason);
    back(p.memberId);
    return { done: `${p.receiptNo} is void. It stays on record with your reason.` };
  } catch (e) { return { error: (e as Error).message }; }
}

/**
 * Activate an approved applicant: choose the category; a fee-paying category needs a recorded joining payment
 * (or a waiver reason on record). Issues the membership number, the first term and the certificate.
 */
export async function activateAction(_: MState, fd: FormData): Promise<MState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40), categoryId = Number(s(fd, "categoryId", 6)), waiver = s(fd, "waiver", 300);
  const values = { categoryId: String(categoryId || ""), waiver };
  if (await scopeError(a, memberId, "activation")) return { error: "Member not found.", values };
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m || m.role !== "member") return { error: "Member not found.", values };
  if (m.status !== "APPROVED") return { error: "Only an approved application can be activated. Use Application review for earlier steps.", values };
  const cat = await db.category.findUnique({ where: { id: categoryId } });
  if (!cat) return { error: "Choose the membership category.", values };
  if (cat.fee > 0) {
    const paid = await db.payment.findFirst({ where: { memberId, purpose: "joining", voidedAt: null } });
    if (!paid && waiver.length < 5) return { error: `${cat.name} has a fee of ₹${cat.fee.toLocaleString("en-IN")}. Record the joining payment first, or give the reason it is waived.`, values };
  }
  const u = await activateMembership(memberId, a.id, { categoryId: cat.id });
  await audit(a.id, `status:${m.status}→ACTIVE`, `${m.name} (${memberId})`, waiver ? `fee waived: ${waiver}` : `category ${cat.name}`);
  await statusEmail(u, "ACTIVE", "", m.status);
  await notify(memberId, "Your membership is active", `${cat.name}. Membership number ${u.memberNo ? `BECCI-${String(u.memberNo).padStart(6, "0")}` : ""}.`, "/profile");
  back(memberId);
  // The Activate form is gone once the member is active, so confirm on the page itself.
  redirect(`/admin/members/${memberId}?tab=membership&done=activated`);
}
