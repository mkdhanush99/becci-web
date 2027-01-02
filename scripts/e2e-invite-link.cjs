// Member invite link end to end: the member's link and share buttons, a visitor joins free (name + mobile + code, no
// caste details, no documents) and lands signed in on the dashboard; free tier sees the member directory and the
// Marketplace; the inviter sees the open and the sign-up. Needs the app on :3000 with ALLOW_TEST_OTP=true. Test data only.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const B = "http://localhost:3000", INVITER = "9876500013", NEWBIE = "9876500177";
const ok = (c, m) => { if (!c) throw new Error(m); };
const signIn = async (p, mobile) => {
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", mobile); await p.getByRole("button", { name: /code/i }).first().click();
  await p.waitForURL("**/verify-otp**"); await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: /Verify/ }).click();
  await p.waitForURL((u) => !/verify-otp/.test(u.href));
};
(async () => {
  const out = process.argv[2] || "/tmp/e2e-invite-link"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const old = await db.member.findUnique({ where: { mobile: NEWBIE } });
  if (old) { await db.passport.deleteMany({ where: { memberId: old.id } }); await db.notification.deleteMany({ where: { memberId: old.id } }).catch(() => {}); await db.session.deleteMany({ where: { memberId: old.id } }); await db.member.delete({ where: { id: old.id } }); }
  const inv = await db.member.findUnique({ where: { mobile: INVITER } });
  await db.referralOpen.deleteMany({ where: { referrerId: inv.id } });

  // Inviter: link, share buttons, QR.
  const a = await (await b.newContext({ viewport: { width: 1440, height: 960 } })).newPage(); a.on("pageerror", (e) => errors.push(e.message));
  await signIn(a, INVITER);
  await a.goto(`${B}/refer`); await a.locator("[data-ref-link]").waitFor();
  const link = await a.locator("[data-ref-link]").inputValue();
  ok(/\/r\/[a-z0-9]{5,12}$/.test(link), "invite link missing");
  for (const k of ["whatsapp", "sms", "email", "telegram", "facebook", "linkedin", "x"]) ok(await a.locator(`[data-share-to="${k}"]`).count() === 1, `share to ${k} missing`);
  ok((await a.locator('[data-share-to="whatsapp"]').getAttribute("href")).includes(encodeURIComponent(link)), "WhatsApp message has no link");
  ok(await a.locator("[data-ref-qr]").count() === 1, "QR missing");
  ok(await a.locator('nav[aria-label="Member"] a[href="/refer"]').count() === 1, "Invite to BECCI not in the menu");
  await a.screenshot({ path: `${out}/refer-1440.png`, fullPage: true });

  // Visitor: opens the link on a phone and joins free.
  const v = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); v.on("pageerror", (e) => errors.push(e.message));
  await v.goto(link.replace(/^https?:\/\/[^/]+/, B)); await v.locator('[data-invite="ok"]').waitFor();
  ok((await v.locator("h1").innerText()).includes(inv.name.split(" ")[0]), "inviter name not shown");
  await v.screenshot({ path: `${out}/invite-390.png`, fullPage: true });
  await v.getByRole("button", { name: "Join free" }).click(); await v.getByText("Enter your full name.").waitFor();
  await v.fill("#jf-name", "Invite Test Newbie"); await v.fill("#jf-mobile", NEWBIE); await v.fill("#jf-biz", "Newbie Supplies"); await v.fill("#jf-city", "Warangal");
  await v.selectOption("#jf-state", "Telangana"); await v.check('input[name="consent"]');
  await v.getByRole("button", { name: "Join free" }).click();
  await v.waitForURL("**/verify-otp**"); await v.getByLabel("Verification code").fill("1234"); await v.getByRole("button", { name: /Verify/ }).click();
  await v.waitForURL("**/dashboard", { timeout: 30000 });
  const nb = await db.member.findUnique({ where: { mobile: NEWBIE } });
  ok(nb.status === "APPROVED" && !nb.memberNo && !nb.categoryId && nb.referredBy === inv.id && nb.communityId === null, "free account not created with the inviter (approved automatically, not paid, no membership number)");
  ok(!/communityId|docs/.test(nb.data), "caste or document fields stored");
  await v.screenshot({ path: `${out}/newbie-dashboard-390.png`, fullPage: true });
  await v.goto(`${B}/community`); ok(await v.locator("[data-level-locked], [data-feature-off]").count() === 0, "free tier locked out of the member directory");
  await v.goto(`${B}/marketplace`); ok(await v.locator("[data-level-locked], [data-feature-off]").count() === 0, "free tier locked out of the Marketplace");
  await v.goto(`${B}/invoices`); ok(await v.locator('[data-level-locked="/invoices"]').count() === 1, "free tier can open Invoices");
  await v.goto(`${B}/refer`); ok(/\/r\/[a-z0-9]{5,12}$/.test(await v.locator("[data-ref-link]").inputValue()), "free member has no invite link");

  // Inviter sees the open and the sign-up.
  await a.goto(`${B}/refer`); await a.locator("[data-ref-people]").waitFor();
  ok((await a.locator("[data-ref-people]").innerText()).includes("Invite Test Newbie"), "joined person not listed");
  ok(await db.referralOpen.count({ where: { referrerId: inv.id } }) >= 1, "link open not counted");
  ok(await db.notification.count({ where: { memberId: inv.id, title: { contains: "joined BECCI through your invite link" } } }) >= 1, "inviter not notified");
  await a.screenshot({ path: `${out}/refer-joined-1440.png`, fullPage: true });

  // A number that is already registered → already registered. (Numbers in TEST_MOBILES may register again, so this uses another.)
  const TAKEN = "9812300177"; await db.member.deleteMany({ where: { mobile: TAKEN } });
  await db.member.create({ data: { mobile: TAKEN, name: "Taken Number", email: "", dob: "", state: "", type: "INDIVIDUAL", status: "APPROVED" } });
  const w = await (await b.newContext()).newPage(); await w.goto(link.replace(/^https?:\/\/[^/]+/, B));
  await w.fill("#jf-name", "Dup"); await w.fill("#jf-mobile", TAKEN); await w.check('input[name="consent"]'); await w.getByRole("button", { name: "Join free" }).click();
  await w.waitForURL("**/already-registered**");
  await db.member.deleteMany({ where: { mobile: TAKEN } });
  // An unknown code still offers free registration.
  await w.goto(`${B}/r/zzzzzzz`); await w.locator('[data-invite="unknown"]').waitFor();

  ok(!errors.length, "page errors: " + errors.join(" | "));
  console.log("invite-link: OK"); await b.close(); await db.$disconnect();
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
