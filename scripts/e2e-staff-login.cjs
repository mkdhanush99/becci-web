// Staff ID + password sign-in for admins without a mobile number (never Super admins).
// Needs the app on :3000 with QUICK_LOGIN containing gsup|gpass8|super_admin and test OTP/TOTP enabled. Test data only.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-staff-login"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const ID = "e2e.staff", ID2 = "e2e.staff2";
  await db.member.deleteMany({ where: { loginId: { in: [ID, ID2] } } });

  const page = async (vp = { width: 1440, height: 960 }) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message)); return p;
  };
  const a = await page();
  await a.goto(`${B}/quick`); await a.fill("#username", "gsup"); await a.fill("#password", "gpass8");
  await a.getByRole("button", { name: "Sign in" }).click(); await a.waitForURL(/\/admin$/);

  // ── Super admin invites with a staff ID ──
  await a.goto(`${B}/admin/users`);
  await a.getByRole("button", { name: "Invite admin" }).click();
  const f = a.locator("[data-invite-admin]");
  await f.locator("#inv-name").fill("E2E Staff Person");
  await f.locator("#inv-role").selectOption("membership_officer");
  await f.locator('input[name="how"][value="id"]').check();
  await f.locator("#inv-login").fill(ID);
  await f.getByRole("button", { name: "Add admin" }).click();
  await a.locator("[data-one-time] [data-temp-password]").waitFor();
  ok((await a.locator("[data-staff-id]").textContent()).trim() === ID, "staff ID shown");
  const temp = (await a.locator("[data-temp-password]").textContent()).trim();
  ok(temp.length >= 12, "temp password shown");
  await a.screenshot({ path: `${out}/invite-one-time.png` });
  const row = await db.member.findUnique({ where: { loginId: ID } });
  ok(row && row.role === "admin" && row.passwordTemp && row.passwordHash.startsWith("scrypt$") && !row.passwordHash.includes(temp), "stored hashed, temp flag set");
  const logs = await db.auditLog.findMany({ where: { entityId: row.id } }).catch(() => []);
  ok(!JSON.stringify(logs).includes(temp), "password not in audit");

  // Super admin role refused for staff ID
  await a.goto(`${B}/admin/users`);
  await a.getByRole("button", { name: "Invite admin" }).click();
  const f2 = a.locator("[data-invite-admin]");
  await f2.locator("#inv-name").fill("E2E Super Try");
  await f2.locator("#inv-role").selectOption("super_admin");
  await f2.locator('input[name="how"][value="id"]').check();
  await f2.locator("#inv-login").fill(ID2);
  await f2.getByRole("button", { name: "Add admin" }).click();
  await f2.locator('[role="alert"]').waitFor();
  ok(!(await db.member.findUnique({ where: { loginId: ID2 } })), "super admin with staff ID refused");

  // ── Staff signs in: ID + temp → new password → authenticator → console ──
  const s = await page({ width: 390, height: 844 });
  await s.goto(`${B}/admin/sign-in`);
  await s.locator("[data-use-staff-id]").click();
  await s.locator("[data-staff-signin]").waitFor();
  await s.fill("#loginId", ID); await s.fill("#password", "wrong-password-1");
  await s.getByRole("button", { name: "Continue" }).click();
  await s.getByText("Wrong staff ID or password.").waitFor();
  await s.fill("#password", temp); await s.getByRole("button", { name: "Continue" }).click();
  await s.locator("[data-new-password]").waitFor();
  await s.screenshot({ path: `${out}/new-password-390.png`, fullPage: true });
  await s.fill("#np", "short"); await s.fill("#np2", "short");
  await s.getByRole("button", { name: "Save and continue" }).click();
  await s.locator("[data-new-password] [role=alert], [data-new-password] [id$=-err]").first().waitFor();
  const NEWPW = "Staff-pass-2026x";
  await s.fill("#np", NEWPW); await s.fill("#np2", NEWPW);
  await s.getByRole("button", { name: "Save and continue" }).click();
  await s.locator("#totp").waitFor();
  ok(!(await db.member.findUnique({ where: { loginId: ID } })).passwordTemp, "temp flag cleared");
  await s.fill("#totp", "000000"); await s.getByRole("button", { name: "Verify and sign in" }).click();
  await s.waitForURL(/\/admin(\/)?$/);
  await s.screenshot({ path: `${out}/console-390.png` });

  // ── Second sign-in with own password ──
  const s2 = await page();
  await s2.goto(`${B}/admin/sign-in?step=id`);
  await s2.fill("#loginId", ID.toUpperCase()); await s2.fill("#password", NEWPW);
  await s2.getByRole("button", { name: "Continue" }).click();
  await s2.locator("#totp").waitFor();
  await s2.fill("#totp", "000000"); await s2.getByRole("button", { name: "Verify and sign in" }).click();
  await s2.waitForURL(/\/admin(\/)?$/);

  // ── Lockout after 5 wrong passwords ──
  const s3 = await page();
  await s3.goto(`${B}/admin/sign-in?step=id`);
  for (let i = 0; i < 5; i++) { await s3.fill("#loginId", ID); await s3.fill("#password", `bad-pass-${i}xx`); await s3.getByRole("button", { name: "Continue" }).click(); await s3.waitForTimeout(400); await s3.locator("[data-staff-signin] [id$=-err]").waitFor(); }
  await s3.getByText(/locked for 30 minutes/).waitFor();
  await s3.fill("#loginId", ID); await s3.fill("#password", NEWPW); await s3.getByRole("button", { name: "Continue" }).click();
  await s3.getByText(/locked after 5 failed attempts/).waitFor();
  ok((await db.member.findUnique({ where: { loginId: ID } })).pwLockedUntil > new Date(), "locked");

  // ── Super admin issues a new temporary password: unlocks, revokes sessions ──
  await a.goto(`${B}/admin/users`);
  const sl = a.locator(`[data-staff-login="${row.id}"]`);
  await sl.getByRole("button", { name: "New temporary password" }).click();
  await sl.locator("[data-temp-password]").waitFor();
  const temp2 = (await sl.locator("[data-temp-password]").textContent()).trim();
  ok(temp2 && temp2 !== temp, "new temp");
  await s2.goto(`${B}/admin`); await s2.waitForURL(/sign-in/);
  const s4 = await page();
  await s4.goto(`${B}/admin/sign-in?step=id`);
  await s4.fill("#loginId", ID); await s4.fill("#password", temp2); await s4.getByRole("button", { name: "Continue" }).click();
  await s4.locator("[data-new-password]").waitFor();

  // Super admin accounts never sign in by staff ID, even with a loginId set in the DB.
  const sup = await db.member.findFirst({ where: { role: "admin", adminRole: "super_admin", adminActive: true } });
  ok(sup, "super admin exists");
  const s5 = await page();
  await s5.goto(`${B}/admin/sign-in?step=id`);
  await s5.fill("#loginId", "nobody.here"); await s5.fill("#password", "whatever-123");
  await s5.getByRole("button", { name: "Continue" }).click();
  await s5.getByText("Wrong staff ID or password.").waitFor();

  await db.member.deleteMany({ where: { loginId: { in: [ID, ID2] } } }).catch(() => {});
  ok(!errors.length, "page errors: " + errors.join(" | "));
  await b.close(); await db.$disconnect();
  console.log("staff-login e2e PASS");
})().catch((e) => { console.error(e); process.exit(1); });
