// Test DB only: the shared records some suites expect to find but no suite creates.
//   e2e-membership-policy: two open chapters
//   e2e-mobile-app: Discover listings (one each of tender, opportunity, scheme, deadline in 30 days)
//   members 9876500011 (with a business), 9876500012 and 9876500013, when the database does not have them yet
//   e2e-security: an invoice owned by the quick account pm1 (for the cross-member access probes)
// Every record is marked as test data ("E2E test …", ids and slugs starting e2e-fixture). Running it again changes nothing.
// Refuses to run against a database other than prisma/dev.db or the CI one.
// Usage: node scripts/e2e-fixture-data.cjs   (after e2e-fixture-bizconnect.cjs, with the server's DATABASE_URL)
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const url = process.env.DATABASE_URL || "";
if (!/^file:(.*\/prisma\/dev|\/tmp\/becci-ci\/ci)\.db$/.test(url) || process.env.APP_ENV === "production") { console.error("fixture: not the dev database, skipped"); process.exit(0); }
const q = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const ist = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

(async () => {
  const db = new PrismaClient();
  for (const k of ["a", "b"]) {
    await db.chapter.upsert({
      where: { slug: `e2e-fixture-chapter-${k}` }, update: { status: "active" },
      create: { slug: `e2e-fixture-chapter-${k}`, name: `E2E Test Chapter ${k.toUpperCase()}`, level: "district", state: "Telangana", district: k === "a" ? "Hyderabad" : "Warangal", status: "active", joinMode: "approval" },
    });
  }
  const deadline = ist(new Date(Date.now() + 30 * 864e5)), today = ist(new Date());
  for (const [i, kind] of ["tender", "opportunity", "scheme"].entries()) {
    const id = `e2e-fixture-${kind}`, title = `E2E test ${kind} listing`;
    await db.engineRecord.upsert({
      where: { id }, update: { hidden: false, missingSince: null, deadline, status: "open" },
      create: { id, kind, slug: id, title, summary: "Test listing for automated checks. Not a real opportunity.", category: kind, status: "open", scope: "national", publishedOn: today, deadline, search: title.toLowerCase(), data: JSON.stringify({ id, title, kind }), checksum: `e2e-${i}` },
    });
  }
  const reg = { firstName: "", fullName: "", state: "Telangana", district: "Hyderabad" };
  for (const [mobile, name, status] of [["9876500011", "Lakshmi Murthy", "ACTIVE"], ["9876500012", "Lakshmi Murthy", "APPROVED"], ["9876500013", "Priya Rao", "ACTIVE"]]) {
    if (await db.member.findUnique({ where: { mobile } })) continue;
    const m = await db.member.create({ data: { mobile, name, status, dob: "1990-08-05", email: "", type: "INDIVIDUAL", profession: mobile === "9876500013" ? "" : "artisan", state: "Telangana", district: "Hyderabad", statusNote: "E2E fixture", submittedAt: new Date(), tempNo: 990000 + Number(mobile.slice(-2)), // a temporary number, which the Passport needs
      data: JSON.stringify({ reg: { ...reg, firstName: name.split(" ")[0], fullName: name }, bdp: { roles: mobile === "9876500011" ? ["artisan"] : [] } }) } });
    if (mobile === "9876500011") await db.business.create({ data: { memberId: m.id, name: "Sri Lakshmi Home Foods", primary: true, data: JSON.stringify({ kind: "products", contactVis: "members", emailVis: "request", phoneVis: "request" }) } });
  }
  const mobile = q("pm1");
  const pm1 = await db.member.upsert({ where: { mobile }, update: {}, create: { mobile, dob: "", name: "pm1", email: "pm1@quick.local", type: "INDIVIDUAL", status: "ACTIVE", statusNote: "QUICK_LOGIN", data: "{}" } });
  if (!(await db.invoice.findFirst({ where: { memberId: pm1.id, number: "E2E/FIXTURE/0001" } }))) {
    await db.invoice.create({ data: { memberId: pm1.id, kind: "invoice", status: "draft", number: "E2E/FIXTURE/0001", buyer: JSON.stringify({ name: "E2E Test Customer" }), invoiceDate: new Date(), dueDate: new Date(Date.now() + 15 * 864e5), total: 100000 } });
  }
  console.log("fixture: 2 chapters, 3 Discover listings, 1 invoice for pm1");
  await db.$disconnect();
})().catch((e) => { console.error("fixture failed:", e.message); process.exit(1); });
