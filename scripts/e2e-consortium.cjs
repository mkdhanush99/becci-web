// Consortium Builder end to end (desktop 1440 and mobile 390): proposal from an Exchange opportunity with validation and
// the no-commitment acknowledgement, member-business search and invitation, accept/decline, request to join, roles,
// removal, consented documents and their privacy, visibility, leave, status moves, report, moderator suspend/reinstate,
// admin roles, audit and notifications.
// Usage: node scripts/e2e-consortium.cjs <outdir>   (see scripts/e2e-growth-lib.cjs for the server setup)
// Test fixtures (created here, removed by cleanGrowth): one published opportunity owned by gx4, "E2E …" businesses.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, until, ist, session, cleanGrowth } = require("./e2e-growth-lib.cjs");

(async () => {
  const out = process.argv[2] || "/tmp/e2e-consortium"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const login = session(b, errors);
  await cleanGrowth(db);
  const anon = await (await b.newContext()).newPage();

  for (const [name, vp] of [["desktop", { width: 1440, height: 960 }], ["mobile", { width: 390, height: 844 }]]) {
    const t0 = new Date();
    const lead = await login("gx1", vp), p2 = await login("gx2", vp), p3 = await login("gx3", vp), p4 = await login("gx4", vp), mod = await login("gmod", vp);
    const id = async (u) => (await db.member.findUnique({ where: { mobile: quickMobile(u) } })).id;
    const [leadId, id2, id3, id4] = [await id("gx1"), await id("gx2"), await id("gx3"), await id("gx4")];
    const n2 = (await db.member.findUnique({ where: { id: id2 } })).name;
    const biz2 = await db.business.create({ data: { memberId: id2, name: `E2E Cold Chain Logistics ${name}`, data: JSON.stringify({ shortDesc: "Refrigerated storage and transport" }) } });
    await db.business.create({ data: { memberId: id4, name: `E2E Packaging Works ${name}`, data: "{}" } });
    const opp = await db.opportunity.create({ data: { ref: `OPP-2026-9${name === "desktop" ? "00001" : "00002"}`, ownerId: id4, title: `Bulk spice supply tender (${name})`, category: "bulk", description: "A large buyer needs 50 tonnes of packaged spices delivered across Telangana over six months.", organisation: "E2E Buyer", industry: "Food Processing", state: "Telangana", capability: "Packaging, cold storage, transport", closesOn: ist(new Date(Date.now() + 20 * 864e5)), status: "published", publishedAt: new Date() } });
    const cname = `Telangana spice supply alliance (${name})`;

    // 1. Empty state; the Exchange offers "Form a consortium"; validation keeps typed values; the acknowledgement is required.
    if (name === "desktop") { await lead.goto(`${B}/consortiums?tab=mine`); await lead.getByText("You are not part of a consortium yet").waitFor(); }
    if (name === "desktop") await lead.screenshot({ path: `${out}/${name}-01-empty.png`, fullPage: true });
    await lead.goto(`${B}/exchange/${opp.id}`); await lead.locator("[data-form-consortium]").click(); await lead.waitForURL(/\/consortiums\/new\?opportunity=/);
    await lead.getByText("For an Exchange opportunity").waitFor();
    const f = lead.locator("[data-con-form]");
    ok(await f.locator("#capabilities").inputValue() === "Packaging, cold storage, transport", "opportunity capability not prefilled");
    await f.locator("#name").fill(cname);
    await f.getByRole("button", { name: "Create and open for participants" }).click();
    await f.getByText("Check the highlighted fields.").waitFor();
    ok(await f.locator("#name").inputValue() === cname, "typed name lost");
    await f.getByText("Confirm that you understand").waitFor();
    await f.locator("#purpose").fill("Pool packaging, cold storage and transport capacity among BECCI members to bid for the bulk spice supply tender.");
    await f.locator("#coverage").fill("Telangana"); await f.locator("#timeline").fill("Formed within three weeks");
    await f.locator('input[name="ack"]').check();
    if (name === "desktop") await lead.screenshot({ path: `${out}/${name}-02-form.png`, fullPage: true });
    await f.getByRole("button", { name: "Create and open for participants" }).click();
    await lead.waitForURL(/\/consortiums\/[^/?]+\?done=opened/); await lead.locator('[data-done="opened"]').waitFor();
    const c = await db.consortium.findFirst({ where: { leadId, name: cname } });
    ok(c && c.status === "open" && /^CON-\d{4}-\d{6}$/.test(c.ref) && c.opportunityId === opp.id, "consortium not created and linked");
    ok((await db.consortiumMember.findMany({ where: { consortiumId: c.id } })).length === 1, "lead participant missing");
    await lead.locator("[data-con-opp]").waitFor();
    const page = `${B}/consortiums/${c.id}`;

    // 2. Member-business search shows active members' businesses, never contact details; invitation.
    await lead.fill("#find", "Cold Chain"); await lead.locator("[data-find-form] button").click();
    const card = lead.locator(`[data-find="${id2}"]`).first(); await card.waitFor();
    ok(!/\b[6-9]\d{9}\b/.test(await lead.locator("[data-find-results]").innerText()), "phone number in search results");
    await card.locator("summary").click(); await card.locator(`#role-${id2}`).fill("Cold storage partner");
    await card.getByRole("button", { name: "Send invitation" }).click(); await lead.locator('[data-done="invited"]').waitFor();
    if (name === "desktop") await lead.screenshot({ path: `${out}/${name}-03-lead.png`, fullPage: true });
    ok(await db.notification.count({ where: { memberId: id2, link: `/consortiums/${c.id}` } }) === 1, "invitee not notified");
    // Invite gx4 too, then remove the invitation.
    await lead.fill("#find", "Packaging Works"); await lead.locator("[data-find-form] button").click();
    const c4 = lead.locator(`[data-find="${id4}"]`).first(); await c4.locator("summary").click(); await c4.getByRole("button", { name: "Send invitation" }).click(); await lead.locator('[data-done="invited"]').waitFor();
    await lead.locator(`[data-part="${id4}"] [data-edit-role]`).click(); await lead.locator(`[data-part="${id4}"] [data-remove-form]`).getByRole("button", { name: "Remove from consortium" }).click();
    await lead.getByRole("dialog").getByRole("button", { name: "Remove" }).click(); await lead.locator('[data-done="removed"]').waitFor();
    ok((await db.consortiumMember.findFirst({ where: { consortiumId: c.id, memberId: id4 } })).status === "removed", "not removed");
    await p4.goto(page); await p4.locator("[data-removed]").waitFor(); ok(await p4.locator("[data-join-form]").count() === 0, "removed member offered to join");

    // 3. Invitee: Invitations tab; acceptance requires the acknowledgement; joins with a business.
    await p2.goto(`${B}/consortiums?tab=invitations`); await p2.locator(`[data-con="${c.ref}"]`).click(); await p2.waitForURL(page);
    const ans = p2.locator("[data-answer-invite]");
    await ans.getByRole("button", { name: "Accept invitation" }).click(); await ans.getByText("Confirm that you understand").waitFor();
    await ans.locator('input[name="ack"]').check(); await ans.locator("#businessId").selectOption(biz2.id);
    await ans.getByRole("button", { name: "Accept invitation" }).click(); await p2.locator('[data-done="joined"]').waitFor();
    const pr2 = await db.consortiumMember.findFirst({ where: { consortiumId: c.id, memberId: id2 } });
    ok(pr2.status === "accepted" && pr2.ackAt && pr2.businessId === biz2.id, "acceptance not stored with acknowledgement");

    // 4. Request to join from the Open list; lead accepts; role assignment.
    await p3.goto(`${B}/consortiums`); await p3.locator(`[data-con="${c.ref}"]`).click(); await p3.waitForURL(page);
    const j = p3.locator("[data-join-form]");
    await j.locator("#contribution").fill("Vans"); await j.getByRole("button", { name: "Ask to join" }).click(); await p3.getByText("at least 10 characters").first().waitFor();
    await j.locator("#contribution").fill("Two refrigerated vans covering Warangal district"); await j.locator('input[name="ack"]').check();
    await j.getByRole("button", { name: "Ask to join" }).click(); await p3.locator('[data-done="requested"]').waitFor();
    await lead.goto(page); await lead.locator(`[data-decide-request]`).getByRole("button", { name: "Accept" }).click(); await lead.locator('[data-done="request_accepted"]').waitFor();
    const row3 = lead.locator(`[data-part="${id3}"]`); await row3.locator("[data-edit-role]").click();
    await row3.locator(`input[name="role"]`).fill("Transport partner"); await row3.locator(`input[name="responsibility"]`).fill("Warangal deliveries");
    await row3.getByRole("button", { name: "Save role" }).click(); await lead.locator('[data-done="role_saved"]').waitFor();
    await lead.locator(`[data-part="${id3}"] [data-part-role]`).getByText("Transport partner").waitFor();

    // 5. Documents: consent required; only accepted participants open them.
    await p2.goto(page); const d = p2.locator("[data-docs-form]");
    await d.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf"); await d.getByRole("button", { name: "Share document" }).click(); await p2.getByText("Tick the box to agree").waitFor();
    await d.locator("#docs").setInputFiles("scripts/e2e-fixture.pdf"); await d.locator('input[name="docConsent"]').check(); await d.getByRole("button", { name: "Share document" }).click();
    await p2.locator('[data-done="doc_shared"]').waitFor();
    const gd = await db.growthDocument.findFirst({ where: { scope: "consortium", scopeId: c.id } });
    const docUrl = `${B}/api/growth-doc/${gd.id}`;
    ok((await p3.request.get(docUrl)).status() === 200, "participant cannot open document");
    ok((await p4.request.get(docUrl)).status() === 404, "non-participant opened document");
    ok((await anon.request.get(docUrl)).status() === 404, "anonymous opened document");
    ok((await mod.request.get(docUrl)).status() === 200, "moderator cannot open document");
    ok(await db.auditLog.count({ where: { action: "growth_doc:view", target: `consortium:${c.id}`, at: { gte: t0 } } }) >= 1, "admin document view not audited");
    ok(await db.notification.count({ where: { memberId: id3, title: { startsWith: "New document" }, createdAt: { gte: t0 } } }) === 1, "participants not told about document");

    // 6. Invitation-only visibility hides it from non-participants.
    await lead.goto(`${page}/edit`); await lead.locator("#visibility").selectOption("invite"); await lead.getByRole("button", { name: "Save changes" }).click(); await lead.locator('[data-done="saved"]').waitFor();
    ok((await p4.goto(page)).status() === 404, "invite-only consortium visible to non-participant");
    await p4.goto(`${B}/consortiums`); ok(await p4.locator(`[data-con="${c.ref}"]`).count() === 0, "invite-only consortium listed");
    ok((await p3.goto(page)).status() === 200, "participant lost access");

    // 7. Participant leaves; lead notified.
    await p3.getByRole("button", { name: "Leave consortium" }).click(); await p3.getByRole("dialog").getByRole("button", { name: "Leave" }).click(); await p3.locator('[data-done="left"]').waitFor();
    ok(await db.notification.count({ where: { memberId: leadId, title: { startsWith: "A participant left" }, createdAt: { gte: t0 } } }) === 1, "lead not told of leave");
    ok((await p3.request.get(docUrl)).status() === 404, "former participant opened document");

    // 8. Inactive member: no creation, no joining.
    await db.member.update({ where: { id: id4 }, data: { status: "APPROVED" } });
    await p4.goto(`${B}/consortiums`); await p4.getByText("Active members only").first().waitFor();
    await p4.goto(`${B}/consortiums/new`); await p4.getByText("Active membership needed").waitFor();
    await db.member.update({ where: { id: id4 }, data: { status: "ACTIVE" } });

    // 9. Status: formed (confirm); recruiting tools disappear.
    await lead.goto(page); await lead.locator("[data-lead-moves]").getByRole("button", { name: "Mark as formed" }).click();
    await lead.getByRole("dialog").getByRole("button", { name: "Mark as formed" }).click(); await lead.locator('[data-done="status_formed"]').waitFor();
    ok(await lead.locator("[data-find-form]").count() === 0, "invitation search still shown after formation");
    ok(await db.notification.count({ where: { memberId: id2, title: { startsWith: "Formed" }, createdAt: { gte: t0 } } }) === 1, "participants not told of formation");

    // 10. Report → admin Reported tab → close; moderator suspend (note required) and reinstate; audit.
    await p2.goto(page); await p2.getByRole("button", { name: "Report this consortium" }).click();
    await p2.locator("[data-report-form] #reason").fill("Testing the report flow for moderators."); await p2.getByRole("button", { name: "Send report" }).click(); await p2.locator('[data-done="reported"]').waitFor();
    await mod.goto(`${B}/admin/consortiums?q=reported`); await mod.locator(`[data-con-row="${c.ref}"]`).waitFor();
    if (name === "desktop") await mod.screenshot({ path: `${out}/${name}-04-admin-list.png`, fullPage: true });
    await mod.goto(`${B}/admin/consortiums/${c.id}`); await mod.getByRole("button", { name: "Close report" }).click(); await mod.getByText("Report closed").waitFor();
    const m = mod.locator("[data-con-moderate]");
    await m.getByRole("button", { name: "Suspend consortium" }).click(); await mod.getByRole("dialog").getByRole("button", { name: "Suspend" }).click(); await mod.getByText("at least 10 characters").waitFor();
    await mod.locator("#con-note").fill("Suspended while BECCI checks a member report.");
    await mod.locator("[data-con-moderate]").getByRole("button", { name: "Suspend consortium" }).click(); await mod.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
    await mod.locator("[data-decision-done]").getByText("Suspended").waitFor();
    if (name === "desktop") await mod.screenshot({ path: `${out}/${name}-05-admin-detail.png`, fullPage: true });
    ok(await db.auditLog.count({ where: { action: "consortium:suspended", target: c.ref } }) === 1, "suspension not audited");
    await lead.goto(page); await lead.getByText("Suspended by BECCI").waitFor(); ok(await lead.locator("[data-lead-moves]").count() === 0, "lead can move a suspended consortium");
    await mod.locator("#con-note").fill("Report reviewed; no breach found."); await mod.getByRole("button", { name: "Reinstate" }).click(); await mod.waitForURL(/done=open/);
    ok((await db.consortium.findUnique({ where: { id: c.id } })).status === "open", "not reinstated");

    // 11. Admin roles: auditor views only; membership officer denied.
    const aud = await login("gaud", vp); await aud.goto(`${B}/admin/consortiums/${c.id}`); await aud.getByText("Decisions need the Moderate content permission.").waitFor();
    const off = await login("goff", vp); await off.goto(`${B}/admin/consortiums`); ok(off.url().endsWith("/admin?denied=1"), "officer reached consortium moderation");

    // 12. Lead completes (formed → completed); outcome recording is offered.
    await lead.goto(page); await lead.locator("[data-lead-moves]").getByRole("button", { name: "Mark as formed" }).click(); await lead.getByRole("dialog").getByRole("button", { name: "Mark as formed" }).click(); await lead.locator('[data-done="status_formed"]').waitFor();
    await lead.locator("[data-lead-moves]").getByRole("button", { name: "Mark as completed" }).click(); await lead.getByRole("dialog").getByRole("button", { name: "Mark as completed" }).click(); await lead.locator('[data-done="status_completed"]').waitFor();
    await lead.getByRole("link", { name: "Record the outcome" }).waitFor();
    await p2.goto(page); await p2.getByRole("link", { name: "Record the outcome" }).waitFor();
    if (name === "mobile") { await p2.screenshot({ path: `${out}/${name}-06-participant.png`, fullPage: true }); }
    else await lead.screenshot({ path: `${out}/${name}-06-completed.png`, fullPage: true });
    const hist = await db.consortiumEvent.findMany({ where: { consortiumId: c.id } });
    ok(hist.length >= 12, `history too short (${hist.length})`);
    for (const pg of [lead, p2, p3, p4, mod, aud, off]) await pg.context().close();
    console.log(`${name} OK`);
  }
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  await cleanGrowth(db); await db.opportunity.deleteMany({ where: { ref: { startsWith: "OPP-2026-9000" } } });
  await b.close(); await db.$disconnect();
  console.log("CONSORTIUM BUILDER E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
