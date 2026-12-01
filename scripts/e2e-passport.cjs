// Passport back-end over HTTP: audience filtering, members-only, hidden, revoke, QR, auth/CSRF.
// Needs members 9876500011 (owner, onboarded) and 9876500013 (another registered member).
const { chromium } = require('playwright');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const b = await chromium.launch();
  const signIn = async (mobile) => {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return ctx.request;
  };
  const owner = await signIn('9876500011'), other = await signIn('9876500013');
  const anon = (await b.newContext()).request;
  const post = (body) => owner.post(`${B}/api/passport/me`, { data: body, headers: { origin: B } });

  const me = await owner.get(`${B}/api/passport/me`); ok(me.status() === 200, 'hub ' + me.status());
  const { hub, config } = await me.json(); const slug = hub.view.slug;
  ok(/^[a-z0-9-]+-[a-z0-9]{6}$/.test(slug), 'slug ' + slug); ok(hub.view.qrSvg.startsWith('<svg'), 'qr svg');
  ok(config.sections.length === 11, 'config sections');
  await post({ action: 'audience', audience: 'public' }); await post({ action: 'status', status: 'live' });

  const banned = /"(dob|gender|father\w*|mother\w*|community\w*|aadhaar\w*|street|area|pin|mobile|email|salary|docs)"\s*:|9876500011|lakshmi\.new@/i;
  const pub = await anon.get(`${B}/api/passport/${slug}`); ok(pub.status() === 200, 'public ' + pub.status());
  const pubTxt = await pub.text(); ok(!banned.test(pubTxt), 'public view leaked: ' + pubTxt.match(banned));
  const pv = JSON.parse(pubTxt).view; ok(pv.audience === 'public' && !pv.membersOnly, 'public audience');
  const mem = await (await other.get(`${B}/api/passport/${slug}`)).text(); ok(!banned.test(mem), 'member view leaked');
  ok(JSON.parse(mem).view.audience === 'member', 'member audience');
  console.log('views OK', pv.sections.join(','), '| headline:', pv.person.headline);

  await post({ action: 'audience', audience: 'members' });
  ok((await anon.get(`${B}/api/passport/${slug}`)).status() === 403, 'members-only anon');
  ok((await other.get(`${B}/api/passport/${slug}`)).status() === 200, 'members-only member');
  await post({ action: 'audience', audience: 'public' });

  await post({ action: 'status', status: 'hidden' });
  ok((await anon.get(`${B}/api/passport/${slug}`)).status() === 404, 'hidden anon');
  ok((await other.get(`${B}/api/passport/${slug}`)).status() === 404, 'hidden member');
  ok((await owner.get(`${B}/api/passport/${slug}`)).status() === 200, 'hidden owner preview');
  await post({ action: 'status', status: 'live' });

  const cfg = await post({ action: 'config', config: { leadWith: 'nope', sections: [{ key: 'services', on: false }, { key: 'evil', on: true }] } });
  ok(cfg.status() === 200, 'config save');
  await post({ action: 'config', config: { leadWith: '', sections: [] } });

  const rg = await (await post({ action: 'regenerate' })).json(); const slug2 = rg.link.split('/').pop();
  ok(slug2 !== slug, 'new slug');
  ok((await anon.get(`${B}/api/passport/${slug}`)).status() === 404, 'old link revoked');
  ok((await anon.get(`${B}/api/passport/${slug2}`)).status() === 200, 'new link works');
  console.log('members-only / hidden / revoke OK');

  const svg = await owner.get(`${B}/api/passport/qr`); ok(svg.headers()['content-type'].includes('svg') && (await svg.text()).startsWith('<svg'), 'qr svg dl');
  const png = await owner.get(`${B}/api/passport/qr?format=png`); ok(png.headers()['content-type'] === 'image/png' && (await png.body()).length > 500, 'qr png dl');
  ok((await anon.get(`${B}/api/passport/qr`)).status() === 401, 'qr anon');
  ok((await anon.get(`${B}/api/passport/me`)).status() === 401, 'me anon');
  ok((await owner.post(`${B}/api/passport/me`, { data: { action: 'regenerate' }, headers: { origin: 'https://evil.example' } })).status() === 403, 'csrf');
  ok((await anon.get(`${B}/api/passport/..%2Fetc`)).status() === 404, 'bad slug');
  console.log('QR / auth / CSRF OK');
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
