import "server-only";
// Member invite links: every member (free, Affiliate, Associate, Biz Connect) has one link, /r/{code}, to share anywhere.
// Someone who opens it can register free in under a minute: name and mobile, a code to confirm the mobile, and they are
// signed in. No caste details and no documents at this step; those are asked only if they later apply for membership.
// The member sees opens, sign-ups and who joined. Opens are counted once per visitor per day from a salted hash.
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { levelRank } from "./levels";
import { memberLevel } from "./levels-server";
import { LEVEL_LABEL } from "./levels";

const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => [...randomBytes(7)].map((b) => ALPHA[b % ALPHA.length]).join("");
export const REF_CODE = /^[a-z0-9]{5,12}$/;
export const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** The member's invite code, created on first use. */
export async function myRefCode(memberId: string): Promise<string> {
  const m = await db.member.findUnique({ where: { id: memberId }, select: { refCode: true } });
  if (m?.refCode) return m.refCode;
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    try {
      const r = await db.member.updateMany({ where: { id: memberId, refCode: null }, data: { refCode: code } });
      if (r.count) return code;
    } catch { /* code taken: try another */ }
    const again = await db.member.findUnique({ where: { id: memberId }, select: { refCode: true } });
    if (again?.refCode) return again.refCode;
  }
  throw new Error("Could not create an invite code");
}
export const refLink = (code: string) => `${site()}/r/${code}`;

/** Who owns this code (only a member in good standing can invite). */
export async function referrerOf(code: string) {
  if (!REF_CODE.test(code)) return null;
  const m = await db.member.findUnique({ where: { refCode: code }, select: { id: true, name: true, role: true, status: true } });
  if (!m || m.role !== "member" || ["REJECTED", "HOLD", "OTP_PENDING", "DELETED"].includes(m.status)) return null;
  return m;
}

/** Count an open of the link: once per visitor per day. */
export async function recordOpen(referrerId: string, ip: string, ua: string) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.SESSION_SECRET || process.env.CRON_SECRET || "becci";
  const visitor = createHash("sha256").update(`${salt}|${referrerId}|${ip}|${ua}|${day}`).digest("hex").slice(0, 32);
  await db.referralOpen.upsert({ where: { referrerId_visitor_day: { referrerId, visitor, day } }, update: {}, create: { referrerId, visitor, day } }).catch(() => {});
}

export type RefRow = { id: string; name: string; joined: Date; level: string; paid: boolean; status: string };
/** The member's invite link, numbers and the people who joined through it. */
export async function myReferrals(memberId: string) {
  const code = await myRefCode(memberId);
  const [opens, people] = await Promise.all([
    db.referralOpen.count({ where: { referrerId: memberId } }),
    db.member.findMany({ where: { referredBy: memberId, status: { not: "OTP_PENDING" } }, orderBy: { createdAt: "desc" }, take: 500,
      select: { id: true, name: true, createdAt: true, role: true, status: true, categoryId: true, validUntil: true } }),
  ]);
  const rows: RefRow[] = [];
  for (const p of people) {
    const level = await memberLevel(p);
    rows.push({ id: p.id, name: p.name, joined: p.createdAt, level: LEVEL_LABEL[level], paid: levelRank(level) > 0, status: p.status });
  }
  return { code, link: refLink(code), opens, joined: rows.length, paid: rows.filter((r) => r.paid).length, rows };
}

/** Top inviters for the admin report. */
export async function topReferrers(limit = 20) {
  const g = await db.member.groupBy({ by: ["referredBy"], where: { referredBy: { not: "" }, status: { not: "OTP_PENDING" } }, _count: { _all: true }, orderBy: { _count: { referredBy: "desc" } }, take: limit });
  const names = await db.member.findMany({ where: { id: { in: g.map((x) => x.referredBy) } }, select: { id: true, name: true } });
  return g.map((x) => ({ id: x.referredBy, name: names.find((n) => n.id === x.referredBy)?.name ?? "Member", joined: x._count._all }));
}
