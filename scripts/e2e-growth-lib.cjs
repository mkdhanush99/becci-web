// Shared helpers for the growth-feature e2e suites (Opportunity Exchange, Consortiums, Impact Ledger, journey).
// Needs the production build on :3000 with QUICK_LOGIN containing:
//   gx1|gpass1|member,gx2|gpass2|member,gx3|gpass3|member,gx4|gpass4|member,gmod|gpass5|moderator,gaud|gpass6|auditor,
//   goff|gpass7|membership_officer,gsup|gpass8|super_admin,gst|gpass9|state_admin   and CRON_SECRET=e2esecret
// Test data only: every record these suites create belongs to the gx* quick accounts and is removed first.
const { createHash } = require("node:crypto");
const B = "http://localhost:3000";
const PASS = { gx1: "gpass1", gx2: "gpass2", gx3: "gpass3", gx4: "gpass4", gmod: "gpass5", gaud: "gpass6", goff: "gpass7", gsup: "gpass8", gst: "gpass9" };
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const until = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error("timed out waiting"); await new Promise((r) => setTimeout(r, 250)); } };
const ist = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function session(b, errors) {
  return async (user, vp) => {
    const ctx = await b.newContext({ viewport: vp, reducedMotion: "reduce" }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${user}: ${e.message}`));
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", PASS[user]);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
}

/** Removes everything the growth suites created for the quick test accounts. */
async function cleanGrowth(db) {
  const ids = (await db.member.findMany({ where: { mobile: { in: Object.keys(PASS).map(quickMobile) } }, select: { id: true } })).map((m) => m.id);
  const t = (n) => db[n] !== undefined;
  const opps = (await db.opportunity.findMany({ where: { ownerId: { in: ids } }, select: { id: true } })).map((o) => o.id);
  if (t("businessOutcome")) {
    const outs = (await db.businessOutcome.findMany({ where: { memberId: { in: ids } }, select: { id: true } })).map((o) => o.id);
    await db.outcomeLink.deleteMany({ where: { outcomeId: { in: outs } } }); await db.outcomeEvent.deleteMany({ where: { outcomeId: { in: outs } } });
    await db.growthDocument.deleteMany({ where: { scope: "outcome", scopeId: { in: outs } } }); await db.businessOutcome.deleteMany({ where: { id: { in: outs } } });
  }
  if (t("consortium")) {
    const cons = (await db.consortium.findMany({ where: { leadId: { in: ids } }, select: { id: true } })).map((c) => c.id);
    await db.consortiumMember.deleteMany({ where: { OR: [{ consortiumId: { in: cons } }, { memberId: { in: ids } }] } }); await db.consortiumEvent.deleteMany({ where: { consortiumId: { in: cons } } });
    await db.growthDocument.deleteMany({ where: { scope: "consortium", scopeId: { in: cons } } }); await db.moderationCase.deleteMany({ where: { itemKind: "consortium", itemRef: { in: cons } } });
    await db.consortium.deleteMany({ where: { id: { in: cons } } });
  }
  await db.opportunityResponse.deleteMany({ where: { OR: [{ opportunityId: { in: opps } }, { memberId: { in: ids } }] } });
  await db.opportunitySave.deleteMany({ where: { OR: [{ opportunityId: { in: opps } }, { memberId: { in: ids } }] } });
  await db.opportunityEvent.deleteMany({ where: { opportunityId: { in: opps } } });
  await db.growthDocument.deleteMany({ where: { scope: "opportunity", scopeId: { in: opps } } });
  await db.moderationCase.deleteMany({ where: { itemKind: "opportunity", itemRef: { in: opps } } });
  await db.opportunity.deleteMany({ where: { id: { in: opps } } });
  await db.notification.deleteMany({ where: { memberId: { in: ids } } });
  await db.business.deleteMany({ where: { memberId: { in: ids }, name: { startsWith: "E2E " } } }); // test fixtures only
  await db.referral.deleteMany({ where: { fromId: { in: ids }, prospect: { startsWith: "E2E " } } });
  return ids;
}

module.exports = { B, PASS, ok, quickMobile, until, ist, session, cleanGrowth };
