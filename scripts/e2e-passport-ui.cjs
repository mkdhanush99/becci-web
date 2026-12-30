// Passport UI end to end (Figma S0–S6) at 1440 and 390, public page at 360/390/768/1024/1440/1920.
// Needs 9876500011 (owner, onboarded, with a business) and 9876500013 (another registered member). Test data only.
// Usage: node scripts/e2e-passport-ui.cjs <screenshot dir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013'] } } });
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  await db.passport.updateMany({ where: { memberId: owner.id }, data: { status: 'live', audience: 'public', publicPdf: false, config: '{}' } });
  const b = await chromium.launch();
  const errs = [];
  const signIn = async (mobile, vp, start = '/sign-in', landing = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp, acceptDownloads: true }); const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}${start}`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(landing); return { ctx, p };
  };
  const noHScroll = async (p, label) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `horizontal scroll: ${label}`);
  const { ctx, p } = await signIn('9876500011', { width: 1440, height: 1024 });
  const shot = (n, pg = p) => pg.screenshot({ path: `${out}/${n}.png`, fullPage: true });

  // S0 hub
  await p.getByRole('link', { name: /^(Digital (Business )?)?Passport$/ }).first().click(); await p.waitForURL('**/passport');
  await p.getByRole('heading', { name: 'Your Passport is live' }).waitFor();
  await p.getByText('Sections and order').waitFor();
  let slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  await shot('S0-hub-desktop');

  // S4 share: copy, public PDF toggle on
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
  await p.getByRole('button', { name: 'Share', exact: true }).click();
  const share = p.getByRole('dialog', { name: 'Share your Passport' }); await share.waitFor();
  ok((await share.getByTestId('share-link').innerText()).endsWith(`/p/${slug}`), 'share link');
  await share.getByRole('button', { name: 'Copy link' }).first().click(); await p.getByText('Link copied').waitFor();
  ok((await p.evaluate(() => navigator.clipboard.readText())).endsWith(`/p/${slug}`), 'clipboard');
  await shot('S4-share-desktop');
  // Share as PDF: the owner's PDF (public view) carries the register link for non-members.
  await share.getByRole('button', { name: 'Share as PDF' }).waitFor();
  const own = await p.request.get(`${B}/api/passport/pdf?view=public`);
  ok(own.status() === 200 && (await own.body()).subarray(0, 4).toString() === '%PDF', 'owner share pdf');

  // S5 QR from the share dialog
  await share.getByRole('button', { name: 'Show QR' }).click();
  const qr = p.getByRole('dialog', { name: 'Your Passport QR code' }); await qr.waitFor();
  ok((await qr.getByTestId('qr-svg').innerHTML()).includes('<svg'), 'qr svg');
  const [dl] = await Promise.all([p.waitForEvent('download'), qr.getByRole('link', { name: 'Download PNG' }).click()]);
  ok(dl.suggestedFilename() === 'becci-passport-qr.png', 'qr png name');
  await shot('S5-qr-desktop');
  await qr.getByRole('button', { name: 'Done' }).click();
  console.log('S0/S4/S5 OK');

  // Public page as visitor: PDF always available for a live Passport, and a register link for non-members
  const anonCtx = await b.newContext({ viewport: { width: 1440, height: 1024 } }); const a = await anonCtx.newPage();
  a.on('pageerror', (e) => errs.push(e.message));
  await a.goto(`${B}/p/${slug}`);
  await a.getByRole('heading', { level: 1, name: owner.name }).waitFor();
  const html = await a.content();
  ok(!/9876500011|aadhaar|date of birth|community certificate/i.test(html), 'sensitive data on public page');
  ok(/noindex/.test(html), 'robots noindex');
  await a.getByRole('button', { name: 'Share PDF' }).waitFor();
  const joinHref = await a.locator('[data-join-cta] a').getAttribute('href');
  ok(/^\/r\/[a-z0-9]{5,12}$/.test(joinHref || ''), `register link for visitors: ${joinHref}`);
  ok((await a.request.get(`${B}${joinHref}`)).status() === 200, 'register link opens');
  await shot('S2-public-1440', a);
  const vpdf = await anonCtx.request.get(`${B}/p/${slug}/pdf`);
  ok(vpdf.status() === 200 && (await vpdf.body()).subarray(0, 4).toString() === '%PDF', 'visitor pdf');
  for (const w of [360, 390, 430, 768, 1024, 1920]) {
    await a.setViewportSize({ width: w, height: 900 }); await a.goto(`${B}/p/${slug}`);
    await noHScroll(a, `public ${w}`);
    if (w === 390 || w === 1920) await shot(`S2-public-${w}`, a);
  }
  console.log('S2 public OK');

  // S1 configure: turn a shown section off, move it, save, check public page
  await p.goto(`${B}/passport/configure`);
  await p.getByRole('heading', { name: 'Configure your Passport' }).waitFor();
  const shownRow = p.locator('li[data-section]').filter({ has: p.locator('input[role=switch]:checked') }).first();
  const key = await shownRow.getAttribute('data-section');
  const label = (await shownRow.locator('p').first().innerText()).replace(/ \(\d+\)$/, '');
  await shownRow.locator('label').last().click();
  await p.getByRole('button', { name: `Move ${label} down` }).click();
  await shot('S1-configure-desktop');
  await p.getByRole('button', { name: 'Save changes' }).click(); await p.getByText('Passport updated').waitFor();
  let pub = await (await anonCtx.request.get(`${B}/api/passport/${slug}`)).json();
  ok(!pub.view.sections.includes(key), `section ${key} still public`);
  await p.goto(`${B}/passport/configure`);
  await p.locator(`li[data-section="${key}"]`).locator('label').last().click();
  await p.getByRole('button', { name: 'Save changes' }).click(); await p.getByText('Passport updated').waitFor();
  pub = await (await anonCtx.request.get(`${B}/api/passport/${slug}`)).json();
  ok(pub.view.sections.includes(key), `section ${key} not restored`);
  console.log('S1 configure OK', key);

  // S6 PDF: generate records a snapshot and downloads a real PDF
  const before = (await db.passport.findFirst({ where: { memberId: owner.id } })).pdfVersion;
  await p.goto(`${B}/passport/pdf`); await p.getByRole('heading', { name: 'PDF Passport' }).waitFor();
  await p.getByTestId('pdf-included').waitFor();
  const prev = await ctx.request.get(`${B}/api/passport/pdf?view=public&inline=1`);
  ok(prev.status() === 200 && prev.headers()['x-frame-options'] === 'SAMEORIGIN' && prev.headers()['content-disposition'].startsWith('inline'), 'pdf preview frameable on same origin');
  const [pdfDl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Generate PDF' }).click()]);
  const pdfPath = path.join(out, 'passport.pdf'); await pdfDl.saveAs(pdfPath);
  ok(fs.readFileSync(pdfPath).subarray(0, 4).toString() === '%PDF', 'pdf header');
  await p.getByTestId('pdf-last').waitFor();
  const row = await db.passport.findFirst({ where: { memberId: owner.id } });
  ok(row.pdfVersion === before + 1 && row.pdfPages >= 1, 'pdf version recorded');
  ok(await db.auditLog.findFirst({ where: { actorId: owner.id, action: 'passport.pdf_generated' } }), 'pdf audited');
  try {
    const txt = execFileSync('pdftotext', [pdfPath, '-']).toString();
    ok(txt.includes(owner.name) && txt.includes(`Snapshot v${row.pdfVersion}`) && /Page 1 of \d/.test(txt), 'pdf text');
    ok(!/9876500011|aadhaar|date of birth/i.test(txt), 'sensitive data in pdf');
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  await shot('S6-pdf-desktop');
  console.log('S6 PDF OK', row.pdfPages, 'pages');

  // Who can see it: members only → gate for visitors, sign-in returns to the Passport
  await p.goto(`${B}/passport`);
  await p.getByRole('listitem').filter({ hasText: 'Who can see it' }).getByRole('button', { name: 'Change' }).click();
  await p.getByText('Signed-in BECCI members only', { exact: true }).click(); await p.getByText('Only BECCI members can open your Passport').waitFor();
  await a.setViewportSize({ width: 1440, height: 960 }); await a.goto(`${B}/p/${slug}`);
  await a.getByRole('heading', { name: 'This Passport is shared with BECCI members only' }).waitFor();
  ok(!(await a.content()).includes(owner.name), 'name leaked on members-only gate');
  await shot('S2Pr-members-only', a);
  const m = await signIn('9876500013', { width: 390, height: 844 }, `/sign-in?next=/p/${slug}`, `**/p/${slug}`);
  await m.p.getByText('For BECCI members').first().waitFor({ timeout: 5000 }).catch(() => {});
  await m.p.getByRole('heading', { level: 1, name: owner.name }).waitFor();
  await noHScroll(m.p, 'member 390'); await shot('S3-member-390', m.p);
  ok((await anonCtx.request.get(`${B}/sign-in?next=https://evil.example`)).status() === 200, 'sign-in with bad next');

  // Hidden → not available for everyone except the owner
  await p.getByRole('listitem').filter({ hasText: 'Who can see it' }).getByRole('button', { name: 'Change' }).click();
  await p.getByText('Hidden', { exact: true }).click(); await p.getByText('Your Passport is hidden').first().waitFor();
  await a.goto(`${B}/p/${slug}`); await a.getByRole('heading', { name: 'This Passport is not available' }).waitFor();
  ok((await anonCtx.request.get(`${B}/p/${slug}/pdf`)).status() === 404, 'pdf of hidden passport');
  await shot('S2Pr-not-available', a);
  await p.getByRole('listitem').filter({ hasText: 'Who can see it' }).getByRole('button', { name: 'Change' }).click();
  await p.getByText('Anyone with the link or QR', { exact: true }).click(); await p.getByText('Anyone with the link can open your Passport').waitFor();

  // Signed-in members do not see the register link.
  { const mp = await ctx.newPage(); await mp.goto(`${B}/p/${slug}`); ok((await mp.locator('[data-join-cta]').count()) === 0, 'no register link for members'); await mp.close(); }
  await p.getByRole('button', { name: 'Share', exact: true }).click();

  // Regenerate link (destructive confirm) → old link not available
  await p.getByRole('dialog', { name: 'Share your Passport' }).getByRole('button', { name: 'Regenerate link…' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Regenerate link' }).click();
  await p.getByText('New link created').waitFor();
  const slug2 = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  ok(slug2 !== slug, 'slug changed');
  ok((await anonCtx.request.get(`${B}/api/passport/${slug}`)).status() === 404, 'old link still works');
  const mail = await db.emailLog.findFirst({ where: { memberId: owner.id, template: 'passportQr' }, orderBy: { createdAt: 'desc' } });
  ok(mail, 'passportQr email not queued');
  slug = slug2;
  console.log('gates / regenerate OK');

  // Mobile (390): hub, configure, PDF settings first
  const mob = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() }); const mp = await mob.newPage();
  mp.on('pageerror', (e) => errs.push(e.message));
  for (const [route, name] of [['/passport', 'S0-hub-390'], ['/passport/configure', 'S1-configure-390'], ['/passport/pdf', 'S6-pdf-390']]) {
    await mp.goto(`${B}${route}`); await mp.waitForLoadState('networkidle'); await noHScroll(mp, route); await shot(name, mp);
  }
  console.log('mobile OK');
  ok(!errs.length, 'page errors: ' + errs.join(' | '));
  await b.close(); await db.$disconnect();
  console.log('PASSPORT UI PASS');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
