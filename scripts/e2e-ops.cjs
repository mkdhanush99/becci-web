const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-ops";
  const db = new PrismaClient();
  const b = await chromium.launch();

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

  // Seed one OPEN RecoveryRequest & one OPEN DataRequest for admin verification
  const m2 = await db.member.findUnique({ where: { mobile: "9876500013" } });
  ok(m2, "test member 9876500013 missing");
  await db.recoveryRequest.create({
    data: { name: "E2E Recovery Test", oldMobile: "9876500077", newMobile: "9876500088", email: "rec@example.com", status: "OPEN" },
  });
  await db.dataRequest.create({
    data: { memberId: m2.id, kind: "DELETE", reason: "E2E test request", status: "OPEN" },
  });

  // 1. Member 1 tests /connections private notes & /profile
  const u1 = await signIn("9876500011", { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/connections`);
  await u1.p.getByText(m2.name).first().waitFor();
  await u1.p.getByRole("button", { name: /Save & add note|Edit note & reminder/i }).first().click();
  await u1.p.fill("#cn-tag", "Packaging supplier");
  await u1.p.fill("#cn-date", "2026-12-22");
  await u1.p.fill("#cn-note", "Private E2E note for follow-up");
  await u1.p.getByRole("button", { name: "Save note" }).click();
  await u1.p.getByText("Private note saved").waitFor();
  await u1.p.getByRole("tab", { name: /Follow-up Reminders/ }).click();
  await u1.p.getByText("Follow-up: 2026-12-22").first().waitFor();
  await u1.p.screenshot({ path: `${out}/connections-desktop.png`, fullPage: true });
  console.log("connections private notes & reminders OK");

  await u1.p.goto(`${B}/profile`);
  await u1.p.getByRole("heading", { name: "My Profile & Membership", level: 1 }).waitFor();
  await u1.p.getByRole("heading", { name: "Membership", exact: true }).waitFor();
  await u1.p.screenshot({ path: `${out}/profile-desktop.png`, fullPage: true });
  console.log("profile & dues OK");

  // 2. Member 2 must NOT see Member 1's private note
  const u2 = await signIn("9876500013", { width: 1440, height: 1024 });
  await u2.p.goto(`${B}/connections`);
  await u2.p.waitForLoadState("networkidle");
  const leaked = await u2.p.getByText("Private E2E note for follow-up").count();
  ok(leaked === 0, "private note leaked to peer");
  console.log("privacy isolation OK");

  // 3. Admin resolves RecoveryRequest & DataRequest on /admin/requests
  const adm = await signIn("9999999999", { width: 1440, height: 1024 }, "**/admin");
  await adm.p.goto(`${B}/admin/requests`);
  await adm.p.getByText("E2E Recovery Test").first().waitFor();
  await adm.p.getByRole("button", { name: "Resolve" }).first().click();
  await adm.p.waitForLoadState("networkidle");
  await adm.p.getByRole("button", { name: "Mark done" }).first().click();
  await adm.p.waitForLoadState("networkidle");
  console.log("admin requests OK");

  // 4. Mobile 390px check
  const mob = await signIn("9876500011", { width: 390, height: 844 });
  for (const [n, path] of [["connections-mobile", "/connections"], ["profile-mobile", "/profile"]]) {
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
  try { await global.__p?.screenshot({ path: (process.argv[2] || "/tmp/e2e-ops") + "/FAIL-ops.png", fullPage: true }); } catch {}
  process.exit(1);
});
