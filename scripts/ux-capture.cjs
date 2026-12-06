// Member portal UX capture: signs in as a member, visits every main member route at the given widths,
// saves a screenshot per route/width and prints layout metrics (page height, used content width,
// horizontal overflow, actions above the fold). Used for the before/after audit in docs/MEMBER_PORTAL_*.
// Usage: node scripts/ux-capture.cjs <outdir> <label> [mobile=9876500013] [widths=1440,390]
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE_URL || 'http://localhost:3000';
const [out, label = 'shot', mobile = '9876500013', widthsArg = '1440,390'] = process.argv.slice(2);
const widths = widthsArg.split(',').map(Number);
const ROUTES = [
  '/dashboard', '/profile', '/profile/completion', '/biz-connect', '/chapters', '/growth-tracker', '/requirements', '/partnerships',
  '/businesses', '/presence', '/networking', '/community', '/opportunities', '/innovation-hub', '/marketplace', '/referrals',
  '/invoices', '/meetings', '/visitors', '/connections', '/passport', '/messages', '/enquiries', '/notifications', '/support',
  '/settings', '/verification', '/settings/privacy',
];

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));
  const rows = [];
  const errs = [];
  p.on('pageerror', (e) => errs.push(`${p.url()} ${e.message}`));
  for (const w of widths) {
    await p.setViewportSize({ width: w, height: w < 800 ? 844 : 900 });
    for (const r of ROUTES) {
      const res = await p.goto(B + r, { waitUntil: 'networkidle' });
      await p.waitForTimeout(250);
      const m = await p.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        const mr = main.getBoundingClientRect();
        const kids = [...main.querySelectorAll(':scope > *, :scope > * > *')].map((e) => e.getBoundingClientRect()).filter((x) => x.width > 0 && x.height > 0);
        const right = Math.max(...kids.map((x) => x.right), mr.left), left = Math.min(...kids.map((x) => x.left), mr.right);
        const avail = window.innerWidth - (document.querySelector('aside')?.getBoundingClientRect().width || 0);
        const fold = window.innerHeight;
        const actions = [...document.querySelectorAll('main a[href], main button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.top < fold && r.bottom > 0; }).length;
        return {
          h1: document.querySelector('main h1, h1')?.textContent?.trim().slice(0, 40) ?? '',
          height: document.documentElement.scrollHeight, contentW: Math.round(right - left), avail: Math.round(avail),
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1, actions,
        };
      });
      const name = `${r.replace(/\//g, '_').replace(/^_/, '') || 'root'}-${w}`;
      await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 55, fullPage: w >= 800 ? false : false });
      rows.push({ route: r, w, status: res.status(), ...m, usedPct: Math.round((100 * m.contentW) / m.avail) });
    }
  }
  fs.writeFileSync(`${out}/${label}-metrics.json`, JSON.stringify({ rows, errs }, null, 1));
  console.log('route'.padEnd(22), 'w'.padStart(5), 'st', 'height'.padStart(6), 'used%'.padStart(5), 'acts', 'ovf', 'h1');
  for (const x of rows) console.log(x.route.padEnd(22), String(x.w).padStart(5), x.status, String(x.height).padStart(6), String(x.usedPct).padStart(5), String(x.actions).padStart(4), x.overflow ? 'Y' : '-', x.h1);
  if (errs.length) console.log('PAGE ERRORS', errs);
  await b.close();
})();
