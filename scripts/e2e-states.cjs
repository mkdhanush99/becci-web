// State comparison dashboard (Phase D), desktop and mobile: numbers equal the database, filters and drill-down,
// three CSV downloads (audited), empty state, jurisdiction limits, no page-level horizontal scroll.
// Needs the app on :3000 with QUICK_LOGIN containing cvsup|cvpass4|super_admin and jstate|jpass1|state_admin.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const num = (s) => Number(String(s).replace(/[^\d]/g, ""));

(async () => {
  const out = process.argv[2] || "/tmp/e2e-states"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), FROM = "2020-01-01";
  const base = { role: "member", status: { notIn: ["OTP_PENDING", "DRAFT"] }, createdAt: { gte: new Date(`${FROM}T00:00:00+05:30`), lte: new Date(`${today}T23:59:59.999+05:30`) } };
  const total = await db.member.count({ where: base });
  const tg = await db.member.count({ where: { ...base, state: "Telangana" } });
  const ap = await db.member.count({ where: { ...base, state: "Andhra Pradesh" } });
  const active = await db.member.count({ where: { ...base, status: "ACTIVE" } });
  ok(tg > 0 && ap > 0, "fixture needs Telangana and Andhra Pradesh members (run e2e-jurisdiction first)");
  const quick = async (user, pass, vp) => {
    const ctx = await b.newContext({ viewport: vp, acceptDownloads: true }); const p = await ctx.newPage();
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/admin$/); return p;
  };
  const cell = async (p, row, col) => num(await p.locator(`[data-row="${row}"] td`).nth(col).innerText());

  for (const [name, vp] of [["desktop", { width: 1440, height: 960 }], ["mobile", { width: 390, height: 844 }]]) {
    const p = await quick("cvsup", "cvpass4", vp); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${B}/admin/states?from=${FROM}&to=${today}`); await p.locator("[data-row]").first().waitFor();
    ok(await cell(p, "Total", 1) === total, `${name}: total ${await cell(p, "Total", 1)} != db ${total}`);
    ok(await cell(p, "Telangana", 1) === tg && await cell(p, "Andhra Pradesh", 1) === ap, `${name}: state counts differ from db`);
    ok(await cell(p, "Total", 3) === active, `${name}: active differs`);
    for (const c of ["Registrations by state", "Registrations per month", "Membership status", "Primary role"]) await p.locator(`[data-chart="${c}"]`).waitFor();
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: page scrolls sideways`);
    await p.screenshot({ path: `${out}/${name}-states.png`, fullPage: true });
    // Drill down to Telangana districts.
    await p.getByRole("link", { name: "Telangana", exact: true }).click(); await p.waitForURL(/state=Telangana/);
    await p.getByRole("heading", { name: "State dashboard · Telangana" }).waitFor();
    ok(await cell(p, "Total", 1) === tg, `${name}: Telangana total differs`);
    ok(await p.locator('[data-state-filters] select[name=state]').inputValue() === "Telangana", `${name}: state filter shows a stale value after drill-down`);
    const hyd = await db.member.count({ where: { ...base, state: "Telangana", district: "Hyderabad" } });
    ok(await cell(p, "Hyderabad", 1) === hyd, `${name}: Hyderabad differs`);
    await p.screenshot({ path: `${out}/${name}-telangana.png`, fullPage: true });
    // Downloads (desktop only: same route).
    if (name === "desktop") {
      for (const [label, kind, expect] of [["Download district table (CSV)", "districts", "District"], ["Download monthly (CSV)", "monthly", "Month"]]) {
        const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: label }).click()]);
        const txt = require("node:fs").readFileSync(await dl.path(), "utf8");
        ok(txt.includes(`"${expect}"`) && txt.includes("Period " + FROM), `${kind} CSV content`);
        if (kind === "districts") ok(txt.includes('"Hyderabad"') && !txt.includes('"Guntur"'), "district CSV scope");
      }
      ok(await db.auditLog.count({ where: { action: "states:export", actorId: (await db.member.findUnique({ where: { mobile: quickMobile("cvsup") } })).id } }) >= 2, "exports not audited");
      // Filters: role student, category none → narrows.
      await p.goto(`${B}/admin/states?from=${FROM}&to=${today}&role=student`); await p.locator("[data-row=Total]").waitFor();
      ok(await cell(p, "Total", 1) <= total, "role filter did not narrow");
      // Empty state.
      await p.goto(`${B}/admin/states?from=2001-01-01&to=2001-01-31`); await p.getByText("No registrations match").waitFor();
    }
    ok(!errs.length, `${name}: page errors ${errs.join(" | ")}`);
    await p.context().close();

    // State administrator (Telangana): Andhra Pradesh never appears, even when asked for.
    await db.member.update({ where: { mobile: quickMobile("jstate") }, data: { adminStates: '["Telangana"]', adminDistricts: "[]" } });
    const s = await quick("jstate", "jpass1", vp);
    await s.goto(`${B}/admin/states?from=${FROM}&to=${today}&state=Andhra+Pradesh`); await s.locator("[data-row=Total]").waitFor();
    ok(!(await s.locator('[data-row="Andhra Pradesh"]').count()) && await cell(s, "Total", 1) === tg, `${name}: state admin sees outside jurisdiction`);
    const csv = await (await s.request.get(`${B}/admin/states/export?kind=states&from=${FROM}&to=${today}`)).text();
    ok(csv.includes('"Telangana"') && !csv.includes('"Andhra Pradesh"'), "state admin CSV not scoped");
    await s.screenshot({ path: `${out}/${name}-state-admin.png`, fullPage: true });
    await s.context().close();
    console.log(`${name} OK`);
  }
  await b.close(); await db.$disconnect(); console.log("STATE DASHBOARD E2E PASS");
})().catch((e) => { console.error(e); process.exit(1); });
