// Run: npm run seed  (idempotent — safe to re-run on staging/production)
// Communities: prisma/data/communities.json — official TG/AP lists (TG G.O.Ms.No.3/2014 as amended, AP G.O.Ms.No.1793 as
//   amended to 2025, NCBC central lists), prepared from BECCI_Master_Data_Castes_Schemes.xlsx. Names not in the file are
//   deactivated (kept for members already linked to them).
// Schemes: prisma/data/schemes.json — curated from the same workbook plus "Schemes List.xlsx". Only added if no scheme with
//   the same name/acronym exists, so admin edits are never overwritten.
import { PrismaClient } from "@prisma/client";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createHash } from "node:crypto";

const db = new PrismaClient();
const load = (f) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url), "utf8"));

async function communities() {
  const rows = load("communities.json");
  const file = readFileSync(new URL("./data/communities.json", import.meta.url));
  const checksum = createHash("sha256").update(file).digest("hex");
  // Provenance of this file. It is BECCI-supplied (BECCI_Master_Data_Castes_Schemes.xlsx) and cites official sources, but it
  // has not been re-checked entry by entry against ncbc.nic.in, so it is recorded as "secondary", never as "official".
  const title = "BECCI master data — Telangana and Andhra Pradesh community lists";
  let ds = await db.communityDataset.findFirst({ where: { title, sourceKind: "secondary" } });
  const meta = { checksum, rows: rows.length, version: "BECCI_Master_Data_Castes_Schemes.xlsx",
    notes: "Prepared by BECCI from TG G.O.Ms.No.3/2014 (as amended), AP G.O.Ms.No.1793 (as amended to 2025) and NCBC Central List entries. Not re-verified against ncbc.nic.in: the NCBC site refused connections from the build environment on 2026-12-10. Import the official list from Admin › Communities to replace this." };
  if (!ds) ds = await db.communityDataset.create({ data: { title, sourceKind: "secondary", importedBy: "seed", ...meta } });
  else if (ds.checksum !== checksum) ds = await db.communityDataset.update({ where: { id: ds.id }, data: { ...meta, importedAt: new Date() } });
  const keep = new Set(rows.map((r) => `${r.state}|${r.name}`));
  for (const r of rows) {
    const entryNo = /Central OBC entry (\d+)/.exec(r.reference)?.[1] ?? "";
    const data = { aliases: r.aliases, centralObc: r.centralObc, stateBc: r.stateBc, reference: r.reference, active: true, datasetId: ds.id, entryNo };
    const cur = await db.community.findUnique({ where: { name_state: { name: r.name, state: r.state } }, select: { datasetId: true } });
    // Never overwrite a row that an officer imported from an official source.
    if (cur?.datasetId && cur.datasetId !== ds.id) continue;
    await db.community.upsert({ where: { name_state: { name: r.name, state: r.state } }, update: data, create: { name: r.name, state: r.state, ...data } });
  }
  // Rows no longer in this file are deactivated (kept for members already linked) — but only rows this file owns.
  const stale = (await db.community.findMany({ where: { OR: [{ datasetId: null }, { datasetId: ds.id }] }, select: { id: true, name: true, state: true } })).filter((c) => !keep.has(`${c.state}|${c.name}`));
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
  // Paid membership plans (online payment through Cashfree). Fee and term are set on first creation only;
  // the Secretariat can change the fee later in Admin → Categories.
  const all = "dashboard,directory,networking,marketplace,schemes,support,events,invite";
  for (const c of [
    { name: "Affiliate Membership", fee: 999, term: "annual", features: all },
    { name: "Associate Membership", fee: 9999, term: "lifetime", features: all },
  ]) await db.category.upsert({ where: { name: c.name }, update: {}, create: c });
  // Membership policy (fee structure): Biz Connect ₹25,000 a year (admission through the backend only, never
  // self-service) and the Associate ₹500 yearly maintenance fee. Created / set once; later edits in Admin stay.
  await db.category.upsert({ where: { name: "Biz Connect Membership" }, update: {}, create: { name: "Biz Connect Membership", fee: 25000, term: "annual", features: all } });
  {
    const u0 = process.env.DATABASE_URL || "file:./dev.db";
    const p0 = u0.startsWith("file:/") ? u0.slice(5) : resolve("prisma", u0.slice(5));
    const mk = join(dirname(p0), ".fee-policy-v1.done");
    if (!existsSync(mk)) {
      await db.category.updateMany({ where: { name: "Associate Membership", upkeepFee: 0 }, data: { upkeepFee: 500 } });
      writeFileSync(mk, new Date().toISOString());
      console.log("seed: Associate maintenance fee set");
    }
  }
  // Interim Cashfree Payment Forms (while member.becci.in awaits Cashfree domain whitelisting). Set once per
  // database (marker file beside it), and only where no link is set, so a link cleared in Admin → Categories
  // stays cleared on later builds.
  const url = process.env.DATABASE_URL || "file:./dev.db";
  const dbPath = url.startsWith("file:/") ? url.slice(5) : resolve("prisma", url.slice(5));
  const formsMarker = join(dirname(dbPath), ".payforms-v1.done");
  if (!existsSync(formsMarker)) {
    for (const [name, payUrl] of [
      ["Affiliate Membership", "https://payments.cashfree.com/forms?code=becci-affiliate-999"],
      ["Associate Membership", "https://payments.cashfree.com/forms?code=becci-associate-9999"],
    ]) await db.category.updateMany({ where: { name, payUrl: "" }, data: { payUrl } });
    writeFileSync(formsMarker, new Date().toISOString());
    console.log("seed: payment form links set");
  }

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
