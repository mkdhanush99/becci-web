// Demo accounts for testing and demos (owner request, 12 Dec 2026). Runs on every build; idempotent.
// DEMO_MEMBERS (hPanel env) = "Name:10-digit-mobile,Name:10-digit-mobile". The Nth entry holds BECCI-TS-DEMO-0N
// (memberNo 900000+N), active with no fee and no expiry. Client numbers are BECCI-<state>-000001 up (src/lib/member-no.ts). An existing account keeps its data and role; a missing one is
// created with just name and mobile (the person signs in with OTP and completes the profile). Client numbers
// (BECCI-TS-000001 up) are never used by demos. Mobiles are never logged.
import { PrismaClient } from "@prisma/client";
const BASE = 900000;
const list = String(process.env.DEMO_MEMBERS || "").split(",").map((s) => s.trim()).filter(Boolean);
const db = new PrismaClient();
// Build-log report (numbers only, no personal data): older pre per-state numbers still held, and the state counters.
{
  const older = (await db.member.findMany({ where: { memberNo: { not: null, lt: 1000000 } }, select: { memberNo: true }, orderBy: { memberNo: "asc" } })).map((m) => m.memberNo);
  const counters = await db.counter.findMany({ where: { name: { startsWith: "member-st-" } } });
  console.log(`membership numbers: older numbers held ${older.length ? older.join(", ") : "none"}; state counters ${counters.length ? counters.map((c) => `${c.name}=${c.value}`).join(", ") : "none yet (next client per state gets 000001)"}`);
}
if (!list.length) { console.log("demo members: none configured"); await db.$disconnect(); process.exit(0); }
const today = () => { const d = new Date(Date.now() + 5.5 * 36e5); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
try {
  for (const [i, entry] of list.entries()) {
    const [rawName, rawMobile] = entry.includes(":") ? entry.split(":") : ["", entry];
    const name = rawName.trim(), mobile = rawMobile.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    const memberNo = BASE + i + 1, label = `BECCI-TS-DEMO-${String(i + 1).padStart(2, "0")}`;
    if (!/^[6-9]\d{9}$/.test(mobile)) { console.log(`demo members: ${label} skipped, mobile is not a valid 10-digit Indian number`); continue; }
    const holder = await db.member.findUnique({ where: { memberNo }, select: { id: true, mobile: true } });
    if (holder && holder.mobile !== mobile) await db.member.update({ where: { id: holder.id }, data: { memberNo: null } });
    const m = await db.member.findUnique({ where: { mobile } });
    if (m) {
      let data = {}; try { data = JSON.parse(m.data || "{}"); } catch {}
      await db.member.update({ where: { id: m.id }, data: { memberNo, status: "ACTIVE", validFrom: m.validFrom ?? today(), validUntil: null, memberSince: m.memberSince ?? new Date(), data: JSON.stringify({ ...data, demo: true }) } });
      console.log(`demo members: ${label} set on existing account`);
    } else {
      await db.member.create({ data: { mobile, name: name || `Demo ${i + 1}`, email: "", dob: "", type: "INDIVIDUAL", status: "ACTIVE", memberNo, memberSince: new Date(), validFrom: today(), data: JSON.stringify({ demo: true }) } });
      console.log(`demo members: ${label} created`);
    }
  }
} finally { await db.$disconnect(); }
