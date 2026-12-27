// Mobile-first UX end to end: home screen states A–G (driven by saved records only), payment prompts never shown
// to paid members, birthday greeting (in-app card, notification + email once a year, admin send), Activities hub,
// five-tab bottom bar and the Profile & more sheet, then overflow checks and screenshots at 13 viewports.
// Test data: only the gx1/gx2 quick accounts are changed, and their status, dob and orders are restored afterwards.
// Usage: node scripts/e2e-mobile-ux.cjs <outdir>
const fs = require("node:fs");
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, until, ist, session } = require("./e2e-growth-lib.cjs");

const SIZES = [[320, 568], [360, 800], [375, 812], [390, 844], [414, 896], [430, 932], [600, 960], [768, 1024], [1024, 1366], [1280, 800], [1366, 768], [1440, 900], [1920, 1080]];

(async () => {
  const out = process.argv[2] || "/tmp/mobile-ux"; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = []; const login = session(b, errors);
  const me = await db.member.findUnique({ where: { mobile: quickMobile("gx1") } });
  const keep = { status: me.status, statusNote: me.statusNote, dob: me.dob, submittedAt: me.submittedAt, appRef: me.appRef, categoryId: me.categoryId, memberNo: me.memberNo, validUntil: me.validUntil, validFrom: me.validFrom, memberSince: me.memberSince };
  const set = (data) => db.member.update({ where: { id: me.id }, data });
  const cleanOrders = () => db.membershipOrder.deleteMany({ where: { memberId: me.id, orderId: { startsWith: "E2E-UX-" } } });
  const affiliate = await db.category.findFirst({ where: { name: "Affiliate Membership" } });
  try {
    await cleanOrders();
    const p = await login("gx1", { width: 390, height: 844 });
    const state = async () => { await p.goto(`${B}/dashboard`); return p.locator("[data-home-state]").getAttribute("data-home-state"); };
    const cta = () => p.locator("[data-home-cta]").innerText();

    // A — registered, not applied
    await set({ status: "TEMPORARY", submittedAt: null, appRef: null, memberNo: null, validUntil: null, categoryId: null });
    let s = await state(); ok(["A_registration", "C_kyc"].includes(s), `A: got ${s}`); ok(!/pay/i.test(await cta()), "A asks to pay");
    await p.locator("[data-home-stepper] summary").click(); ok(await p.locator('[data-step="payment"][data-step-state="blocked"]').count() === 1, "A: payment step not blocked");
    await p.screenshot({ path: `${out}/state-A-390.png`, fullPage: true });
    // B — under review
    await set({ status: "SUBMITTED", submittedAt: new Date(), appRef: "BECCI-APP-2026-E2E001" });
    s = await state(); ok(s === "B_review", `B: got ${s}`); ok((await p.locator("[data-home-state]").innerText()).includes("BECCI-APP-2026-E2E001"), "B: ref missing");
    await p.screenshot({ path: `${out}/state-B-390.png`, fullPage: true });
    // D — info required, with admin reason
    await set({ status: "DOCS_REQUIRED", statusNote: "Please upload a clearer copy of your PAN card." });
    s = await state(); ok(s === "D_info", `D: got ${s}`); ok((await p.locator("[data-home-reason]").innerText()).includes("clearer copy of your PAN"), "D: reason missing");
    await p.screenshot({ path: `${out}/state-D-390.png`, fullPage: true });
    // E — approved, payment due; then an attempt in progress; then a failed attempt
    await set({ status: "APPROVED", statusNote: "" });
    s = await state(); ok(s === "E_payment", `E: got ${s}`); ok((await cta()).includes("Complete membership payment"), "E: CTA");
    ok((await p.locator("[data-home-amounts]").innerText()).includes("₹"), "E: amounts missing");
    await p.screenshot({ path: `${out}/state-E-390.png`, fullPage: true });
    await db.membershipOrder.create({ data: { orderId: `E2E-UX-${Date.now()}`, memberId: me.id, categoryId: affiliate.id, purpose: "joining", amount: affiliate.fee, fee: affiliate.fee, status: "CREATED" } });
    s = await state(); ok(s === "E_processing", `E processing: got ${s}`); ok((await p.locator("[data-home-state]").innerText()).includes("don’t pay again"), "E: duplicate-payment guard copy");
    await p.screenshot({ path: `${out}/state-E-processing-390.png`, fullPage: true });
    await db.membershipOrder.updateMany({ where: { memberId: me.id, orderId: { startsWith: "E2E-UX-" } }, data: { status: "FAILED" } });
    s = await state(); ok(s === "E_payment" && (await p.locator("[data-home-state]").innerText()).includes("nothing was charged"), "E failed: copy");
    // F — paid, not yet active: no pay prompt anywhere on home
    await db.membershipOrder.updateMany({ where: { memberId: me.id, orderId: { startsWith: "E2E-UX-" } }, data: { status: "PAID", paidAt: new Date() } });
    s = await state(); ok(s === "F_activating", `F: got ${s}`); ok(!/pay/i.test(await cta()), "F: pay CTA shown to a paid member");
    await p.screenshot({ path: `${out}/state-F-390.png`, fullPage: true });
    await cleanOrders();
    // G — active member
    await set({ status: "ACTIVE", memberNo: 36000901, validFrom: new Date(), validUntil: new Date(Date.now() + 200 * 864e5), categoryId: affiliate.id, memberSince: new Date() });
    s = await state(); ok(s === "G_active", `G: got ${s}`); ok((await p.locator("[data-card-preview]").innerText()).includes("BECCI-TS-000901"), "G: member no.");
    ok(await p.locator('a[data-card-preview][href="/profile/card"]').count() === 1, "G: card opens Membership");
    await p.screenshot({ path: `${out}/state-G-390.png`, fullPage: true });
    await set({ validUntil: new Date(Date.now() + 5 * 864e5) });
    s = await state(); ok(s === "G_renew", `G renew: got ${s}`);

    // Birthday: in-app card, then the job (cron) greets once per year
    // Web push: a subscribed device receives each new notification (capture transport), title only.
    const PUSHDIR = process.env.PUSH_CAPTURE_DIR || "/tmp/becci-push"; fs.mkdirSync(PUSHDIR, { recursive: true });
    const ep = `https://push.example.test/e2e-ux-${me.id}`;
    await db.pushSubscription.deleteMany({ where: { endpoint: ep } });
    await db.pushSubscription.create({ data: { memberId: me.id, endpoint: ep, p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg", device: "e2e" } });
    const before = new Set(fs.readdirSync(PUSHDIR));
    await set({ validUntil: new Date(Date.now() + 200 * 864e5), dob: `1990-${ist().slice(5)}` });
    const title = `Happy birthday, ${me.name.split(" ")[0]}!`;
    await db.notification.deleteMany({ where: { memberId: me.id, title } });
    await p.goto(`${B}/dashboard`); await p.locator("[data-birthday-card]").waitFor();
    await p.screenshot({ path: `${out}/birthday-card-390.png`, fullPage: false });
    const cron = async () => (await fetch(`${B}/api/cron/membership`, { headers: { Authorization: "Bearer e2esecret" } })).json();
    let r = await cron(); ok(r.ok !== false, `cron failed ${JSON.stringify(r)}`);
    ok(await db.notification.count({ where: { memberId: me.id, title } }) === 1, "birthday notification not written");
    const pushed = await until(async () => fs.readdirSync(PUSHDIR).filter((f) => !before.has(f) && f.includes(me.id)).map((f) => JSON.parse(fs.readFileSync(`${PUSHDIR}/${f}`, "utf8"))).find((x) => x.title === title));
    ok(pushed.body === "Tap to open in BECCI" && pushed.url === "/dashboard", "push payload wrong or leaks the body");
    await db.pushSubscription.deleteMany({ where: { endpoint: ep } });
    const mail = await until(async () => db.emailLog.findFirst({ where: { memberId: me.id, template: "birthday" }, orderBy: { createdAt: "desc" } }));
    ok(mail.recipient && !mail.recipient.includes(me.email), "email recipient not masked in log");
    await cron(); ok(await db.notification.count({ where: { memberId: me.id, title } }) === 1, "birthday greeted twice");
    ok(await db.emailLog.count({ where: { memberId: me.id, template: "birthday", status: { notIn: ["skipped", "suppressed"] } } }) <= 1, "birthday emailed twice");
    // Admin: the button is there for super admin and reports "already greeted"
    const a = await login("gsup", { width: 1440, height: 900 }); await a.goto(`${B}/admin/members`);
    await a.locator("[data-birthdays] button").click(); await a.getByText(/already been greeted|already greeted/).waitFor();
    await a.screenshot({ path: `${out}/admin-birthday-1440.png` }); await a.context().close();
    await set({ dob: keep.dob }); await db.notification.deleteMany({ where: { memberId: me.id, title } });

    // Activities and the five-tab bar
    await p.goto(`${B}/activities`); await p.locator("[data-activities]").waitFor();
    const tabs = await p.locator("nav[aria-label=Member] [data-tab]").evaluateAll((els) => els.map((e) => e.getAttribute("data-tab")));
    ok(JSON.stringify(tabs) === JSON.stringify(["Home", "Discover", "Business", "Network", "Profile"]), `tabs ${tabs}`);
    ok(await p.locator('nav[aria-label=Member] [data-tab="Profile"][aria-current=page]').count() === 1, "Profile tab not current on Activities");
    for (const t of await p.locator("nav[aria-label=Member] [data-tab]").all()) { const bx = await t.boundingBox(); ok(bx.height >= 44 && bx.width >= 44, "tab target under 44px"); }
    await p.screenshot({ path: `${out}/activities-390.png`, fullPage: true });
    await p.locator('[data-tab="Profile"]').click(); await p.getByRole("dialog", { name: "Profile and more" }).locator("[data-profile-shortcuts]").waitFor();
    await p.screenshot({ path: `${out}/profile-sheet-390.png` });
    await p.keyboard.press("Escape").catch(() => {}); await p.goto(`${B}/meetings`);
    ok(await p.locator('nav[aria-label=Member] [data-tab="Network"][aria-current=page]').count() === 1, "Network tab not lit on /meetings");

    // Profile: private sections; Notifications: date groups; Manifest: install icons
    await p.goto(`${B}/profile?tab=profile`); await p.locator("#cv-h").waitFor();
    ok((await p.locator("#cv-h").locator("xpath=..").innerText()).includes("never shown publicly") || (await p.getByText("never shown publicly").count()) > 0, "community section not marked private");
    ok(await p.locator("#addr-h").count() === 1 && await p.locator("#msme-h").count() === 1, "address / MSME sections missing");
    await p.screenshot({ path: `${out}/profile-390.png`, fullPage: true });
    await db.notification.createMany({ data: [1, 2, 3].map(() => ({ memberId: me.id, title: "E2E UX repeated notice", body: "", link: "/activities" })) });
    await p.goto(`${B}/notifications`); ok((await p.getByText("E2E UX repeated notice").count()) === 1 && (await p.getByText("×3").count()) >= 1, "repeated notices not collapsed");
    await p.screenshot({ path: `${out}/notifications-390.png`, fullPage: true });
    await db.notification.deleteMany({ where: { memberId: me.id, title: "E2E UX repeated notice" } });
    const man = await (await fetch(`${B}/manifest.webmanifest`)).json();
    ok(man.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable") && man.icons.some((i) => i.sizes === "192x192"), "manifest install icons missing");
    for (const ic of ["/icon-192.png", "/icon-512.png"]) ok((await fetch(`${B}${ic}`)).status === 200, `${ic} missing`);
    const sw = await (await fetch(`${B}/sw.js`)).text(); ok(sw.includes('"/api/"') && !/cache\.put\(req[^)]*\)\s*;?\s*\/\/ private/.test(sw), "service worker privacy list missing");
    // Admin funnel
    { const a2 = await login("gsup", { width: 1440, height: 900 }); await a2.goto(`${B}/admin/analytics`); await a2.locator("[data-journey-funnel]").getByText("Payment confirmed").waitFor(); await a2.screenshot({ path: `${out}/admin-funnel-1440.png`, fullPage: true }); await a2.context().close(); }

    // Overflow + screenshots across sizes (active member home, activities, discover)
    const bad = [];
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h });
      for (const path of ["/dashboard", "/activities", "/discover", "/notifications", "/profile"]) {
        await p.goto(`${B}${path}`); await p.waitForLoadState("networkidle").catch(() => {});
        const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) bad.push(`${path}@${w}: +${over}px`);
        if (["/dashboard", "/activities"].includes(path)) await p.screenshot({ path: `${out}/${path.slice(1)}-${w}x${h}.png` });
        if (w < 1024) { const tb = await p.locator("[data-tabbar]").boundingBox(); ok(tb && Math.round(tb.y + tb.height) <= h + 1, `tab bar off screen at ${w}`); }
      }
    }
    ok(!bad.length, `horizontal overflow: ${bad.join(", ")}`);
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    console.log("PASS mobile-ux");
  } finally {
    await cleanOrders().catch(() => {});
    await set(keep).catch(() => {});
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
