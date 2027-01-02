// Chamber Register (design upgrade Phase 1): shells, navigation, filter chips, preview drawer, tab-bar clearance,
// PublicChrome on the growth features, keyboard use and reduced motion. Needs the QUICK_LOGIN accounts; creates its own
// published opportunity (owned by gx2, seen by gx1) and removes it.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { B, ok, session, quickMobile, ist } = require("./e2e-growth-lib.cjs");
const db = new PrismaClient(); const REF = "OPP-TEST-REGUI";

(async () => {
  const b = await chromium.launch(); const errors = []; const s = session(b, errors);
  const step = (n, m) => console.log(n, m);
  await (await s("gx2", { width: 1440, height: 900 })).context().close(); // the first sign-in creates the account
  const owner = await db.member.findUnique({ where: { mobile: quickMobile("gx2") } });
  await db.opportunity.deleteMany({ where: { ref: REF } });
  await db.opportunity.create({ data: { ref: REF, ownerId: owner.id, title: "Turmeric powder bulk supply", category: "bulk", description: "A buyer needs turmeric powder every month for a year. Test listing.", organisation: "Test", state: "Telangana", industry: "Other", capability: "Turmeric", closesOn: ist(new Date(Date.now() + 20 * 864e5)), status: "published", publishedAt: new Date() } });

  // 1. Member shell (desktop): grouped nav, active marker, account links in the sidebar footer, no public chrome.
  let p = await s("gx1", { width: 1440, height: 900 });
  const nav = p.getByRole("navigation", { name: "Member" }).first();
  for (const g of ["Inbox", "Grow", "My business", "My BECCI", "Community"]) await nav.getByRole("button", { name: g, exact: true }).waitFor();
  for (const u of ["/exchange", "/consortiums", "/impact", "/financial-services"]) {
    await p.goto(B + u);
    ok(await p.getByRole("link", { name: "Leadership" }).count() === 0, `public header shown on ${u}`);
    ok(await p.locator("[data-topbar]").count() === 1, `portal header missing on ${u}`);
  }
  await p.goto(`${B}/exchange`);
  ok(await nav.getByRole("link", { name: "Opportunity Exchange", exact: true }).getAttribute("aria-current") === "page", "Exchange not active");
  ok(await nav.getByRole("link", { name: "Settings", exact: true }).count() === 1, "Settings missing from sidebar");
  step(1, "member shell, nav groups and PublicChrome fix");

  // 2. Filter chips: pick by mouse, the URL and chip label follow; × removes; keyboard works; search applies after a pause.
  await p.locator('[data-filter="state"] button[aria-haspopup="listbox"]').click();
  await p.getByRole("listbox", { name: "State" }).waitFor();
  await p.getByRole("searchbox").or(p.getByPlaceholder("Find a state")).last().fill("telan");
  await p.getByRole("option", { name: "Telangana" }).click();
  await p.waitForURL(/state=Telangana/);
  await p.locator('[data-filter="state"]').getByText("State: Telangana").waitFor();
  await p.getByRole("button", { name: "Remove State filter" }).click();
  await p.waitForURL((u) => !u.search.includes("state="));
  const cat = p.locator('[data-filter="category"] button[aria-haspopup="listbox"]');
  await cat.focus(); await p.keyboard.press("ArrowDown");
  await p.getByRole("listbox", { name: "Category" }).waitFor();
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
  await p.waitForURL(/category=/);
  ok(await cat.evaluate((el) => document.activeElement === el), "focus did not return to the chip");
  await p.getByRole("button", { name: "Clear all" }).click();
  await p.waitForURL((u) => !u.search.includes("category="));
  await p.getByRole("searchbox", { name: "Search opportunities" }).or(p.getByLabel("Search opportunities")).first().fill("turmeric");
  await p.waitForURL(/q=turmeric/, { timeout: 5000 });
  await p.locator("[data-opp]").first().waitFor();
  step(2, "filter chips: mouse, keyboard, remove, clear, search");

  // 2b. Speed and correctness: every filter action lands within 2s, repeatedly, with no reload; Clear all resets everything.
  {
    const box = p.getByLabel("Search opportunities").first();
    const timed = async (what, act, test) => {
      const t0 = Date.now(); await act();
      await p.waitForURL(test, { timeout: 2000, waitUntil: "commit" }).catch(() => { throw new Error(`${what} took over 2s (${p.url()})`); });
      await p.locator("[data-filter-results]:not([aria-busy])").waitFor({ timeout: 2000 });
      return Date.now() - t0;
    };
    await p.goto(`${B}/exchange`);
    const marker = await p.evaluate(() => (window.__noReload = Math.random()));
    const pickState = async (name) => {
      await p.locator('[data-filter="state"] button[aria-haspopup="listbox"]').click();
      await p.getByRole("option", { name, exact: true }).click();
    };
    const times = [];
    for (let i = 0; i < 3; i++) {
      times.push(await timed("state chip", () => pickState("Telangana"), /state=Telangana/));
      times.push(await timed("search", () => box.fill(`spice${i}`), new RegExp(`q=spice${i}`)));
      times.push(await timed("remove chip", () => p.getByRole("button", { name: "Remove State filter" }).click(), (u) => !u.search.includes("state=")));
    }
    times.push(await timed("state chip", () => pickState("Karnataka"), /state=Karnataka/));
    times.push(await timed("clear all", () => p.getByRole("button", { name: "Clear all" }).click(), (u) => u.search === ""));
    ok(await box.inputValue() === "", "Clear all left text in the search box");
    for (const f of ["category", "state", "industry"]) ok(!(await p.locator(`[data-filter="${f}"]`).innerText()).includes(":"), `Clear all left the ${f} chip set`);
    ok(await p.getByRole("button", { name: "Clear all" }).count() === 0, "Clear all still shown with nothing set");
    ok(await p.evaluate(() => window.__noReload) === marker, "the page reloaded while filtering");
    // Typing continuously is not overwritten by the URL catching up.
    await box.pressSequentially("turmeric powder", { delay: 120 });
    await p.waitForURL(/q=turmeric\+powder|q=turmeric%20powder/, { timeout: 2500, waitUntil: "commit" });
    ok(await box.inputValue() === "turmeric powder", `search box lost typed text: "${await box.inputValue()}"`);
    console.log("   filter timings ms:", times.join(", "));
  }
  step("2b", "filters respond within 2s, repeat without reload, Clear all resets everything");

  // 3. Preview drawer on desktop: opens on click, traps focus, Escape closes and returns focus; the main action opens the page.
  await p.goto(`${B}/exchange`);
  const row = p.locator("[data-opp]").first();
  await row.click();
  const dlg = p.locator("[data-preview]");
  await dlg.waitFor();
  ok(new URL(p.url()).pathname === "/exchange", "desktop click navigated instead of previewing");
  await p.keyboard.press("Escape"); await dlg.waitFor({ state: "detached" });
  ok(await row.evaluate((el) => document.activeElement === el), "focus did not return to the row");
  await row.click(); await dlg.waitFor();
  await dlg.getByRole("link", { name: /Open/ }).first().click();
  await p.waitForURL(/\/exchange\/[^/?]+$/);
  step(3, "preview drawer: open, Escape, focus return, open page");
  await p.context().close();

  // 4. Phone: a row opens the page directly; the tab bar never covers the end of the page.
  for (const w of [390, 360]) {
    p = await s("gx1", { width: w, height: 760 });
    for (const u of ["/dashboard", "/exchange"]) {
      await p.goto(B + u); await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
      const r = await p.evaluate(() => {
        const bar = document.querySelector("[data-tabbar]").getBoundingClientRect();
        const items = [...document.querySelectorAll("#content *")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
        const bottom = Math.max(...items.map((e) => e.getBoundingClientRect().bottom));
        return { bottom, top: bar.top, sw: document.documentElement.scrollWidth, vw: innerWidth };
      });
      ok(r.bottom <= r.top + 1, `${u} at ${w}: content ends at ${r.bottom}, tab bar starts at ${r.top}`);
      ok(r.sw <= r.vw, `${u} at ${w}: horizontal scroll ${r.sw} > ${r.vw}`);
    }
    await p.goto(`${B}/exchange`);
    await p.locator("[data-opp]").first().click(); await p.waitForURL(/\/exchange\/[^/?]+$/);
    await p.goto(`${B}/exchange`);
    await p.locator('[data-filter="category"] button[aria-haspopup="listbox"]').click();
    const lb = p.getByRole("listbox", { name: "Category" }); await lb.waitFor();
    const box = await lb.boundingBox(); ok(box.x >= 0 && box.x + box.width <= w + 1, `chip sheet off-screen at ${w}`);
    await p.keyboard.press("Escape");
    await p.context().close();
  }
  step(4, "phone: direct navigation, tab bar clearance, no sideways scroll, chip sheet on screen");

  // 5. Admin shell: grouped console nav with a section finder and a breadcrumb.
  p = await s("gsup", { width: 1440, height: 900 });
  const an = p.getByRole("navigation", { name: "Admin" });
  for (const g of ["Members", "Growth programmes", "Chapters & events", "Service desk", "Reports", "System"]) await an.getByText(g, { exact: true }).first().waitFor();
  await p.getByRole("searchbox", { name: "Find a section in the admin menu" }).fill("consort");
  ok(await an.getByRole("link").count() === 1, "admin nav filter did not narrow");
  await an.getByRole("link", { name: "Consortiums" }).click(); await p.waitForURL("**/admin/consortiums");
  await p.locator("[data-topbar]").getByText("Growth programmes").waitFor();
  ok(await an.getByRole("link", { name: "Consortiums" }).getAttribute("aria-current") === "page", "admin active item");
  await p.context().close();
  // State admin sees only the jurisdiction menu.
  p = await s("gst", { width: 1440, height: 900 });
  ok(await p.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Fee waiver" }).count() === 0, "state admin sees national items");
  await p.context().close();
  step(5, "admin shell: groups, finder, breadcrumb, state-admin scope");

  // 6. Reduced motion: no route entrance or drawer animation.
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  p = await ctx.newPage(); await p.goto(`${B}/quick`); await p.fill("#username", "gx1"); await p.fill("#password", "gpass1");
  await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/dashboard$/);
  ok(await p.locator(".ds-page").first().evaluate((el) => getComputedStyle(el).animationName) === "none", "page entrance animates under reduced motion");
  await p.goto(`${B}/exchange`); await p.locator("[data-opp]").first().click(); await p.locator("[data-preview]").waitFor();
  ok(await p.locator("[data-preview]").evaluate((el) => getComputedStyle(el).animationName) === "none", "drawer animates under reduced motion");
  await ctx.close();
  step(6, "reduced motion");

  await b.close();
  if (errors.length) { console.log("page errors:", errors); process.exitCode = 1; return; }
  console.log("REGISTER UI E2E PASS");
})().catch((e) => { console.error("FAIL", e.message); process.exitCode = 1; })
  .finally(async () => { await db.opportunity.deleteMany({ where: { ref: REF } }); await db.$disconnect(); process.exit(); });
