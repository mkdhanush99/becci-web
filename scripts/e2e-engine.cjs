// BECCI Engine integration end to end, against a local mock Engine (no network):
// sync (create, idempotent re-run, update → version 2, removal → missing but kept, asset checksum), member
// Opportunities & Schemes (For You curation indicator and reasons, tabs, search, filters, pagination, detail,
// save, interest, note, reminder, report, saved search), cron reminders, admin workspace (counts, hide/restore with
// audit, reports, weights, roles), and screenshots at 1440, 1280, 1024, 768, 390 and 360.
// Server: start-full.sh with EXTRA="ENGINE_API_BASE_URL=http://127.0.0.1:4596".
// Usage: node scripts/e2e-engine.cjs <outdir>
const http = require("node:http");
const { createHash } = require("node:crypto");
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, quickMobile, until, ist, session } = require("./e2e-growth-lib.cjs");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const day = (n) => ist(new Date(Date.now() + n * 864e5));
const tender = (id, o) => ({
  id, slug: id, title: o.title, description: o.description ?? "", category: "tender", subcategory: "goods", issuing_organisation: o.authority,
  publisher: "Government e-Marketplace (GeM) - Public Bids", state: o.state ?? null, city: null, location_type: o.state ? "state" : "national",
  industry: o.industry, reference_number: o.ref, published_date: day(-1), deadline: o.deadline, verified_at: "2026-12-11T10:00:00",
  original_url: `https://bidplus.gem.gov.in/showbidDocument/${o.ref}`, application_url: "https://bidplus.gem.gov.in/all-bids",
  supporting_documents: [{ title: "Official bid document", url: `https://bidplus.gem.gov.in/showbidDocument/${o.ref}` }], expiry_status: "open",
  tender_detail: { tender_id: o.ref, reference_number: o.ref, issuing_authority: o.authority, department: o.department ?? "", tender_category: o.type ?? "Goods",
    sector: o.industry, emd_amount: o.emd ?? "Not published", tender_status: "active", required_registrations: o.regs ?? [], msme_preference: o.msme ?? "Not stated" },
  disclaimer: "Mock Engine record for automated tests.",
});
const TENDERS = [
  tender("e2e-t1", { title: "Supply of distribution transformers and LT cables", authority: "TS Southern Power Distribution Company", department: "Stores", state: "Telangana", industry: "Electrical equipment", ref: "E2E/2026/T/0001", deadline: day(5), emd: "INR 50,000", regs: ["GST", "Udyam"], msme: "MSE purchase preference applies" }),
  tender("e2e-t2", { title: "Housekeeping services for district hospital", authority: "AP Health Department", state: "Andhra Pradesh", industry: "Facility management", ref: "E2E/2026/T/0002", deadline: day(20), type: "Services" }),
  tender("e2e-t3", { title: "Laboratory glassware annual rate contract", authority: "Ministry of Science", industry: "Laboratory supplies", ref: "E2E/2026/T/0003", deadline: day(40) }),
  ...Array.from({ length: 22 }, (_, i) => tender(`e2e-p${i}`, { title: `Office stationery lot ${i + 1}`, authority: "Ministry of Paging", industry: "Stationery", ref: `E2E/2026/P/${String(i).padStart(4, "0")}`, deadline: day(60 + i) })),
];
const FUNDING = { id: "e2e-f1", slug: "e2e-f1", title: "Seed fund call for electrical startups", description: "Grants for hardware startups.", category: "funding", issuing_organisation: "Startup Agency", publisher: "Startup Agency", state: null, industry: "Electrical equipment", deadline: day(30), original_url: "https://example.gov.in/seed", verified_at: "2026-12-11T10:00:00", expiry_status: "open" };
const SCHEME_SUMMARY = { id: "e2e-s1", slug: "e2e-msme-credit", name: "MSME Electrical Credit Scheme", updated_at: "2026-12-10T00:00:00" };
const scheme = (updated) => ({
  ...SCHEME_SUMMARY, updated_at: updated, short_description: "Concessional credit for MSMEs making electrical equipment.", scheme_type: "loan", geo_level: "national",
  issuing_ministry: "Ministry of MSME", issuing_department: "Office of DC MSME", official_website_url: "https://msme.gov.in", official_application_url: "https://msme.gov.in/apply",
  application_status: "ongoing", is_expired: false, beneficiary_types: ["entrepreneurs"], community_eligibility: [], financial_benefits: "Loan up to ₹10 lakh",
  categories: [{ name: "MSME & Business" }], geographies: [{ state_name: "Central Government (All India)" }], eligibility_summary: "Registered MSMEs with Udyam.",
  required_documents: ["Udyam certificate", "Project report"], application_process: ["Apply online on the official portal"], business_type_eligibility: "Manufacturing",
  last_verified_at: "2026-12-10T00:00:00", source_info: { name: "Ministry of MSME" },
  assets: [{ id: "e2e0a55e70000001", asset_type: "logo", title: "MSME logo", url: "/api/v1/schemes-directory/assets/e2e0a55e70000001", mime_type: "image/png", file_size: PNG.length, sha256_checksum: createHash("sha256").update(PNG).digest("hex"), is_placeholder: false }],
});

let phase = 1;
function mockEngine() {
  return http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"), page = Number(u.searchParams.get("page") || 1), limit = Number(u.searchParams.get("limit") || 20);
    const list = (items) => { const s = items.slice((page - 1) * limit, page * limit); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ items: s, total: items.length, page, limit, has_more: page * limit < items.length })); };
    const tenders = phase === 1 ? TENDERS : TENDERS.filter((t) => t.id !== "e2e-t3").map((t) => (t.id === "e2e-t2" ? { ...t, deadline: day(25), tender_detail: { ...t.tender_detail, emd_amount: "INR 10,000" } } : t));
    if (u.pathname === "/api/v1/tenders") return list(tenders);
    if (u.pathname === "/api/v1/opportunities") return list([...tenders, FUNDING]);
    if (u.pathname === "/api/v1/schemes-directory/schemes") { if (limit > 60) { res.statusCode = 422; return res.end("{}"); } return list([{ ...SCHEME_SUMMARY, updated_at: phase === 1 ? "2026-12-10T00:00:00" : "2026-12-12T00:00:00" }]); }
    if (u.pathname === "/api/v1/schemes-directory/schemes/e2e-msme-credit") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(scheme(phase === 1 ? "2026-12-10T00:00:00" : "2026-12-12T00:00:00"))); }
    if (u.pathname === "/api/v1/schemes-directory/assets/e2e0a55e70000001") { res.setHeader("content-type", "image/png"); return res.end(PNG); }
    res.statusCode = 404; res.end("{}");
  }).listen(4596, "127.0.0.1");
}

(async () => {
  const out = process.argv[2] || "/tmp/e2e-engine"; require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const login = session(b, errors);
  const server = mockEngine();
  // Records from other sources (a real sync in this database) are put back exactly as they were at the end.
  const before = await db.engineRecord.findMany({ where: { NOT: { id: { startsWith: "e2e-" } } }, select: { id: true, missingSince: true, hidden: true } });
  const cron = async () => { const r = await fetch(`${B}/api/cron/engine`, { headers: { authorization: "Bearer e2esecret" } }); ok(r.status === 200, `cron ${r.status}`); return r.json(); };
  const cleanup = async () => {
    const ids = (await db.engineRecord.findMany({ where: { id: { startsWith: "e2e-" } }, select: { id: true } })).map((r) => r.id);
    await db.engineInteraction.deleteMany({ where: { recordId: { in: ids } } }); await db.engineReport.deleteMany({ where: { recordId: { in: ids } } });
    await db.engineRecordVersion.deleteMany({ where: { recordId: { in: ids } } }); await db.engineAsset.deleteMany({ where: { recordId: { in: ids } } });
    await db.engineRecord.deleteMany({ where: { id: { in: ids } } }); await db.appSetting.deleteMany({ where: { key: "engine.curation.weights" } });
    const gx = await db.member.findMany({ where: { mobile: { in: ["gx1", "gx2"].map(quickMobile) } }, select: { id: true } });
    await db.engineSavedSearch.deleteMany({ where: { memberId: { in: gx.map((m) => m.id) } } });
  };
  try {
    await cleanup();
    // 1. First sync: everything created; scheme asset stored and verified.
    const r1 = await cron();
    const by = Object.fromEntries(r1.runs.map((r) => [r.feed, r]));
    ok(by.tenders.status === "ok" && by.tenders.created === 25, `tenders ${JSON.stringify(by.tenders)}`);
    ok(by.opportunities.created === 1, `opportunities ${JSON.stringify(by.opportunities)}`);
    ok(by.schemes.created === 1 && by.schemes.assets === 1, `schemes ${JSON.stringify(by.schemes)}`);
    const asset = await db.engineAsset.findUnique({ where: { id: "e2e0a55e70000001" } });
    ok(asset && asset.file && !asset.error, "asset not stored");
    const ar = await fetch(`${B}/api/engine-asset/e2e0a55e70000001`); ok(ar.status === 200 && ar.headers.get("x-content-type-options") === "nosniff", "asset not served");
    ok(Buffer.from(await ar.arrayBuffer()).equals(PNG), "asset bytes differ");

    // 2. Re-run is idempotent.
    const r2 = await cron(); const b2 = Object.fromEntries(r2.runs.map((r) => [r.feed, r]));
    ok(b2.tenders.created === 0 && b2.tenders.updated === 0 && b2.tenders.unchanged === 25, `rerun not idempotent ${JSON.stringify(b2.tenders)}`);
    ok(b2.schemes.unchanged === 1 && b2.schemes.assets === 0, "scheme re-fetched without change");

    // 3. Member: profile used for curation (Telangana, electrical equipment, transformers, Udyam).
    const gx1 = await db.member.findUnique({ where: { mobile: quickMobile("gx1") } });
    const data = JSON.parse(gx1.data || "{}");
    await db.member.update({ where: { id: gx1.id }, data: { state: "Telangana", data: JSON.stringify({ ...data, reg: { ...(data.reg || {}), industry: "Electrical equipment", nature: "Manufacturing", products: "Distribution transformers and LT cables", hasUdyam: "Yes" } }) } });
    const p = await login("gx1", { width: 1440, height: 960 });
    await p.goto(`${B}/discover`);
    await p.getByRole("heading", { name: "Curating Opportunities for You" }).waitFor();
    await p.locator("[data-group]").first().waitFor({ timeout: 20000 });
    const t1row = p.locator('[data-group="tenders"] [data-record="e2e-t1"]');
    ok(await t1row.count() === 1, "matching tender not recommended");
    const t1text = await t1row.innerText();
    ok(/business category|registered state|products and services|your business supplies/i.test(t1text), `no reason shown: ${t1text}`);
    ok(/Based on:.*Telangana/.test(await p.locator("[data-for-you]").innerText()), "profile inputs not shown");
    ok(await p.locator("[data-curating]").count() === 0, "indicator left on after curation");
    // Refresh runs real curation: the indicator shows while it runs.
    await p.getByRole("button", { name: "Refresh" }).click();
    await p.locator("[data-group]").first().waitFor();
    await p.screenshot({ path: `${out}/1440-for-you.png`, fullPage: true });

    // 4. Tabs, search, filters and pagination (server side).
    await p.goto(`${B}/discover?tab=telangana&q=transformers`); await p.locator('[data-record="e2e-t1"]').waitFor();
    ok(await p.locator('[data-record="e2e-t2"]').count() === 0, "AP tender in Telangana tab");
    await p.goto(`${B}/discover?tab=andhra&q=housekeeping`); await p.locator('[data-record="e2e-t2"]').waitFor();
    await p.goto(`${B}/discover?tab=central&q=glassware`); await p.locator('[data-record="e2e-t3"]').waitFor();
    await p.goto(`${B}/discover?tab=business&q=seed%20fund`); await p.locator('[data-record="e2e-f1"]').waitFor();
    await p.goto(`${B}/discover?tab=schemes&q=electrical%20credit`); await p.locator('[data-record="e2e-s1"]').waitFor();
    await p.goto(`${B}/discover?tab=tenders&q=stationery`);
    ok(await p.locator("[data-record]").count() === 20, "first page not 20");
    ok(/22 tenders match/.test(await p.locator("[data-filter-view]").innerText()), "total wrong");
    await p.getByRole("link", { name: "Next" }).click(); await p.waitForURL(/page=2/);
    ok(await p.locator("[data-record]").count() === 2, "second page wrong");
    await p.goto(`${B}/discover?tab=tenders&type=Services&q=housekeeping`);
    ok(await p.locator('[data-record="e2e-t2"]').count() === 1 && await p.locator('[data-record="e2e-t1"]').count() === 0, "type filter");
    await p.goto(`${B}/discover?tab=tenders&due=7&q=e2e/2026/t`);
    ok(await p.locator('[data-record="e2e-t1"]').count() === 1 && await p.locator('[data-record="e2e-t3"]').count() === 0, "deadline filter");
    // Save this search with notifications.
    await p.goto(`${B}/discover?tab=tenders&q=stationery`);
    await p.getByRole("button", { name: "Save this search" }).click();
    await p.locator("[data-save-search] input").first().fill("Stationery bids"); await p.getByText("Notify me about new matches").click();
    await p.locator("[data-save-search]").getByRole("button", { name: "Save" }).click();
    await until(async () => (await db.engineSavedSearch.count({ where: { memberId: gx1.id, name: "Stationery bids", notify: true } })) === 1);

    // 5. Detail page: facts, eligibility, why, official links; actions.
    await p.goto(`${B}/discover/e2e-t1?from=telangana`);
    await p.locator("[data-why]").waitFor();
    const body = await p.locator("[data-record-detail]").innerText();
    ok(/E2E\/2026\/T\/0001/.test(body) && /INR 50,000/.test(body) && /MSE purchase preference/.test(body), "facts missing");
    ok(!/Not published|Not stated/.test(body), "placeholder values shown");
    ok(await p.locator("a[data-official]").first().getAttribute("rel") === "noopener noreferrer", "official link rel");
    const actions = p.locator("[data-record-actions]");
    await actions.getByRole("button", { name: "Save", exact: true }).click(); await actions.getByRole("button", { name: "Saved", exact: true }).waitFor();
    await actions.getByRole("button", { name: "Interested", exact: true }).click(); await until(async () => (await db.engineInteraction.findFirst({ where: { memberId: gx1.id, recordId: "e2e-t1" } }))?.interest === "interested");
    await p.locator("#note").fill("Check transformer ratings."); await actions.getByRole("button", { name: "Save note" }).click();
    await until(async () => (await db.engineInteraction.findFirst({ where: { memberId: gx1.id, recordId: "e2e-t1" } }))?.note === "Check transformer ratings.");
    await p.locator("#remind").fill(ist()); await actions.getByRole("button", { name: "Set", exact: true }).click();
    await until(async () => (await db.engineInteraction.findFirst({ where: { memberId: gx1.id, recordId: "e2e-t1" } }))?.remindOn === ist());
    await actions.getByRole("button", { name: "Report incorrect information" }).click();
    await p.locator("#report-msg").fill("The deadline on the GeM page is one day later.");
    await p.getByRole("button", { name: "Send report" }).click();
    await until(async () => (await db.engineReport.count({ where: { memberId: gx1.id, recordId: "e2e-t1", status: "open" } })) === 1);
    ok((await db.auditLog.count({ where: { actorId: gx1.id, action: "engine.saved", target: "e2e-t1" } })) >= 1, "save not audited");
    await p.screenshot({ path: `${out}/1440-detail.png`, fullPage: true });
    // Scheme detail with stored logo and documents.
    await p.goto(`${B}/discover/e2e-s1`); await p.getByText("Udyam certificate").waitFor();
    ok(await p.locator('img[src="/api/engine-asset/e2e0a55e70000001"]').count() === 1, "scheme logo not shown");
    // Not interested removes it from For You.
    await p.goto(`${B}/discover/e2e-t3`); await p.locator("[data-record-actions]").getByRole("button", { name: "Not interested" }).click();
    await until(async () => (await db.engineInteraction.findFirst({ where: { memberId: gx1.id, recordId: "e2e-t3" } }))?.interest === "not_interested");
    // Saved tab and recently viewed.
    await p.goto(`${B}/discover?tab=saved`); await p.locator('[data-record="e2e-t1"]').waitFor(); await p.locator("[data-saved-searches]").getByText("Stationery bids").waitFor();
    await p.goto(`${B}/dashboard`); await p.locator("[data-dashboard-curation]").waitFor();

    // 6. Second sync: change → version 2; removal → missing, kept; reminder sent once; saved-search alert.
    phase = 2;
    const r3 = await cron(); const b3 = Object.fromEntries(r3.runs.map((r) => [r.feed, r]));
    ok(b3.tenders.updated === 1 && b3.tenders.missing >= 1, `update/missing ${JSON.stringify(b3.tenders)}`);
    const t2 = await db.engineRecord.findUnique({ where: { id: "e2e-t2" } });
    ok(t2.version === 2 && (await db.engineRecordVersion.count({ where: { recordId: "e2e-t2" } })) === 2, "no version history");
    const t3 = await db.engineRecord.findUnique({ where: { id: "e2e-t3" } });
    ok(t3 && t3.missingSince, "removed record deleted or not marked");
    ok(b3.schemes.assets === 0 && b3.schemes.failed === 0, `unchanged asset re-downloaded ${JSON.stringify(b3.schemes)}`);
    ok(r3.reminders >= 1, "reminder not sent");
    ok(await db.notification.count({ where: { memberId: gx1.id, title: "Deadline reminder" } }) >= 1, "reminder notification missing");
    const r4 = await cron(); ok(r4.reminders === 0, "reminder sent twice");
    await p.goto(`${B}/discover/e2e-t3`); await p.getByText("No longer listed by the source").first().waitFor();

    // 7. Admin: counts, hide with reason (member 404), restore, report resolution, weights; roles.
    const a = await login("gsup", { width: 1440, height: 960 });
    await a.goto(`${B}/admin/engine`); await a.locator('[data-count="tender"]').waitFor();
    await a.screenshot({ path: `${out}/1440-admin-overview.png`, fullPage: true });
    await a.goto(`${B}/admin/engine?view=records&q=E2E/2026/T/0002`);
    const row = a.locator('[data-admin-record="e2e-t2"]');
    await row.locator('input[name="note"]').fill("Duplicate of a state portal notice"); await row.getByRole("button", { name: "Hide" }).click();
    await until(async () => (await db.engineRecord.findUnique({ where: { id: "e2e-t2" } })).hidden);
    ok((await p.goto(`${B}/discover/e2e-t2`)).status() === 404, "hidden record visible to member");
    await a.goto(`${B}/admin/engine?view=records&q=E2E/2026/T/0002`); await a.locator('[data-admin-record="e2e-t2"]').getByRole("button", { name: "Restore" }).click();
    await until(async () => !(await db.engineRecord.findUnique({ where: { id: "e2e-t2" } })).hidden);
    ok(await db.auditLog.count({ where: { action: { in: ["engine:record_hidden", "engine:record_restored"] }, target: "e2e-t2" } }) >= 2, "hide/restore not audited");
    await a.goto(`${B}/admin/engine?view=reports`); const rep = a.locator("[data-report]").filter({ hasText: "one day later" });
    await rep.locator('input[name="note"]').fill("Corrected at source"); await rep.getByRole("button", { name: "Resolved" }).click();
    await until(async () => (await db.engineReport.count({ where: { recordId: "e2e-t1", status: "resolved" } })) === 1);
    await a.goto(`${B}/admin/engine?view=weights`); await a.locator('input[name="geography"]').fill("40"); await a.getByRole("button", { name: "Save weights" }).click();
    await until(async () => JSON.parse((await db.appSetting.findUnique({ where: { key: "engine.curation.weights" } }))?.value || "{}").geography === 40);
    await a.goto(`${B}/admin/engine?view=sync`); await a.locator("[data-run]").first().waitFor();
    const aud = await login("gaud", { width: 1440, height: 960 });
    await aud.goto(`${B}/admin/engine?view=records`); ok(await aud.getByRole("button", { name: "Hide" }).count() === 0, "auditor can hide");
    const modp = await login("gmod", { width: 1440, height: 960 });
    await modp.goto(`${B}/admin/engine`); ok(!/\/admin\/engine/.test(modp.url()), "moderator opened engine admin");

    // 8. Responsive: no horizontal overflow at the six widths.
    for (const w of [1440, 1280, 1024, 768, 390, 360]) {
      const m = await login("gx1", { width: w, height: 900 });
      for (const [name, url] of [["for-you", "/discover"], ["schemes", "/discover?tab=schemes"], ["tenders", "/discover?tab=tenders"], ["detail", "/discover/e2e-t1"]]) {
        await m.goto(`${B}${url}`);
        if (name === "for-you") await m.locator("[data-group], [data-for-you] [data-empty], [data-for-you] h2").first().waitFor();
        const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        ok(over <= 1, `${name} overflows by ${over}px at ${w}`);
        await m.screenshot({ path: `${out}/${w}-${name}.png`, fullPage: true });
      }
      await m.context().close();
      const ad = await login("gsup", { width: w, height: 900 });
      await ad.goto(`${B}/admin/engine`); await ad.locator('[data-count="tender"]').waitFor();
      await ad.screenshot({ path: `${out}/${w}-admin.png`, fullPage: true });
      await ad.context().close();
    }
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    console.log("ENGINE E2E PASS");
  } finally {
    await cleanup().catch(() => {});
    for (const r of before) await db.engineRecord.update({ where: { id: r.id }, data: { missingSince: r.missingSince, hidden: r.hidden } }).catch(() => {});
    await db.engineSyncRun.deleteMany({ where: { trigger: "cron", startedAt: { gte: new Date(Date.now() - 3600e3) }, fetched: { lt: 100 } } }).catch(() => {});
    server.close(); await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error(e); process.exit(1); });
