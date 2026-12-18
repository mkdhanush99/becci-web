// Route crawl: opens every member-portal and admin-console route as a signed-in user and checks that it renders.
// Static routes come from the filesystem; dynamic routes use one real record each; old URLs are checked to still land.
// A route passes when the final response is below 400 and the page is not an error boundary or 404.
// Needs the production build on :3000 with the QUICK_LOGIN accounts of scripts/e2e-growth-lib.cjs.
const { readdirSync, statSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, session } = require("./e2e-growth-lib.cjs");

function routes(root, prefix = "") {
  const out = [];
  for (const d of readdirSync(root)) {
    const p = join(root, d);
    if (!statSync(p).isDirectory()) { if (d === "page.tsx") out.push(prefix || "/"); continue; }
    const seg = d.startsWith("(") ? "" : `/${d}`;
    out.push(...routes(p, prefix + seg));
  }
  return out;
}
const TEMPLATE = "otp"; // any key of TEMPLATES in src/lib/email/templates
const ERR = /Something went wrong|This page could not load|We could not load this page|This page could not be found|Application error/;

(async () => {
  const db = new PrismaClient();
  const one = async (q) => { try { return await q; } catch { return null; } };
  const opp = await one(db.opportunity.findFirst({ where: { status: { in: ["published", "responses"] } } }));
  const con = await one(db.consortium.findFirst({ where: { status: { notIn: ["draft", "removed"] } } }));
  const out = await one(db.businessOutcome.findFirst());
  const mem = await one(db.member.findFirst({ where: { status: "ACTIVE", role: "member" } }));
  const biz = await one(db.business.findFirst());
  const ch = await one(db.chapter.findFirst());
  const meet = await one(db.event.findFirst());
  const cv = await one(db.communityDeclaration?.findFirst?.() ?? Promise.resolve(null));
  await db.$disconnect();

  // /upgrade/return needs an order_id of the signed-in member's own order (404 otherwise, by design).
  const memberStatic = routes("src/app/(member)").filter((r) => !r.includes("[") && r !== "/upgrade/return");
  const adminStatic = routes("src/app/admin/(console)").map((r) => `/admin${r === "/" ? "" : r}`).filter((r) => !r.includes("[")).map((r) => r === "/admin/communications/preview" ? `${r}?t=${TEMPLATE}` : r);
  const memberDynamic = [opp && `/exchange/${opp.id}`, con && `/consortiums/${con.id}`, ch && `/chapters/${ch.slug}`].filter(Boolean);
  const adminDynamic = [opp && `/admin/exchange/${opp.id}`, con && `/admin/consortiums/${con.id}`, out && `/admin/business-impact/${out.id}`, mem && `/admin/members/${mem.id}`, mem && `/admin/m/${mem.id}`, ch && `/admin/chapters/${ch.id}`, meet && `/admin/meetings/${meet.id}`, cv && `/admin/community-verify/${cv.id}`].filter(Boolean);
  // Old URLs and query-qualified entries that used to have their own menu item.
  const legacy = ["/meetings?tab=calendar", "/profile?tab=profile", "/profile?tab=account", "/opportunities", "/community?tab=connections", "/exchange?tab=saved", "/exchange?category=distributorship&state=Telangana", "/requirements?new=1", "/referrals?new=1"];

  const b = await chromium.launch(); const errors = []; const s = session(b, errors);
  const fails = []; let n = 0;
  const check = async (p, url) => {
    n++;
    try {
      const r = await p.goto(B + url, { waitUntil: "domcontentloaded", timeout: 30000 });
      const status = r ? r.status() : 0;
      const body = await p.locator("main, body").first().innerText({ timeout: 10000 }).catch(() => "");
      if (status >= 400 || ERR.test(body)) fails.push(`${url} → ${status} ${ERR.exec(body)?.[0] ?? ""}`);
    } catch (e) { fails.push(`${url} → ${e.message.split("\n")[0]}`); }
  };
  const m = await s("gx1", { width: 1280, height: 900 });
  for (const u of [...memberStatic, ...memberDynamic, ...legacy]) await check(m, u);
  await m.context().close();
  const a = await s("gsup", { width: 1280, height: 900 });
  for (const u of [...adminStatic, ...adminDynamic]) await check(a, u);
  await a.context().close();
  // A state administrator: scoped pages render; out-of-scope ones redirect to the dashboard (never an error).
  const st = await s("gst", { width: 1280, height: 900 });
  for (const u of ["/admin", "/admin/members", "/admin/applications", "/admin/community-verify", "/admin/states", "/admin/business-impact", "/admin/audit", "/admin/reports"]) await check(st, u);
  await st.context().close();
  await b.close();
  console.log(`${n} routes opened (${memberStatic.length} member static, ${memberDynamic.length} member dynamic, ${legacy.length} old URLs, ${adminStatic.length} admin static, ${adminDynamic.length} admin dynamic, 8 state-admin)`);
  if (errors.length) console.log("page errors:", errors.slice(0, 10));
  if (fails.length) { console.log("FAILED:\n" + fails.join("\n")); process.exit(1); }
  console.log("ROUTE CRAWL PASS");
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
