// Community declaration (Phase B), desktop and mobile: the member declares a community on the verify step; no
// certificate is asked for and no verification record is opened.
// Official-list import: non-government source refused; check-only writes nothing.
// Needs the app on :3000 with QUICK_LOGIN containing:
//   cvoff|cvpass1|membership_officer,cvmod|cvpass2|moderator,cvaud|cvpass3|auditor,cvsup|cvpass4|super_admin,
//   cvm1|cvpass5|member,cvm2|cvpass6|member
// Runs against `next dev` or `next start` (no SMS needed: every account signs in with password access).
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const until = async (f, m, t = 30000) => { const end = Date.now() + t; while (Date.now() < end) { if (await f()) return; await new Promise((r) => setTimeout(r, 300)); } throw new Error(m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-cv"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch();
  const quick = async (user, pass, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
  for (const [name, vp, mu, mpw] of [["desktop", { width: 1440, height: 960 }, "cvm1", "cvpass5"], ["mobile", { width: 390, height: 844 }, "cvm2", "cvpass6"]]) {
    // Fresh member state with a Telangana registration.
    const old = await db.member.findUnique({ where: { mobile: quickMobile(mu) } });
    if (old) { await db.communityVerification.deleteMany({ where: { memberId: old.id } }); await db.notification.deleteMany({ where: { memberId: old.id } }); await db.document.deleteMany({ where: { memberId: old.id } }); }
    const mp = await quick(mu, mpw, vp); const errs = []; mp.on("pageerror", (e) => errs.push(e.message));
    const data = JSON.stringify({ reg: { firstName: "Ravi", state: "Telangana" }, bdp: { roles: ["student"], primaryRole: "student" } });
    const mem = await db.member.update({ where: { mobile: quickMobile(mu) }, data: { data, communityId: null } });
    await mp.goto(`${B}/onboarding/verify`);
    const form = mp.locator("[data-community-form]"); await form.waitFor();
    // Declaration without a certificate: stays a declaration, no verification record.
    await mp.waitForLoadState("networkidle"); await mp.fill("#community", "a"); await mp.locator("[data-community-list] [role=option]").filter({ hasNotText: "Others —" }).first().click();
    await mp.waitForTimeout(500); await form.getByRole("button", { name: /Save community|Update/ }).click();
    await until(async () => JSON.parse((await db.member.findUnique({ where: { id: mem.id } })).data).reg?.communityId, "declaration not saved");
    await mp.getByText("Community saved").waitFor();
    ok(await db.communityVerification.count({ where: { memberId: mem.id } }) === 0, "declaration alone created a verification record");
    ok(JSON.parse((await db.member.findUnique({ where: { id: mem.id } })).data).reg.communityDeclaration?.basis === "self-declared", "declaration not recorded");
    // No certificate upload any more: the step has no file input and completes on the declaration alone.
    ok(await form.locator("input[type=file]").count() === 0, "certificate upload still on the verify step");
    await mp.goto(`${B}/onboarding/verify`); await mp.getByText("No certificate is needed.", { exact: false }).waitFor();
    await mp.screenshot({ path: `${out}/${name}-member-declared.png`, fullPage: true });
    ok(!errs.length, `page errors: ${errs.join(" | ")}`);
    await mp.context().close();
    console.log(`${name} OK`);
  }

  // Official list import guards (officer has no masterdata permission -> no form; super admin path checked via library rules).
  const dsBefore = await db.communityDataset.count();
  const op = await quick("cvoff", "cvpass1", { width: 1280, height: 900 });
  await op.goto(`${B}/admin/castes`); ok(!(await op.locator("[data-import-form]").count()), "membership officer sees import form");
  await op.context().close();
  const sp = await quick("cvsup", "cvpass4", { width: 1280, height: 900 });
  await sp.goto(`${B}/admin/castes`); await sp.locator("[data-no-official]").waitFor();
  const csv = require("node:path").join(out, "list.csv"); require("node:fs").writeFileSync(csv, "state,entry_no,name,aliases\nTG,1,Test Community One,\nKA,2,Other State,\nTG,1,Test Community One,\n");
  const f = sp.locator("[data-import-form]");
  await f.locator("#ds-title").fill("Test list"); await f.locator("#ds-url").fill("https://example.com/list.pdf"); await f.locator("#ds-date").fill("2026-01-01"); await f.locator("#ds-version").fill("v1"); await f.locator("#ds-file").setInputFiles(csv);
  await f.getByRole("button", { name: "Check file" }).click(); await f.locator("[data-import-result]").getByText("official government website").waitFor();
  await f.locator("#ds-url").fill("https://ncbc.nic.in/test.pdf"); await f.locator("#ds-file").setInputFiles(csv);
  await f.getByRole("button", { name: "Check file" }).click(); await f.locator("[data-import-result]").getByText("Check only").waitFor();
  const res = await f.locator("[data-import-result]").textContent(); ok(/1 row\(s\): 1 new/.test(res) && /2 line\(s\) skipped/.test(res), `check result: ${res}`);
  ok(await db.communityDataset.count() === dsBefore, "check-only wrote a dataset");
  await sp.screenshot({ path: `${out}/castes-import-check.png`, fullPage: true });
  await sp.context().close();
  console.log("import guards OK");
  await b.close(); await db.$disconnect(); console.log("COMMUNITY VERIFICATION E2E PASS");
})().catch(async (e) => { console.error(e); try { console.log(global.__op.url()); await global.__op.screenshot({ path: "/tmp/claude-0/-home-user-becci-web/5702f14a-3c1d-562f-9724-5a96d0b094a1/scratchpad/fail.png", fullPage: true }); } catch {} process.exit(1); });
