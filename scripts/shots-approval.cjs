// Screenshots of the three approval screens at desktop and mobile widths.
// Usage: node scripts/shots-approval.cjs <outdir> [label]
const { chromium } = require("playwright");
const fs = require("node:fs");
(async () => {
  const out = process.argv[2]; const tag = process.argv[3] || "s"; fs.mkdirSync(out, { recursive: true });
  const B = "http://localhost:3000";
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", "9876500013");
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL((u) => !u.pathname.includes("verify-otp"));
  const st = await ctx.storageState();
  const pages = [["onboarding", "/onboarding/profession"], ["dashboard", "/dashboard"], ["scheme", "/opportunities/scheme:2"]];
  const sizes = (process.env.SIZES || "1440x900,390x844").split(",").map((s) => s.split("x").map(Number));
  for (const [w, h] of sizes) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, storageState: st, reducedMotion: "reduce" }); const q = await c.newPage();
    q.on("pageerror", (e) => errs.push(e.message));
    for (const [n, u] of pages) {
      await q.goto(B + u); await q.waitForLoadState("networkidle"); await q.waitForTimeout(400);
      const sw = await q.evaluate(() => document.documentElement.scrollWidth); if (sw > w) errs.push(`${u} overflows ${sw} at ${w}`);
      await q.screenshot({ path: `${out}/${tag}-${n}-${w}.png`, fullPage: process.env.FULL === "1" });
      if (n === "onboarding") { // selected state: two roles, one primary, next questions revealed (client state only, nothing saved)
        for (const r of [/Business owner/, /Student/]) { const cb = q.getByRole("checkbox", { name: r }); if (await cb.getAttribute("aria-checked") !== "true") await cb.click(); }
        await q.waitForTimeout(450);
        await q.screenshot({ path: `${out}/${tag}-${n}-selected-${w}.png`, fullPage: process.env.FULL === "1" });
      }
    }
    await c.close();
  }
  await b.close(); console.log(errs.length ? errs.join("\n") : "approval shots OK");
})();
