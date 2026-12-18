// Cross-feature journey (desktop 1440, with mobile screenshots): Opportunity → response → shortlist → consortium →
// formed → completed → outcome → verification → impact report. Checks the shared identifiers and that the same deal
// cannot be counted twice from the opportunity side.
// Usage: node scripts/e2e-journey.cjs <outdir>   (see scripts/e2e-growth-lib.cjs for the server setup)
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, ist, session, cleanGrowth } = require("./e2e-growth-lib.cjs");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-journey"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const login = session(b, errors);
  await cleanGrowth(db);
  const vp = { width: 1440, height: 960 };
  const buyer = await login("gx4", vp), seller = await login("gx1", vp), partner = await login("gx2", vp), mod = await login("gmod", vp), off = await login("goff", vp);
  const id = async (u) => (await db.member.findUnique({ where: { mobile: quickMobile(u) } })).id;
  const [sellerId, partnerId] = [await id("gx1"), await id("gx2")];
  await db.member.update({ where: { id: sellerId }, data: { state: "Telangana", district: "Hyderabad" } });
  await db.business.create({ data: { memberId: partnerId, name: "E2E Journey Cold Storage", data: "{}" } });
  const step = (s) => console.log(s);

  step("1 opportunity published");
  await buyer.goto(`${B}/exchange/new`); const f = buyer.locator("[data-opp-form]");
  await f.locator("#title").fill("Bulk supply of packaged turmeric for a retail chain"); await f.locator("#category").selectOption("bulk"); await f.locator("#industry").selectOption("Trading & Distribution");
  await f.locator("#description").fill("A retail chain needs 20 tonnes of packaged turmeric delivered to Hyderabad stores over three months, with cold storage.");
  await f.locator("#capability").fill("Packaging, cold storage"); await f.locator("#closesOn").fill(ist(new Date(Date.now() + 25 * 864e5)));
  await f.locator("#organisation").fill("E2E Retail Buyer"); await f.locator("#state").selectOption("Telangana");
  await f.getByRole("button", { name: "Submit for review" }).click(); await buyer.waitForURL(/done=submitted/);
  const opp = await db.opportunity.findFirst({ where: { title: "Bulk supply of packaged turmeric for a retail chain" } });
  await mod.goto(`${B}/admin/exchange/${opp.id}`); const m = mod.locator("[data-moderate]"); await m.locator('[data-move="published"]').check(); await m.getByRole("button", { name: "Record decision" }).click(); await mod.getByText("Decision recorded").first().waitFor();

  step("2 proposal and shortlist");
  await seller.goto(`${B}/exchange/${opp.id}`); const rf = seller.locator("[data-respond-form]");
  await rf.locator('input[value="proposal"]').check(); await rf.locator("#capability").fill("Packaging line; partner for cold storage");
  await rf.locator("#message").fill("We can pack and deliver 20 tonnes over three months with a cold-storage partner."); await rf.getByRole("button", { name: "Send proposal" }).click(); await seller.locator('[data-done="proposal"]').waitFor();
  await buyer.goto(`${B}/exchange/${opp.id}`); await buyer.locator("[data-decide]").first().getByRole("button", { name: "Shortlist" }).click();
  await buyer.locator("[data-record-outcome]").first().waitFor();
  const resp = await db.opportunityResponse.findFirst({ where: { opportunityId: opp.id, memberId: sellerId } }); ok(resp.status === "shortlisted", "not shortlisted");

  step("3 consortium from the opportunity");
  await seller.goto(`${B}/exchange/${opp.id}`); await seller.locator("[data-form-consortium]").click(); await seller.waitForURL(/consortiums\/new\?opportunity=/);
  const cf = seller.locator("[data-con-form]");
  await cf.locator("#name").fill("Hyderabad turmeric supply consortium"); await cf.locator("#purpose").fill("Combine packaging and cold-storage capacity to deliver the retail chain's bulk turmeric order.");
  await cf.locator('input[name="ack"]').check(); await cf.getByRole("button", { name: "Create and open for participants" }).click(); await seller.waitForURL(/done=opened/);
  const con = await db.consortium.findFirst({ where: { leadId: sellerId, name: "Hyderabad turmeric supply consortium" } });
  ok(con.opportunityId === opp.id, "consortium not linked to the opportunity");
  await seller.fill("#find", "Journey Cold"); await seller.locator("[data-find-form] button").click();
  const card = seller.locator(`[data-find="${partnerId}"]`).first(); await card.locator("summary").click(); await card.getByRole("button", { name: "Send invitation" }).click(); await seller.locator('[data-done="invited"]').waitFor();
  await partner.goto(`${B}/consortiums/${con.id}`); const a = partner.locator("[data-answer-invite]"); await a.locator('input[name="ack"]').check(); await a.getByRole("button", { name: "Accept invitation" }).click(); await partner.locator('[data-done="joined"]').waitFor();
  for (const [btn, done] of [["Mark as formed", "status_formed"], ["Mark as completed", "status_completed"]]) {
    await seller.goto(`${B}/consortiums/${con.id}`); await seller.locator("[data-lead-moves]").getByRole("button", { name: btn }).click(); await seller.getByRole("dialog").getByRole("button", { name: btn }).click(); await seller.locator(`[data-done="${done}"]`).waitFor();
  }
  await seller.screenshot({ path: `${out}/01-consortium-completed.png`, fullPage: true });

  step("4 outcome recorded from the consortium");
  await seller.getByRole("link", { name: "Record the outcome" }).click(); const of = seller.locator("[data-outcome-form]");
  await of.locator("#type").selectOption("supply"); await of.locator("#title").fill("Retail chain turmeric supply delivered");
  await of.locator("#details").fill("First month of the retail chain's bulk turmeric order delivered by the consortium."); await of.locator("#outcomeDate").fill(ist());
  await of.locator("#value").fill("800000"); await of.locator("#jobs").fill("5"); await of.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf");
  await of.getByRole("button", { name: "Submit for verification" }).click(); await seller.waitForURL(/done=submitted/);
  const o = await db.businessOutcome.findFirst({ where: { memberId: sellerId, title: "Retail chain turmeric supply delivered" } });
  const links = await db.outcomeLink.findMany({ where: { outcomeId: o.id } });
  ok(links.some((l) => l.kind === "consortium" && l.ref === con.id) && links.some((l) => l.kind === "opportunity" && l.ref === resp.id), `shared links missing: ${JSON.stringify(links)}`);
  await seller.screenshot({ path: `${out}/02-outcome-submitted.png`, fullPage: true });

  step("5 the same deal cannot be counted again from the opportunity side");
  await buyer.goto(`${B}/impact/new?opportunity=${resp.id}`); const bf = buyer.locator("[data-outcome-form]");
  ok(await bf.locator("#sourceRef").inputValue() === resp.id, "response not preselected for the buyer");
  await bf.locator("#type").selectOption("supply"); await bf.locator("#title").fill("Turmeric supply received from consortium");
  await bf.getByRole("button", { name: "Save as draft" }).click(); await bf.getByText("Each transaction is counted once").waitFor();

  step("6 verification and impact report");
  await off.goto(`${B}/admin/business-impact/${o.id}`); const r = off.locator("[data-review]");
  await r.locator('[data-move="verified"]').check(); await r.locator("#rev-note").fill("Checked the delivery challan and invoice for month one."); await r.getByRole("button", { name: "Record decision" }).click(); await off.waitForURL(/done=verified/);
  await off.goto(`${B}/admin/business-impact`); const rep = await off.locator("[data-impact-report]").innerText();
  ok(/1 of \d+ published Exchange opportunities/.test(rep) && rep.includes("Verified outcomes from consortiums"), `report missing conversion: ${rep.slice(0, 400)}`);
  await off.screenshot({ path: `${out}/03-impact-report.png`, fullPage: true });
  await seller.goto(`${B}/impact/${o.id}`); await seller.locator("[data-verified]").waitFor(); ok(await seller.locator("[data-out-link]").count() === 2, "links not shown to the member");
  await seller.screenshot({ path: `${out}/04-outcome-verified.png`, fullPage: true });
  const mob = await login("gx1", { width: 390, height: 844 }); await mob.goto(`${B}/impact/${o.id}`); await mob.screenshot({ path: `${out}/05-mobile-outcome.png`, fullPage: true });
  await mob.goto(`${B}/consortiums/${con.id}`); await mob.screenshot({ path: `${out}/06-mobile-consortium.png`, fullPage: true });

  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  if (!process.env.KEEP) await cleanGrowth(db); // KEEP=1 leaves the journey data for the viewport sweep
  await b.close(); await db.$disconnect();
  console.log("GROWTH JOURNEY E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
