// Business Impact Ledger end to end (desktop 1440 and mobile 390): record from a consortium, validation keeps values,
// draft → edit → evidence → submit, duplicate claim refused, ownership and evidence privacy, verification (higher
// than claim refused, note required, clarification, resubmission, verified at a lower figure), conflict of interest,
// rejection releases the claim, withdrawal, member KPIs, admin report, jurisdiction, roles, CSV and audit.
// Usage: node scripts/e2e-impact.cjs <outdir>   (see scripts/e2e-growth-lib.cjs for the server setup)
// Test fixtures (created here, removed by cleanGrowth): a completed consortium led by gx1 with gx2, a won referral.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, ist, session, cleanGrowth } = require("./e2e-growth-lib.cjs");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-impact"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const login = session(b, errors);
  await cleanGrowth(db);
  const anon = await (await b.newContext()).newPage();
  const today = ist(), yesterday = ist(new Date(Date.now() - 864e5));

  for (const [name, vp] of [["desktop", { width: 1440, height: 960 }], ["mobile", { width: 390, height: 844 }]]) {
    const t0 = new Date();
    await cleanGrowth(db); // each viewport starts from an empty ledger
    const m1 = await login("gx1", vp), m2 = await login("gx2", vp), off = await login("goff", vp);
    const id = async (u) => (await db.member.findUnique({ where: { mobile: quickMobile(u) } })).id;
    const sta = await login("gst", vp), m3 = await login("gx3", vp); await m3.context().close();
    const [id1, id2, id3, offId, stId] = [await id("gx1"), await id("gx2"), await id("gx3"), await id("goff"), await id("gst")];
    await db.member.update({ where: { id: id1 }, data: { state: "Telangana", district: "Warangal" } });
    const con = await db.consortium.create({ data: { ref: `CON-2026-9${name === "desktop" ? "00001" : "00002"}`, leadId: id1, name: `E2E completed consortium (${name})`, purpose: "Fixture consortium for the impact ledger test suite only.", capabilities: "[]", status: "completed" } });
    await db.consortiumMember.createMany({ data: [{ consortiumId: con.id, memberId: id1, status: "accepted", role: "Lead member" }, { consortiumId: con.id, memberId: id2, status: "accepted" }] });
    const ref = await db.referral.create({ data: { fromId: id3, toId: id1, prospect: `E2E prospect ${name}`, details: "Fixture", status: "WON", confirmedValue: 50000 } });

    console.log('step 1');
    // 1. Empty ledger with zero KPIs.
    if (name === "desktop") { await m1.goto(`${B}/impact`); await m1.getByText("No outcomes recorded yet").waitFor(); await m1.screenshot({ path: `${out}/${name}-01-empty.png`, fullPage: true }); }

    console.log('step 2');
    // 2. Record from the consortium: validation keeps values; draft; edit with evidence; submit.
    await m1.goto(`${B}/consortiums/${con.id}`); await m1.getByRole("link", { name: "Record the outcome" }).click(); await m1.waitForURL(/\/impact\/new\?consortium=/);
    const f = m1.locator("[data-outcome-form]");
    ok(await f.locator("#source").inputValue() === "consortium" && await f.locator("#sourceRef").inputValue() === con.id, "consortium not preselected");
    const title = `Hotel chain supply contract (${name})`;
    await f.locator("#title").fill(title); await f.locator("#type").selectOption("supply");
    await f.locator("#details").fill("Three-month supply of packaged spices to a hotel chain, won together by the consortium.");
    await f.locator("#outcomeDate").fill(yesterday); await f.locator("#value").fill("3,00,000"); await f.locator("#jobs").fill("4");
    await f.getByRole("button", { name: "Submit for verification" }).click(); await f.getByText("Attach evidence").waitFor();
    ok(await f.locator("#title").inputValue() === title, "typed title lost after error");
    await f.getByRole("button", { name: "Save as draft" }).click(); await m1.waitForURL(/done=saved/, { timeout: 10000 }).catch(async (e) => { console.log(m1.url(), (await m1.locator("#content").innerText()).slice(0, 1500)); throw e; });
    const o = await db.businessOutcome.findFirst({ where: { memberId: id1, title } });
    ok(o && o.status === "draft" && o.value === 300000 && /^OUT-\d{4}-\d{6}$/.test(o.ref), "draft not stored");
    ok((await db.outcomeLink.findFirst({ where: { outcomeId: o.id } })).claimKey === `consortium:${con.id}:supply`, "claim not recorded");
    const page = `${B}/impact/${o.id}`;
    await m1.getByRole("link", { name: "Edit and submit" }).click(); await m1.waitForURL(/\/edit$/);
    await m1.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf");
    if (name === "desktop") await m1.screenshot({ path: `${out}/${name}-02-form.png`, fullPage: true });
    await m1.getByRole("button", { name: "Submit for verification" }).click(); await m1.waitForURL(/done=submitted/);
    let cur = await db.businessOutcome.findUnique({ where: { id: o.id } });
    ok(cur.status === "submitted" && cur.state === "Telangana" && cur.district === "Warangal" && JSON.parse(cur.parties).includes(id2), "submission or snapshot wrong");
    const gd = await db.growthDocument.findFirst({ where: { scope: "outcome", scopeId: o.id } }); const docUrl = `${B}/api/growth-doc/${gd.id}`;

    console.log('step 3');
    // 3. Another participant cannot claim the same consortium outcome type; ownership and evidence privacy.
    await m2.goto(`${B}/impact/new?consortium=${con.id}`); const f2 = m2.locator("[data-outcome-form]");
    await f2.locator("#title").fill("Hotel chain supply contract (second claim)"); await f2.locator("#type").selectOption("supply");
    await f2.getByRole("button", { name: "Save as draft" }).click(); await f2.getByText("Each transaction is counted once").waitFor();
    ok((await m2.goto(page)).status() === 404, "other member opened outcome");
    ok((await m2.request.get(docUrl)).status() === 404, "other member opened evidence");
    ok((await anon.request.get(docUrl)).status() === 404, "anonymous opened evidence");
    ok((await m1.request.get(docUrl)).status() === 200, "owner cannot open evidence");

    console.log('step 4');
    // 4. Verification: clarification, resubmission, verified at a lower figure (never higher), audited, member notified.
    await off.goto(`${B}/admin/business-impact?view=queue`); await off.locator(`[data-out-row="${o.ref}"]`).waitFor();
    if (name === "desktop") await off.screenshot({ path: `${out}/${name}-03-queue.png`, fullPage: true });
    ok((await off.request.get(docUrl)).status() === 200, "reviewer cannot open evidence");
    await off.goto(`${B}/admin/business-impact/${o.id}`);
    const rv = async (move, note, extra) => { const r = off.locator("[data-review]"); await r.locator(`[data-move="${move}"]`).check(); if (extra) { await r.locator("#verifiedValue").fill(extra[0]); await r.locator("#verifiedJobs").fill(extra[1]); } await r.locator("#rev-note").fill(note); await r.getByRole("button", { name: "Record decision" }).click(); };
    await rv("info_required", ""); await off.getByText("at least 10 characters").waitFor();
    await rv("info_required", "Please attach the purchase order from the hotel."); await off.waitForURL(/done=info_required/);
    await m1.goto(page); await m1.getByText("Please attach the purchase order").first().waitFor();
    ok(await db.notification.count({ where: { memberId: id1, link: `/impact/${o.id}`, createdAt: { gte: t0 } } }) === 1, "member not notified");
    await m1.getByRole("link", { name: "Edit and resubmit" }).click(); await m1.locator("#evidenceNote").fill("Purchase order PO-1182 dated last month, attached invoice.");
    await m1.getByRole("button", { name: "Submit for verification" }).click(); await m1.waitForURL(/done=submitted/);
    await off.goto(`${B}/admin/business-impact/${o.id}`);
    await rv("verified", "Checked invoice and purchase order.", ["350000", "4"]); await off.getByText("cannot be higher").waitFor();
    await rv("verified", "Checked invoice and purchase order: two of three months delivered.", ["200000", "3"]); await off.waitForURL(/done=verified/);
    if (name === "desktop") await off.screenshot({ path: `${out}/${name}-04-verified-admin.png`, fullPage: true });
    cur = await db.businessOutcome.findUnique({ where: { id: o.id } });
    ok(cur.status === "verified" && cur.verifiedValue === 200000 && cur.verifiedJobs === 3 && cur.reviewerId === offId, "verification not stored");
    ok(await db.auditLog.count({ where: { action: "outcome:verified", target: o.ref } }) === 1, "verification not audited");

    console.log('step 5');
    // 5. Member ledger: verified figures apart from self-reported ones.
    await m1.goto(page); await m1.locator("[data-verified]").getByText("₹2,00,000").waitFor();
    await m1.goto(`${B}/impact`); const k = await m1.locator("[data-impact-kpis]").innerText();
    ok(k.includes("1 verified outcome") && k.includes("Nothing waiting"), `KPI notes wrong: ${k.replace(/\n/g, " | ")}`);
    const kv = await m1.locator("[data-impact-kpis]").evaluate((el) => [...el.querySelectorAll("*")].map((n) => n.shadowRoot ? n.getAttribute("aria-label") || n.shadowRoot.textContent : "").join("|"));
    const row = await m1.locator(`[data-outcome="${o.ref}"]`).innerText();
    ok(row.includes("₹2,00,000") && row.includes("verified") && !row.includes("₹3,00,000"), `ledger row shows claimed as verified: ${row}`);
    ok(!kv.includes("3,00,000"), `KPI shows the claimed value: ${kv}`);

    console.log('step 6');
    // 6. Referral outcome: conflict of interest; rejection releases the claim; re-record; withdraw.
    await m1.goto(`${B}/impact/new?referral=${ref.id}`); const f3 = m1.locator("[data-outcome-form]");
    await f3.locator("#title").fill(`Order from referred prospect (${name})`); await f3.locator("#type").selectOption("order");
    await f3.locator("#details").fill("The referred prospect placed an order for packaged spices."); await f3.locator("#outcomeDate").fill(today);
    await f3.locator("#value").fill("50000"); await f3.locator("#evidenceNote").fill("Invoice INV-2207 issued to the referred prospect.");
    await f3.getByRole("button", { name: "Submit for verification" }).click(); await m1.waitForURL(/done=submitted/);
    const o2 = await db.businessOutcome.findFirst({ where: { memberId: id1, source: "referral", status: "submitted" }, orderBy: { createdAt: "desc" } });
    ok(JSON.parse(o2.parties).includes(id3), "referral party missing");
    await db.businessOutcome.update({ where: { id: o2.id }, data: { parties: JSON.stringify([id3, offId]) } }); // make the reviewer a party
    await off.goto(`${B}/admin/business-impact/${o2.id}`); await off.locator("[data-conflict]").waitFor();
    await db.businessOutcome.update({ where: { id: o2.id }, data: { parties: JSON.stringify([id3]) } });
    await off.goto(`${B}/admin/business-impact/${o2.id}`); await rv("rejected", "The invoice does not match the referral prospect."); await off.waitForURL(/done=rejected/);
    ok((await db.outcomeLink.findFirst({ where: { outcomeId: o2.id } })).claimKey === null, "claim not released on rejection");
    await m1.goto(`${B}/impact/new?referral=${ref.id}`); const f4 = m1.locator("[data-outcome-form]");
    await f4.locator("#title").fill(`Order from referred prospect, corrected (${name})`); await f4.locator("#type").selectOption("order");
    await f4.getByRole("button", { name: "Save as draft" }).click(); await m1.waitForURL(/done=saved/);
    await m1.getByRole("button", { name: "Withdraw" }).click(); await m1.getByRole("dialog").getByRole("button", { name: "Withdraw outcome" }).click(); await m1.locator('[data-done="withdrawn"]').waitFor();

    console.log('step 7');
    // 7. Report: verified only; breakdowns; CSV without phone numbers; audited.
    await off.goto(`${B}/admin/business-impact`); await off.locator("[data-impact-report]").waitFor();
    ok((await off.locator('[data-breakdown="state"]').innerText()).includes("Telangana"), "state breakdown missing");
    if (name === "desktop") await off.screenshot({ path: `${out}/${name}-05-report.png`, fullPage: true });
    const csv = await (await off.request.get(`${B}/admin/business-impact/export`)).text();
    ok(csv.includes(o.ref) && !/\b[6-9]\d{9}\b/.test(csv), "CSV wrong or contains phone numbers");
    ok(await db.auditLog.count({ where: { action: "outcome:export", at: { gte: t0 } } }) >= 1, "export not audited");

    console.log('step 8');
    // 8. Jurisdiction: a state admin sees only their state; roles without operations are refused.
    const st = await db.member.findUnique({ where: { id: stId } });
    await db.member.update({ where: { id: stId }, data: { adminStates: JSON.stringify(["Andhra Pradesh"]) } });
    ok((await sta.goto(`${B}/admin/business-impact/${o.id}`)).status() === 404, "state admin saw another state's outcome");
    ok((await sta.request.get(docUrl)).status() === 404, "state admin opened another state's evidence");
    await sta.goto(`${B}/admin/business-impact`); ok(!sta.url().includes("denied"), "state admin denied the area"); await sta.getByText("Showing your jurisdiction").waitFor();
    await db.member.update({ where: { id: stId }, data: { adminStates: JSON.stringify(["Telangana"]) } });
    ok((await sta.goto(`${B}/admin/business-impact/${o.id}`)).status() === 200, "state admin cannot see own state's outcome");
    await db.member.update({ where: { id: stId }, data: { adminStates: st.adminStates } });
    for (const u of ["gmod", "gaud"]) { const p = await login(u, vp); await p.goto(`${B}/admin/business-impact`); ok(p.url().endsWith("/admin?denied=1"), `${u} reached business impact`); await p.context().close(); }
    if (name === "mobile") { await m1.goto(`${B}/impact`); await m1.screenshot({ path: `${out}/${name}-06-ledger.png`, fullPage: true }); await m1.goto(page); await m1.screenshot({ path: `${out}/${name}-07-outcome.png`, fullPage: true }); }
    else { await m1.goto(`${B}/impact`); await m1.screenshot({ path: `${out}/${name}-06-ledger.png`, fullPage: true }); }
    for (const pg of [m1, m2, off, sta]) await pg.context().close();
    console.log(`${name} OK`);
  }
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  await cleanGrowth(db);
  await b.close(); await db.$disconnect();
  console.log("IMPACT LEDGER E2E PASS");
})().catch(async (e) => { console.error("FAIL:", e.message, e.stack.split("\n").find((l) => l.includes("e2e-impact"))); process.exit(1); });
