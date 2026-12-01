// Run: npm run seed  (idempotent — safe to re-run on staging/production)
// Communities: prisma/data/communities.json — official TG/AP lists (TG G.O.Ms.No.3/2014 as amended, AP G.O.Ms.No.1793 as
//   amended to 2025, NCBC central lists), prepared from BECCI_Master_Data_Castes_Schemes.xlsx. Names not in the file are
//   deactivated (kept for members already linked to them).
// Schemes: prisma/data/schemes.json — curated from the same workbook plus "Schemes List.xlsx". Only added if no scheme with
//   the same name/acronym exists, so admin edits are never overwritten.
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";

const db = new PrismaClient();
const load = (f) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url), "utf8"));

async function communities() {
  const rows = load("communities.json");
  const keep = new Set(rows.map((r) => `${r.state}|${r.name}`));
  for (const r of rows) {
    const data = { aliases: r.aliases, centralObc: r.centralObc, stateBc: r.stateBc, reference: r.reference, active: true };
    await db.community.upsert({ where: { name_state: { name: r.name, state: r.state } }, update: data, create: { name: r.name, state: r.state, ...data } });
  }
  const stale = (await db.community.findMany({ select: { id: true, name: true, state: true } })).filter((c) => !keep.has(`${c.state}|${c.name}`));
  if (stale.length) await db.community.updateMany({ where: { id: { in: stale.map((c) => c.id) } }, data: { active: false } });
  console.log(`communities: ${rows.length} active, ${stale.length} deactivated`);
}

// Same scheme under a slightly different name: match on the acronym in brackets or the first 30 letters of the name.
const keys = (name) => {
  const k = [name.replace(/\(.*?\)/g, "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 30)];
  const ac = name.match(/\(([A-Z][A-Za-z-]{2,})\)/);
  if (ac) k.push(ac[1].toLowerCase());
  return k;
};
async function schemes() {
  const have = new Set((await db.scheme.findMany({ select: { name: true } })).flatMap((s) => keys(s.name)));
  let added = 0;
  for (const s of load("schemes.json")) {
    if (keys(s.name).some((k) => have.has(k))) continue;
    await db.scheme.create({ data: s });
    keys(s.name).forEach((k) => have.add(k));
    added++;
  }
  console.log(`schemes: ${added} added`);
}

async function main() {
  await communities();

  for (const c of [
    { name: "General Membership", fee: 0, features: "dashboard,directory,schemes,support,events,invite" },
    { name: "Networking Membership", fee: 0, features: "dashboard,directory,networking,marketplace,schemes,support,events,invite" },
  ]) await db.category.upsert({ where: { name: c.name }, update: {}, create: c });

  await schemes();

  const admin = process.env.ADMIN_MOBILE;
  if (admin) await db.member.upsert({
    where: { mobile: admin },
    update: { role: "admin" },
    create: { mobile: admin, email: "", name: "BECCI Admin", dob: "", type: "INDIVIDUAL", status: "ACTIVE", role: "admin", adminRole: "super_admin" },
  });
  // The bootstrap admin is always a Super admin (Figma U7) and cannot be locked out by role edits.
  if (admin) await db.member.updateMany({ where: { mobile: admin, adminRole: "" }, data: { adminRole: "super_admin", adminActive: true } });
  console.log("seed done");
}
main().finally(() => db.$disconnect());
