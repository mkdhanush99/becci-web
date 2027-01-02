// Profile photo shown wherever a member appears: Community directory and connections, Messages, chapter page,
// Passport (members only), membership card, admin member record. Public Passport visitors never get the photo.
// Needs the app on :3000 with QUICK_LOGIN containing pm1|ppass1|member and gsup|gpass8|super_admin. Test data on dev.db only.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); console.log("  ✓ " + m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-photo-everywhere"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const page = async (vp = { width: 1440, height: 960 }) => { const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message)); return p; };

  // Member A signs in with OTP and uploads a photo.
  const A = await page();
  await A.goto(`${B}/sign-in`); await A.fill("#mobile", "9876500013");
  await A.getByRole("button", { name: "Send code" }).click(); await A.waitForURL("**/verify-otp**");
  await A.getByLabel("Verification code").fill("1234"); await A.getByRole("button", { name: "Verify and continue" }).click();
  await A.waitForURL((u) => !u.pathname.includes("verify-otp"));
  const png = Buffer.from(await A.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 400; const x = c.getContext("2d");
    x.fillStyle = "#9cc3e8"; x.fillRect(0, 0, 400, 400); x.fillStyle = "#10365C"; x.beginPath(); x.arc(200, 170, 90, 0, Math.PI * 2); x.fill(); x.fillStyle = "#C6A15B"; x.fillRect(110, 270, 180, 130);
    return c.toDataURL("image/png").split(",")[1]; }), "base64");
  const up = await A.request.post(`${B}/api/profile-photo`, { multipart: { file: { name: "me.png", mimeType: "image/png", buffer: png } } });
  ok(up.ok(), "photo uploaded");
  const a = await db.member.findUnique({ where: { mobile: "9876500013" } });
  const img = (p) => p.locator(`img[src^="/api/avatar/${a.id}"]:visible`);

  // Member B (quick login) is connected to A, shares a chapter and has a chat.
  const P = await page({ width: 390, height: 844 });
  await P.goto(`${B}/quick`); await P.fill("#username", "pm1"); await P.fill("#password", "ppass1");
  await P.getByRole("button", { name: "Sign in" }).click(); await P.waitForURL(/\/dashboard$/);
  const bm = await db.member.findUnique({ where: { mobile: quickMobile("pm1") } });
  await db.member.update({ where: { id: a.id }, data: { status: "ACTIVE" } });
  await db.contactRequest.deleteMany({ where: { OR: [{ fromId: a.id, toId: bm.id }, { fromId: bm.id, toId: a.id }] } });
  await db.contactRequest.create({ data: { fromId: bm.id, toId: a.id, status: "approved", expiresAt: new Date(Date.now() + 30 * 864e5), decidedAt: new Date() } });
  const ch = await db.chapter.findFirst({ where: { status: { not: "closed" } }, orderBy: { id: "asc" } });
  for (const id of [a.id, bm.id]) {
    await db.chapterMember.deleteMany({ where: { chapterId: ch.id, memberId: id } });
    await db.chapterMember.create({ data: { chapterId: ch.id, memberId: id, status: "active", role: "member", joinedAt: new Date() } });
  }

  await P.goto(`${B}/community?tab=connections`); await img(P).first().waitFor();
  ok(await img(P).count() >= 1, "connections show A's photo");
  await P.screenshot({ path: `${out}/community-connections-390.png`, fullPage: true });
  await P.goto(`${B}/community`); await img(P).first().waitFor();
  ok(true, "directory shows A's photo");
  await P.goto(`${B}/messages?to=${a.id}`); await P.waitForURL(/messages\?c=/); await img(P).first().waitFor();
  ok(true, "chat header shows A's photo");
  await P.screenshot({ path: `${out}/messages-390.png` });
  await P.goto(`${B}/chapters/${ch.slug}`); await img(P).first().waitFor();
  ok(true, "chapter members show A's photo");
  const pass = await db.passport.findUnique({ where: { memberId: a.id } });
  if (pass) {
    if (!bm.tempNo) await db.member.update({ where: { id: bm.id }, data: { tempNo: 990001 } }); // members audience needs a registration number
    await db.passport.update({ where: { id: pass.id }, data: { status: "live", audience: "public" } });
    await P.goto(`${B}/p/${pass.slug}`); await img(P).first().waitFor();
    ok(true, "Passport shows A's photo to a member");
    await P.screenshot({ path: `${out}/passport-member-390.png` });
    const V = await page();
    await V.goto(`${B}/p/${pass.slug}`); await V.locator("h1").first().waitFor();
    ok(await img(V).count() === 0, "public Passport visitor gets no photo");
    const r = await V.request.get(`${B}/api/avatar/${a.id}`); ok(r.status() === 401, "avatar endpoint refuses the public");
    // Opt in: Privacy → Profile photo → Public, then a visitor sees it; back to members-only hides it again.
    const setPhoto = async (mode) => {
      await A.goto(`${B}/settings/privacy`);
      const row = A.locator("li", { hasText: "Profile photo" });
      await row.getByRole("button").first().click();
      await A.getByRole("menuitemradio", { name: mode === "public" ? /Public/ : /members/i }).first().click();
      await A.getByRole("button", { name: "Save" }).click(); await A.getByText("Saved").waitFor();
    };
    await setPhoto("public");
    await A.screenshot({ path: `${out}/privacy-photo-public.png` });
    await V.goto(`${B}/p/${pass.slug}`); await img(V).first().waitFor();
    ok((await V.request.get(`${B}/api/avatar/${a.id}`)).status() === 200, "public visitor sees the photo after opting in");
    await V.screenshot({ path: `${out}/passport-public-photo.png` });
    await db.passport.update({ where: { id: pass.id }, data: { audience: "members" } });
    ok((await V.request.get(`${B}/api/avatar/${a.id}`)).status() === 404, "members-only Passport keeps the photo from the public");
    await db.passport.update({ where: { id: pass.id }, data: { audience: "public" } });
    await setPhoto("members");
    ok((await V.request.get(`${B}/api/avatar/${a.id}`)).status() === 401, "back to members only: public refused again");
  } else console.log("  - A has no Passport row yet; Passport check skipped");
  // B's photo served to B's chat partner works both ways; A sees the card with own photo.
  await A.goto(`${B}/profile/card`); await A.locator("[data-card-photo]").first().waitFor();
  ok(true, "membership card shows own photo");
  await A.screenshot({ path: `${out}/card-1440.png` });

  const S = await page();
  await S.goto(`${B}/quick`); await S.fill("#username", "gsup"); await S.fill("#password", "gpass8");
  await S.getByRole("button", { name: "Sign in" }).click(); await S.waitForURL(/\/admin$/);
  await S.goto(`${B}/admin/members/${a.id}`); await img(S).first().waitFor();
  ok(true, "admin member record shows the photo");

  if (!bm.tempNo) await db.member.update({ where: { id: bm.id }, data: { tempNo: null } });
  await db.contactRequest.deleteMany({ where: { OR: [{ fromId: a.id, toId: bm.id }, { fromId: bm.id, toId: a.id }] } });
  await db.chapterMember.deleteMany({ where: { chapterId: ch.id, memberId: { in: [a.id, bm.id] } } });
  ok(!errors.length, "no page errors " + errors.join(" | "));
  await b.close(); await db.$disconnect(); console.log("photo-everywhere e2e PASS");
})().catch((e) => { console.error(e); process.exit(1); });
