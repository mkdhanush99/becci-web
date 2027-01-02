// Membership policy (fee structure) end to end, against scripts/mock-cashfree.cjs on :4597.
// Needs the app on :3000 with QUICK_LOGIN containing pm1|ppass1|member, pm2|ppass2|member, gsup|gpass8|super_admin
// and the mock Cashfree env. Checks: access by level (free / affiliate / Biz Connect locks, admin level config),
// Associate maintenance fee, Biz Connect apply → vacancy → approve → pay → active + chapter member, maintenance waived,
// staff payment link with attribution, Chapter Head event charges, complimentary Marketplace listing. Test data only.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const B = "http://localhost:3000", MOCK = "http://127.0.0.1:4597";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const SDK_STUB = `window.Cashfree=function(){return{checkout:function(o){location.href="${MOCK}/pay?session="+encodeURIComponent(o.paymentSessionId);return new Promise(function(){})}}};`;
const day = (n) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-membership-policy"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const associate = await db.category.findUnique({ where: { name: "Associate Membership" } });
  const affiliate = await db.category.findUnique({ where: { name: "Affiliate Membership" } });
  const bizCat = await db.category.findUnique({ where: { name: "Biz Connect Membership" } });
  ok(associate?.upkeepFee === 500 && bizCat?.fee === 25000, "policy plans not seeded (₹500 upkeep, ₹25,000 Biz Connect)");
  await db.category.updateMany({ data: { payUrl: "" } }); await db.feeWaiverPolicy.deleteMany({});
  await db.appSetting.deleteMany({ where: { key: "levels" } });

  const quick = async (user, pass, vp = { width: 1440, height: 960 }) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${user}: ${e.message}`));
    await ctx.route("https://sdk.cashfree.com/js/v3/cashfree.js", (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: SDK_STUB }));
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
  // Quick sign-in marks the member ACTIVE, so sign everyone in first and set the test state after.
  const p2 = await quick("pm2", "ppass2", { width: 390, height: 844 });
  const p1 = await quick("pm1", "ppass1");
  const a = await quick("gsup", "gpass8");
  const m1 = await db.member.findUnique({ where: { mobile: quickMobile("pm1") } });
  const m2 = await db.member.findUnique({ where: { mobile: quickMobile("pm2") } });
  for (const m of [m1, m2]) {
    await db.bizConnect.deleteMany({ where: { memberId: m.id } }); await db.marketAd.deleteMany({ where: { memberId: m.id } });
    await db.memberContact.deleteMany({ where: { memberId: m.id } }); await db.eventCharge.deleteMany({ where: { memberId: m.id } });
    await db.chapterMember.deleteMany({ where: { memberId: m.id } });
    await db.membershipCertificate.deleteMany({ where: { memberId: m.id } }); await db.membershipOrder.deleteMany({ where: { memberId: m.id } }); await db.payment.deleteMany({ where: { memberId: m.id } });
  }
  // pm1: lifetime Associate whose maintenance falls due in 10 days. pm2: approved, not yet paid (free level).
  await db.member.update({ where: { id: m1.id }, data: { status: "ACTIVE", categoryId: associate.id, validUntil: null, validFrom: day(-355), memberSince: day(-355), upkeepUntil: day(10), memberNo: m1.memberNo ?? "BECCI-TEST-PM1" } });
  await db.member.update({ where: { id: m2.id }, data: { status: "APPROVED", categoryId: null, validUntil: null, upkeepUntil: null } });
  let biz = await db.business.findFirst({ where: { memberId: m1.id, archivedAt: null } });
  biz ??= await db.business.create({ data: { memberId: m1.id, name: "PM1 Test Traders", primary: true, data: JSON.stringify({ category: "Trading" }) } });
  const [chA, chB] = await db.chapter.findMany({ where: { status: { not: "closed" } }, orderBy: { id: "asc" }, take: 2 });
  ok(chA && chB, "two chapters needed");
  await db.chapter.update({ where: { id: chA.id }, data: { bizSeats: 1 } }); await db.chapter.update({ where: { id: chB.id }, data: { bizSeats: 0 } });
  // A seat already held in chapter A by another member (test row).
  const other = await db.member.findFirst({ where: { status: "ACTIVE", id: { notIn: [m1.id, m2.id] } } });
  await db.bizConnect.deleteMany({ where: { memberId: other.id } });
  await db.bizConnect.create({ data: { memberId: other.id, status: "active", businessName: "Seat holder", businessCategory: "manufacturing", chapterId: chA.id, validFrom: day(-10), validUntil: day(355) } });

  // ── Access by level ──
  await p2.goto(`${B}/invoices`); await p2.locator('[data-level-locked][data-need="affiliate"]').waitFor(); // approved, not paid: free level
  await p2.goto(`${B}/networking`); await p2.locator('[data-level-locked][data-need="bizconnect"]').waitFor();
  await p2.screenshot({ path: `${out}/locked-free-invoices-390.png`, fullPage: true });
  await p1.goto(`${B}/invoices`); ok(await p1.locator("[data-level-locked]").count() === 0, "Associate member locked out of invoices");
  await p1.goto(`${B}/referrals`); await p1.locator('[data-level-locked][data-need="bizconnect"]').waitFor();
  ok(await p1.getByRole("link", { name: /Apply for Biz Connect/ }).count() >= 1, "no Biz Connect CTA on the lock");
  await p1.screenshot({ path: `${out}/locked-referrals-1440.png`, fullPage: true });

  // ── Associate maintenance fee ──
  await p1.goto(`${B}/upgrade`); await p1.locator("[data-upkeep]").waitFor();
  await p1.screenshot({ path: `${out}/upgrade-upkeep-1440.png`, fullPage: true });
  await p1.waitForLoadState("networkidle"); await p1.locator('[data-pay-plan="upkeep"]').click();
  await p1.waitForURL(/\/upgrade\/return\?order_id=/, { timeout: 30000, waitUntil: "commit" }); await p1.locator('[data-payment-result="paid"]').waitFor();
  let me1 = await db.member.findUnique({ where: { id: m1.id } });
  ok(me1.upkeepUntil && me1.upkeepUntil.getTime() > day(370).getTime(), "maintenance fee did not extend a year from the due date");
  ok((await db.payment.findFirst({ where: { memberId: m1.id, purpose: "upkeep" } }))?.amount === 500, "maintenance receipt not ₹500");

  // ── Biz Connect application ──
  await p1.goto(`${B}/biz-connect/apply`); await p1.locator("[data-biz-apply]").waitFor();
  await p1.selectOption('select[name="businessCategory"]', { index: 1 });
  const catVal = await p1.locator('select[name="businessCategory"]').inputValue();
  await db.bizConnect.update({ where: { memberId: other.id }, data: { businessCategory: catVal.toUpperCase() } }); // clash is case-insensitive
  await p1.fill('input[name="city"]', "Hyderabad"); await p1.check('input[name="agree"]');
  await p1.getByRole("button", { name: "Apply for Biz Connect Membership" }).click();
  await p1.locator("[data-biz-status]").waitFor();
  let app = await db.bizConnect.findUnique({ where: { memberId: m1.id } });
  ok(app?.status === "applied" && app.businessCategory === catVal, "application not recorded");
  await p1.screenshot({ path: `${out}/biz-applied-1440.png`, fullPage: true });

  // ── Admin: vacancy, approve ──
  await a.goto(`${B}/admin/biz-connect`); await a.getByText(me1.name).first().waitFor();
  await a.goto(`${B}/admin/biz-connect/${app.id}`); await a.locator("[data-biz-approve]").waitFor();
  await a.screenshot({ path: `${out}/admin-biz-detail-1440.png`, fullPage: true });
  await a.selectOption('[data-biz-approve] select[name="chapterId"]', String(chA.id));
  await a.locator("[data-biz-approve]").getByRole("button", { name: "Approve" }).click();
  await a.locator('[data-biz-approve] [role="alert"]').waitFor();
  ok((await db.bizConnect.findUnique({ where: { memberId: m1.id } })).status === "applied", "approved into a chapter with a category clash");
  await a.selectOption('[data-biz-approve] select[name="chapterId"]', String(chB.id));
  await a.locator("[data-biz-approve]").getByRole("button", { name: "Approve" }).click();
  for (let i = 0; i < 40 && (await db.bizConnect.findUnique({ where: { memberId: m1.id } })).status !== "approved"; i++) await a.waitForTimeout(250);
  app = await db.bizConnect.findUnique({ where: { memberId: m1.id } });
  ok(app.status === "approved" && app.chapterId === chB.id, "approval not recorded");

  // ── Member pays Biz Connect → active ──
  await p1.goto(`${B}/upgrade`); await p1.locator("[data-biz-plan]").waitFor();
  await p1.waitForLoadState("networkidle"); await p1.locator('[data-pay-plan="bizconnect"]').click();
  await p1.waitForURL(/\/upgrade\/return\?order_id=/, { timeout: 30000, waitUntil: "commit" }); await p1.locator('[data-payment-result="paid"]').waitFor();
  app = await db.bizConnect.findUnique({ where: { memberId: m1.id } });
  ok(app.status === "active" && app.validUntil > day(360), "Biz Connect not active for a year after payment");
  ok((await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: chB.id, memberId: m1.id } } }))?.status === "active", "not added to the chapter");
  ok((await db.payment.findFirst({ where: { memberId: m1.id, purpose: "bizconnect" } }))?.amount === 25000, "Biz Connect receipt not ₹25,000");
  await p1.goto(`${B}/referrals`); ok(await p1.locator("[data-level-locked]").count() === 0, "Biz Connect member still locked out of referrals");
  await p1.goto(`${B}/upgrade`); await p1.locator("[data-upkeep]").waitFor();
  ok(await p1.locator('[data-pay-plan="upkeep"]').count() === 0 && /Covered by your active Biz Connect/.test(await p1.locator("[data-upkeep]").innerText()), "maintenance not waived during Biz Connect");

  // ── Chapter Head: event charges ──
  await db.chapterMember.create({ data: { chapterId: chB.id, memberId: m2.id, role: "president", status: "active" } });
  await p2.goto(`${B}/chapters/${chB.slug}/renewals`); await p2.locator("[data-charge-form]").waitFor();
  await p2.selectOption('[data-charge-form] select[name="memberId"]', m1.id);
  await p2.fill('[data-charge-form] input[name="amount"]', "750");
  await p2.locator("[data-charge-form]").getByRole("button", { name: "Record collection" }).click();
  for (let i = 0; i < 40 && !(await db.eventCharge.count({ where: { memberId: m1.id } })); i++) await p2.waitForTimeout(250);
  const ch = await db.eventCharge.findFirst({ where: { memberId: m1.id } });
  ok(ch?.amount === 750 && /^BECCI-EVT-\d{4}-\d{6}$/.test(ch.receiptNo) && ch.collectedBy === m2.id, "event charge not recorded with a receipt");
  await p2.reload(); ok((await p2.locator("[data-month-total]").first().innerText()).includes("750"), "month total missing");
  await p2.screenshot({ path: `${out}/chapter-renewals-390.png`, fullPage: true });
  await db.chapterMember.deleteMany({ where: { memberId: m2.id } });

  // ── Staff payment link with attribution ──
  await a.goto(`${B}/admin/members/${m2.id}?tab=membership`); await a.locator("[data-pay-link-form]").waitFor();
  await a.locator('[data-pay-link-form] input[name="kind"][value="affiliate"]').check();
  await a.getByRole("button", { name: "Create payment link" }).click();
  const linkEl = a.locator("[data-pay-link]"); await linkEl.waitFor();
  const url = await linkEl.getAttribute("data-pay-link"); ok(/\/pay\/membership\/[\w-]+$/.test(url), "payment link URL wrong");
  const admin = await db.member.findUnique({ where: { mobile: quickMobile("gsup") } });
  ok((await db.memberContact.findFirst({ where: { memberId: m2.id, response: "link_sent" } }))?.staffId === admin.id, "link not logged as a contact");
  await a.screenshot({ path: `${out}/admin-outreach-1440.png`, fullPage: true });
  const token = url.split("/").pop();
  const r404 = await p1.goto(`${B}/pay/membership/${token}`); ok(r404.status() === 404 || (await p1.getByText(/not for this account|another member/i).count()) > 0, "another member can open the link");
  await p2.goto(`${B}/pay/membership/${token}`); await p2.locator('[data-pay-plan="link"]').waitFor();
  await p2.screenshot({ path: `${out}/pay-link-390.png`, fullPage: true });
  await p2.waitForLoadState("networkidle"); await p2.locator('[data-pay-plan="link"]').click();
  await p2.waitForURL(/\/upgrade\/return\?order_id=/, { timeout: 30000, waitUntil: "commit" }); await p2.locator('[data-payment-result="paid"]').waitFor();
  const me2 = await db.member.findUnique({ where: { id: m2.id } });
  ok(me2.status === "ACTIVE" && me2.categoryId === affiliate.id, "payment link did not activate the membership");
  const paidOrder = await db.membershipOrder.findFirst({ where: { memberId: m2.id, status: "PAID" } });
  ok(paidOrder?.createdBy === admin.id, "paid order not attributed to the staff member");
  ok((await db.membershipOrder.findFirst({ where: { payToken: token } }))?.status === "USED", "link not marked used");
  const again = await p2.goto(`${B}/pay/membership/${token}`); ok(again.status() === 200 && (await p2.locator('[data-pay-plan="link"]').count()) === 0, "used link still offers payment");
  await a.goto(`${B}/admin/membership-development`); ok((await a.locator("#admin-content").innerText()).includes("999"), "development report misses the collection");

  // ── Admin level config ──
  await p2.goto(`${B}/referrals`); await p2.locator("[data-level-locked]").waitFor();
  await a.goto(`${B}/admin/configuration`); await a.locator('[data-level-row="/referrals"] select').selectOption("affiliate");
  for (let i = 0; i < 40 && !(await db.appSetting.findUnique({ where: { key: "levels" } })); i++) await a.waitForTimeout(250);
  await p2.goto(`${B}/referrals`); ok(await p2.locator("[data-level-locked]").count() === 0, "level change not applied");
  await db.appSetting.deleteMany({ where: { key: "levels" } });

  // ── Complimentary Marketplace listing ──
  await p2.goto(`${B}/marketplace/promote`); ok((await p2.locator("[data-promote]").getAttribute("data-promote")) === "locked", "affiliate member offered the listing");
  await p1.goto(`${B}/marketplace/promote`); await p1.locator("[data-ad-form]").waitFor();
  await p1.fill('input[name="title"]', "Precision machined parts"); await p1.fill('textarea[name="description"]', "CNC turned and milled parts in small and medium batches for local industry.");
  await p1.getByRole("button", { name: "Send for approval" }).click(); await p1.getByText("Sent to BECCI").waitFor();
  const ad = await db.marketAd.findUnique({ where: { memberId: m1.id } }); ok(ad?.status === "pending", "listing not pending");
  await a.goto(`${B}/admin/marketplace`); await a.locator(`[data-promo-row="${ad.id}"]`).getByRole("button", { name: "Approve" }).click();
  for (let i = 0; i < 40 && (await db.marketAd.findUnique({ where: { id: ad.id } })).status !== "approved"; i++) await a.waitForTimeout(250);
  await p2.goto(`${B}/marketplace`); await p2.locator(`[data-promo="${ad.id}"]`).waitFor();
  await p2.screenshot({ path: `${out}/marketplace-promo-390.png` });

  // ── Reminder job runs ──
  const cron = await fetch(`${B}/api/cron/membership`, { headers: { authorization: "Bearer e2esecret" } });
  ok(cron.status === 200 || cron.status === 404, `membership job ${cron.status}`);

  // cleanup the seat-holder row
  await db.bizConnect.deleteMany({ where: { memberId: other.id } }); await db.chapter.update({ where: { id: chA.id }, data: { bizSeats: 0 } });
  ok(!errors.length, "page errors: " + errors.join(" | "));
  console.log("membership-policy: OK"); await b.close(); await db.$disconnect();
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
