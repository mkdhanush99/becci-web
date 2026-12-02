const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-hub";
  const db = new PrismaClient();
  const b = await chromium.launch();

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
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); };
    return { ctx, p, errs };
  };

  // 1. Member visits /biz-connect, /growth-tracker, and /support
  const u1 = await signIn("9876500011", { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/biz-connect`);
  await u1.p.getByRole("heading", { name: "Biz Connect" }).waitFor();
  await u1.p.getByText("Referrals waiting for your acknowledgement").waitFor();
  await u1.p.screenshot({ path: `${out}/biz-connect-desktop.png`, fullPage: true });
  console.log("biz-connect hub OK");

  await u1.p.goto(`${B}/growth-tracker`);
  await u1.p.getByRole("heading", { name: "Growth Tracker" }).waitFor();
  await u1.p.getByRole("heading", { name: "Leaderboard" }).waitFor();
  await u1.p.screenshot({ path: `${out}/growth-tracker-desktop.png`, fullPage: true });
  console.log("growth-tracker & leaderboard OK");

  await u1.p.goto(`${B}/support`);
  await u1.p.waitForLoadState("networkidle");
  await u1.p.getByRole("button", { name: "New support ticket" }).click();
  await u1.p.fill("#tk-subject", "E2E Support Inquiry");
  await u1.p.fill("#tk-body", "Testing support ticket submission");
  await u1.p.getByRole("button", { name: "Submit ticket" }).click();
  await u1.p.getByText("E2E Support Inquiry").first().waitFor();
  console.log("support centre OK");

  // 2. Admin visits /admin/reports
  const adm = await signIn("9999999999", { width: 1440, height: 1024 }, "**/admin");
  await adm.p.goto(`${B}/admin/reports`);
  await adm.p.getByRole("heading", { name: "Platform reports" }).waitFor();
  await adm.p.getByText("Membership by status").waitFor();
  console.log("admin reports OK");

  // 3. Mobile 390px check
  const mob = await signIn("9876500011", { width: 390, height: 844 });
  for (const [n, path] of [["biz-connect-mobile", "/biz-connect"], ["growth-tracker-mobile", "/growth-tracker"], ["support-mobile", "/support"]]) {
    await mob.p.goto(`${B}${path}`);
    await mob.p.waitForLoadState("networkidle");
    const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await mob.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  const allErrs = [...u1.errs, ...adm.errs, ...mob.errs];
  console.log("mobile OK", allErrs.length ? "ERRORS: " + allErrs.join(" | ") : "no page errors");

  await b.close();
  await db.$disconnect();
})().catch(async (e) => {
  console.error("FAIL", e.message.split("\n")[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || "/tmp/e2e-hub") + "/FAIL-hub.png", fullPage: true }); } catch {}
  process.exit(1);
});
