// Opportunity Exchange end to end (desktop 1440 and mobile 390): publish with validation and documents, moderation
// (clarification, approval, official verification, report), visibility and document privacy, discovery and filters,
// save, interest → proposal, owner shortlist, notifications, close, expiry job, admin roles, CSV and audit.
// Usage: node scripts/e2e-exchange.cjs <outdir>   (see scripts/e2e-growth-lib.cjs for the server setup)
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, until, ist, session, cleanGrowth } = require("./e2e-growth-lib.cjs");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-exchange"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const login = session(b, errors);
  const t0 = new Date();
  await cleanGrowth(db);
  const anon = await (await b.newContext()).newPage();

  for (const [name, vp] of [["desktop", { width: 1440, height: 960 }], ["mobile", { width: 390, height: 844 }]]) {
    const owner = await login("gx1", vp), resp = await login("gx2", vp), viewer = await login("gx3", vp), mod = await login("gmod", vp);
    const id = async (u) => (await db.member.findUnique({ where: { mobile: quickMobile(u) } })).id;
    const [ownerId, respId, viewerId] = [await id("gx1"), await id("gx2"), await id("gx3")];
    await db.member.update({ where: { id: viewerId }, data: { status: "APPROVED" } }); // registered, not yet active
    const title = `Distributors wanted for packaged spices (${name})`;

    // 1. Empty state, then publish: validation, document consent, submission.
    await owner.goto(`${B}/exchange?tab=mine`); if (name === "desktop") { await owner.getByText("You have not published an opportunity").waitFor(); await owner.screenshot({ path: `${out}/${name}-01-empty.png`, fullPage: true }); }
    await owner.goto(`${B}/exchange/new`);
    const f = owner.locator("[data-opp-form]");
    await f.locator("#title").fill(title);
    await f.getByRole("button", { name: "Submit for review" }).click();
    await f.getByText("Check the highlighted fields.").waitFor();
    ok(await f.locator("#title").inputValue() === title, "typed title lost after error");
    await f.locator("#category").selectOption("distributorship"); await f.locator("#industry").selectOption("Trading & Distribution");
    await f.locator("#description").fill("We manufacture packaged spices and are appointing distributors in Warangal and Hanumakonda with warehousing and delivery to retail outlets.");
    await f.locator("#capability").fill("FSSAI-registered warehouse, two delivery vehicles");
    await f.locator("#estimate").fill("About 5 tonnes a month");
    await f.locator("#closesOn").fill(ist(new Date(Date.now() + 30 * 864e5)));
    await f.locator("#eligibility").fill("Existing FMCG distribution experience.");
    await f.locator("#organisation").fill("Test Spices Pvt Ltd"); await f.locator("#state").selectOption("Telangana"); await f.locator("#district").fill("Warangal");
    await f.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf");
    await f.getByRole("button", { name: "Submit for review" }).click();
    await f.getByText("Tick the box to agree").waitFor();
    await f.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf"); await f.locator('input[name="docConsent"]').check();
    await owner.screenshot({ path: `${out}/${name}-02-form.png`, fullPage: true });
    await f.getByRole("button", { name: "Submit for review" }).click();
    await owner.waitForURL(/\/exchange\/[^/]+\?done=submitted/); await owner.getByText("Submitted for review").first().waitFor();
    const o = await db.opportunity.findFirst({ where: { ownerId, title } });
    ok(o && o.status === "submitted" && /^OPP-\d{4}-\d{6}$/.test(o.ref), "not submitted");
    const docs = await db.growthDocument.findMany({ where: { scope: "opportunity", scopeId: o.id } });
    ok(docs.length === 1 && docs[0].consentAt, "document not stored with consent");
    const docUrl = `${B}/api/growth-doc/${docs[0].id}`;

    // 2. Not visible to others before publication; document private.
    ok((await resp.goto(`${B}/exchange/${o.id}`)).status() === 404, "unpublished opportunity visible");
    ok((await resp.request.get(docUrl)).status() === 404, "unpublished document downloadable");
    ok((await anon.request.get(docUrl)).status() === 404, "anonymous document download");

    // 3. Moderator: clarification needs a note; owner notified; owner edits and resubmits.
    await mod.goto(`${B}/admin/exchange`); await mod.locator(`[data-opp-row="${o.ref}"]`).waitFor();
    if (name === "desktop") await mod.screenshot({ path: `${out}/${name}-03-admin-queue.png`, fullPage: true });
    await mod.goto(`${B}/admin/exchange/${o.id}`);
    const decide = async (move, note, expect) => { const m = mod.locator("[data-moderate]"); await m.locator(`[data-move="${move}"]`).check(); await m.locator("#mod-note").fill(note); await m.getByRole("button", { name: "Record decision" }).click(); await mod.getByText(expect).first().waitFor({ timeout: 15000 }); return true; };
    await decide("info_required", "", "at least 10");
    await decide("info_required", "Please confirm the minimum order per distributor.", "Decision recorded");
    ok((await db.opportunity.findUnique({ where: { id: o.id } })).status === "info_required", "status not info_required");
    ok(await db.notification.count({ where: { memberId: ownerId, link: `/exchange/${o.id}`, createdAt: { gte: t0 } } }) >= 2, "owner not notified");
    await owner.goto(`${B}/exchange/${o.id}`); await owner.getByText("Please confirm the minimum order").first().waitFor();
    await owner.getByRole("link", { name: "Edit and resubmit" }).click(); await owner.waitForURL(/\/edit$/);
    await owner.locator("#eligibility").fill("Existing FMCG distribution experience. Minimum order 500 kg per month.");
    await owner.getByRole("button", { name: "Submit for review" }).click(); await owner.waitForURL(/done=submitted/);

    // 4. Approve and publish (audited).
    await mod.goto(`${B}/admin/exchange/${o.id}`);
    await decide("published", "", "Decision recorded");
    ok((await db.opportunity.findUnique({ where: { id: o.id } })).status === "published", "not published");
    ok(await db.auditLog.count({ where: { action: "opportunity:published", target: o.ref } }) === 1, "approval not audited");

    // 5. Discovery with filters; save; document; interest then proposal.
    await resp.goto(`${B}/exchange?category=distributorship&state=Telangana`); await resp.locator(`[data-opp="${o.ref}"]`).waitFor();
    await resp.goto(`${B}/exchange?category=franchise`); ok(await resp.locator(`[data-opp="${o.ref}"]`).count() === 0, "category filter ignored");
    await resp.goto(`${B}/exchange?q=spices`); await resp.locator(`[data-opp="${o.ref}"]`).waitFor();
    await resp.screenshot({ path: `${out}/${name}-04-discover.png`, fullPage: true });
    // Desktop: the row opens a preview drawer; its main action opens the opportunity.
    // Phones: the row is a plain link to the page.
    await resp.locator(`[data-opp="${o.ref}"]`).click();
    if ((resp.viewportSize()?.width ?? 0) >= 1024) await resp.locator("[data-preview]").getByRole("link", { name: /Open/ }).first().click();
    await resp.waitForURL(`**/exchange/${o.id}`);
    ok((await resp.request.get(docUrl)).headers()["content-type"] === "application/pdf", "published document not downloadable");
    await resp.locator("[data-save]").click(); await until(() => db.opportunitySave.count({ where: { memberId: respId, opportunityId: o.id } }));
    const rf = resp.locator("[data-respond-form]");
    await rf.locator("#message").fill("Hi there"); await rf.getByRole("button", { name: "Send interest" }).click();
    await rf.getByText("at least 10 characters").waitFor();
    await rf.locator("#message").fill("We distribute FMCG goods across Warangal and are interested."); await rf.getByRole("button", { name: "Send interest" }).click();
    await resp.locator('[data-done="interest"]').waitFor({ timeout: 10000 }).catch(async () => { throw new Error("interest: " + resp.url() + " " + (await resp.locator("#content").innerText()).slice(0, 1500)); });
    ok((await db.opportunity.findUnique({ where: { id: o.id } })).status === "responses", "status not responses");
    const rf2 = resp.locator("[data-respond-form]");
    await rf2.locator("#capability").fill("Warehouse in Hanumakonda, 3 vans");
    await rf2.locator("#message").fill("We can take 5 tonnes a month from February with weekly retail deliveries across both districts.");
    await rf2.locator("#timeline").fill("From 1 February"); await rf2.getByRole("button", { name: "Send proposal" }).click();
    await resp.locator('[data-done="proposal"]').waitFor();
    const r = await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: o.id, memberId: respId } } });
    ok(r.kind === "proposal" && r.capability.includes("Hanumakonda"), "proposal not stored");
    await resp.screenshot({ path: `${out}/${name}-05-detail-responder.png`, fullPage: true });

    // 6. Registered (not active) member: can browse, cannot respond; active-only items hidden.
    await viewer.goto(`${B}/exchange`); await viewer.getByText("Browsing only", { exact: true }).waitFor();
    await viewer.goto(`${B}/exchange/${o.id}`); await viewer.getByText("Responding is open to active BECCI members.").waitFor();
    ok(await viewer.locator("[data-respond-form]").count() === 0, "inactive member sees respond form");
    await db.opportunity.update({ where: { id: o.id }, data: { visibility: "active" } });
    ok((await viewer.goto(`${B}/exchange/${o.id}`)).status() === 404, "active-only opportunity visible to inactive member");
    ok((await viewer.request.get(docUrl)).status() === 404, "active-only document visible to inactive member");
    await db.opportunity.update({ where: { id: o.id }, data: { visibility: "members" } });

    // 7. Owner shortlists; responder notified; the owner's view of responses.
    await owner.goto(`${B}/exchange/${o.id}`); const d = owner.locator(`[data-decide]`).first();
    await d.locator("input[name=note]").fill("Please share your warehouse photos by message."); await d.getByRole("button", { name: "Shortlist" }).click();
    await owner.getByText("Shortlisted. The member has been told.").waitFor();
    ok(await db.notification.count({ where: { memberId: respId, title: { startsWith: "Shortlisted" }, createdAt: { gte: t0 } } }) >= 1, "responder not notified");
    await owner.reload(); await owner.screenshot({ path: `${out}/${name}-06-owner.png`, fullPage: true });

    // 8. Report → moderator Reported tab → close; official verification needs a note.
    await viewer.goto(`${B}/exchange/${o.id}`); await viewer.getByRole("button", { name: "Report this opportunity" }).click();
    await viewer.locator("#reason").fill("Asks for a deposit before sharing details."); await viewer.getByRole("button", { name: "Send report" }).click();
    await viewer.getByText("BECCI moderators will review it").waitFor();
    await mod.goto(`${B}/admin/exchange?q=reported`); await mod.locator(`[data-opp-row="${o.ref}"]`).waitFor();
    await mod.goto(`${B}/admin/exchange/${o.id}`); await mod.getByText("Reported by members").waitFor();
    await mod.getByRole("button", { name: "Close report" }).click(); await mod.getByText("The member report is closed").waitFor();
    const of = mod.locator("[data-official]"); await of.locator('input[name="verified"]').check(); await of.getByRole("button", { name: "Save" }).click();
    await of.getByText("Record how BECCI verified it").waitFor();
    await of.locator("#ver-note").fill("Checked the FSSAI licence and GST registration on the official portals."); await of.getByRole("button", { name: "Save" }).click();
    await of.getByText("Marked officially verified.").waitFor({ timeout: 10000 }).catch(async () => { throw new Error("official: " + (await mod.locator("#content, main").first().innerText()).slice(0, 1200)); });
    if (name === "desktop") await mod.screenshot({ path: `${out}/${name}-07-admin-detail.png`, fullPage: true });
    await resp.goto(`${B}/exchange/${o.id}`); await resp.getByText("Officially verified").first().waitFor();

    // 9. Owner closes (confirmation dialog); responders notified.
    await owner.goto(`${B}/exchange/${o.id}`); await owner.getByRole("button", { name: "Close to new responses" }).click();
    await owner.getByRole("dialog").getByRole("button", { name: "Close opportunity" }).click(); await owner.locator('[data-done="closed"]').waitFor();
    ok((await db.opportunity.findUnique({ where: { id: o.id } })).status === "closed", "not closed");
    ok(await db.notification.count({ where: { memberId: respId, title: { startsWith: "Closed" }, createdAt: { gte: t0 } } }) >= 1, "responders not told of closing");

    // 10. Expiry: a published opportunity past its date leaves Discover at once and is marked by the daily job.
    const o2 = await db.opportunity.create({ data: { ref: `OPP-TEST-${name}`, ownerId, title: `Bulk purchase of jute bags (${name})`, category: "bulk", description: "x".repeat(50), organisation: "Test", state: "Telangana", industry: "Other", capability: "Jute bags", closesOn: ist(new Date(Date.now() - 864e5)), status: "published", publishedAt: new Date() } });
    await resp.goto(`${B}/exchange?q=jute`); ok(await resp.locator(`[data-opp="${o2.ref}"]`).count() === 0, "expired opportunity in Discover");
    const cron = await anon.request.get(`${B}/api/cron/growth`, { headers: { authorization: "Bearer e2esecret" } });
    ok(cron.status() === 200 && (await cron.json()).expired >= 1, "expiry job failed");
    ok((await db.opportunity.findUnique({ where: { id: o2.id } })).status === "expired", "not expired by job");
    ok((await anon.request.get(`${B}/api/cron/growth`)).status() === 403, "cron open without secret");

    // 11. Roles: auditor views without decisions; membership officer has no access.
    const aud = await login("gaud", vp); await aud.goto(`${B}/admin/exchange/${o.id}`); await aud.getByText("Decisions need the Moderate content permission.").waitFor();
    ok(await aud.locator("[data-moderate]").count() === 0, "auditor sees decision form");
    const off = await login("goff", vp); await off.goto(`${B}/admin/exchange`); ok(off.url().endsWith("/admin?denied=1"), "officer reached moderation");
    const csv = await (await mod.request.get(`${B}/admin/exchange/export`)).text();
    ok(csv.includes(o.ref) && !csv.includes(quickMobile("gx1")), "CSV wrong");
    for (const p of [owner, resp, viewer, mod, aud, off]) await p.context().close();
    console.log(`${name} OK`);
  }
  ok(await db.auditLog.count({ where: { action: "opportunity:export", at: { gte: t0 } } }) >= 2, "export not audited");
  await cleanGrowth(db);
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  await b.close(); await db.$disconnect(); console.log("OPPORTUNITY EXCHANGE E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
