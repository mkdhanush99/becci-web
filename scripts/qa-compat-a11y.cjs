// Multi-Viewport & Accessibility Compatibility Audit across public, member, and admin routes.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";

async function signIn(b, mobile, vp, expectUrl) {
  const ctx = await b.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const pageErrors = [];
  p.on("pageerror", (e) => pageErrors.push(e.message));
  await p.goto(`${B}/sign-in`);
  await p.waitForLoadState("networkidle");
  await p.fill("#mobile", mobile);
  await p.getByRole("button", { name: "Send code" }).click();
  await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234");
  await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL(expectUrl);
  return { ctx, p, pageErrors };
}

(async () => {
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: { in: ["9876500011", "9999999999"] } } });

  const viewports = [
    { name: "desktop-1440", width: 1440, height: 1024 },
    { name: "laptop-1280", width: 1280, height: 800 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "mobile-360", width: 360, height: 800 },
  ];

  const memberRoutes = [
    "/dashboard", "/biz-connect", "/growth-tracker", "/profile", "/businesses",
    "/connections", "/referrals", "/meetings", "/visitors", "/notifications", "/support", "/settings", "/settings/privacy",
  ];
  const adminRoutes = [
    "/admin", "/admin/referrals", "/admin/meetings", "/admin/visitors", "/admin/requests", "/admin/reports", "/admin/audit",
  ];
  const publicRoutes = ["/", "/schemes", "/events", "/sign-in", "/account-recovery"];

  const auditPage = async (ctx, route, vpName, role) => {
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    try {
      const res = await p.goto(`${B}${route}`, { waitUntil: "commit", timeout: 45000 });
      await p.waitForSelector("main, h1, form", { timeout: 25000 }).catch(() => {});
      await p.waitForTimeout(250);
      const m = await p.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
        h1: document.querySelectorAll("h1").length,
        unlabeledInputs: [...document.querySelectorAll("input,select,textarea")].filter((el) => {
          if (el.type === "hidden") return false;
          const id = el.getAttribute("id");
          const hasLabel = id && document.querySelector(`label[for="${id}"]`);
          const aria = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label");
          return !hasLabel && !aria;
        }).length,
        imgNoAlt: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
        focusable: document.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])").length,
      }));
      await p.close();
      return { vp: vpName, role, route, status: res?.status() ?? 0, overflow: m.sw > m.cw ? m.sw - m.cw : 0, h1: m.h1, unlabeledInputs: m.unlabeledInputs, imgNoAlt: m.imgNoAlt, focusable: m.focusable, pageErrors: errs.length, crash: false };
    } catch (e) {
      await p.close().catch(() => {});
      return { vp: vpName, role, route, status: 0, overflow: 0, h1: 0, unlabeledInputs: 0, imgNoAlt: 0, focusable: 0, pageErrors: errs.length, crash: String(e.message || e).split("\n")[0] };
    }
  };

  const report = [];

  for (const vp of viewports) {
    const b = await chromium.launch({ args: ["--disable-dev-shm-usage", "--disable-gpu"] });
    const pubCtx = await b.newContext({ viewport: { width: vp.width, height: vp.height } });
    for (const r of publicRoutes) report.push(await auditPage(pubCtx, r, vp.name, "public"));
    await pubCtx.close();

    const mem = await signIn(b, "9876500011", { width: vp.width, height: vp.height }, "**/dashboard");
    await mem.p.close();
    for (const r of memberRoutes) report.push(await auditPage(mem.ctx, r, vp.name, "member"));
    await mem.ctx.close();

    if (vp.name === "desktop-1440" || vp.name === "mobile-390") {
      const adm = await signIn(b, "9999999999", { width: vp.width, height: vp.height }, "**/admin");
      await adm.p.close();
      for (const r of adminRoutes) report.push(await auditPage(adm.ctx, r, vp.name, "admin"));
      await adm.ctx.close();
    }
    await b.close();
  }

  console.log(JSON.stringify(report, null, 2));
  await db.$disconnect();
})().catch((e) => {
  console.error("COMPAT_FAIL:", e.message);
  process.exit(1);
});
