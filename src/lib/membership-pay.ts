import "server-only";
// Online membership payments (Cashfree). The member chooses a plan, the server creates a Cashfree order and hands
// the browser only its payment_session_id. The membership changes only after Cashfree's Get Order API says PAID —
// from the webhook or the return page, whichever comes first; settleOrder is idempotent so both are safe.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { statusEmail } from "./email";
import { notify } from "./people";
import { DUE_DAYS, activateMembership, daysLeft, recordPayment, renewMembership, today } from "./membership";
import { currentPolicy, quoteFor, recordWaiver } from "./fee-waiver-server";
import { cashfreeReady, cfMode, createOrder, fetchOrder, fetchPayments, type CfMode } from "./cashfree";
import { isLifetime, planShort, validFormUrl, type Plan } from "./plans";

const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Purpose = "joining" | "renewal" | "upgrade";
export type Offer = { plan: Plan; purpose: Purpose; fee: number; amount: number; waived: number; why: string };

/** The paid plans members can buy online, cheapest first. */
/** The only plans on offer: Affiliate (annual) and Associate (lifetime). Other categories stay admin-only. */
export const PLAN_NAMES = ["Affiliate Membership", "Associate Membership"];
export const memberPlans = (): Promise<Plan[]> => db.category.findMany({ where: { name: { in: PLAN_NAMES }, fee: { gt: 0 } }, orderBy: { fee: "asc" }, select: { id: true, name: true, fee: true, term: true, payUrl: true } });

type M = { id: string; status: string; categoryId: number | null; validUntil: Date | null };

/** What this member may pay for right now, per plan. Null when the plan is not on offer to them. */
export async function offerFor(m: M, plan: Plan): Promise<Offer | null> {
  const current = m.categoryId ? await db.category.findUnique({ where: { id: m.categoryId }, select: { term: true } }) : null;
  if (m.status === "APPROVED") {
    const q = await quoteFor(m.id, plan.id, plan.fee);
    const amount = q.eligible ? q.payable : plan.fee;
    return { plan, purpose: "joining", fee: plan.fee, amount, waived: plan.fee - amount, why: q.eligible ? q.why : "" };
  }
  const lifetimeNow = m.status === "ACTIVE" && !m.validUntil && isLifetime(current);
  if (lifetimeNow || !["ACTIVE", "EXPIRED"].includes(m.status)) return null;
  if (isLifetime(plan)) return { plan, purpose: "upgrade", fee: plan.fee, amount: plan.fee, waived: 0, why: "" };
  const left = daysLeft(m.validUntil);
  const due = m.status === "EXPIRED" || (left !== null && left <= DUE_DAYS);
  return due ? { plan, purpose: "renewal", fee: plan.fee, amount: plan.fee, waived: 0, why: "" } : null;
}

export type StartResult = { error: string } | { sessionId: string; orderId: string; mode: CfMode } | { done: string } | { formUrl: string };

export async function startCheckout(member: M & { name: string; mobile: string; email: string }, categoryId: number): Promise<StartResult> {
  const plan = (await memberPlans()).find((p) => p.id === categoryId);
  if (!plan) return { error: "That plan is not available." };
  const offer = await offerFor(member, plan);
  if (!offer) return { error: "This plan is not open to you right now. Refresh the page to see your options." };
  const recent = await db.membershipOrder.count({ where: { memberId: member.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 10) return { error: "Too many payment attempts in the last hour. Try again later." };
  const orderId = `BECCI-MEM-${Date.now()}-${randomBytes(3).toString("hex")}`;

  // A full fee waiver needs no payment: activate straight away, with the waiver on record.
  if (offer.amount <= 0) {
    const o = await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: 0, fee: offer.fee, status: "PAID", paidAt: new Date(), method: "waiver" } });
    await applyEffects(o);
    return { done: orderId };
  }
  // Interim: a fixed Cashfree Payment Form per plan (set in Admin → Categories) while the API checkout waits for
  // domain whitelisting. The attempt is logged; the Secretariat confirms the payment in Cashfree and activates.
  if (plan.payUrl && validFormUrl(plan.payUrl)) {
    await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: offer.amount, fee: offer.fee, status: "FORM", method: "payment_form" } });
    await audit(member.id, "membership:payment_form", member.id, `${orderId} · ${plan.name} · ${offer.purpose} · ₹${offer.amount}`);
    return { formUrl: plan.payUrl };
  }
  if (!cashfreeReady()) return { error: "Online payment is not switched on yet. Please try again later, or contact BECCI support." };

  const o = await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: offer.amount, fee: offer.fee } });
  try {
    const cf = await createOrder({
      orderId, amount: offer.amount,
      customer: { id: member.id, phone: member.mobile, name: member.name || "BECCI member", email: EMAIL_RE.test(member.email) ? member.email : undefined },
      returnUrl: `${site()}/upgrade/return`, notifyUrl: `${site()}/api/payments/cashfree`,
      note: `BECCI ${planShort(plan.name)} membership · ${offer.purpose}`,
    });
    if (!cf.payment_session_id) throw new Error("No payment session");
    await db.membershipOrder.update({ where: { id: o.id }, data: { cfOrderId: String(cf.cf_order_id ?? "") } });
    await audit(member.id, "membership:checkout", member.id, `${orderId} · ${plan.name} · ${offer.purpose} · ₹${offer.amount}`);
    return { sessionId: cf.payment_session_id, orderId, mode: cfMode() };
  } catch (e) {
    console.error("[cashfree] create order failed", e instanceof Error ? e.message : "error");
    await db.membershipOrder.update({ where: { id: o.id }, data: { status: "FAILED", failReason: "Order could not be created" } });
    return { error: "We could not start the payment. Nothing was charged. Please try again in a minute." };
  }
}

type Order = NonNullable<Awaited<ReturnType<typeof db.membershipOrder.findUnique>>>;

/** Confirms an order with Cashfree and, once PAID, records the receipt and applies the membership change once. */
export async function settleOrder(orderId: string): Promise<Order | null> {
  const o = await db.membershipOrder.findUnique({ where: { orderId } });
  if (!o || o.status === "PAID" || o.amount <= 0) return o;
  let cf;
  try { cf = await fetchOrder(orderId); } catch (e) { console.error("[cashfree] fetch order failed", e instanceof Error ? e.message : "error"); return o; }
  if (cf.order_status !== "PAID") {
    if (["EXPIRED", "TERMINATED"].includes(cf.order_status)) return db.membershipOrder.update({ where: { id: o.id }, data: { status: "EXPIRED" } });
    return o;
  }
  if (Math.round(Number(cf.order_amount) * 100) !== o.amount * 100 || cf.order_currency !== "INR") {
    await audit("cashfree", "membership:payment_mismatch", o.memberId, `${orderId} · expected ₹${o.amount} · got ${cf.order_currency} ${cf.order_amount}`);
    return db.membershipOrder.update({ where: { id: o.id }, data: { status: "FAILED", failReason: "Amount mismatch — held for review" } });
  }
  const pays = await fetchPayments(orderId).catch(() => []);
  const ok = Array.isArray(pays) ? pays.find((p) => p.payment_status === "SUCCESS") : undefined;
  // Claim the order: only one caller (webhook or return page) moves it to PAID and applies the effects.
  const claimed = await db.membershipOrder.updateMany({ where: { id: o.id, status: { not: "PAID" } }, data: { status: "PAID", paidAt: new Date(), cfPaymentId: String(ok?.cf_payment_id ?? ""), method: ok?.payment_group ?? "", failReason: "" } });
  const fresh = (await db.membershipOrder.findUnique({ where: { id: o.id } }))!;
  if (!claimed.count) return fresh;
  try { await applyEffects(fresh); } catch (e) {
    console.error("[membership] apply after payment failed", e instanceof Error ? e.message : e);
    await audit("cashfree", "membership:apply_failed", o.memberId, `${orderId} · paid ₹${o.amount} · ${e instanceof Error ? e.message : "error"}`);
  }
  return (await db.membershipOrder.findUnique({ where: { id: o.id } }))!;
}

async function applyEffects(o: Order) {
  const cat = await db.category.findUnique({ where: { id: o.categoryId } });
  if (!cat) throw new Error("Category not found");
  let paymentId: string | null = null;
  if (o.amount > 0) {
    const pay = await recordPayment(o.memberId, "cashfree", { amount: o.amount, method: "online", reference: o.cfPaymentId || o.orderId, paidOn: today(), purpose: o.purpose as "joining" | "renewal" | "upgrade", note: `Cashfree order ${o.orderId}${o.method ? ` · ${o.method}` : ""}` });
    paymentId = pay.id;
  }
  if (o.purpose === "joining") {
    if (o.fee > o.amount && !(await db.feeWaiver.findUnique({ where: { memberId: o.memberId } }))) {
      await recordWaiver("cashfree", { memberId: o.memberId, source: "policy", policyVersion: (await currentPolicy())?.version ?? null, categoryId: cat.id, originalFee: o.fee, waived: o.fee - o.amount, payable: o.amount, reason: "Initial fee waiver applied at online payment" });
    }
    const u = await activateMembership(o.memberId, "cashfree", { categoryId: cat.id });
    await statusEmail(u, "ACTIVE");
    await notify(o.memberId, "Welcome to BECCI!", `Your ${cat.name} is active.`, "/dashboard");
  } else if (o.purpose === "renewal") {
    await db.member.update({ where: { id: o.memberId }, data: { categoryId: cat.id } });
    await renewMembership(o.memberId, "cashfree", `Paid online · ${o.orderId}`);
  } else {
    const m = await db.member.findUnique({ where: { id: o.memberId }, select: { validFrom: true } });
    await db.member.update({ where: { id: o.memberId }, data: { status: "ACTIVE", categoryId: cat.id, validUntil: null, validFrom: m?.validFrom ?? today() } });
    await audit("cashfree", "membership:upgrade", o.memberId, `${cat.name} · lifetime · ${o.orderId}`);
    await notify(o.memberId, "You are now a lifetime member", `Your ${cat.name} never needs renewal.`, "/profile");
  }
  await db.membershipOrder.update({ where: { id: o.id }, data: { paymentId } });
}

/** Webhook bookkeeping for unsuccessful attempts (the order stays payable until Cashfree expires it). */
export async function markAttempt(orderId: string, status: "FAILED" | "USER_DROPPED", reason: string) {
  await db.membershipOrder.updateMany({ where: { orderId, status: { in: ["CREATED", "FAILED", "USER_DROPPED"] } }, data: { status, failReason: reason.slice(0, 200) } });
}
