// Test DB only: gives every active test member (except the membership-policy members pm1/pm2) an active
// Biz Connect row, so suites for Biz Connect sections (referrals, requirements, networking, visitors) reach the pages.
// Refuses to run against a database outside the repository's prisma folder.
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const url = process.env.DATABASE_URL || "";
if (!/^file:.*\/prisma\/dev\.db$/.test(url)) { console.error("fixture: not the dev database, skipped"); process.exit(0); }
const q = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
(async () => {
  const db = new PrismaClient();
  const skip = [q("pm1"), q("pm2")];
  const ms = await db.member.findMany({ where: { status: "ACTIVE", role: "member", mobile: { notIn: skip } }, select: { id: true } });
  const until = new Date(Date.now() + 365 * 864e5);
  let n = 0;
  for (const m of ms) {
    const b = await db.bizConnect.findUnique({ where: { memberId: m.id } });
    if (b && b.status === "active" && b.validUntil && b.validUntil > new Date()) continue;
    await db.bizConnect.upsert({ where: { memberId: m.id }, update: { status: "active", validFrom: new Date(), validUntil: until }, create: { memberId: m.id, status: "active", businessName: "Test fixture", businessCategory: "", validFrom: new Date(), validUntil: until } });
    n++;
  }
  console.log(`fixture: ${n} test members given Biz Connect`); await db.$disconnect();
})();
