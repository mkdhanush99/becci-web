const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-events";
  const db = new PrismaClient();
  const b = await chromium.launch();

  await db.event.deleteMany({ where: { title: "E2E BECCI MSME Summit" } });
  await db.otp.deleteMany({ where: { mobile: { in: ["9876500011", "9999999999"] } } });

  const signIn = async (mobile, vp, expectUrl = "**/dashboard") => {
    const ctx = await b.newContext({ viewport: vp });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    global.__p = p;
    await p.goto(`${B}/sign-in`);
    await p.waitForLoadState("networkidle");
    await p.fill("#mobile", mobile);
    await p.getByRole("button", { name: "Send code" }).click();
    await p.waitForURL("**/verify-otp**");
    await p.getByLabel("Verification code").fill("1234");
    await p.getByRole("button", { name: "Verify and continue" }).click();
    await p.waitForURL(expectUrl);
    return { ctx, p, errs };
  };

  // 1. Admin creates event
  const adm = await signIn("9999999999", { width: 1440, height: 1024 }, "**/admin");
  await adm.p.goto(`${B}/admin/events`);
  await adm.p.waitForLoadState("networkidle");
  await adm.p.fill('input[name="title"]', "E2E BECCI MSME Summit");
  await adm.p.fill('input[name="date"]', "2026-12-29T10:00");
  await adm.p.fill('input[name="location"]', "Hyderabad");
  await adm.p.fill('input[name="capacity"]', "25");
  await adm.p.getByRole("button", { name: "Create event" }).click();
  await adm.p.locator('[data-event-title="E2E BECCI MSME Summit"]').waitFor();
  console.log("admin event create OK");

  // 2. Member registers & registers a visitor
  const u1 = await signIn("9876500011", { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/chapter-events`);
  await u1.p.waitForLoadState("networkidle");
  const evCard = u1.p.locator(".rounded-ds-lg", { hasText: "E2E BECCI MSME Summit" }).first();
  await evCard.getByRole("button", { name: "Register", exact: true }).click();
  await evCard.getByText("Registered", { exact: true }).waitFor();
  await evCard.getByRole("button", { name: "Register visitor" }).click();
  await u1.p.fill("#ev-vname", "Suresh Reddy");
  await u1.p.fill("#ev-vmob", "9876500099");
  await u1.p.getByRole("dialog").getByRole("button", { name: "Register visitor" }).click();
  await evCard.getByText("Suresh Reddy").waitFor();
  await u1.p.screenshot({ path: `${out}/events-desktop.png`, fullPage: true });
  console.log("member & visitor registration OK");

  // 3. Admin marks attendance
  await adm.p.goto(`${B}/admin/events`);
  await adm.p.waitForLoadState("networkidle");
  const admCard = adm.p.locator('[data-event-title="E2E BECCI MSME Summit"]');
  await admCard.getByRole("button", { name: "Mark attended" }).first().click();
  await admCard.getByText("ATTENDED").first().waitFor();
  console.log("admin attendance mark OK");

  // 4. Mobile 390px check
  const mob = await signIn("9876500011", { width: 390, height: 844 });
  await mob.p.goto(`${B}/chapter-events`);
  await mob.p.waitForLoadState("networkidle");
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `events-mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/events-mobile.png`, fullPage: true });

  const allErrs = [...adm.errs, ...u1.errs, ...mob.errs];
  console.log("mobile OK", allErrs.length ? "ERRORS: " + allErrs.join(" | ") : "no page errors");

  await b.close();
  await db.$disconnect();
})().catch(async (e) => {
  console.error("FAIL", e.message.split("\n")[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || "/tmp/e2e-events") + "/FAIL-events.png", fullPage: true }); } catch {}
  process.exit(1);
});
