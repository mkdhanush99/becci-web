import "server-only";
// Online membership payments (Cashfree). The member chooses a plan, the server creates a Cashfree order and hands
// the browser only its payment_session_id. The membership changes only after Cashfree's Get Order API says PAID —
// from the webhook or the return page, whichever comes first; settleOrder is idempotent so both are safe.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { statusEmail } from "./email";
import { adminAlert } from "./email/admin-alerts";
import { notify } from "./people";
import { DUE_DAYS, addDays, istDay, termEnd, activateMembership, daysLeft, extendUpkeep, recordPayment, renewMembership, today, upkeepPaidUntil, type Purpose as PayPurpose } from "./membership";
import { BIZ_CATEGORY, activateBiz } from "./bizconnect";
import { bizActive } from "./levels-server";
import { currentPolicy, quoteFor, recordWaiver } from "./fee-waiver-server";
import { cashfreeReady, cfMode, createOrder, fetchOrder, fetchPayments, type CfMode } from "./cashfree";
import { isLifetime, planShort, validFormUrl, type Plan } from "./plans";

const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Purpose = "joining" | "renewal" | "upgrade" | "upkeep" | "bizconnect";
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

/** Order IDs carry 64 random bits, so one member's order cannot be guessed from another's. */
const newOrderId = () => `BECCI-MEM-${Date.now()}-${randomBytes(8).toString("hex")}`;

export async function startCheckout(member: M & { name: string; mobile: string; email: string }, categoryId: number): Promise<StartResult> {
  const plan = (await memberPlans()).find((p) => p.id === categoryId);
  if (!plan) return { error: "That plan is not available." };
  const offer = await offerFor(member, plan);
  if (!offer) return { error: "This plan is not open to you right now. Refresh the page to see your options." };
  const recent = await db.membershipOrder.count({ where: { memberId: member.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 10) return { error: "Too many payment attempts in the last hour. Try again later." };
  const orderId = newOrderId();

  // A full fee waiver needs no payment: activate straight away, with the waiver on record.
  if (offer.amount <= 0) {
    const o = await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: 0, fee: offer.fee, status: "PAID", paidAt: new Date(), method: "waiver", failReason: "applying:" } });
    await runEffects(o); // if this stops half way, the result page and the monitoring job finish it
    return { done: orderId };
  }
  // Interim: a fixed Cashfree Payment Form per plan (set in Admin → Categories) while the API checkout waits for
  // domain whitelisting. The attempt is logged; the Secretariat confirms the payment in Cashfree and activates.
  if (plan.payUrl && validFormUrl(plan.payUrl)) {
    await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: offer.amount, fee: offer.fee, status: "FORM", method: "payment_form" } });
    await audit(member.id, "membership:payment_form", member.id, `${orderId} · ${plan.name} · ${offer.purpose} · ₹${offer.amount}`);
    return { formUrl: plan.payUrl };
  }
  return openOrder(member, offer, orderId, "");
}

type Buyer = M & { name: string; mobile: string; email: string };
/** Creates the Cashfree order for an offer and returns the session for the browser. */
async function openOrder(member: Buyer, offer: Offer, orderId: string, createdBy: string): Promise<StartResult> {
  if (!cashfreeReady()) return { error: "Online payment is not switched on yet. Please try again later, or contact BECCI support." };
  // Production checkout only over https: the return and webhook URLs must not travel in clear text.
  if (cfMode() === "production" && !site().startsWith("https://")) {
    console.error("[cashfree] refused checkout: NEXT_PUBLIC_SITE_URL is not https in production");
    return { error: "Online payment is not available right now. Please contact BECCI support." };
  }
  const plan = offer.plan;
  const o = await db.membershipOrder.create({ data: { orderId, memberId: member.id, categoryId: plan.id, purpose: offer.purpose, amount: offer.amount, fee: offer.fee, createdBy } });
  try {
    const cf = await createOrder({
      orderId, amount: offer.amount,
      customer: { id: member.id, phone: member.mobile, name: member.name || "BECCI member", email: EMAIL_RE.test(member.email) ? member.email : undefined },
      returnUrl: `${site()}/upgrade/return`, notifyUrl: `${site()}/api/payments/cashfree`,
      note: `BECCI ${planShort(plan.name)} · ${PURPOSE_NOTE[offer.purpose]}`,
    });
    if (!cf.payment_session_id) throw new Error("No payment session");
    await db.membershipOrder.update({ where: { id: o.id }, data: { cfOrderId: String(cf.cf_order_id ?? "") } });
    await audit(member.id, "membership:checkout", member.id, `${orderId} · ${plan.name} · ${offer.purpose} · ₹${offer.amount}${createdBy ? " · staff link" : ""}`);
    return { sessionId: cf.payment_session_id, orderId, mode: cfMode() };
  } catch (e) {
    console.error("[cashfree] create order failed", e instanceof Error ? e.message : "error");
    await db.membershipOrder.update({ where: { id: o.id }, data: { status: "FAILED", failReason: "Order could not be created" } });
    return { error: "We could not start the payment. Nothing was charged. Please try again in a minute." };
  }
}
const PURPOSE_NOTE: Record<Purpose, string> = { joining: "joining", renewal: "renewal", upgrade: "upgrade", upkeep: "annual maintenance", bizconnect: "annual fee" };

/* ---------- Associate maintenance and Biz Connect (membership policy §5.4, §6) ---------- */
export type Extras = { upkeep: Offer | null; upkeepUntil: Date | null; upkeepWaived: boolean; upkeepFee: number; biz: Offer | null };

/** What else this member can pay now: the Associate maintenance fee (when due) and the Biz Connect fee (approved or renewing). */
export async function extraOffers(m: M & { upkeepUntil: Date | null; validFrom: Date | null; memberSince: Date | null }): Promise<Extras> {
  const cat = m.categoryId ? await db.category.findUnique({ where: { id: m.categoryId } }) : null;
  const b = await db.bizConnect.findUnique({ where: { memberId: m.id } });
  const out: Extras = { upkeep: null, upkeepUntil: null, upkeepWaived: false, upkeepFee: cat?.upkeepFee ?? 0, biz: null };
  if (m.status === "ACTIVE" && !m.validUntil && cat?.term === "lifetime" && cat.upkeepFee > 0) {
    const paid = upkeepPaidUntil(m);
    out.upkeepUntil = paid;
    out.upkeepWaived = bizActive(b);
    const left = daysLeft(paid);
    if (!out.upkeepWaived && left !== null && left <= DUE_DAYS) out.upkeep = { plan: { id: cat.id, name: cat.name, fee: cat.upkeepFee, term: cat.term }, purpose: "upkeep", fee: cat.upkeepFee, amount: cat.upkeepFee, waived: 0, why: "" };
  }
  if (b && b.chapterId && ["approved", "active", "expired"].includes(b.status)) {
    const bc = await db.category.findUnique({ where: { name: BIZ_CATEGORY } });
    const left = daysLeft(b.validUntil);
    const due = b.status !== "active" || (left !== null && left <= DUE_DAYS);
    if (bc && bc.fee > 0 && due) out.biz = { plan: { id: bc.id, name: bc.name, fee: bc.fee, term: bc.term }, purpose: "bizconnect", fee: bc.fee, amount: bc.fee, waived: 0, why: "" };
  }
  return out;
}

export async function startExtraCheckout(member: Buyer & { upkeepUntil: Date | null; validFrom: Date | null; memberSince: Date | null }, purpose: "upkeep" | "bizconnect", createdBy = ""): Promise<StartResult> {
  const x = await extraOffers(member);
  const offer = purpose === "upkeep" ? x.upkeep : x.biz;
  if (!offer) return { error: purpose === "upkeep" ? (x.upkeepWaived ? "Your maintenance fee is covered by your Biz Connect membership." : "No maintenance fee is due right now.") : "No Biz Connect payment is due right now." };
  const recent = await db.membershipOrder.count({ where: { memberId: member.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= 10) return { error: "Too many payment attempts in the last hour. Try again later." };
  return openOrder(member, offer, newOrderId(), createdBy);
}

/* ---------- Official payment links generated by staff (membership policy §3.2, §9.4) ---------- */
export type LinkKind = "affiliate" | "associate" | "upkeep" | "bizconnect";
export const LINK_KINDS: Record<LinkKind, string> = { affiliate: "Affiliate membership", associate: "Associate membership", upkeep: "Associate maintenance fee", bizconnect: "Biz Connect annual fee" };

/** The offer a link of this kind would carry for this member right now, or why there is none. */
export async function linkOffer(m: M & { upkeepUntil: Date | null; validFrom: Date | null; memberSince: Date | null }, kind: LinkKind): Promise<Offer | { error: string }> {
  if (kind === "upkeep" || kind === "bizconnect") {
    const x = await extraOffers(m);
    const o = kind === "upkeep" ? x.upkeep : x.biz;
    if (o) return o;
    if (kind === "upkeep") return { error: x.upkeepWaived ? "Covered by the member's active Biz Connect membership." : x.upkeepUntil ? "Not due yet: paid until " + x.upkeepUntil.toISOString().slice(0, 10) + "." : "Only lifetime Associate members pay the maintenance fee." };
    return { error: "Approve the member's Biz Connect application and allocate a chapter first." };
  }
  const plan = (await memberPlans()).find((p) => (kind === "associate" ? isLifetime(p) : !isLifetime(p)));
  if (!plan) return { error: "That plan is not set up." };
  const o = await offerFor(m, plan);
  if (o) return o;
  return { error: ["APPROVED", "ACTIVE", "EXPIRED"].includes(m.status) ? "This plan is not open to the member right now (already on it, or renewal is not due yet)." : "Approve the member's application first. Payment opens after approval." };
}

export async function createPayLink(staffId: string, memberId: string, kind: LinkKind): Promise<{ error: string } | { url: string; orderId: string; amount: number; label: string }> {
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m || m.role !== "member") return { error: "Member not found." };
  const offer = await linkOffer(m, kind);
  if ("error" in offer) return offer;
  const payToken = randomBytes(18).toString("base64url");
  const orderId = newOrderId();
  await db.membershipOrder.create({ data: { orderId, memberId, categoryId: offer.plan.id, purpose: offer.purpose, amount: offer.amount, fee: offer.fee, status: "LINK", createdBy: staffId, payToken } });
  await audit(staffId, "membership:pay_link", memberId, `${orderId} · ${LINK_KINDS[kind]} · ₹${offer.amount}`);
  return { url: `${site()}/pay/membership/${payToken}`, orderId, amount: offer.amount, label: LINK_KINDS[kind] };
}

export const LINK_DAYS = 14;
/** A link is good for 14 days and until it is used. */
export async function readLink(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const o = await db.membershipOrder.findUnique({ where: { payToken: token } });
  if (!o) return null;
  const expired = o.status === "LINK" && o.createdAt.getTime() < Date.now() - LINK_DAYS * 864e5;
  const cat = await db.category.findUnique({ where: { id: o.categoryId }, select: { name: true, term: true } });
  return { ...o, expired, categoryName: cat?.name ?? "", term: cat?.term ?? "" };
}

/** The member opens the link and pays: the offer is checked again, and the payment carries the staff attribution. */
export async function payFromLink(member: Buyer & { upkeepUntil: Date | null; validFrom: Date | null; memberSince: Date | null }, token: string): Promise<StartResult> {
  const l = await readLink(token);
  if (!l || l.memberId !== member.id) return { error: "This payment link is not for your account. Sign in with the mobile number the link was sent to." };
  if (l.status !== "LINK") return { error: "This payment link has already been used." };
  if (l.expired) return { error: "This payment link has expired. Ask BECCI for a new one." };
  const kind: LinkKind = l.purpose === "upkeep" ? "upkeep" : l.purpose === "bizconnect" ? "bizconnect" : l.term === "lifetime" ? "associate" : "affiliate";
  const offer = await linkOffer(member, kind);
  if ("error" in offer) return offer;
  if (offer.amount !== l.amount) return { error: "The amount has changed since this link was made. Ask BECCI for a new link." };
  if (offer.amount <= 0) return startCheckout(member, offer.plan.id);
  return openOrder(member, offer, newOrderId(), l.createdBy);
}

type Order = NonNullable<Awaited<ReturnType<typeof db.membershipOrder.findUnique>>>;

/** Confirms an order with Cashfree and, once PAID, records the receipt and applies the membership change once. */
export async function settleOrder(orderId: string): Promise<Order | null> {
  const o = await db.membershipOrder.findUnique({ where: { orderId } });
  if (!o) return o;
  if (o.status === "PAID") return unfinished(o) ? finishOrder(o) : o;
  if (o.amount <= 0) return o;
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
  const claimed = await db.membershipOrder.updateMany({ where: { id: o.id, status: { not: "PAID" } }, data: { status: "PAID", paidAt: new Date(), cfPaymentId: String(ok?.cf_payment_id ?? ""), method: ok?.payment_group ?? "", failReason: "applying:" } });
  const fresh = (await db.membershipOrder.findUnique({ where: { id: o.id } }))!;
  if (!claimed.count) return fresh;
  return runEffects(fresh);
}

/* A PAID order is finished only when its receipt and membership are in place. Until then MembershipOrder.failReason says
   "applying:<until>" (someone is working on it) or "apply_failed:<until>:<why>". <until> is the end date this payment
   buys, fixed on the first try, so a second try never adds another term. */
const STALE = 2 * 60_000;
const unfinished = (o: Order) => o.status === "PAID" && /^(applying|apply_failed):/.test(o.failReason);
/** True when a paid order needs another try (the webhook then answers 500 so Cashfree sends it again). */
export const needsRetry = (o: Order | null) => !!o && o.status === "PAID" && o.failReason.startsWith("apply_failed:");

/** Takes over an unfinished paid order. Only one caller gets it; an order being worked on is left alone for 2 minutes. */
async function finishOrder(o: Order): Promise<Order> {
  const until = o.failReason.split(":")[1] ?? "";
  const claim = await db.membershipOrder.updateMany({
    where: { id: o.id, status: "PAID", OR: [{ failReason: { startsWith: "apply_failed:" } }, { failReason: { startsWith: "applying:" }, updatedAt: { lt: new Date(Date.now() - STALE) } }] },
    data: { failReason: `applying:${until}` },
  });
  const fresh = (await db.membershipOrder.findUnique({ where: { id: o.id } }))!;
  return claim.count ? runEffects(fresh) : fresh;
}

async function runEffects(o: Order): Promise<Order> {
  let until = o.failReason.split(":")[1] ?? "";
  try {
    if (!until) {
      until = await termTarget(o);
      if (until) await db.membershipOrder.update({ where: { id: o.id }, data: { failReason: `applying:${until}` } });
    }
    await applyEffects(o, until);
  } catch (e) {
    const why = e instanceof Error ? e.message : "error";
    console.error("[membership] apply after payment failed", why);
    try {
      await db.membershipOrder.updateMany({ where: { id: o.id }, data: { failReason: `apply_failed:${until}:${why.replace(/\s+/g, " ").slice(-160)}` } });
      await audit("cashfree", "membership:apply_failed", o.memberId, `${o.orderId} · paid ₹${o.amount} · ${why}`);
      await adminAlert("membership", "Payment received but membership not updated", `Order ${o.orderId} · the site tries again by itself. Check the member if this repeats.`, `/admin/members/${o.memberId}`, `apply:${o.orderId}`);
    } catch (x) { console.error("[membership] could not record the failure", x instanceof Error ? x.message : "error"); } // stays "applying:", picked up after 2 minutes
  }
  return (await db.membershipOrder.findUnique({ where: { id: o.id } }))!;
}

/** The end date a renewal, maintenance or Biz Connect payment buys (yyyy-mm-dd); "" for purposes safe to repeat. */
async function termTarget(o: Order) {
  const next = (until: Date | null | undefined) => istDay(termEnd(until && until >= today() ? addDays(until, 1) : today()));
  if (o.purpose === "renewal") return next((await db.member.findUnique({ where: { id: o.memberId }, select: { validUntil: true } }))?.validUntil);
  if (o.purpose === "upkeep") { const m = await db.member.findUnique({ where: { id: o.memberId }, select: { upkeepUntil: true, validFrom: true, memberSince: true } }); return m ? next(upkeepPaidUntil(m)) : ""; }
  if (o.purpose === "bizconnect") { const b = await db.bizConnect.findUnique({ where: { memberId: o.memberId }, select: { status: true, validUntil: true } }); return next(b?.status === "active" ? b.validUntil : null); }
  return "";
}
/** Has an earlier, interrupted try already given this term? */
async function alreadyGiven(o: Order, until: string) {
  if (!until) return false;
  const reached = (d: Date | null | undefined) => !!d && istDay(d) >= until;
  if (o.purpose === "renewal") { const m = await db.member.findUnique({ where: { id: o.memberId }, select: { status: true, validUntil: true } }); return m?.status === "ACTIVE" && reached(m.validUntil); }
  if (o.purpose === "upkeep") return reached((await db.member.findUnique({ where: { id: o.memberId }, select: { upkeepUntil: true } }))?.upkeepUntil);
  if (o.purpose === "bizconnect") { const b = await db.bizConnect.findUnique({ where: { memberId: o.memberId }, select: { status: true, validUntil: true } }); return b?.status === "active" && reached(b.validUntil); }
  return false;
}

/** Run from the monitoring cron: finishes paid orders that stopped half way and re-checks recent unpaid ones with
 *  Cashfree, in case its message never arrived. */
export async function reconcileOrders(now = new Date()) {
  const stuck = await db.membershipOrder.findMany({ where: { status: "PAID", OR: [{ failReason: { startsWith: "apply_failed:" } }, { failReason: { startsWith: "applying:" }, updatedAt: { lt: new Date(now.getTime() - STALE) } }] }, orderBy: { createdAt: "asc" }, take: 20 });
  const open = cashfreeReady() ? await db.membershipOrder.findMany({ where: { status: { in: ["CREATED", "FAILED", "USER_DROPPED"] }, cfOrderId: { not: "" }, amount: { gt: 0 }, NOT: { failReason: { startsWith: "Amount mismatch" } }, createdAt: { lt: new Date(now.getTime() - 10 * 60_000), gt: new Date(now.getTime() - 3 * 864e5) } }, orderBy: { createdAt: "desc" }, take: 20 }) : [];
  let finished = 0, found = 0;
  for (const o of stuck) { const r = await settleOrder(o.orderId).catch(() => null); if (r && !unfinished(r)) finished++; }
  for (const o of open) { const r = await settleOrder(o.orderId).catch(() => null); if (r?.status === "PAID") found++; }
  return { stuck: stuck.length, finished, checked: open.length, found };
}

async function applyEffects(o: Order, until: string) {
  const cat = await db.category.findUnique({ where: { id: o.categoryId } });
  if (!cat) throw new Error("Category not found");
  let paymentId: string | null = null;
  const given = await alreadyGiven(o, until);
  if (o.amount > 0) {
    // One receipt per order: an earlier try may have written it already.
    const pay = (await db.payment.findFirst({ where: { memberId: o.memberId, recordedBy: "cashfree", note: { startsWith: `Cashfree order ${o.orderId}` } } })) ?? await recordPayment(o.memberId, "cashfree", { amount: o.amount, method: "online", reference: o.cfPaymentId || o.orderId, paidOn: today(), purpose: o.purpose as PayPurpose, note: `Cashfree order ${o.orderId}${o.method ? ` · ${o.method}` : ""}` });
    paymentId = pay.id;
  }
  if (given) { /* the term is already in place */ }
  else if (o.purpose === "upkeep") {
    await extendUpkeep(o.memberId, "cashfree");
  } else if (o.purpose === "bizconnect") {
    await activateBiz(o.memberId, "cashfree");
  } else if (o.purpose === "joining") {
    if (o.fee > o.amount && !(await db.feeWaiver.findUnique({ where: { memberId: o.memberId } }))) {
      await recordWaiver("cashfree", { memberId: o.memberId, source: "policy", policyVersion: (await currentPolicy())?.version ?? null, categoryId: cat.id, originalFee: o.fee, waived: o.fee - o.amount, payable: o.amount, reason: "Initial fee waiver applied at online payment" });
    }
    const u = await activateMembership(o.memberId, "cashfree", { categoryId: cat.id });
    await statusEmail(u, "ACTIVE");
    await notify(o.memberId, "Welcome to BECCI", `Your ${cat.name} is active.`, "/dashboard");
  } else if (o.purpose === "renewal") {
    await db.member.update({ where: { id: o.memberId }, data: { categoryId: cat.id } });
    await renewMembership(o.memberId, "cashfree", `Paid online · ${o.orderId}`);
  } else {
    const m = await db.member.findUnique({ where: { id: o.memberId }, select: { validFrom: true } });
    await db.member.update({ where: { id: o.memberId }, data: { status: "ACTIVE", categoryId: cat.id, validUntil: null, validFrom: m?.validFrom ?? today() } });
    await audit("cashfree", "membership:upgrade", o.memberId, `${cat.name} · lifetime · ${o.orderId}`);
    await notify(o.memberId, "You are now a lifetime member", `Your ${cat.name} never needs renewal.`, "/profile");
  }
  await db.membershipOrder.update({ where: { id: o.id }, data: { paymentId, failReason: "" } });
  // The staff link this payment came from is used up.
  await db.membershipOrder.updateMany({ where: { memberId: o.memberId, purpose: o.purpose, categoryId: o.categoryId, status: "LINK" }, data: { status: "USED" } });
}

/** Webhook bookkeeping for unsuccessful attempts (the order stays payable until Cashfree expires it). */
export async function markAttempt(orderId: string, status: "FAILED" | "USER_DROPPED", reason: string) {
  await db.membershipOrder.updateMany({ where: { orderId, status: { in: ["CREATED", "FAILED", "USER_DROPPED"] } }, data: { status, failReason: reason.slice(0, 200) } });
}
