// Idempotent: copies data.reg.state / data.reg.district into Member.state / Member.district for rows where they differ.
// Never changes member data itself. Safe to run on every build.
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
let n = 0;
try {
  for (const m of await db.member.findMany({ select: { id: true, data: true, state: true, district: true } })) {
    let reg = {}; try { reg = JSON.parse(m.data || "{}").reg ?? {}; } catch { continue; }
    const state = String(reg.state || reg.addrState || "").trim(), district = String(reg.district || "").trim();
    if (state !== m.state || district !== m.district) { await db.member.update({ where: { id: m.id }, data: { state, district } }); n++; }
  }
  console.log(`member location: ${n} row(s) updated`);
} finally { await db.$disconnect(); }
