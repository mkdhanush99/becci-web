const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-partnerships";
  const db = new PrismaClient();
  const b = await chromium.launch();

  await db.listing.deleteMany({ where: { title: { in: ["E2E Corrugated Packaging Need", "E2E Corrugated Packaging Need Updated", "E2E Telangana Distribution Network"] } } });
  await db.otp.deleteMany({ where: { mobile: { in: ["9876500011", "9876500013", "9999999999"] } } });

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

  // 1. Member 1 posts & edits a requirement + publishes a partnership opportunity
  const u1 = await signIn("9876500011", { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/requirements`);
  await u1.p.waitForLoadState("networkidle");
  await u1.p.getByRole("button", { name: "Post requirement" }).click();
  await u1.p.fill("#rq-title", "E2E Corrugated Packaging Need");
  await u1.p.fill("#rq-qty", "5000 boxes/month");
  await u1.p.fill("#rq-loc", "Hyderabad");
  await u1.p.fill("#rq-budget", "₹1,50,000");
  await u1.p.fill("#rq-date", "2026-12-28");
  await u1.p.fill("#rq-desc", "Need 5-ply corrugated boxes delivered to Begumpet.");
  await u1.p.getByRole("button", { name: "Publish requirement" }).click();
  await u1.p.getByText("E2E Corrugated Packaging Need").first().waitFor();
  await u1.p.screenshot({ path: `${out}/requirements-desktop.png`, fullPage: true });
  console.log("requirement publish OK");

  await u1.p.goto(`${B}/partnerships`);
  await u1.p.waitForLoadState("networkidle");
  await u1.p.getByRole("button", { name: "Publish opportunity" }).first().click();
  await u1.p.fill("#pt-title", "E2E Telangana Distribution Network");
  await u1.p.selectOption("#pt-type", "Distribution partnership");
  await u1.p.fill("#pt-loc", "Telangana");
  await u1.p.fill("#pt-cap", "Warehouse + 10 sales reps");
  await u1.p.fill("#pt-desc", "Seeking regional distributors for FMCG line.");
  await u1.p.getByRole("dialog").getByRole("button", { name: "Publish opportunity" }).click();
  await u1.p.getByText("E2E Telangana Distribution Network").first().waitFor();
  await u1.p.screenshot({ path: `${out}/partnerships-desktop.png`, fullPage: true });
  console.log("partnership publish OK");

  // 2. Member 2 responds to requirement, reports it, sends collaboration request & discusses
  const u2 = await signIn("9876500013", { width: 1440, height: 1024 });
  await u2.p.goto(`${B}/requirements`);
  await u2.p.waitForLoadState("networkidle");
  await u2.p.getByText("E2E Corrugated Packaging Need").first().waitFor();
  await u2.p.getByRole("button", { name: "View & respond" }).first().click();
  await u2.p.fill("#rq-reply", "We can supply 5-ply boxes within 5 days.");
  await u2.p.getByRole("button", { name: "Send response" }).click();
  await u2.p.getByText("We can supply 5-ply boxes within 5 days.").first().waitFor();
  await u2.p.getByRole("button", { name: "Report listing" }).click();
  await u2.p.fill("#rq-rep", "E2E moderation check");
  await u2.p.getByRole("button", { name: "Submit report" }).click();
  await u2.p.getByRole("button", { name: "Close" }).click();
  console.log("requirement response & report OK");

  await u2.p.goto(`${B}/partnerships`);
  await u2.p.waitForLoadState("networkidle");
  await u2.p.getByText("E2E Telangana Distribution Network").first().waitFor();
  await u2.p.getByRole("button", { name: "Express interest" }).first().click();
  await u2.p.fill("#pt-req-msg", "We operate 3 warehouses in Hyderabad and Warangal.");
  await u2.p.getByRole("button", { name: "Send collaboration request" }).click();
  await u2.p.fill("#pt-discuss", "What is the minimum order commitment?");
  await u2.p.getByRole("button", { name: "Post" }).click();
  await u2.p.getByText("What is the minimum order commitment?").first().waitFor();
  console.log("partnership request & discussion OK");

  // 3. Member 1 accepts collaboration request & verifies Dashboard Exchange widget
  await u1.p.goto(`${B}/partnerships?tab=received`);
  await u1.p.waitForLoadState("networkidle");
  await u1.p.getByText("We operate 3 warehouses in Hyderabad and Warangal.").first().waitFor();
  await u1.p.getByRole("button", { name: "Accept" }).first().click();
  await u1.p.getByText("ACCEPTED").first().waitFor();

  // The exchange counts live on Biz Connect (moved off the dashboard).
  await u1.p.goto(`${B}/biz-connect`);
  await u1.p.getByRole("link", { name: /Partnerships/ }).first().waitFor();
  console.log("partnership accept & biz-connect OK");

  // 4. Admin reviews reported requirement on /admin/partnerships
  const adm = await signIn("9999999999", { width: 1440, height: 1024 }, "**/admin");
  await adm.p.goto(`${B}/admin/partnerships`);
  await adm.p.getByText("Requirements & Partnerships Moderation").waitFor();
  await adm.p.getByText("Reported: E2E moderation check").first().waitFor();
  await adm.p.getByRole("button", { name: "Approve / Clear" }).first().click();
  await adm.p.waitForLoadState("networkidle");
  console.log("admin moderation OK");

  // 5. Mobile 390px check
  const mob = await signIn("9876500011", { width: 390, height: 844 });
  for (const [n, path] of [["req-mobile", "/requirements"], ["part-mobile", "/partnerships"], ["dash-mobile", "/dashboard"]]) {
    await mob.p.goto(`${B}${path}`);
    await mob.p.waitForLoadState("networkidle");
    const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await mob.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  const allErrs = [...u1.errs, ...u2.errs, ...adm.errs, ...mob.errs];
  console.log("mobile OK", allErrs.length ? "ERRORS: " + allErrs.join(" | ") : "no page errors");

  await b.close();
  await db.$disconnect();
})().catch(async (e) => {
  console.error("FAIL", e.message.split("\n")[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || "/tmp/e2e-partnerships") + "/FAIL-partnerships.png", fullPage: true }); } catch {}
  process.exit(1);
});
