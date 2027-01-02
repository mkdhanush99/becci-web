// Profile photo with cropping: choose → frame (drag, zoom, rotate) → save 512×512 JPEG → shown in profile + sidebar;
// replace keeps one file; remove; server rejects non-images; avatar is members-only. Member 9876500013 on dev.db.
// Usage: node scripts/e2e-photo.cjs <outdir>
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const fs = require("node:fs");
const path = require("node:path");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); console.log("  ✓ " + m); };
// Uploads are stored encrypted (src/lib/file-crypt.ts): 8-byte header, 12-byte iv, 16-byte tag, then the file.
const unseal = (b) => { const d = require("node:crypto").createDecipheriv("aes-256-gcm", Buffer.from(process.env.DATA_ENCRYPTION_KEY, "hex"), b.subarray(8, 20)); d.setAuthTag(b.subarray(20, 36)); return Buffer.concat([d.update(b.subarray(36)), d.final()]); };
const jpegSize = (buf) => { for (let i = 2; i < buf.length;) { if (buf[i] !== 0xff) return null; const mk = buf[i + 1], len = buf.readUInt16BE(i + 2); if (mk >= 0xc0 && mk <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; } return null; };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-photo"; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const me = await db.member.findUnique({ where: { mobile: "9876500013" } });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", "9876500013");
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL((u) => !u.pathname.includes("verify-otp"));
  await p.request.delete(`${B}/api/profile-photo`);

  // A real landscape test picture made in the browser (sky, ground, a face-like circle off-centre).
  await p.goto(`${B}/profile?tab=profile`); await p.locator("[data-profile-photo]").waitFor();
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 1600; c.height = 1000; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, 1000); g.addColorStop(0, "#9cc3e8"); g.addColorStop(1, "#e9d9b5"); x.fillStyle = g; x.fillRect(0, 0, 1600, 1000);
    x.fillStyle = "#10365C"; x.beginPath(); x.arc(1100, 420, 220, 0, Math.PI * 2); x.fill(); x.fillStyle = "#C6A15B"; x.fillRect(980, 640, 240, 360);
    return c.toDataURL("image/png").split(",")[1]; }), "base64");
  fs.writeFileSync(`${out}/source.png`, png);
  await p.setInputFiles("[data-photo-input]", { name: "me.png", mimeType: "image/png", buffer: png });
  await p.locator("[data-cropper]").waitFor();
  const st = p.locator("[data-crop-stage]"); const bb = await st.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down();
  await p.mouse.move(bb.x + bb.width / 2 - 120, bb.y + bb.height / 2 + 10, { steps: 8 });
  await p.screenshot({ path: `${out}/cropper-dragging.png` });
  await p.mouse.up();
  await p.locator("[data-zoom]").fill("1.6");
  await p.mouse.move(bb.x + 140, bb.y + 140); await p.mouse.wheel(0, -200);
  await p.screenshot({ path: `${out}/cropper.png` });
  ok(await p.locator("[data-zoom]").inputValue() > "1.6", "scroll wheel zooms in");
  await p.locator("[data-save-photo]").click();
  await p.locator("[data-cropper]").waitFor({ state: "detached" });
  await p.locator("[data-avatar-img]").waitFor();
  let docs = await db.document.findMany({ where: { memberId: me.id, kind: "profile_photo" } });
  ok(docs.length === 1, "one profile photo stored");
  const up = process.env.UPLOAD_DIR || path.join(process.cwd(), "..", "uploads");
  const f1 = unseal(fs.readFileSync(path.join(up, docs[0].file)));
  ok(jpegSize(fs.readFileSync(path.join(up, docs[0].file))) === null, "unreadable on disk (encrypted)");
  ok(docs[0].file.endsWith(".jpg") && JSON.stringify(jpegSize(f1)) === "[512,512]", "saved as a 512×512 JPEG");
  ok(f1.length < 200 * 1024, `small file (${Math.round(f1.length / 1024)} KB)`);
  ok(await p.locator('aside img, nav img').count() >= 1 || await p.locator("img[src^='/api/avatar/']").count() >= 2, "sidebar shows the photo without a reload");
  await p.screenshot({ path: `${out}/profile-with-photo.png` });
  const src = await p.locator("[data-avatar-img]").getAttribute("src");
  ok((await p.request.get(`${B}${src}`)).status() === 200, "member can load the photo");
  const anon = await (await b.newContext()).request.get(`${B}${src}`);
  ok(anon.status() === 401, "signed-out request refused");

  // Rotate + replace keeps one file and deletes the old one.
  const oldFile = docs[0].file;
  await p.setInputFiles("[data-photo-input]", { name: "me2.png", mimeType: "image/png", buffer: png });
  await p.locator("[data-cropper]").waitFor();
  await p.getByRole("button", { name: "Rotate" }).click();
  await p.locator("[data-save-photo]").click(); await p.locator("[data-cropper]").waitFor({ state: "detached" });
  docs = await db.document.findMany({ where: { memberId: me.id, kind: "profile_photo" } });
  ok(docs.length === 1 && docs[0].file !== oldFile && !fs.existsSync(path.join(up, oldFile)), "replacing keeps one photo");

  // Server validation
  const bad = await p.request.post(`${B}/api/profile-photo`, { multipart: { file: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really an image") } } });
  ok(bad.status() === 400, "fake JPEG rejected (signature check)");
  const big = await p.request.post(`${B}/api/profile-photo`, { multipart: { file: { name: "x.png", mimeType: "image/png", buffer: Buffer.concat([png, Buffer.alloc(2.2 * 1024 * 1024)]) } } });
  ok(big.status() === 400, "over 2 MB rejected");
  // Cancel does not upload
  await p.setInputFiles("[data-photo-input]", { name: "me3.png", mimeType: "image/png", buffer: png });
  await p.locator("[data-cropper]").waitFor(); await p.keyboard.press("Escape");
  await p.locator("[data-cropper]").waitFor({ state: "detached" });
  ok((await db.document.count({ where: { memberId: me.id, kind: "profile_photo" } })) === 1, "Escape cancels without saving");
  // Not an image
  await p.setInputFiles("[data-photo-input]", { name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await p.locator("[data-profile-photo] [role=alert]").waitFor();
  ok(true, "non-image file refused in the browser");

  // Mobile cropper (touch)
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, storageState: await ctx.storageState() });
  const mp = await m.newPage(); mp.on("pageerror", (e) => errs.push(e.message));
  await mp.goto(`${B}/profile?tab=profile`); await mp.locator("[data-profile-photo]").waitFor();
  await mp.setInputFiles("[data-photo-input]", { name: "me.png", mimeType: "image/png", buffer: png });
  await mp.locator("[data-cropper]").waitFor();
  ok(await mp.evaluate(() => document.documentElement.scrollWidth <= 390), "cropper fits a 390px phone");
  await mp.screenshot({ path: `${out}/mobile-cropper.png` });
  await mp.getByRole("button", { name: "Cancel" }).click();

  // Remove
  await p.getByRole("button", { name: "Remove" }).click();
  await p.locator("[data-avatar-img]").waitFor({ state: "detached" });
  ok((await db.document.count({ where: { memberId: me.id, kind: "profile_photo" } })) === 0, "remove deletes the photo");
  await b.close(); await db.$disconnect();
  if (errs.length) throw new Error(errs.join("\n"));
  console.log("photo OK no page errors");
})().catch((e) => { console.error(e); process.exit(1); });
