// Membership card (/profile/card) end to end: active and pending members, reveal timeline, flip, print,
// share, reduced motion, QR scannability, widths 1920–360. Local test data only; changes are restored.
// Usage: node scripts/e2e-membership-card.cjs <outdir> [path to a folder with jsqr + pngjs for the QR decode]
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs');
const path = require('node:path');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const qrLib = process.argv[3];
  const db = new PrismaClient();
  const ACTIVE = '9876500013', PENDING = '9876500011';
  const a0 = await db.member.findUnique({ where: { mobile: ACTIVE }, select: { id: true, memberNo: true, categoryId: true, status: true } });
  const free = 990000 + Math.floor(Math.random() * 9000);
  await db.member.update({ where: { id: a0.id }, data: { memberNo: free, categoryId: 1, status: 'ACTIVE' } });
  await db.otp.deleteMany({ where: { mobile: { in: [ACTIVE, PENDING] } } });
  const b = await chromium.launch();
  const errs = [];
  const signIn = async (mobile, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts }); const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return { ctx, p };
  };
  try {
    const { ctx, p } = await signIn(ACTIVE);
    await p.goto(`${B}/passport`); // creates and shows the Passport so the card has a live QR
    await p.getByRole('heading', { level: 1 }).first().waitFor();
    // Entry point from My Profile & Membership
    await p.goto(`${B}/profile`); await p.getByRole('link', { name: 'Membership card' }).click(); await p.waitForURL('**/profile/card');
    // Reveal timeline: frames while it plays
    const frames = [120, 520, 450, 450, 1300]; // ~0.1 s, 0.6 s, 1.1 s, 1.5 s, 2.8 s after navigation
    await p.reload({ waitUntil: 'commit' });
    let i = 0; for (const wait of frames) { await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/reveal-${++i}.png` }); }
    const btn = p.getByRole('button', { name: /BECCI membership card for Priya Rao/ });
    await btn.waitFor();
    const txt = await p.locator('section[aria-labelledby="mc-title"]').innerText();
    ok(txt.includes(`BECCI-TS-${String(free).padStart(6, '0')}`), 'membership number missing');
    ok(txt.includes('General Membership'), 'category missing');
    ok(!/9876500013|@example|aadhaar|date of birth/i.test(await p.content()), 'private data on card page');
    await p.screenshot({ path: `${out}/card-1440.png` });
    // Flip by keyboard and by button
    await btn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
    ok((await btn.getAttribute('data-flipped')) === 'true', 'card did not flip');
    await p.screenshot({ path: `${out}/card-1440-reverse.png` });
    // QR on the reverse decodes to the Passport link
    const slug = (await db.passport.findUnique({ where: { memberId: a0.id } })).slug;
    if (qrLib) {
      const jsQR = require(path.join(qrLib, 'node_modules/jsqr')); const { PNG } = require(path.join(qrLib, 'node_modules/pngjs'));
      const box = await p.locator('.mc-back svg').first().boundingBox();
      const shot = await p.screenshot({ clip: { x: box.x - 12, y: box.y - 12, width: box.width + 24, height: box.height + 24 } });
      const png = PNG.sync.read(shot); const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
      ok(code && code.data.endsWith(`/p/${slug}`), 'QR did not decode to the Passport link: ' + (code && code.data));
      console.log('QR decodes at 1440:', code.data);
    }
    await p.getByRole('button', { name: 'Front', exact: true }).click(); await p.waitForTimeout(700);
    ok((await btn.getAttribute('data-flipped')) === 'false', 'card did not flip back');
    // Print: only the card prints
    await p.evaluate(() => { window.print = () => {}; });
    await p.getByRole('button', { name: 'Print', exact: true }).click();
    await p.evaluate(() => document.documentElement.classList.add('mc-printing'));
    await p.emulateMedia({ media: 'print' });
    await p.pdf({ path: `${out}/card-print.pdf`, format: 'A4', printBackground: true });
    await p.emulateMedia({ media: 'screen' });
    await p.evaluate(() => document.documentElement.classList.remove('mc-printing'));
    // Replay restarts the reveal (the card animates again)
    await p.getByRole('button', { name: 'Replay' }).click(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.mc-rise')).opacity) < 1, 'replay did not restart the reveal');
    await p.waitForTimeout(2400);
    // Share button exists (Passport live)
    await p.getByRole('button', { name: 'Share', exact: true }).waitFor();
    // QR sheet opens and closes
    await p.getByRole('button', { name: 'Show QR' }).click(); await p.locator('[data-qr-sheet][open]').waitFor();
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(300);
    ok(!(await p.locator('[data-qr-sheet][open]').count()), 'QR sheet did not close');
    // Widths
    for (const [w, h] of [[1920, 1080], [1280, 800], [768, 1024], [390, 844], [360, 740]]) {
      await p.setViewportSize({ width: w, height: h }); await p.goto(`${B}/profile/card`); await p.waitForTimeout(2600);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `horizontal scroll at ${w}`);
      await p.screenshot({ path: `${out}/card-${w}.png`, fullPage: true });
      if (qrLib && w === 360) {
        await btn.click(); await p.waitForTimeout(700);
        const jsQR = require(path.join(qrLib, 'node_modules/jsqr')); const { PNG } = require(path.join(qrLib, 'node_modules/pngjs'));
        const box = await p.locator('.mc-back svg').first().boundingBox();
        const png = PNG.sync.read(await p.screenshot({ clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } }));
        const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
        ok(code && code.data.endsWith(`/p/${slug}`), 'QR does not decode at 360');
        console.log(`QR decodes at 360 (${Math.round(box.width)}px)`);
        await p.screenshot({ path: `${out}/card-360-reverse.png` });
      }
    }
    // Reduced motion: settled immediately
    const rm = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', storageState: await ctx.storageState() });
    const rp = await rm.newPage(); await rp.goto(`${B}/profile/card`); await rp.waitForTimeout(100);
    const anim = await rp.evaluate(() => getComputedStyle(document.querySelector('.mc-rise')).animationName);
    ok(anim === 'none', 'animation runs under reduced motion: ' + anim);
    ok(!(await rp.getByRole('button', { name: 'Replay' }).isVisible()), 'Replay shown under reduced motion');
    await rp.screenshot({ path: `${out}/card-reduced-motion-100ms.png` });
    // Pending member: honest status, no membership number, no QR
    const pm = await signIn(PENDING);
    await pm.p.goto(`${B}/profile/card`); await pm.p.waitForTimeout(2600);
    const ptxt = await pm.p.locator('section[aria-labelledby="mc-title"]').innerText();
    ok(/Applicant/i.test(ptxt) && /Pending BECCI approval/.test(ptxt) && !/BECCI-(TS-)?\d{6}/.test(ptxt), 'pending card not honest');
    ok(!(await pm.p.locator('.mc-back svg').count()), 'pending card shows a QR');
    ok(await pm.p.locator('[data-card-action="Share"]').isDisabled() && await pm.p.locator('[data-card-action="Show QR"]').isDisabled() && !(await pm.p.locator('[data-qr-sheet]').count()), 'pending card offers Passport share or QR');
    await pm.p.screenshot({ path: `${out}/card-pending-1440.png` });
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('MEMBERSHIP CARD PASS');
  } finally {
    await db.member.update({ where: { id: a0.id }, data: { memberNo: a0.memberNo, categoryId: a0.categoryId, status: a0.status } });
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
