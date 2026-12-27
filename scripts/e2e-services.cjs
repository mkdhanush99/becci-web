// Service-first member app: Home headline, search trigger, service categories, recently viewed, help; Services directory
// (search, categories, popular, A to Z); five-tab bar (Home, Discover, Business, Network, Profile).
// Needs the app on :3000 with QUICK_LOGIN containing pm1|ppass1|member. Test data on dev.db only.
const { chromium } = require("playwright");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); console.log("  ✓ " + m); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-services"; require("node:fs").mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const errors = [];
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const tag = vp.width;
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${B}/quick`); await p.fill("#username", "pm1"); await p.fill("#password", "ppass1");
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/dashboard$/);

    // Home: one h1 (the member's name), search, the card or journey state, then the four primary actions and the feed.
    ok(await p.locator("main h1, #content h1").count() === 1, `${tag} one h1 on Home`);
    ok((await p.locator("[data-home-headline]").innerText()).trim().length > 0, `${tag} personal headline`);
    const order = await p.evaluate(() => { const y = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1; return [y("[data-home-search]"), y("[data-home-membership]"), y("[data-dashboard-curation]")]; });
    ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], `${tag} search, then membership, then opportunities ${order}`);
    const dials = await p.locator("[data-quick-actions] [data-dial]").evaluateAll((els) => els.map((e) => e.getAttribute("data-dial")));
    ok(["Tenders", "Biz Connect", "Find members"].every((d) => dials.includes(d)) && dials.some((d) => /invoice/i.test(d)), `${tag} primary actions ${dials}`);
    for (const t of await p.locator("[data-quick-actions] a").all()) { const bx = await t.boundingBox(); ok(bx.height >= 48 && bx.width >= 48, `${tag} action target ≥48px`); }
    await p.locator("[data-home-search]").click(); await p.getByRole("dialog").first().waitFor(); ok(true, `${tag} Home search opens global search`);
    await p.keyboard.press("Escape");
    ok(await p.locator("[data-home-help]").count() === 1, `${tag} help link on Home`);
    await p.screenshot({ path: `${out}/home-${tag}.png`, fullPage: true });

    // Directory
    await p.goto(`${B}/services`); await p.locator("[data-discover-foryou]").waitFor();
    ok(await p.locator("[data-discover-chips] a").count() >= 4, `${tag} discover chips`);
    ok(await p.locator("[data-discover-grow] a").count() >= 4, `${tag} grow with members`);
    await p.locator("[data-all-services] summary").click(); await p.locator("[data-service-directory]").waitFor();
    ok(await p.locator("[data-popular] [data-service]").count() >= 4, `${tag} popular services`);
    ok(await p.locator("[data-az] a[href^='#az-']").count() >= 5, `${tag} A to Z index`);
    await p.fill("#service-q", "invoice"); await p.getByText(/service(s)? found/).waitFor();
    ok(await p.locator('[data-service="invoices"]').count() === 1, `${tag} search finds Invoices`);
    await p.fill("#service-q", "zzzz"); await p.getByText("No services match").waitFor(); ok(true, `${tag} empty search has a way out`);
    await p.fill("#service-q", "");
    await p.screenshot({ path: `${out}/services-${tag}.png`, fullPage: true });

    // Recently viewed: visit Invoices, then Home shows it.
    await p.goto(`${B}/invoices`); await p.waitForLoadState("domcontentloaded");
    await p.goto(`${B}/dashboard`); await p.locator('[data-recent-services] [data-service="invoices"]').waitFor();
    ok(true, `${tag} recently viewed on Home`);
    await p.goto(`${B}/activities`); await p.locator('[data-recent-services] [data-service="invoices"]').waitFor();
    ok(true, `${tag} recently viewed on Activity`);
    await p.screenshot({ path: `${out}/activity-${tag}.png`, fullPage: true });

    if (tag === 390) {
      const tabs = await p.locator("nav[aria-label=Member] [data-tab]").evaluateAll((els) => els.map((e) => e.getAttribute("data-tab")));
      ok(JSON.stringify(tabs) === JSON.stringify(["Home", "Discover", "Business", "Network", "Profile"]), `tabs ${tabs}`);
      await p.goto(`${B}/exchange`); ok(await p.locator('[data-tab="Discover"][aria-current=page]').count() === 1, "Discover lit on a service page");
      await p.goto(`${B}/messages`); ok(await p.locator('[data-tab="Network"][aria-current=page]').count() === 1, "Network lit on messages");
      await p.goto(`${B}/business`); await p.locator("[data-business-tab] [data-tab-hub]").waitFor(); ok(await p.locator('[data-tab="Business"][aria-current=page]').count() === 1, "Business lit on its hub");
      await p.goto(`${B}/network`); await p.locator("[data-network-tab] [data-tab-hub]").waitFor(); ok(await p.locator("[data-network-tab] [data-service]").count() >= 4, "Network hub lists its services");
      await p.goto(`${B}/profile/card`); await p.locator("[data-membership-record]").waitFor(); ok(await p.locator("[data-mrow]").count() === 4, "membership record rows"); ok(await p.locator("[data-membership-standing]").count() === 1, "membership standing");
      await p.goto(`${B}/notifications`);
      ok(await p.getByRole("link", { name: "Notification preferences" }).count() === 1, "Updates links to preferences");
      await p.screenshot({ path: `${out}/updates-390.png`, fullPage: true });
    }
    await ctx.close();
  }
  ok(!errors.length, "no page errors " + errors.join(" | "));
  await b.close(); console.log("services e2e PASS");
})().catch((e) => { console.error(e); process.exit(1); });
