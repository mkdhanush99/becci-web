const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-membership";
  const db = new PrismaClient();
  const b = await chromium.launch();

  await db.otp.deleteMany({ where: { mobile: { in: ["9876500011", "9999999999"] } } });
  const m1 = await db.member.findUnique({ where: { mobile: "9876500011" } });
  ok(m1, "missing test member 9876500011");

  // Ensure at least 1 category exists
  let cat = await db.category.findFirst();
  if (!cat) {
    cat = await db.category.create({ data: { name: "Enterprise", fee: 5000, features: "directory,networking,marketplace" } });
  }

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

  // 1. Admin activates member & records payment
  const adm = await signIn("9999999999", { width: 1440, height: 1024 }, "**/admin");
  await adm.p.goto(`${B}/admin/membership`);
  await adm.p.waitForLoadState("networkidle");
  await adm.p.getByText("Membership Management").first().waitFor();
  const card = adm.p.locator(`[data-member-id="${m1.id}"]`);
  await card.getByRole("button", { name: /Activate & issue ID|Renew/i }).click();
  await card.getByText("BECCI-MEM-").waitFor();
  await card.locator('input[name="amount"]').fill("5000");
  await card.locator('input[name="reference"]').fill("UTR-E2E-2026");
  await card.getByRole("button", { name: "Record payment" }).click();
  await adm.p.waitForTimeout(1000);
  console.log("admin membership activate & payment OK");

  // 2. Member views /my-membership & /my-membership/certificate
  const u1 = await signIn("9876500011", { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/my-membership`);
  await u1.p.getByText("Membership & Certificate").waitFor();
  await u1.p.getByText("BECCI-MEM-").first().waitFor();
  await u1.p.screenshot({ path: `${out}/membership-desktop.png`, fullPage: true });
  await u1.p.goto(`${B}/my-membership/certificate`);
  await u1.p.getByText("Certificate of Membership").waitFor();
  console.log("member membership & certificate OK");

  // 3. Mobile 390px check
  const mob = await signIn("9876500011", { width: 390, height: 844 });
  await mob.p.goto(`${B}/my-membership`);
  await mob.p.waitForLoadState("networkidle");
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `membership-mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/membership-mobile.png`, fullPage: true });

  const allErrs = [...adm.errs, ...u1.errs, ...mob.errs];
  console.log("mobile OK", allErrs.length ? "ERRORS: " + allErrs.join(" | ") : "no page errors");

  await b.close();
  await db.$disconnect();
})().catch(async (e) => {
  console.error("FAIL", e.message.split("\n")[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || "/tmp/e2e-membership") + "/FAIL-membership.png", fullPage: true }); } catch {}
  process.exit(1);
});
