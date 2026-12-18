import "server-only";
// Reads the saved records the home screen state needs (see src/lib/home-state.ts). Read-only.
import { db } from "./db";
import { loadJourney } from "./journey";
import { memberPlans, offerFor } from "./membership-pay";
import { daysLeft, formatMemberNo } from "./membership";
import { isLifetime } from "./plans";
import { homeState, type HomeState } from "./home-state";

type M = Parameters<typeof loadJourney>[0] & { statusNote: string; appRef: string | null; categoryId: number | null; validUntil: Date | null; memberNo: number | null };

export async function loadHomeState(m: M): Promise<HomeState> {
  const j = await loadJourney(m);
  const [order, paid, cert, category] = await Promise.all([
    db.membershipOrder.findFirst({ where: { memberId: m.id, purpose: "joining" }, orderBy: { createdAt: "desc" }, select: { status: true, createdAt: true, amount: true } }),
    m.status === "APPROVED" ? db.payment.count({ where: { memberId: m.id, purpose: "joining", voidedAt: null } }) : 0,
    db.membershipCertificate.findFirst({ where: { memberId: m.id, current: m.id, status: "ISSUED" }, select: { id: true } }),
    m.categoryId ? db.category.findUnique({ where: { id: m.categoryId }, select: { term: true } }) : null,
  ]);
  const offers = m.status === "APPROVED"
    ? (await Promise.all((await memberPlans()).map((p) => offerFor(m, p)))).filter((o) => !!o).map((o) => ({ plan: o!.plan.name, fee: o!.fee, waived: o!.waived, amount: o!.amount, why: o!.why }))
    : [];
  const data = (() => { try { return JSON.parse(m.data || "{}"); } catch { return {}; } })();
  const next = j.next ? { key: j.next.key, title: j.next.title, href: j.next.href ?? "/apply", cta: j.next.cta } : null;
  return homeState({
    status: m.status, statusNote: m.statusNote, registered: j.view.registered,
    next, profileDone: j.steps.find((s) => s.key === "profile")?.done ?? true, kyc: !!(data.reg?.kyc?.verified || data.kyc?.verified),
    appRef: m.appRef, submittedAt: m.submittedAt, order, paid: paid > 0, offers,
    memberNo: formatMemberNo(m.memberNo), validUntil: m.validUntil,
    lifetime: m.status === "ACTIVE" && !m.validUntil && isLifetime(category),
    daysLeft: m.status === "ACTIVE" ? daysLeft(m.validUntil) : null,
    certificate: cert ? "issued" : m.status === "ACTIVE" ? "pending" : "none",
    now: new Date(),
  });
}
