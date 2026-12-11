// Viewport and accessibility sweep for the growth features at 1440, 1280, 1024, 768, 390 and 360 wide.
// For each page: no horizontal page scroll, no page errors, and no serious or critical axe-core violations inside the
// feature's own content. Run after `KEEP=1 node scripts/e2e-journey.cjs`, which leaves real journey records to show.
// Usage: node scripts/e2e-growth-sweep.cjs <outdir>
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, session, cleanGrowth } = require("./e2e-growth-lib.cjs");
const AXE = require.resolve("axe-core/axe.min.js");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-sweep"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = []; const problems = [];
  const login = session(b, errors);
  const seller = await db.member.findUnique({ where: { mobile: quickMobile("gx1") } });
  const opp = await db.opportunity.findFirst({ where: { title: "Bulk supply of packaged turmeric for a retail chain" } });
  const con = await db.consortium.findFirst({ where: { leadId: seller.id } });
  const out1 = await db.businessOutcome.findFirst({ where: { memberId: seller.id } });
  ok(opp && con && out1, "run KEEP=1 node scripts/e2e-journey.cjs first");
  const member = ["/exchange", `/exchange/${opp.id}`, "/exchange/new", "/consortiums?tab=mine", `/consortiums/${con.id}`, "/consortiums/new", "/impact", `/impact/${out1.id}`, "/impact/new"];
  const admin = ["/admin/exchange", `/admin/exchange/${opp.id}`, "/admin/consortiums", `/admin/consortiums/${con.id}`, "/admin/business-impact", "/admin/business-impact?view=queue", `/admin/business-impact/${out1.id}`];
  const widths = [1440, 1280, 1024, 768, 390, 360];
  let n = 0;
  for (const w of widths) {
    const vp = { width: w, height: w < 500 ? 844 : 900 };
    const m = await login("gx1", vp), a = await login("gsup", vp);
    for (const [p, list, scope] of [[m, member, "#content main"], [a, admin, "main"]]) {
      for (const path of list) {
        await p.goto(`${B}${path}`); await p.waitForLoadState("networkidle");
        const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) problems.push(`${w} ${path}: horizontal scroll ${over}px`);
        await p.addScriptTag({ path: AXE });
        const v = await p.evaluate(async (sel) => { const el = document.querySelector(sel) || document.body; const r = await window.axe.run(el, { resultTypes: ["violations"] }); return r.violations.filter((x) => ["serious", "critical"].includes(x.impact)).map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0].target.join(" ")}`); }, scope);
        for (const x of v) problems.push(`${w} ${path}: ${x}`);
        if ([1440, 768, 360].includes(w)) await p.screenshot({ path: `${out}/${w}-${path.replace(/[/?=]+/g, "_").replace(/^_/, "").replace(/c[a-z0-9]{24}/, "id")}.png`, fullPage: true });
        n++;
      }
    }
    await m.context().close(); await a.context().close();
    console.log(`${w} checked`);
  }
  if (errors.length) problems.push(...errors.map((e) => `page error: ${e}`));
  console.log(`${n} page views`);
  if (problems.length) { console.log([...new Set(problems)].join("\n")); process.exit(1); }
  if (!process.env.KEEP) await cleanGrowth(db);
  await b.close(); await db.$disconnect();
  console.log("GROWTH VIEWPORT AND ACCESSIBILITY SWEEP PASS");
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
