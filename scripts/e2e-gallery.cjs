// L1/L2 gallery + I1 documents end to end. Needs 9876500011 with a business (run e2e-business first) and 9876500013.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const biz = await db.business.findFirst({ where: { memberId: owner.id, archivedAt: null }, orderBy: { primary: 'desc' } });
  ok(biz, 'no business — run scripts/e2e-business.cjs first');
  const d = JSON.parse(biz.data); delete d.albums; delete d.documents;
  await db.business.update({ where: { id: biz.id }, data: { data: JSON.stringify(d) } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013'] } } });
  const b = await chromium.launch();
  const signIn = async (mobile, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return { ctx, p, errs };
  };
  const { ctx, p, errs } = await signIn('9876500011', { width: 1440, height: 1024 });
  global.__p = p;
  const G = `${B}/businesses/${biz.id}/gallery`;

  // L1
  await p.goto(G); await p.getByText('No photos yet').waitFor();
  for (const a of ['Products', 'Facilities', 'Events', 'Awards']) await p.getByRole('button', { name: `${a} (0)` }).waitFor();
  await p.getByRole('button', { name: 'Products (0)' }).click();
  await p.getByLabel('Upload photos').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG },
    { name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]) },
  ]);
  await p.getByText('File is over 5 MB.').waitFor();
  await p.getByRole('button', { name: 'Products (2)' }).waitFor();
  await p.screenshot({ path: `${out}/L1-desktop.png`, fullPage: true });
  ok(await p.locator('li img').count() === 2, 'two photos expected');
  await p.locator('li').filter({ has: p.locator('img') }).first().getByRole('button', { name: /^Public/ }).click();
  await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await p.getByRole('button', { name: /BECCI members/ }).first().waitFor();
  console.log('L1 OK');

  // L2
  await p.getByRole('link', { name: 'Edit album, captions and video' }).click(); await p.waitForURL('**/gallery/products');
  await p.fill('#name', 'Pickles'); await p.fill('#caption', 'Gongura pickle, 500 g jar');
  await p.fill('#video', 'https://evil.example/watch?v=abc'); await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('Enter a YouTube video link').first().waitFor();
  await p.fill('#video', 'https://youtu.be/dQw4w9WgXcQ'); await p.screenshot({ path: `${out}/L2-desktop.png`, fullPage: true });
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(G);
  await p.getByRole('button', { name: 'Pickles (2)' }).waitFor(); await p.getByText('Gongura pickle, 500 g jar').waitFor();
  const saved = JSON.parse((await db.business.findUnique({ where: { id: biz.id } })).data).albums.find((a) => a.id === 'products');
  ok(saved.video === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video not normalised: ' + saved.video);
  // New album + delete
  await p.getByRole('button', { name: 'New album' }).click(); await p.waitForURL(/\/gallery\/[a-f0-9]{12}$/);
  await p.getByRole('button', { name: 'Delete album' }).click(); await p.getByRole('alertdialog').getByRole('button', { name: 'Delete album' }).click();
  await p.waitForURL(G); ok(await p.getByRole('button', { name: /New album/ }).count() === 1, 'album page');
  console.log('L2 OK');

  // I1
  const Dd = `${B}/businesses/${biz.id}/documents`;
  await p.goto(Dd); await p.getByText('No documents yet').waitFor();
  await p.getByLabel('Add document').setInputFiles({ name: 'Brochure.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('x') });
  await p.getByText('Brochure.docx could not be added').waitFor();
  await p.getByLabel('Add document').setInputFiles({ name: 'Price list 2026.pdf', mimeType: 'application/pdf', buffer: PDF });
  await p.getByRole('link', { name: 'Price list 2026.pdf' }).waitFor();
  await p.getByRole('button', { name: 'Add a link instead' }).click(); await p.fill('#doc-title', 'Rate card'); await p.fill('#doc-url', 'javascript:alert(1)');
  await p.getByRole('dialog').getByRole('button', { name: 'Add link' }).click(); await p.getByText('Enter a valid link').waitFor();
  await p.fill('#doc-url', 'example.in/rate-card'); await p.getByRole('dialog').getByRole('button', { name: 'Add link' }).click();
  await p.getByRole('link', { name: 'Rate card' }).waitFor();
  await p.screenshot({ path: `${out}/I1-desktop.png`, fullPage: true });
  const pdfHref = await p.getByRole('link', { name: 'Price list 2026.pdf' }).getAttribute('href');
  const own = await ctx.request.get(B + pdfHref); ok(own.status() === 200 && own.headers()['content-type'] === 'application/pdf', 'owner PDF preview');
  await p.getByRole('button', { name: 'More actions for Rate card' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await p.waitForFunction(() => !document.body.innerText.includes('example.in/rate-card'));
  console.log('I1 OK');

  // Ownership: another member cannot open the pages, photos or PDF
  const other = await signIn('9876500013', { width: 1280, height: 900 });
  ok((await other.p.goto(G)).status() === 404, 'other member opened gallery');
  ok((await other.p.goto(Dd)).status() === 404, 'other member opened documents');
  ok((await other.ctx.request.get(B + pdfHref)).status() === 404, 'other member read PDF');
  ok((await (await b.newContext()).request.get(B + pdfHref)).status() === 401, 'anonymous read PDF');
  await other.ctx.close();
  // Anonymous upload of a gallery photo is refused
  const anonUp = await (await b.newContext()).request.post(`${B}/api/upload`, { multipart: { kind: 'gallery_photo', file: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } });
  ok(anonUp.status() === 401, 'anonymous gallery upload allowed: ' + anonUp.status());
  console.log('ownership OK');

  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['L1-mobile', ''], ['L2-mobile', '/products']]) {
    await m.p.goto(G + path); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  await m.p.goto(Dd); await m.p.waitForLoadState('networkidle');
  ok(await m.p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'I1 mobile horizontal scroll');
  await m.p.screenshot({ path: `${out}/I1-mobile.png`, fullPage: true });
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => { console.error('FAIL', e.message.split('\n')[0]); try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL.png', fullPage: true }); } catch {} process.exit(1); });
