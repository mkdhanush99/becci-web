// Visual QA of member + flow routes after the unified design rollout: screenshots and horizontal-overflow check.
// Usage: SIZES=1440x900,390x844 node scripts/shots-rollout.cjs <outdir>
const { chromium } = require("playwright");
const fs = require("node:fs");
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const B = "http://localhost:3000";
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", "9876500013");
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL((u) => !u.pathname.includes("verify-otp"));
  const st = await ctx.storageState(); const errs = [];
  const routes = (process.env.ROUTES || "/onboarding/aspirations,/onboarding/business,/onboarding/verify,/app,/messages,/chapters,/passport,/biz-connect,/networking,/referrals,/growth-tracker,/marketplace,/partnerships,/meetings,/invoices,/notifications,/support,/profile,/settings,/businesses,/requirements,/community,/verification,/opportunities").split(",");
  for (const [w, h] of (process.env.SIZES || "1440x900,390x844").split(",").map((s) => s.split("x").map(Number))) {
    const c = await b.newContext({ viewport: { width: w, height: h }, storageState: st, reducedMotion: "reduce" }); const q = await c.newPage();
    q.on("pageerror", (e) => errs.push(`${q.url()}: ${e.message}`));
    for (const r of routes) {
      const res = await q.goto(B + r); await q.waitForLoadState("networkidle").catch(() => {});
      if (res && res.status() >= 500) errs.push(`${r} ${res.status()} at ${w}`);
      const sw = await q.evaluate(() => document.documentElement.scrollWidth); if (sw > w + 1) errs.push(`${r} overflows ${sw} at ${w}`);
      await q.screenshot({ path: `${out}/${r.replace(/[/:?=&]/g, "_")}-${w}.png` });
    }
    await c.close();
  }
  await b.close(); console.log(errs.length ? errs.join("\n") : "rollout shots OK");
})();
