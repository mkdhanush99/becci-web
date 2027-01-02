// Scheme engagement, application tracking and admin analytics, end to end against `npm start` on :3000 (dev.db).
// Member 9876500013 views, opens, checks eligibility, saves, applies (tracked redirect), confirms a submission;
// admin 9999999999 checks KPIs, funnel, filters, exports, the board and the member's Scheme activity.
// Usage: node scripts/e2e-schemes.cjs <outdir>
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHmac } = require("node:crypto");
const fs = require("node:fs");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); console.log("  ✓ " + m); };
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (s) => { let bits = 0, v = 0; const o = []; for (const c of s.replace(/[^A-Z2-7]/g, "")) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); };
const totp = (secret, step = Math.floor(Date.now() / 30000)) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", b32(secret)).update(m).digest(); const o = h[h.length - 1] & 15; return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0"); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const out = process.argv[2] || "/tmp/e2e-schemes";
  fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const MEMBER = "9876500013", ADMIN = "9999999999";
  const me = await db.member.findUnique({ where: { mobile: MEMBER } });
  if (!me) throw new Error("member 9876500013 missing");
  // Clean slate for this member only.
  await db.schemeEvent.deleteMany({ where: { memberId: me.id } });
  await db.schemeApplication.deleteMany({ where: { memberId: me.id } });
  const scheme = await db.scheme.findFirst({ where: { status: "published" }, orderBy: { id: "asc" } });
  const sid = scheme.id;
  { const d = JSON.parse(me.data || "{}"); if (d.bdp?.savedOpportunities) { d.bdp.savedOpportunities = d.bdp.savedOpportunities.filter((x) => x !== `scheme:${sid}`); await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify(d) } }); } }
  const draft = await db.scheme.findFirst({ where: { status: "draft" } });
  const count = (where) => db.schemeEvent.count({ where: { memberId: me.id, ...where } });

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  // Keep the official sites out of the test: stop any request that leaves localhost.
  await ctx.route((u) => !u.href.startsWith(B), (r) => r.fulfill({ status: 200, body: "official site (stub)" }));
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));

  console.log("API guards");
  const anon = await (await b.newContext()).request.post(`${B}/api/scheme-events`, { data: { events: [{ schemeId: `scheme:${sid}`, type: "view", source: "list" }] } });
  ok(anon.status() === 401, "signed-out event rejected (401)");

  await p.goto(`${B}/sign-in`); await p.fill("#mobile", MEMBER);
  await p.getByRole("button", { name: "Send code" }).click(); await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL((u) => !u.pathname.includes("verify-otp"));

  const post = (events) => p.request.post(`${B}/api/scheme-events`, { data: { events } });
  let r = await (await post([{ schemeId: `scheme:${sid}`, type: "submitted" }, { schemeId: `scheme:${sid}`, type: "redirect" }, { schemeId: "post:1", type: "view" }, { schemeId: `scheme:${sid}`, type: "view<script>" }])).json();
  ok(r.stored === 0 && r.rejected === 4, "client cannot send submitted/redirect, non-scheme or bad types");
  if (draft) { r = await (await post([{ schemeId: `scheme:${draft.id}`, type: "view", source: "list" }])).json(); ok(r.stored === 0, "draft scheme not tracked"); }
  const bad = await p.request.post(`${B}/api/scheme-events`, { headers: { "content-type": "application/json" }, data: "not json" });
  ok(bad.status() === 400, "invalid JSON rejected");

  console.log("Impressions on the list (deduped)");
  // Schemes are listed under Opportunities & Schemes, not on /opportunities; the impression is sent as the list client sends it.
  await p.goto(`${B}/opportunities`); await p.getByRole("heading", { level: 1 }).waitFor();
  ok(await p.locator('[data-opp^="scheme:"]').count() === 0, "schemes are not repeated on /opportunities");
  for (let i = 0; i < 2; i++) await post([{ schemeId: `scheme:${sid}`, type: "view", source: "list", eventId: `e2e-view-${i}` }]);
  ok(await count({ schemeId: sid, type: "view" }) === 1, "one impression after two views (30-minute window)");
  ok(await count({ type: "view" }) >= 1, "impression recorded");

  console.log("Detail, revisit, eligibility, bookmark, share");
  await db.schemeEvent.create({ data: { schemeId: sid, memberId: me.id, type: "detail", eventId: "seed-yesterday", dedupeKey: `seed:${me.id}:${sid}`, source: "list", device: "desktop", at: new Date(Date.now() - 2 * 864e5) } });
  await p.goto(`${B}/opportunities/scheme:${sid}?src=list`);
  await p.locator("[data-apply]").waitFor(); await sleep(1500);
  await p.reload(); await p.locator("[data-apply]").waitFor(); await sleep(1500);
  ok(await count({ schemeId: sid, type: "detail" }) === 2, "detail open recorded once today (plus the seeded earlier one)");
  ok(await count({ schemeId: sid, type: "revisit" }) === 1, "revisit derived from an earlier day's visit, once per day");
  await p.getByRole("button", { name: "Check my eligibility" }).click();
  await p.locator("[data-eligibility-result]").waitFor(); await sleep(1200);
  ok(await count({ schemeId: sid, type: "eligibility" }) === 1, "eligibility check recorded");
  let app = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId: me.id, schemeId: sid } } });
  ok(app?.stage === "eligibility_checked", "application stage → Eligibility checked");
  await p.getByRole("button", { name: "Save opportunity" }).click(); await p.getByRole("button", { name: "Saved" }).waitFor();
  ok(await count({ schemeId: sid, type: "bookmark" }) === 1, "bookmark recorded server-side");
  { const sp = await ctx.newPage(); await sp.goto(`${B}/opportunities?tab=saved`); await sp.locator(`[data-opp="scheme:${sid}"]`).waitFor();
    await sp.goto(`${B}/opportunities`); await sp.getByRole("heading", { level: 1 }).waitFor(); ok(await sp.locator('[data-opp^="scheme:"]').count() === 0, "a saved scheme is under Saved only"); await sp.close(); }
  await p.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async () => {}; });
  await p.locator("[data-share]").click(); await sleep(1200);
  ok(await count({ schemeId: sid, type: "share" }) === 1, "share recorded");
  await p.screenshot({ path: `${out}/member-detail-eligibility.png`, fullPage: true });

  console.log("Apply click + redirect (double click)");
  const pops = [];
  ctx.on("page", (np) => pops.push(np));
  await p.locator("[data-apply]").click(); await p.locator("[data-apply]").click();
  await sleep(2500);
  ok(await count({ schemeId: sid, type: "apply_click" }) === 1, "double click on Apply stored once");
  ok(await count({ schemeId: sid, type: "redirect" }) === 1, "server recorded one redirect to the official site");
  ok(pops.length >= 1 && pops[0].url().startsWith(new URL(scheme.link).origin), "member was sent to the official link");
  app = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId: me.id, schemeId: sid } } });
  ok(app.stage === "redirected" && !app.submittedAt, "redirect does NOT mark the application as submitted");
  for (const np of pops) await np.close();

  console.log("Member confirmation");
  await p.reload(); await p.locator("[data-application-status]").waitFor();
  await p.screenshot({ path: `${out}/member-did-you-submit.png`, fullPage: true });
  await p.fill("#appRef", "PMEGP/TS/2026/123");
  await p.getByRole("button", { name: "I submitted my application" }).click();
  await p.getByText("confirmed by you").waitFor();
  app = await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId: me.id, schemeId: sid } } });
  ok(app.stage === "submitted" && app.submittedSource === "member" && app.reference === "PMEGP/TS/2026/123", "submitted with source = member and reference");
  ok(await count({ schemeId: sid, type: "submitted", source: "member" }) === 1, "submitted event stored with source member");
  await p.screenshot({ path: `${out}/member-submitted.png`, fullPage: true });

  console.log("Rate limit");
  const now = Date.now();
  await db.schemeEvent.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ schemeId: sid, memberId: me.id, type: "view", eventId: `rl${i}`, dedupeKey: `rl:${me.id}:${now}:${i}`, at: new Date(now - 1000) })) });
  const rl = await post([{ schemeId: `scheme:${sid}`, type: "share", source: "detail" }]);
  ok(rl.status() === 429, "over 120 events a minute → 429");
  await db.schemeEvent.deleteMany({ where: { memberId: me.id, eventId: { startsWith: "rl" } } });

  // Expected numbers for the admin check (this member + any other members' activity today).
  const dayStart = new Date(Date.parse(new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10) + "T00:00:00Z") - 5.5 * 36e5);
  const today = { at: { gte: dayStart } };
  const exp = {
    views: await db.schemeEvent.count({ where: { ...today, schemeId: sid, type: { in: ["view", "detail"] } } }),
    apply: await db.schemeEvent.count({ where: { ...today, schemeId: sid, type: "apply_click" } }),
    redirects: await db.schemeEvent.count({ where: { ...today, schemeId: sid, type: "redirect" } }),
    members: (await db.schemeEvent.findMany({ where: { ...today, schemeId: sid }, distinct: ["memberId"], select: { memberId: true } })).length,
    submitted: await db.schemeApplication.count({ where: { schemeId: sid, submittedAt: { gte: dayStart } } }),
  };

  console.log("Admin analytics");
  await db.otp.deleteMany({ where: { mobile: ADMIN } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: "", mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null, adminRole: "super_admin", adminActive: true } });
  const actx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const a = await actx.newPage(); a.on("pageerror", (e) => errs.push(e.message));
  await a.goto(`${B}/admin`); await a.waitForURL("**/admin/sign-in");
  await a.fill("#mobile", ADMIN); await a.getByRole("button", { name: "Send code" }).click();
  await a.waitForURL("**/admin/sign-in?step=otp"); await a.fill("#code", "1234"); await a.getByRole("button", { name: "Continue" }).click();
  const secret = (await a.getByTestId("totp-secret").textContent()).replace(/\s/g, "");
  await a.fill("#totp", totp(secret)); await a.getByRole("button", { name: "Verify and sign in" }).click(); await a.waitForURL(`${B}/admin`);

  await a.goto(`${B}/admin/analytics/schemes?r=today&scheme=${sid}`);
  await a.locator("[data-kpis]").waitFor();
  const kpi = async (l) => Number((await a.locator(`[data-kpi="${l}"] .t-h1`).textContent()).replace(/,/g, ""));
  ok(await kpi("Views") === exp.views, `Views KPI = ${exp.views}`);
  ok(await kpi("Unique members") === exp.members, `Unique members KPI = ${exp.members}`);
  ok(await kpi("Apply clicks") === exp.apply, `Apply clicks KPI = ${exp.apply}`);
  ok(await kpi("Confirmed applications") === exp.submitted, `Confirmed applications KPI = ${exp.submitted}`);
  ok((await a.locator('[data-rate="Redirects"]').textContent()) === String(exp.redirects), "Redirects rate tile");
  const fun = await a.locator('[data-chart="Scheme funnel"] [data-bar]').allTextContents();
  ok(fun.length === 8, "funnel has 8 steps");
  ok(/^Viewed/.test(fun[0]) && /Application submitted/.test(fun[5]), "funnel order Viewed → … → Submitted → outcomes");
  const row = a.locator(`[data-scheme-row="${sid}"]`);
  ok((await row.locator('[data-col="views"]').textContent()) === String(exp.views), "performance table views");
  ok((await row.locator('[data-col="submitted"]').textContent()) === String(exp.submitted), "performance table confirmed applications");
  await a.screenshot({ path: `${out}/admin-scheme-analytics.png`, fullPage: true });

  // Date filter: a custom range in the past excludes today's activity.
  await a.goto(`${B}/admin/analytics/schemes?r=custom&from=2025-01-01&to=2025-01-31&scheme=${sid}`);
  ok(await kpi("Views") === 0, "custom past range shows 0 views");
  // Member filter and status filter
  await a.goto(`${B}/admin/analytics/schemes?r=7d&member=${me.id}&status=submitted`);
  ok(await kpi("Confirmed applications") === 1, "member + status filters");
  await a.goto(`${B}/admin/analytics/schemes?r=30d`);
  await a.screenshot({ path: `${out}/admin-scheme-analytics-30d.png`, fullPage: true });
  // Sorting + search
  await a.goto(`${B}/admin/analytics/schemes?r=today&sort=name&dir=asc&q=${encodeURIComponent(scheme.name.slice(0, 12))}`);
  ok(await a.locator(`[data-scheme-row="${sid}"]`).count() === 1, "search finds the scheme");

  // Exports
  const csv = await (await a.request.get(`${B}/admin/analytics/schemes/export?r=today&scheme=${sid}&fmt=csv`)).text();
  const lines = csv.replace(/^﻿/, "").trim().split(/\r\n/);
  const cells = lines[1].match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
  ok(lines.length === 2 && cells[0] === scheme.name && Number(cells[2]) === exp.views && Number(cells[6]) === exp.apply && Number(cells[8]) === exp.submitted, "CSV export matches the dashboard");
  const xls = await (await a.request.get(`${B}/admin/analytics/schemes/export?r=today&scheme=${sid}&fmt=xls`)).text();
  ok(xls.includes("<Workbook") && xls.includes(`<Data ss:Type="Number">${exp.views}</Data>`), "Excel export has numeric cells");
  fs.writeFileSync(`${out}/scheme-performance.csv`, csv);

  console.log("Application board");
  await a.goto(`${B}/admin/schemes/applications?scheme=${sid}`);
  const subCount = Number(await a.locator('[data-column="submitted"] [data-count]').getAttribute("data-count"));
  ok(subCount === await db.schemeApplication.count({ where: { schemeId: sid, stage: "submitted" } }), "board count per stage matches the database");
  const card = a.locator(`[data-card="${app.id}"]`);
  await card.locator("summary").click();
  await card.locator('select[name="to"]').selectOption("approved");
  await card.locator('input[name="reason"]').evaluate((i) => { i.removeAttribute("minlength"); i.removeAttribute("required"); });
  await card.locator('input[name="reason"]').fill("x");
  await card.getByRole("button", { name: "Save" }).click();
  await card.getByRole("alert").waitFor();
  ok((await db.schemeApplication.findUnique({ where: { id: app.id } })).stage === "submitted", "change without a real reason refused");
  await card.locator('input[name="reason"]').fill("Department confirmed approval by email");
  await card.getByRole("button", { name: "Save" }).click();
  await a.locator(`[data-column="approved"] [data-card="${app.id}"]`).waitFor();
  app = await db.schemeApplication.findUnique({ where: { id: app.id }, include: { logs: true } });
  ok(app.stage === "approved" && app.outcomeSource === "admin" && app.submittedSource === "member", "approved by admin, submission source kept");
  ok(app.logs.some((l) => l.by === "admin" && l.to === "approved" && l.reason.includes("Department")), "stage history logged");
  ok(await db.auditLog.count({ where: { action: "scheme_application.stage", target: `${me.id}:scheme:${sid}` } }) >= 1, "audit log entry");
  await a.screenshot({ path: `${out}/admin-application-board.png`, fullPage: true });

  console.log("Member record → Scheme activity");
  await a.goto(`${B}/admin/members/${me.id}?tab=schemes`);
  await a.locator("[data-scheme-activity]").waitFor();
  ok((await a.locator('[data-sa="Apply clicks"]').textContent()) === "1" && (await a.locator('[data-sa="Member-confirmed submissions"]').textContent()) === "1", "activity counts");
  await a.fill('[data-scheme-timeline] input', "redirect");
  ok(await a.locator('[data-scheme-timeline] [data-event]').count() === 1, "timeline search");
  await a.fill('[data-scheme-timeline] input', "");
  await a.screenshot({ path: `${out}/admin-member-scheme-activity.png`, fullPage: true });

  console.log("Permissions");
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { adminRole: "moderator" } });
  for (const path of ["/admin/analytics/schemes", "/admin/schemes/applications"]) {
    await a.goto(`${B}${path}`); ok(a.url().includes("denied=1"), `moderator denied ${path}`);
  }
  const ex = await a.request.get(`${B}/admin/analytics/schemes/export?fmt=csv`, { maxRedirects: 0 });
  ok(ex.status() >= 300 && ex.status() < 400, "moderator export blocked");
  await a.goto(`${B}/admin/members/${me.id}?tab=schemes`);
  ok(await a.locator("[data-scheme-activity]").count() === 0, "moderator cannot see Scheme activity");
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { adminRole: "support" } });
  await a.goto(`${B}/admin/members/${me.id}?tab=schemes`);
  ok(await a.locator("[data-scheme-activity]").count() === 0, "support (no operations) cannot see Scheme activity");
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { adminRole: "super_admin" } });

  console.log("Mobile");
  const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() });
  const mp = await mctx.newPage();
  await mp.goto(`${B}/opportunities/scheme:${sid}`); await mp.locator("[data-apply]").waitFor();
  ok(await mp.evaluate(() => document.documentElement.scrollWidth <= 390), "member detail fits 390px");
  await mp.screenshot({ path: `${out}/mobile-member-detail.png`, fullPage: true });

  await b.close(); await db.$disconnect();
  if (errs.length) throw new Error("page errors:\n" + errs.join("\n"));
  console.log("schemes OK no page errors");
})().catch((e) => { console.error(e); process.exit(1); });
