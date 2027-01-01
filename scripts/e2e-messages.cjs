// Direct messages end to end: start from Connections, online status, typing, sent/delivered/seen ticks,
// live delivery without reload, unread badge, push (capture), read receipts off, last seen off, report, block,
// connections-only, auth/origin checks, audit, phone layout.
// Needs members 9876500011 and 9876500013 and a server started with
// ALLOW_TEST_OTP=true PUSH_TRANSPORT=capture PUSH_CAPTURE_DIR=<dir>.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const PUSH = process.env.PUSH_CAPTURE_DIR || '/tmp/becci-push';

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const m1 = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const m2 = await db.member.findUnique({ where: { mobile: '9876500013' } });
  ok(m1 && m2, 'missing test members');
  const [aId, bId] = [m1.id, m2.id].sort();
  await db.conversation.deleteMany({ where: { aId, bId } });
  await db.pushSubscription.deleteMany({ where: { memberId: { in: [m1.id, m2.id] } } });
  await db.member.updateMany({ where: { id: { in: [m1.id, m2.id] } }, data: { dmShowPresence: true, dmReceipts: true, lastActiveAt: null } });
  await db.moderationCase.deleteMany({ where: { itemRef: { startsWith: 'dm:' } } });
  // Start with no unread notifications (e.g. a birthday card from another suite), so the badge checks see only this chat.
  await db.notification.updateMany({ where: { memberId: { in: [m1.id, m2.id] }, readAt: null }, data: { readAt: new Date() } });
  await db.otp.deleteMany({ where: { mobile: { in: [m1.mobile, m2.mobile] } } });
  const conn = { OR: [{ fromId: m1.id, toId: m2.id }, { fromId: m2.id, toId: m1.id }] };
  if (!(await db.contactRequest.findFirst({ where: { status: 'approved', ...conn } })))
    await db.contactRequest.create({ data: { fromId: m1.id, toId: m2.id, status: 'approved', expiresAt: new Date(Date.now() + 30 * 864e5), decidedAt: new Date() } });
  fs.rmSync(PUSH, { recursive: true, force: true });
  const pushes = (memberId) => (fs.existsSync(PUSH) ? fs.readdirSync(PUSH).map((f) => JSON.parse(fs.readFileSync(`${PUSH}/${f}`, 'utf8'))).filter((x) => x.memberId === memberId) : []);
  const since = new Date();

  const b = await chromium.launch();
  const errs = [];
  const signIn = async (mobile, vp = { width: 1440, height: 1000 }) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
    return { ctx, p };
  };
  const dlg = (p) => p.locator('[role=dialog],[role=alertdialog]');
  const header = (p) => p.locator('section[aria-label="Chat"] header');
  const lastTick = (p) => p.locator('[data-msg=mine] [data-tick]').last();
  try {
    // 0. Signed-out and cross-site requests are refused.
    const anon = await (await b.newContext()).request;
    ok((await anon.get(`${B}/api/dm/inbox`)).status() === 401, 'inbox open without session');
    ok((await anon.get(`${B}/api/dm/sync?c=x`)).status() === 401, 'sync open without session');

    const a = await signIn(m1.mobile);
    const c = await signIn(m2.mobile, { width: 390, height: 844 });
    ok((await c.ctx.request.post(`${B}/api/push`, { headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, data: {} })).status() === 403, 'cross-site push subscribe allowed');

    // 1. Start a chat from Connections.
    await a.p.goto(`${B}/connections`);
    await a.p.locator('a[href^="/messages?to="]', { hasText: 'Message' }).first().waitFor();
    await a.p.locator(`a[href="/messages?to=${m2.id}"]`).click();
    await a.p.waitForURL('**/messages?c=**');
    await a.p.getByText('Say hello to Priya').waitFor();
    const conv = await db.conversation.findUnique({ where: { aId_bId: { aId, bId } } });
    ok(conv, 'conversation not created');

    // 2. Priya is on her dashboard → Lakshmi sees her online.
    await header(a.p).getByText('Online').waitFor();
    console.log('start chat + online OK');

    // 3. Priya's phone subscribes to push (browser subscription simulated; keys are the browser's public keys).
    const sub = { endpoint: 'https://push.example.com/send/abc123', keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } };
    const sr = await c.p.evaluate(async (s) => (await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s) })).status, sub);
    ok(sr === 200, `push subscribe failed ${sr}`);
    const bad = await c.p.evaluate(async () => (await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: 'http://insecure.example', keys: { p256dh: 'x', auth: 'y' } }) })).status);
    ok(bad === 400, 'insecure push endpoint accepted');

    // 4. Lakshmi types key by key and sends with Enter → delivered (Priya online) + push + notification, no text leaked.
    await a.p.locator('#dm-input').click();
    await a.p.keyboard.type('Hello Priya, are you free to talk packaging?', { delay: 12 });
    ok((await a.p.inputValue('#dm-input')) === 'Hello Priya, are you free to talk packaging?', 'typing lost characters');
    await a.p.keyboard.press('Enter');
    await a.p.locator('[data-msg=mine]', { hasText: 'Hello Priya' }).waitFor();
    ok((await a.p.inputValue('#dm-input')) === '', 'composer not cleared');
    await a.p.locator('[data-msg=mine] [data-tick=delivered]').last().waitFor();
    const p1 = pushes(m2.id);
    ok(p1.length === 1 && p1[0].title === 'Lakshmi Murthy' && p1[0].body === 'New message' && p1[0].url === `/messages?c=${conv.id}`, `push wrong ${JSON.stringify(p1)}`);
    ok(!JSON.stringify(p1).includes('packaging'), 'push leaked message text');
    ok(await db.notification.findFirst({ where: { memberId: m2.id, link: `/messages?c=${conv.id}`, createdAt: { gte: since } } }), 'no in-app notification');
    // Second message while unread → push says 2 new, still one in-app notification.
    await a.p.locator('#dm-input').fill('Sharing the price sheet next.');
    await a.p.keyboard.press('Enter');
    await a.p.locator('[data-msg=mine]', { hasText: 'price sheet' }).waitFor();
    await new Promise((r) => setTimeout(r, 500));
    ok(pushes(m2.id).some((x) => x.body === '2 new messages'), 'second push not counted');
    ok((await db.notification.count({ where: { memberId: m2.id, link: `/messages?c=${conv.id}`, createdAt: { gte: since } } })) === 1, 'notification spam');
    console.log('send + delivered + push OK');

    // 5. Unread badge on Priya's phone header.
    await c.p.reload();
    await c.p.locator('nav[aria-label="Member"] [data-unread="2"]').last().waitFor(); // unread count on the mobile "More" tab
    console.log('unread badge OK');

    // 6. Priya opens the chat → Lakshmi's ticks turn gold (seen) without reloading.
    await c.p.getByRole('button', { name: 'More' }).click(); await c.p.getByRole('dialog', { name: 'More' }).getByRole('link', { name: /^Messages/ }).click();
    await c.p.waitForURL('**/messages');
    await c.p.locator('[data-chat="Lakshmi Murthy"]').click();
    await c.p.locator('[data-msg=theirs]', { hasText: 'Hello Priya' }).waitFor();
    await lastTick(a.p).and(a.p.locator('[data-tick=seen]')).waitFor();
    ok(!(await db.notification.findFirst({ where: { memberId: m2.id, link: `/messages?c=${conv.id}`, readAt: null } })), 'notification not cleared on read');
    await c.p.locator('nav[aria-label="Member"] [data-unread]').last().waitFor({ state: 'detached' });
    console.log('seen + badge cleared OK');

    // 7. Priya types → Lakshmi sees "typing…"; Priya sends → appears live; Lakshmi is viewing so no push to her.
    await c.p.locator('#dm-input').click();
    await c.p.keyboard.type('Yes! Call me at 4', { delay: 20 });
    await header(a.p).getByText('typing…').waitFor();
    await a.p.locator('[aria-label="Priya Rao is typing"]').waitFor();
    await c.p.keyboard.press('Shift+Enter'); await c.p.keyboard.type('or tomorrow morning');
    await c.p.getByRole('button', { name: 'Send' }).click();
    await a.p.locator('[data-msg=theirs]', { hasText: 'or tomorrow morning' }).waitFor();
    ok((await a.p.locator('[data-msg=theirs]').last().innerText()).includes('Yes! Call me at 4\nor tomorrow morning'), 'line break lost');
    await header(a.p).getByText('typing…').waitFor({ state: 'detached' });
    ok(pushes(m1.id).length === 0, 'pushed while chat open');
    await c.p.screenshot({ path: `${out}/dm-mobile-thread.png` });
    await a.p.evaluate(() => window.scrollTo(0, 0));
    await a.p.screenshot({ path: `${out}/dm-desktop.png` });
    console.log('typing + live reply OK');

    // 8. Priya turns read receipts off → Lakshmi's next message stays "delivered" after Priya reads it.
    await c.p.getByRole('button', { name: 'Back to chats' }).click();
    await c.p.getByRole('button', { name: 'Chat settings' }).click();
    await dlg(c.p).getByText('Read receipts', { exact: true }).click();
    await dlg(c.p).getByRole('button', { name: 'Save' }).click();
    await c.p.getByText('Chat settings saved').waitFor();
    ok((await db.member.findUnique({ where: { id: m2.id } })).dmReceipts === false, 'receipts setting not saved');
    await c.p.locator('[data-chat="Lakshmi Murthy"]').click();
    await a.p.locator('#dm-input').fill('Great, talk at 4.');
    await a.p.keyboard.press('Enter');
    await c.p.locator('[data-msg=theirs]', { hasText: 'talk at 4' }).waitFor();
    await new Promise((r) => setTimeout(r, 4500));
    ok((await db.message.findFirst({ where: { body: 'Great, talk at 4.' } })).readAt, 'not marked read on server');
    ok((await lastTick(a.p).getAttribute('data-tick')) === 'delivered', 'seen shown although receipts off');
    ok((await a.p.locator('[data-tick=seen]').count()) === 0, 'older seen ticks still shown with receipts off');
    await db.member.update({ where: { id: m2.id }, data: { dmReceipts: true } });
    console.log('read receipts off OK');

    // 9. Lakshmi hides online/last seen → neither sees the other's.
    await a.p.getByRole('button', { name: 'Chat settings' }).click();
    await dlg(a.p).getByText("Show when I'm online and last seen", { exact: true }).click();
    await dlg(a.p).getByRole('button', { name: 'Save' }).click();
    await a.p.getByText('Chat settings saved').waitFor();
    await header(c.p).getByText('Online').waitFor({ state: 'detached' });
    await header(a.p).getByText('Online').waitFor({ state: 'detached' });
    await db.member.update({ where: { id: m1.id }, data: { dmShowPresence: true, lastActiveAt: new Date(Date.now() - 3 * 3600e3) } });
    console.log('last seen off OK');

    // 10. Last seen label once Lakshmi goes quiet (shown in IST).
    await a.p.goto('about:blank');
    await db.member.update({ where: { id: m1.id }, data: { lastActiveAt: new Date(Date.now() - 3 * 3600e3) } });
    await header(c.p).getByText(/^Last seen (today|yesterday) at \d{1,2}:\d{2} (am|pm)$/).waitFor();
    console.log('last seen label OK');

    // 11. Priya reports a message.
    await c.p.locator('[data-msg=theirs]', { hasText: 'Hello Priya' }).hover();
    await c.p.locator('[data-msg=theirs]', { hasText: 'Hello Priya' }).getByRole('button', { name: 'Report message' }).click();
    await dlg(c.p).getByRole('button', { name: 'Report' }).click();
    await dlg(c.p).getByText('Tell us briefly').waitFor();
    await c.p.fill('#dm-report', 'Unsolicited sales pitch');
    await dlg(c.p).getByRole('button', { name: 'Report' }).click();
    await c.p.getByText('Reported. Our team will review it.').waitFor();
    const mc = await db.moderationCase.findFirst({ where: { itemRef: { startsWith: 'dm:' }, reporterId: m2.id } });
    ok(mc && mc.memberId === m1.id && mc.status === 'open', 'report not stored');
    console.log('report OK');

    // 12. Priya blocks Lakshmi → Lakshmi cannot send; unblock restores.
    await c.p.getByRole('button', { name: 'Chat options' }).click();
    await c.p.getByRole('menuitem', { name: /Block Lakshmi/ }).click();
    await dlg(c.p).getByRole('button', { name: 'Block' }).click();
    await c.p.getByText('You blocked this member. Unblock to send messages.').waitFor();
    await a.p.goto(`${B}/messages?c=${conv.id}`);
    await a.p.getByText("You can't send messages in this chat.").waitFor();
    ok((await a.p.locator('#dm-input').count()) === 0, 'composer shown while blocked');
    await c.p.getByRole('button', { name: 'Chat options' }).click();
    await c.p.getByRole('menuitem', { name: /Unblock Lakshmi/ }).click();
    await c.p.getByText('Lakshmi Murthy unblocked').waitFor();
    await a.p.locator('#dm-input').waitFor();
    console.log('block + unblock OK');

    // 13. Connection removed → no new messages, history kept.
    await db.contactRequest.updateMany({ where: { status: 'approved', ...conn }, data: { status: 'revoked' } });
    await a.p.reload();
    await a.p.getByText('You can message only members you are connected with.').waitFor();
    await a.p.locator('[data-msg=mine]', { hasText: 'Hello Priya' }).waitFor();
    await db.contactRequest.updateMany({ where: { status: 'revoked', ...conn }, data: { status: 'approved' } });
    console.log('connections only OK');

    // 14. Audit trail.
    for (const act of ['dm.block', 'dm.unblock', 'dm.report', 'dm.settings', 'push.subscribe'])
      ok(await db.auditLog.findFirst({ where: { action: act, at: { gte: since } } }), `missing audit ${act}`);
    console.log('audit OK');

    // 15. Phone layout: list and thread fit 390px.
    await c.p.goto(`${B}/messages`);
    await c.p.locator('[data-chat="Lakshmi Murthy"]').waitFor();
    ok(await c.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal scroll on phone list');
    await c.p.screenshot({ path: `${out}/dm-mobile-list.png` });
    await c.p.locator('[data-chat="Lakshmi Murthy"]').click();
    await c.p.locator('#dm-input').waitFor();
    ok(await c.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal scroll on phone thread');
    const box = await c.p.locator('#dm-input').boundingBox();
    ok(box && box.y + box.height <= 844 - 64, 'composer hidden behind tab bar');
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('mobile OK');
    console.log('MESSAGES PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
