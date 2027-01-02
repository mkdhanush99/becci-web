import "server-only";
// Biz Connect membership (membership policy §6): apply → Membership Officer contacts and verifies → chapter and
// business category allocated (one member per category per chapter; chapter seat limit) → approved → official
// payment link → paid → active for 12 months. Never self-service. Renewal keeps the chapter.
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { adminAlert } from "./email";
import { istDay, termEnd, today } from "./membership";
import { parseBiz } from "./business";

export const BIZ_CATEGORY = "Biz Connect Membership";
export const BIZ_STATUS: Record<string, string> = { applied: "Applied", contacted: "Contacted", approved: "Approved · awaiting payment", rejected: "Not approved", withdrawn: "Withdrawn", active: "Active", expired: "Expired" };
export const OPEN_STATUSES = ["applied", "contacted"];
const SEAT_STATUSES = ["approved", "active"];
const norm = (s: string) => s.trim().toLowerCase();
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export const bizCategory = () => db.category.findUnique({ where: { name: BIZ_CATEGORY } });

/** Members who may apply: registered with BECCI and not refused or suspended. */
export const canApply = (m: { role: string; status: string }) => m.role === "member" && !["OTP_PENDING", "REJECTED", "HOLD"].includes(m.status);

export async function applyBiz(m: { id: string; name: string; role: string; status: string; state: string; district: string }, input: { businessId: string; businessCategory: string; city: string; note: string; agree: boolean }) {
  if (!canApply(m)) return { error: "Your account cannot apply for Biz Connect right now. Contact BECCI support." };
  if (!input.agree) return { error: "Confirm that you will follow Biz Connect rules and chapter discipline." };
  const biz = await db.business.findFirst({ where: { id: input.businessId, memberId: m.id, archivedAt: null } });
  if (!biz) return { error: "Choose the business you run. Biz Connect is for active business owners." };
  const cat = input.businessCategory.trim().slice(0, 120);
  if (!cat) return { error: "Choose your business category." };
  const ex = await db.bizConnect.findUnique({ where: { memberId: m.id } });
  if (ex && ["applied", "contacted", "approved", "active"].includes(ex.status)) return { error: "You already have a Biz Connect application or membership." };
  const data = { status: "applied", businessId: biz.id, businessName: biz.name, businessCategory: cat, state: m.state, district: m.district, city: input.city.trim().slice(0, 80), note: input.note.trim().slice(0, 600), chapterId: ex?.chapterId ?? null, officerId: "", decisionNote: "", decidedBy: "", decidedAt: null };
  const row = ex ? await db.bizConnect.update({ where: { id: ex.id }, data }) : await db.bizConnect.create({ data: { memberId: m.id, ...data } });
  await audit(m.id, "bizconnect:apply", m.id, `${biz.name} · ${cat}`);
  await notify(m.id, "Biz Connect application received", "A Membership Officer will contact you to verify your business and find your chapter.", "/biz-connect/apply");
  await adminAlert("membership", "New Biz Connect application", `${m.name} · ${biz.name} · ${cat}${m.district ? ` · ${m.district}` : ""}`, `/admin/biz-connect/${row.id}`, `bizconnect:${row.id}`);
  return { ok: true as const };
}

export async function withdrawBiz(memberId: string) {
  const r = await db.bizConnect.updateMany({ where: { memberId, status: { in: OPEN_STATUSES } }, data: { status: "withdrawn" } });
  if (r.count) await audit(memberId, "bizconnect:withdraw", memberId, "");
  return r.count > 0;
}

/** Can this chapter take this business category? Seats count approved and active members. */
export async function vacancy(chapterId: number, category: string, exceptMemberId = "") {
  const ch = await db.chapter.findUnique({ where: { id: chapterId }, select: { bizSeats: true, name: true } });
  if (!ch) return { ok: false, seatsUsed: 0, seats: 0, clash: null as null | { memberId: string; businessName: string }, reason: "Chapter not found." };
  const taken = await db.bizConnect.findMany({ where: { chapterId, status: { in: SEAT_STATUSES }, memberId: { not: exceptMemberId } }, select: { memberId: true, businessName: true, businessCategory: true } });
  const clash = taken.find((t) => norm(t.businessCategory) === norm(category)) ?? null;
  const full = ch.bizSeats > 0 && taken.length >= ch.bizSeats;
  return { ok: !clash && !full, seatsUsed: taken.length, seats: ch.bizSeats, clash: clash ? { memberId: clash.memberId, businessName: clash.businessName } : null,
    reason: clash ? `${ch.name} already has a member in ${category} (${clash.businessName}).` : full ? `${ch.name} has no Biz Connect seats left (${taken.length} of ${ch.bizSeats}).` : "" };
}

export async function markContacted(id: string, staffId: string) {
  const b = await db.bizConnect.findUnique({ where: { id } });
  if (!b) return { error: "Application not found." };
  if (b.status === "applied") await db.bizConnect.update({ where: { id }, data: { status: "contacted", officerId: b.officerId || staffId } });
  else if (!b.officerId) await db.bizConnect.update({ where: { id }, data: { officerId: staffId } });
  await audit(staffId, "bizconnect:contacted", b.memberId, "");
  return { ok: true as const };
}

export async function approveBiz(id: string, staffId: string, chapterId: number, category: string, note: string) {
  const b = await db.bizConnect.findUnique({ where: { id } });
  if (!b) return { error: "Application not found." };
  if (!["applied", "contacted", "rejected", "expired"].includes(b.status)) return { error: `This application is ${BIZ_STATUS[b.status]?.toLowerCase() ?? b.status}.` };
  const m = await db.member.findUnique({ where: { id: b.memberId }, select: { status: true } });
  if (!m || !["APPROVED", "ACTIVE", "EXPIRED"].includes(m.status)) return { error: "Approve the member's BECCI application (community verification) first. Biz Connect is for registered, approved members." };
  const cat = category.trim().slice(0, 120);
  if (!cat) return { error: "Choose the business category." };
  const v = await vacancy(chapterId, cat, b.memberId);
  if (!v.ok) return { error: v.reason };
  await db.bizConnect.update({ where: { id }, data: { status: "approved", chapterId, businessCategory: cat, decisionNote: note.slice(0, 600), decidedBy: staffId, decidedAt: new Date(), officerId: b.officerId || staffId } });
  await audit(staffId, "bizconnect:approve", b.memberId, `chapter ${chapterId} · ${cat}`);
  await notify(b.memberId, "Biz Connect application approved", "Pay the annual Biz Connect fee through the official BECCI payment link to activate your membership.", "/biz-connect/apply");
  return { ok: true as const };
}

export async function rejectBiz(id: string, staffId: string, note: string) {
  const b = await db.bizConnect.findUnique({ where: { id } });
  if (!b || !["applied", "contacted", "approved"].includes(b.status)) return { error: "This application cannot be declined now." };
  if (note.trim().length < 5) return { error: "Give the reason the member will see." };
  await db.bizConnect.update({ where: { id }, data: { status: "rejected", decisionNote: note.slice(0, 600), decidedBy: staffId, decidedAt: new Date() } });
  await audit(staffId, "bizconnect:reject", b.memberId, note.slice(0, 200));
  await notify(b.memberId, "Biz Connect application not approved", note.slice(0, 200), "/biz-connect/apply");
  return { ok: true as const };
}

/** Payment confirmed (online or recorded by the Secretariat): start or extend the 12-month term and open the chapter. */
export async function activateBiz(memberId: string, actorId: string) {
  const b = await db.bizConnect.findUnique({ where: { memberId } });
  if (!b || !["approved", "active", "expired"].includes(b.status)) throw new Error("No approved Biz Connect application for this member.");
  if (!b.chapterId) throw new Error("No chapter allocated.");
  const t = today();
  const from = b.status === "active" && b.validUntil && b.validUntil >= t ? addDays(b.validUntil, 1) : t;
  const until = termEnd(from);
  const home = !(await db.chapterMember.findFirst({ where: { memberId, home: true } }));
  await db.$transaction([db.bizConnect.update({ where: { id: b.id }, data: { status: "active", validFrom: b.status === "active" && b.validFrom ? b.validFrom : from, validUntil: until } }), db.chapterMember.upsert({
    where: { chapterId_memberId: { chapterId: b.chapterId, memberId } },
    update: { status: "active", joinedAt: new Date(), decidedBy: actorId },
    create: { chapterId: b.chapterId, memberId, status: "active", joinedAt: new Date(), decidedBy: actorId, home },
  })]);
  await audit(actorId, b.status === "active" || b.status === "expired" ? "bizconnect:renew" : "bizconnect:activate", memberId, `${istDay(from)} to ${istDay(until)}`);
  await notify(memberId, b.status === "approved" ? "Welcome to Biz Connect" : "Biz Connect renewed", `Your Biz Connect membership is active until ${fmt(until)}.`, "/biz-connect");
  return { from, until };
}

export async function bizFor(memberId: string) {
  const b = await db.bizConnect.findUnique({ where: { memberId } });
  if (!b) return null;
  const chapter = b.chapterId ? await db.chapter.findUnique({ where: { id: b.chapterId }, select: { id: true, name: true, slug: true } }) : null;
  return { ...b, chapter };
}

/** The member's businesses with their categories, for the application form. */
export async function myBusinesses(memberId: string) {
  const rows = await db.business.findMany({ where: { memberId, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, data: true } });
  return rows.map((r) => ({ id: r.id, name: r.name, categories: (parseBiz(r.data).categories ?? []) as string[], city: String((parseBiz(r.data) as Record<string, unknown>).city ?? "") }));
}
