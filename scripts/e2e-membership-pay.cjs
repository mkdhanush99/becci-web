// Online membership payment (Cashfree) end to end, against scripts/mock-cashfree.cjs on :4597.
// Needs the app on :3000 with QUICK_LOGIN containing pm1|ppass1|member,pm2|ppass2|member and
// CASHFREE_APP_ID=TEST_APP_ID CASHFREE_SECRET_KEY=cf_test_secret CASHFREE_BASE_URL=http://127.0.0.1:4597/pg.
// The Cashfree browser SDK is replaced by a stub that sends the browser to the mock's hosted-checkout page.
// Checks: plans and prices, registered → apply first, approved → pay → active (annual), idempotent return,
// lifetime upsell → upgrade → lifetime (no end date), webhook signature (bad → 401, good → activates),
// unpaid order → "confirming", someone else's order → 404, dashboard and welcome prompts. Test data only.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash, createHmac } = require("node:crypto");
const B = "http://localhost:3000", MOCK = "http://127.0.0.1:4597";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const SDK_STUB = `window.Cashfree=function(){return{checkout:function(o){if(window.__cfHold){return Promise.resolve({error:{message:"closed"}})}location.href="${MOCK}/pay?session="+encodeURIComponent(o.paymentSessionId);return new Promise(function(){})}}};`;

(async () => {
  const out = process.argv[2] || "/tmp/e2e-pay-membership"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const affiliate = await db.category.findUnique({ where: { name: "Affiliate Membership" } });
  const associate = await db.category.findUnique({ where: { name: "Associate Membership" } });
  ok(affiliate && affiliate.fee === 999 && affiliate.term === "annual", "Affiliate plan not seeded as ₹999 annual");
  ok(associate && associate.fee === 9999 && associate.term === "lifetime", "Associate plan not seeded as ₹9,999 lifetime");
  await db.category.updateMany({ data: { payUrl: "" } }); // interim Payment Form links off: test the API checkout
  await db.feeWaiverPolicy.deleteMany({});

  const quick = async (user, pass, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${user}: ${e.message}`));
    await ctx.route("https://sdk.cashfree.com/js/v3/cashfree.js", (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: SDK_STUB }));
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
  const reset = async (mobile, status) => {
    const m = await db.member.findUnique({ where: { mobile } });
    await db.membershipOrder.deleteMany({ where: { memberId: m.id } }); await db.payment.deleteMany({ where: { memberId: m.id } }); await db.membershipCertificate.deleteMany({ where: { memberId: m.id } }); await db.feeWaiver.deleteMany({ where: { memberId: m.id } });
    return db.member.update({ where: { id: m.id }, data: { status, categoryId: null, memberNo: null, memberSince: null, validFrom: null, validUntil: null, certificateAt: null, submittedAt: status === "TEMPORARY" ? null : new Date() } });
  };

  // ── Desktop: pm1 — registered → plans → approved → pay Affiliate → upgrade to lifetime ──
  const p = await quick("pm1", "ppass1", { width: 1440, height: 960 });
  let me = await reset(quickMobile("pm1"), "TEMPORARY");
  await p.goto(`${B}/dashboard`); await p.locator('[data-home-letter="A"], [data-home-letter="C"]').waitFor();
  ok((await p.locator("[data-home-hint]").innerText()).includes("from ₹84 a month"), "dashboard prompt has no monthly price");
  ok(!/pay/i.test(await p.locator("[data-home-cta]").innerText()), "registered member is asked to pay");
  await p.goto(`${B}/upgrade`); await p.locator("[data-plans]").waitFor();
  const cards = p.locator("[data-plan]");
  ok(await cards.count() >= 2, "plans not listed");
  ok((await cards.first().getAttribute("data-plan")) === String(associate.id), "lifetime plan does not lead");
  ok((await p.locator(`[data-plan="${associate.id}"]`).innerText()).includes("Best value"), "lifetime plan not marked best value");
  ok((await p.locator(`[data-plan="${associate.id}"] [data-plan-price]`).innerText()) === "₹9,999", "lifetime price wrong");
  ok((await p.locator(`[data-plan="${affiliate.id}"] [data-plan-price]`).innerText()) === "₹999", "annual price wrong");
  ok((await p.locator(`[data-plan="${associate.id}"]`).innerText()).includes("10 years"), "break-even years missing");
  ok(await p.locator("[data-pay-plan]").count() === 0, "registered member can pay before approval");
  ok(await p.getByRole("link", { name: /Apply now/ }).count() >= 1, "no apply link for a registered member");
  await p.waitForTimeout(700); await p.screenshot({ path: `${out}/desktop-plans-registered.png`, fullPage: true });
  await p.goto(`${B}/apply`); ok(await p.locator("[data-membership-categories] [data-plan]").count() >= 2, "apply page does not show plans");

  me = await reset(quickMobile("pm1"), "APPROVED");
  await p.goto(`${B}/dashboard`); await p.locator('[data-home-state="E_payment"]').waitFor();
  ok((await p.locator("[data-home-cta]").innerText()).includes("Complete membership payment"), "approved member has no payment CTA");
  ok((await p.locator("[data-home-amounts]").innerText()).includes("₹999"), "payment amount not shown on home");
  await p.goto(`${B}/upgrade`); await p.locator(`[data-pay-plan="${affiliate.id}"]`).waitFor();
  ok((await p.locator(`[data-pay-plan="${affiliate.id}"]`).innerText()).includes("Activate for ₹999"), "annual pay button wrong");
  await p.waitForTimeout(700); await p.screenshot({ path: `${out}/desktop-plans-approved.png`, fullPage: true });
  await p.waitForLoadState("networkidle"); await p.locator(`[data-pay-plan="${affiliate.id}"]`).click();
  await p.waitForURL(/\/upgrade\/return\?order_id=/, { timeout: 30000, waitUntil: "commit" });
  await p.locator('[data-payment-result="paid"]').waitFor();
  ok(await p.getByRole("heading", { name: "Welcome to BECCI" }).count() === 1, "welcome heading missing after payment");
  await p.locator('[data-upsell="lifetime"]').waitFor();
  await p.waitForTimeout(700); await p.screenshot({ path: `${out}/desktop-paid-annual.png`, fullPage: true });
  me = await db.member.findUnique({ where: { id: me.id } });
  ok(me.status === "ACTIVE" && me.categoryId === affiliate.id && me.memberNo && me.validUntil, "annual payment did not activate with a term");
  let pays = await db.payment.findMany({ where: { memberId: me.id } });
  ok(pays.length === 1 && pays[0].amount === 999 && pays[0].method === "online" && pays[0].purpose === "joining", "annual payment receipt wrong");
  const firstOrder = new URL(p.url()).searchParams.get("order_id");
  await p.reload(); await p.locator('[data-payment-result="paid"]').waitFor();
  ok(await db.payment.count({ where: { memberId: me.id } }) === 1, "reloading the return page recorded a second payment");

  await p.waitForLoadState("networkidle"); await p.locator(`[data-upsell="lifetime"] [data-pay-plan="${associate.id}"]`).click();
  await p.waitForURL((u) => !!u.searchParams.get("order_id") && u.searchParams.get("order_id") !== firstOrder, { timeout: 30000, waitUntil: "commit" });
  await p.getByRole("heading", { name: "You are now a lifetime member" }).waitFor();
  me = await db.member.findUnique({ where: { id: me.id } });
  ok(me.status === "ACTIVE" && me.categoryId === associate.id && me.validUntil === null, "upgrade did not make the membership lifetime");
  pays = await db.payment.findMany({ where: { memberId: me.id }, orderBy: { createdAt: "asc" } });
  ok(pays.length === 2 && pays[1].amount === 9999 && pays[1].purpose === "upgrade", "upgrade receipt wrong");
  await p.goto(`${B}/profile`); await p.getByText("Lifetime — no renewal needed").waitFor();
  await p.goto(`${B}/upgrade`); await p.getByRole("heading", { name: "You are a lifetime member" }).waitFor();
  ok(await p.locator("[data-pay-plan]").count() === 0, "lifetime member is offered a payment");
  await p.goto(`${B}/dashboard`); ok(await p.locator('[data-upsell="lifetime"]').count() === 0, "lifetime member still sees the upgrade offer");

  // ── Mobile: pm2 — approved, checkout closed, then the webhook activates ──
  const q = await quick("pm2", "ppass2", { width: 390, height: 844 });
  let m2 = await reset(quickMobile("pm2"), "APPROVED");
  await q.goto(`${B}/upgrade`); await q.locator(`[data-pay-plan="${associate.id}"]`).waitFor();
  await q.waitForTimeout(700); await q.screenshot({ path: `${out}/mobile-plans-approved.png`, fullPage: true });
  await q.waitForLoadState("networkidle"); await q.evaluate(() => { window.__cfHold = true; });
  await q.locator(`[data-pay-plan="${associate.id}"]`).click();
  await q.getByText("The payment was not completed").waitFor();
  const o2 = await db.membershipOrder.findFirst({ where: { memberId: m2.id }, orderBy: { createdAt: "desc" } });
  ok(o2 && o2.status === "CREATED" && o2.amount === 9999, "order not recorded on checkout start");
  await q.goto(`${B}/upgrade/return?order_id=${o2.orderId}`); await q.locator('[data-payment-result="pending"]').waitFor();
  ok((await db.member.findUnique({ where: { id: m2.id } })).status === "APPROVED", "unpaid order activated the membership");
  // someone else's order is not visible
  const r404 = await p.goto(`${B}/upgrade/return?order_id=${o2.orderId}`); ok(r404.status() === 404, "another member's order is visible");

  await fetch(`${MOCK}/__paid/${encodeURIComponent(o2.orderId)}`, { method: "POST" });
  const body = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", event_time: new Date().toISOString(), data: { order: { order_id: o2.orderId, order_amount: 9999 }, payment: { payment_status: "SUCCESS" } } });
  const ts = String(Math.floor(Date.now() / 1000));
  const bad = await fetch(`${B}/api/payments/cashfree`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": "bad" }, body });
  ok(bad.status === 401, `unsigned webhook accepted: ${bad.status}`);
  ok((await db.member.findUnique({ where: { id: m2.id } })).status === "APPROVED", "unsigned webhook changed the membership");
  // Replay window: a correctly signed delivery with a 10-minute-old timestamp is refused.
  const oldTs = String(Math.floor(Date.now() / 1000) - 600);
  const oldSig = createHmac("sha256", "cf_test_secret").update(oldTs + body).digest("base64");
  const stale = await fetch(`${B}/api/payments/cashfree`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-timestamp": oldTs, "x-webhook-signature": oldSig }, body });
  ok(stale.status === 401, `stale (replayed) webhook accepted: ${stale.status}`);
  ok((await db.member.findUnique({ where: { id: m2.id } })).status === "APPROVED", "stale webhook changed the membership");
  ok(/^BECCI-MEM-\d+-[0-9a-f]{16}$/.test(o2.orderId), `order id not 64-bit random: ${o2.orderId}`);
  const sig = createHmac("sha256", "cf_test_secret").update(ts + body).digest("base64");
  const good = await fetch(`${B}/api/payments/cashfree`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": sig }, body });
  ok(good.status === 200, `signed webhook rejected: ${good.status}`);
  m2 = await db.member.findUnique({ where: { id: m2.id } });
  ok(m2.status === "ACTIVE" && m2.categoryId === associate.id && m2.validUntil === null && m2.memberNo, "webhook did not activate the lifetime membership");
  const again = await fetch(`${B}/api/payments/cashfree`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": sig }, body });
  ok(again.status === 200 && (await db.payment.count({ where: { memberId: m2.id } })) === 1, "a repeated webhook recorded a second payment");
  await q.goto(`${B}/upgrade/return?order_id=${o2.orderId}`); await q.locator('[data-payment-result="paid"]').waitFor();
  await q.waitForTimeout(700); await q.screenshot({ path: `${out}/mobile-paid-lifetime.png`, fullPage: true });

  // ── Interim Payment Form: a plan with a form link redirects there; the order is logged as FORM ──
  const FORM = "https://payments.cashfree.com/forms/becci-affiliate-test";
  await db.category.update({ where: { id: affiliate.id }, data: { payUrl: FORM } });
  try {
    await reset(quickMobile("pm2"), "APPROVED");
    await q.route("https://payments.cashfree.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<h1>Cashfree form</h1>" }));
    await q.goto(`${B}/upgrade`); await q.locator(`[data-pay-plan="${affiliate.id}"]`).waitFor();
    ok(await q.locator("[data-form-note]").count() === 1, "form note missing on the form plan");
    await q.waitForLoadState("networkidle"); await q.locator(`[data-pay-plan="${affiliate.id}"]`).click();
    await q.waitForURL(FORM, { waitUntil: "commit" });
    const fo = await db.membershipOrder.findFirst({ where: { memberId: m2.id }, orderBy: { createdAt: "desc" } });
    ok(fo && fo.status === "FORM" && fo.method === "payment_form" && fo.amount === 999 && fo.categoryId === affiliate.id, "form attempt not logged");
    ok((await db.member.findUnique({ where: { id: m2.id } })).status === "APPROVED", "form redirect changed the membership");
    // a non-Cashfree link is never used
    await db.category.update({ where: { id: affiliate.id }, data: { payUrl: "https://evil.example/pay" } });
    await q.goto(`${B}/upgrade`); await q.locator(`[data-pay-plan="${affiliate.id}"]`).waitFor();
    await q.waitForLoadState("networkidle"); await q.evaluate(() => { window.__cfHold = true; });
    await q.locator(`[data-pay-plan="${affiliate.id}"]`).click();
    await q.getByText("The payment was not completed").waitFor();
    ok(q.url().startsWith(B), "redirected to a non-Cashfree link");
  } finally { await db.category.update({ where: { id: affiliate.id }, data: { payUrl: "" } }); }

  // ── Welcome page shows the plans (a registered member) ──
  await reset(quickMobile("pm2"), "TEMPORARY");
  await q.goto(`${B}/register/complete`);
  if (await q.locator('[data-upsell="welcome"]').count()) await q.waitForTimeout(700); await q.screenshot({ path: `${out}/mobile-welcome.png`, fullPage: true });

  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  await b.close(); await db.$disconnect();
  console.log("membership-pay e2e: PASS");
})().catch((e) => { console.error("membership-pay e2e: FAIL", e.message); process.exit(1); });
