// Community declaration + verification (Phase B), desktop and mobile:
// member declares + uploads certificate -> officer: under review -> info required (reason) -> member resubmits ->
// officer verifies. Moderator and auditor cannot decide or open the certificate; anonymous gets 403 on the doc route.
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
    // Upload certificate -> pending request.
    await mp.waitForLoadState('networkidle'); await form.locator('input[type=file]').first().setInputFiles("scripts/e2e-fixture.pdf"); await form.getByText("Uploaded · tap to replace").waitFor();
    await form.getByRole("button", { name: /Save community|Update/ }).click();
    await until(async () => await db.communityVerification.count({ where: { memberId: mem.id } }), "certificate save did not open a request");
    await mp.goto(`${B}/onboarding/verify`);
    let cv = await db.communityVerification.findFirst({ where: { memberId: mem.id } });
    ok(cv && cv.status === "pending" && /^CV-\d{4}-\d{6}$/.test(cv.ref), "no pending verification request");
    await mp.locator("[data-community-status]").waitFor(); ok((await mp.locator("[data-cv-status]").textContent()).includes("Pending verification"), "member does not see Pending");
    await mp.screenshot({ path: `${out}/${name}-member-pending.png`, fullPage: true });

    // Moderator and auditor: no decision, doc 403.
    for (const [u, pw] of [["cvmod", "cvpass2"], ["cvaud", "cvpass3"]]) {
      const p = await quick(u, pw, vp);
      const r = await p.goto(`${B}/admin/community-verify/${cv.id}`);
      ok(!(await p.locator("[data-cv-decision]").count()), `${u} sees the decision form`);
      const d = await p.request.get(`${B}/api/community-verify/${cv.id}/doc`); ok(d.status() === 403, `${u} doc status ${d.status()}`);
      await p.context().close();
    }
    const anon = await (await b.newContext()).request.get(`${B}/api/community-verify/${cv.id}/doc`); ok(anon.status() === 403, "anonymous doc not 403");

    // Officer: queue -> under review -> info required (needs reason).
    const op = await quick("cvoff", "cvpass1", vp); global.__op = op; const oerrs = []; op.on("pageerror", (e) => oerrs.push(e.message));
    await op.goto(`${B}/admin/community-verify`); await op.locator(`[data-cv-row="${cv.ref}"]`).waitFor();
    await op.screenshot({ path: `${out}/${name}-queue.png`, fullPage: true });
    await op.getByRole("link", { name: cv.ref }).click(); await op.waitForURL(`**/admin/community-verify/${cv.id}`);
    ok((await op.locator("[data-cv-source]").textContent()).length > 1, "no list source shown");
    const doc = await op.request.get(`${B}/api/community-verify/${cv.id}/doc`); ok(doc.status() === 200 && doc.headers()["content-type"] === "application/pdf", "officer cannot open certificate");
    ok(await db.auditLog.count({ where: { action: "community_verification:view_doc", target: cv.ref } }) > 0, "doc view not audited");
    await op.waitForLoadState('networkidle'); await op.locator('[data-move="under_review"]').check(); await op.getByRole("button", { name: "Save decision" }).click();
    await op.waitForURL("**done=under_review");
    await op.waitForLoadState('networkidle'); await op.locator('[data-move="info_required"]').check(); await op.getByRole("button", { name: "Save decision" }).click();
    await op.getByRole("alert").filter({ hasText: "Write what the member needs" }).waitFor();
    await op.waitForLoadState('networkidle'); await op.locator('[data-move="info_required"]').check(); await op.fill("#cv-note", "The certificate is cut off at the bottom. Upload the full page.");
    await op.getByRole("button", { name: "Save decision" }).click(); await op.waitForURL("**done=info_required");
    await op.screenshot({ path: `${out}/${name}-officer-info.png`, fullPage: true });
    // Disallowed move straight to verified from info_required is not offered.
    ok(!(await op.locator('[data-move="verified"]').count()), "verified offered from info_required");

    // Member sees the reason, resubmits.
    await mp.goto(`${B}/onboarding/verify`); await mp.getByText("cut off at the bottom").waitFor();
    ok((await mp.locator("[data-cv-status]").textContent()).includes("Additional information required"), "member status not info_required");
    ok(await mp.locator('[data-verify-item="Community certificate"]').getAttribute("data-selected") === "false", "step shows Done while information is required");
    ok(await db.notification.count({ where: { memberId: mem.id, title: { contains: "Additional information required" } } }) === 1, "member not notified");
    await mp.screenshot({ path: `${out}/${name}-member-info.png`, fullPage: true });
    await mp.waitForLoadState('networkidle'); await form.locator('input[type=file]').first().setInputFiles("scripts/e2e-fixture.pdf"); await form.getByText("Uploaded · tap to replace").waitFor();
    await form.getByRole("button", { name: /Save community|Update/ }).click();
    await until(async () => (await db.communityVerification.findUnique({ where: { id: cv.id } })).status === "pending", "resubmit did not return to pending");
    cv = await db.communityVerification.findUnique({ where: { id: cv.id } }); ok(cv.status === "pending", `after resubmit status ${cv.status}`);
    ok(await db.communityVerification.count({ where: { memberId: mem.id } }) === 1, "resubmit opened a second record");

    // Officer verifies (needs the comparison tick).
    await op.goto(`${B}/admin/community-verify/${cv.id}`);
    await op.waitForLoadState('networkidle'); await op.locator('[data-move="verified"]').check(); await op.getByRole("button", { name: "Save decision" }).click();
    await op.getByRole("alert").filter({ hasText: "Confirm that you compared" }).waitFor();
    await op.waitForLoadState('networkidle'); await op.locator('[data-move="verified"]').check(); await op.getByLabel(/I compared the certificate/).check();
    await op.getByRole("button", { name: "Save decision" }).click(); await op.waitForURL("**done=verified");
    await op.locator("[data-cv-history] li").nth(4).waitFor(); const hist = await op.locator("[data-cv-history] li").count(); ok(hist === 5, `history has ${hist} events, expected 5`);
    await op.screenshot({ path: `${out}/${name}-officer-verified.png`, fullPage: true });
    // Member record shows the status (status only, not the community).
    await op.goto(`${B}/admin/members/${mem.id}?tab=profile`); await op.getByText(`Verified · ${cv.ref}`).waitFor({ state: "attached" }); // record page is large-screen only on phones
    await mp.goto(`${B}/onboarding/verify`); ok((await mp.locator("[data-cv-status]").textContent()).includes("Verified"), "member does not see Verified");
    for (const a of ["community_verification:submit", "community_verification:under_review", "community_verification:info_required", "community_verification:resubmit", "community_verification:verified"])
      ok(await db.auditLog.count({ where: { action: a, target: cv.ref } }) === 1, `audit ${a} missing`);
    ok(!errs.length && !oerrs.length, `page errors: ${[...errs, ...oerrs].join(" | ")}`);
    await op.context().close(); await mp.context().close();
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
