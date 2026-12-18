// State-wise and district-wise administrators (Phase C), desktop and mobile. Strict server-side checks:
// lists, exports, record pages, legacy review, community verification, certificate download, a tampered server
// action, closed areas, the KYB document route, and assigning a jurisdiction from Admin users.
// Needs the app on :3000 with QUICK_LOGIN containing:
//   cvsup|cvpass4|super_admin,jstate|jpass1|state_admin,jdist|jpass2|district_admin,jnone|jpass3|state_admin
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-jur"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); global.__b = b;
  // Three members: Telangana/Hyderabad, Telangana/Warangal, Andhra Pradesh/Guntur. Active, numbered.
  const M = [["9876500041", "Jur Hyderabad Member", "Telangana", "Hyderabad", 990041], ["9876500042", "Jur Warangal Member", "Telangana", "Warangal", 990042], ["9876500043", "Jur Guntur Member", "Andhra Pradesh", "Guntur", 990043]];
  const mem = {};
  for (const [mobile, name, state, district, no] of M) {
    const old = await db.member.findUnique({ where: { mobile } });
    if (old) { await db.adminNote.deleteMany({ where: { memberId: old.id } }); await db.communityVerification.deleteMany({ where: { memberId: old.id } }); await db.membershipCertificate.deleteMany({ where: { memberId: old.id } }); await db.member.delete({ where: { id: old.id } }); }
    const data = JSON.stringify({ reg: { firstName: name.split(" ")[1], state, district }, bdp: { roles: ["student"], primaryRole: "student" } });
    mem[district] = await db.member.create({ data: { mobile, email: `${mobile}@example.in`, name, dob: "1990-01-01", type: "INDIVIDUAL", memberType: "INDIVIDUAL", status: "ACTIVE", memberNo: no, validFrom: new Date(), validUntil: new Date(Date.now() + 300 * 864e5), submittedAt: new Date(), state, district, data } });
    await db.communityVerification.create({ data: { ref: `CV-JUR-${no}`, memberId: mem[district].id, declared: "Test", state, status: "pending", docId: "" } });
    // An issued certificate (test data) so the certificate route can be checked for scope.
    await db.membershipCertificate.create({ data: { certNo: `BECCI-CERT-TEST-${no}`, token: `jurisdiction-test-token-${no}-abcdef`, memberId: mem[district].id, current: mem[district].id, memberNo: `BECCI-${no}`, name, category: "Test Membership", issuedOn: new Date(), basis: "payment", issuedBy: "e2e" } });
  }
  const quick = async (user, pass, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/admin$/); return p;
  };
  const setScope = (u, states, districts) => db.member.update({ where: { mobile: quickMobile(u) }, data: { adminStates: JSON.stringify(states), adminDistricts: JSON.stringify(districts) } });
  const status = async (p, path) => (await p.goto(`${B}${path}`)).status();
  const req = async (p, path) => (await p.request.get(`${B}${path}`, { maxRedirects: 0 })).status();

  for (const [name, vp] of [["desktop", { width: 1440, height: 960 }], ["mobile", { width: 390, height: 844 }]]) {
    // State administrator for Telangana.
    let p = await quick("jstate", "jpass1", vp); await setScope("jstate", ["Telangana"], []);
    await p.goto(`${B}/admin`); await p.getByText("Your jurisdiction: Telangana").waitFor();
    await p.screenshot({ path: `${out}/${name}-state-dashboard.png`, fullPage: true });
    await p.goto(`${B}/admin/members?q=Jur`); const list = await p.locator("main main").innerText();
    ok(list.includes("Jur Hyderabad Member") && list.includes("Jur Warangal Member") && !list.includes("Jur Guntur Member"), `${name}: state admin list wrong`);
    await p.screenshot({ path: `${out}/${name}-state-members.png`, fullPage: true });
    ok(await status(p, `/admin/members/${mem.Warangal.id}`) === 200, "in-scope record not 200");
    ok(await status(p, `/admin/members/${mem.Guntur.id}`) === 404, "out-of-scope record not 404");
    ok(await status(p, `/admin/m/${mem.Guntur.id}`) === 404, "out-of-scope application not 404");
    const csv = await (await p.request.get(`${B}/admin/members/export?q=`)).text();
    ok(csv.includes("Jur Warangal Member") && !csv.includes("Jur Guntur Member"), "member export not scoped");
    const csv2 = await (await p.request.get(`${B}/admin/export`)).text();
    ok(csv2.includes("Jur Warangal Member") && !csv2.includes("Jur Guntur Member"), "application export not scoped");
    await p.goto(`${B}/admin/community-verify`); const cvq = await p.locator("main main").innerText();
    ok(cvq.includes("CV-JUR-990042") && !cvq.includes("CV-JUR-990043"), "community queue not scoped");
    const cvG = await db.communityVerification.findFirst({ where: { memberId: mem.Guntur.id } });
    ok(await status(p, `/admin/community-verify/${cvG.id}`) === 404, "out-of-scope community request not 404");
    ok(await req(p, `/api/community-verify/${cvG.id}/doc`) === 404, "out-of-scope community doc not 404");
    ok(await req(p, `/api/membership/certificate?member=${mem.Warangal.id}`) === 200, "in-scope certificate not 200");
    ok(await req(p, `/api/membership/certificate?member=${mem.Guntur.id}`) === 404, "out-of-scope certificate not 404");
    for (const closed of ["/admin/schemes", "/admin/verify", "/admin/users", "/admin/analytics", "/admin/requests", "/admin/castes"]) {
      await p.goto(`${B}${closed}`); ok(p.url().endsWith("/admin?denied=1"), `${closed} open to state admin (${p.url()})`);
    }
    // Tampered server action: note form on an in-scope record, memberId swapped to an out-of-scope member.
    if (name === "desktop") {
      await p.goto(`${B}/admin/members/${mem.Warangal.id}`); await p.waitForLoadState("networkidle");
      await p.getByRole("button", { name: "Add note" }).click();
      await p.locator('input[name="memberId"]').evaluate((el, v) => { el.value = v; }, mem.Guntur.id);
      await p.locator('textarea[name="body"]').fill("Tampered note"); await p.getByRole("button", { name: "Save note" }).click();
      await p.getByText("Member not found.").waitFor();
      ok(await db.adminNote.count({ where: { memberId: mem.Guntur.id } }) === 0, "tampered action wrote a note");
      ok(await db.auditLog.count({ where: { action: "jurisdiction:denied", target: mem.Guntur.id } }) > 0, "denial not audited");
    }
    await p.context().close();

    // District administrator for Telangana/Hyderabad.
    p = await quick("jdist", "jpass2", vp); await setScope("jdist", ["Telangana"], ["Telangana/Hyderabad"]);
    await p.goto(`${B}/admin/members?q=Jur`); const dl = await p.locator("main main").innerText();
    ok(dl.includes("Jur Hyderabad Member") && !dl.includes("Jur Warangal Member") && !dl.includes("Jur Guntur Member"), `${name}: district admin list wrong`);
    ok(await status(p, `/admin/members/${mem.Warangal.id}`) === 404, "district admin sees another district");
    await p.screenshot({ path: `${out}/${name}-district-members.png`, fullPage: true });
    await p.context().close();

    // State administrator with no assignment sees nobody.
    p = await quick("jnone", "jpass3", vp); await setScope("jnone", [], []);
    await p.goto(`${B}/admin/members?q=Jur`); await p.getByText("No members match").waitFor();
    ok(await status(p, `/admin/members/${mem.Hyderabad.id}`) === 404, "unassigned admin sees a member");
    await p.context().close();
    console.log(`${name} OK`);
  }

  // Super admin assigns a jurisdiction from Admin users (desktop; the page is large-screen only).
  const sp = await quick("cvsup", "cvpass4", { width: 1440, height: 960 });
  const jd = await db.member.findUnique({ where: { mobile: quickMobile("jdist") } });
  await sp.goto(`${B}/admin/users`); await sp.waitForLoadState("networkidle"); const f = sp.locator(`[data-scope-form="${jd.id}"]`);
  await f.locator("input[name=scope]").fill("Telangana/Nowhere"); await f.getByRole("button", { name: "Save jurisdiction" }).click();
  await f.getByText("is not a district of Telangana").waitFor();
  await f.locator("input[name=scope]").fill("telangana/warangal"); await f.getByRole("button", { name: "Save jurisdiction" }).click();
  await f.getByText("Saved and recorded").waitFor();
  const after = await db.member.findUnique({ where: { id: jd.id } });
  ok(after.adminDistricts === '["Telangana/Warangal"]', `scope not saved: ${after.adminDistricts}`);
  ok(await db.auditLog.count({ where: { action: "adminuser:scope_changed", target: jd.id } }) > 0, "scope change not audited");
  await sp.screenshot({ path: `${out}/users-scope.png`, fullPage: true });
  await sp.context().close();
  await b.close(); await db.$disconnect(); console.log("JURISDICTION E2E PASS");
})().catch(async (e) => { console.error(e); try { for (const c of global.__b.contexts()) for (const pg of c.pages()) await pg.screenshot({ path: "/tmp/claude-0/-home-user-becci-web/5702f14a-3c1d-562f-9724-5a96d0b094a1/scratchpad/jfail.png", fullPage: true }); } catch {} process.exit(1); });
