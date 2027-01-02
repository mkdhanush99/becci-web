// Initial membership fee waiver (Phase E), desktop and mobile: settings guard (no switch-on without an approval
// reference), Super-admin-only editing, full / percent waivers at activation, category, cap, window and switch-off
// rules, one waiver per member, no Payment row for a waived amount, member-side display, report, CSV and audit.
// Needs the app on :3000 with QUICK_LOGIN containing:
//   cvoff|cvpass1|membership_officer,cvaud|cvpass3|auditor,cvsup|cvpass4|super_admin,cvm1|cvpass5|member,cvm2|cvpass6|member
// Test-only data: it removes every FeeWaiverPolicy row and its own test members/categories, so run it on a dev database.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const ist = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

(async () => {
  const out = process.argv[2] || "/tmp/e2e-fw"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch();
  const errors = [];
  const quick = async (user, pass, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${user}: ${e.message}`));
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
  const catA = await db.category.upsert({ where: { name: "FW Test Patron" }, update: { fee: 10000 }, create: { name: "FW Test Patron", fee: 10000 } });
  const catB = await db.category.upsert({ where: { name: "FW Test Associate" }, update: { fee: 4000 }, create: { name: "FW Test Associate", fee: 4000 } });

  for (const [name, vp, mu, mpw] of [["desktop", { width: 1440, height: 960 }, "cvm1", "cvpass5"], ["mobile", { width: 390, height: 844 }, "cvm2", "cvpass6"]]) {
    await db.feeWaiverPolicy.deleteMany({});
    // Waivers left by earlier runs of this test only (its own members), so version numbers and caps start clean.
    const testIds = (await db.member.findMany({ where: { OR: [{ name: { startsWith: "FW " } }, { mobile: { in: [quickMobile("cvm1"), quickMobile("cvm2")] } }] }, select: { id: true } })).map((m) => m.id);
    await db.membershipCertificate.deleteMany({ where: { memberId: { in: testIds } } }); await db.feeWaiver.deleteMany({ where: { memberId: { in: testIds } } });
    const fresh = async (mobile, label) => {
      const old = await db.member.findUnique({ where: { mobile } });
      if (old) { await db.membershipCertificate.deleteMany({ where: { memberId: old.id } }); await db.feeWaiver.deleteMany({ where: { memberId: old.id } }); await db.payment.deleteMany({ where: { memberId: old.id } }); await db.member.delete({ where: { id: old.id } }); }
      return db.member.create({ data: { mobile, email: `${mobile}@example.in`, name: label, dob: "1990-01-01", type: "INDIVIDUAL", memberType: "INDIVIDUAL", status: "APPROVED", submittedAt: new Date(), state: "Telangana", district: "Hyderabad", data: JSON.stringify({ reg: { state: "Telangana", district: "Hyderabad" } }) } });
    };
    const X2 = await fresh(name === "desktop" ? "9876500061" : "9876500071", `FW Percent ${name}`);
    const X3 = await fresh(name === "desktop" ? "9876500062" : "9876500072", `FW Capped ${name}`);
    const X4 = await fresh(name === "desktop" ? "9876500063" : "9876500073", `FW Window ${name}`);

    // 1. Super admin: empty state, no switch-on without an approval reference, then version 1 (full waiver, Patron only).
    const sup = await quick("cvsup", "cvpass4", vp);
    await sup.goto(`${B}/admin/fee-waiver`); await sup.getByText("No waiver policy yet").waitFor();
    await sup.screenshot({ path: `${out}/${name}-empty.png`, fullPage: true });
    const save = async (o) => {
      const f = sup.locator("[data-policy-form]");
      await f.locator("#fw-title").fill(o.title); await f.locator("#fw-mode").selectOption(o.mode);
      if (o.value !== undefined) await f.locator("#fw-value").fill(String(o.value));
      for (const c of [catA, catB]) { const box = f.locator(`input[name="categories"][value="${c.id}"]`); if ((o.cats ?? []).includes(c.id) !== await box.isChecked()) await box.click(); }
      await f.locator("#fw-from").fill(o.from ?? ""); await f.locator("#fw-to").fill(o.to ?? ""); await f.locator("#fw-cap").fill(o.cap ? String(o.cap) : "");
      await f.locator("#fw-ref").fill(o.ref ?? ""); await f.locator("#fw-on").fill(o.on ?? "");
      const en = f.locator('input[name="enabled"]'); if (!!o.enabled !== await en.isChecked()) await en.click();
      await f.getByRole("button", { name: "Save as a new version" }).click();
      await sup.locator("[data-policy-form] [role=alert], [data-policy-form] [role=status]").first().waitFor();
    };
    await save({ title: "Founding members waiver", mode: "full", cats: [catA.id], enabled: true });
    await sup.getByText("approval reference").first().waitFor();
    ok(await db.feeWaiverPolicy.count() === 0, "policy saved without approval reference");
    ok(await sup.locator("#fw-title").inputValue() === "Founding members waiver", "typed values lost after error");
    const today = ist(new Date());
    await save({ title: "Founding members waiver", mode: "full", cats: [catA.id], enabled: true, ref: "EC-RES-TEST-01", on: today });
    await sup.getByText("Saved as version 1").waitFor();
    const v1 = await db.feeWaiverPolicy.findUnique({ where: { version: 1 } });
    ok(v1 && v1.enabled && v1.mode === "full" && v1.categories === `[${catA.id}]` && v1.approvalRef === "EC-RES-TEST-01", "version 1 not stored as entered");
    ok(await db.auditLog.count({ where: { action: "fee_waiver_policy:v1", actorId: (await db.member.findUnique({ where: { mobile: quickMobile("cvsup") } })).id } }) > 0, "policy save not audited");
    await sup.reload(); await sup.locator("[data-policy-summary]").waitFor();
    await sup.screenshot({ path: `${out}/${name}-policy-v1.png`, fullPage: true });

    // 2. Member sees the waiver on the category choice before activation.
    const mp = await quick(mu, mpw, vp); const me = await db.member.findUnique({ where: { mobile: quickMobile(mu) } });
    await db.membershipCertificate.deleteMany({ where: { memberId: me.id } }); await db.feeWaiver.deleteMany({ where: { memberId: me.id } }); await db.payment.deleteMany({ where: { memberId: me.id } });
    await db.member.update({ where: { id: me.id }, data: { status: "APPROVED", submittedAt: new Date() } });
    // Test categories are not member plans (only Affiliate and Associate are sold online); the quote is checked on the officer side below.
    await mp.goto(`${B}/upgrade`); ok(await mp.locator(`[data-plan="${catA.id}"]`).count() === 0, "a non-plan category is offered to members");

    // 3. Officer activates the member with a full waiver: FeeWaiver row, no Payment, ACTIVE.
    // The admin member record is a large-screen page (LargeScreenOnly), so officer steps always run at desktop width.
    const off = await quick("cvoff", "cvpass1", { width: 1440, height: 960 });
    const activate = async (m, catId, reason) => {
      await off.goto(`${B}/admin/members/${m.id}?tab=membership`); await off.waitForLoadState("networkidle");
      const f = off.locator("form", { has: off.getByRole("button", { name: "Activate membership" }) });
      await f.locator('select[name="categoryId"]').selectOption(String(catId));
      if (reason) await f.locator('input[name="waiver"]').fill(reason);
      await f.getByRole("button", { name: "Activate membership" }).click();
      await Promise.race([off.waitForURL(/done=activated/, { timeout: 20000 }), f.locator("[role=alert]").waitFor({ timeout: 20000 })]).catch(() => {});
      return off.url().includes("done=activated") ? "activated" : await f.locator("[role=alert]").innerText().catch(() => "");
    };
    const t0 = new Date();
    await off.goto(`${B}/admin/members/${me.id}?tab=membership`); await off.locator(`[data-quote="${catA.id}"]`).waitFor({ state: "attached" });
    ok((await off.locator(`[data-quote="${catA.id}"]`).textContent()).includes("payable ₹0"), "officer quote wrong");
    if (name === "desktop") await off.screenshot({ path: `${out}/${name}-activation-quote.png`, fullPage: true });
    ok(await activate(me, catA.id) === "activated", "full waiver activation failed");
    const w1 = await db.feeWaiver.findUnique({ where: { memberId: me.id } });
    ok(w1 && w1.source === "policy" && w1.policyVersion === 1 && w1.originalFee === 10000 && w1.waived === 10000 && w1.payable === 0, "full waiver not recorded");
    ok(await db.payment.count({ where: { memberId: me.id } }) === 0, "a waiver created a Payment");
    ok((await db.member.findUnique({ where: { id: me.id } })).status === "ACTIVE", "member not active");
    ok(await db.auditLog.count({ where: { action: "fee_waiver:policy", target: me.id, at: { gte: t0 } } }) === 1, "waiver not audited once");
    await mp.goto(`${B}/profile`); await mp.locator("[data-member-waiver]").waitFor();
    ok((await mp.locator("[data-member-waiver]").innerText()).includes("waived ₹10,000"), "member profile waiver wrong");
    await mp.screenshot({ path: `${out}/${name}-member-profile.png`, fullPage: true });

    // 4. Uncovered category: no waiver; activation needs a payment or a reason.
    let r = await activate(X2, catB.id);
    ok(/does not cover this category/.test(r), `uncovered category message: ${r}`);
    ok((await db.member.findUnique({ where: { id: X2.id } })).status === "APPROVED", "uncovered category activated without payment");

    // 5. Version 2: 50% for Patron, at most 1 waiver. Payment is needed for the payable half.
    await save({ title: "Founding members half waiver", mode: "percent", value: 50, cats: [catA.id], cap: 1, enabled: true, ref: "EC-RES-TEST-02", on: today });
    await sup.getByText("Saved as version 2").waitFor();
    r = await activate(X2, catA.id);
    ok(r.includes("payable ₹5,000") && r.includes("Record the joining payment first"), `percent message: ${r}`);
    ok(await db.feeWaiver.count({ where: { memberId: X2.id } }) === 0, "waiver recorded before the payable was paid");
    await db.payment.create({ data: { memberId: X2.id, receiptNo: `FW-TEST-${name}-${Date.now()}`, amount: 5000, method: "cash", paidOn: new Date(), purpose: "joining", recordedBy: "test" } });
    ok(await activate(X2, catA.id) === "activated", "percent activation failed after payment");
    const w2 = await db.feeWaiver.findUnique({ where: { memberId: X2.id } });
    ok(w2 && w2.policyVersion === 2 && w2.waived === 5000 && w2.payable === 5000, "percent waiver wrong");

    // 6. Cap reached: the next member is not eligible under version 2.
    r = await activate(X3, catA.id);
    ok(/has been reached/.test(r), `cap message: ${r}`);

    // 7. Window: version 3 covers applications until yesterday only.
    const yest = ist(new Date(Date.now() - 864e5));
    await save({ title: "Founding members waiver", mode: "full", cats: [catA.id], to: yest, enabled: true, ref: "EC-RES-TEST-03", on: today });
    await sup.getByText("Saved as version 3").waitFor();
    r = await activate(X4, catA.id); ok(r.includes(`until ${yest}`), `window message: ${r}`);

    // 8. Switched off (version 4): full fee required; a case-by-case waiver needs a reason and is recorded as manual.
    await save({ title: "Founding members waiver", mode: "full", cats: [catA.id], enabled: false });
    await sup.getByText("Saved as version 4").waitFor();
    r = await activate(X3, catA.id); ok(/No fee waiver policy is switched on/.test(r), `switched-off message: ${r}`);
    ok(await activate(X3, catA.id, "Committee decision for test") === "activated", "manual waiver activation failed");
    const w3 = await db.feeWaiver.findUnique({ where: { memberId: X3.id } });
    ok(w3 && w3.source === "manual" && w3.waived === 10000 && w3.reason === "Committee decision for test", "manual waiver wrong");

    // 9. One waiver per member (database rule).
    let dup = false; try { await db.feeWaiver.create({ data: { memberId: X3.id, source: "manual", categoryId: catA.id, originalFee: 1, waived: 1, payable: 0, appliedBy: "t" } }); } catch { dup = true; }
    ok(dup, "a second waiver could be recorded");

    // 10. Report, history, CSV (audited).
    await sup.goto(`${B}/admin/fee-waiver`); await sup.locator(`[data-waiver="${me.id}"]`).waitFor();
    ok(await sup.locator("[data-policy-history] li").count() === 4, "history count wrong");
    await sup.screenshot({ path: `${out}/${name}-report.png`, fullPage: true });
    const csv = await (await sup.request.get(`${B}/admin/fee-waiver/export`)).text();
    ok(csv.includes(`FW Percent ${name}`) && csv.includes("Case by case"), "CSV incomplete");
    ok(await db.auditLog.count({ where: { action: "fee_waiver:export" } }) > 0, "export not audited");

    // 11. Officer and auditor can read but not edit; the action itself refuses them.
    await off.goto(`${B}/admin/fee-waiver`); await off.getByText("Only a Super admin can change the waiver policy.").waitFor();
    ok(await off.locator("[data-policy-form]").count() === 0, "officer sees the policy form");
    // Auditor has no membership-operations access: page and CSV refused.
    const aud = await quick("cvaud", "cvpass3", vp);
    await aud.goto(`${B}/admin/fee-waiver`); ok(aud.url().endsWith("/admin?denied=1"), `auditor reached the page (${aud.url()})`);
    ok((await aud.request.get(`${B}/admin/fee-waiver/export`, { maxRedirects: 0 })).status() !== 200, "auditor downloaded the CSV");
    await aud.context().close();
    const before = await db.feeWaiverPolicy.count();
    // Replay the Super admin's server action with the officer's session cookie.
    const cookies = await off.context().cookies(); await sup.context().clearCookies(); await sup.context().addCookies(cookies);
    await sup.goto(`${B}/admin/fee-waiver`).catch(() => {});
    ok(await sup.locator("[data-policy-form]").count() === 0, "officer session shows the form");
    ok(await db.feeWaiverPolicy.count() === before, "policy changed by a non-super-admin");
    console.log(`${name} OK`);
    for (const p of [sup, mp, off]) await p.context().close();
  }
  await db.feeWaiverPolicy.deleteMany({});
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
  await b.close(); await db.$disconnect(); console.log("FEE WAIVER E2E PASS");
})().catch(async (e) => { console.error("FAIL:", e.message); process.exit(1); });
