// Provider failure must be recorded and must not break the transaction. Start the server with RESEND_API_KEY=re_invalid_test (no capture).
const { chromium } = require("playwright"); const { PrismaClient } = require("@prisma/client");
const B = "http://localhost:3000"; const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const db = new PrismaClient(), b = await chromium.launch(), M = "9876500013";
  await db.otp.deleteMany({ where: { mobile: M } }); await db.emailLog.deleteMany({ where: { template: "ticketReceived" } });
  const p = await (await b.newContext()).newPage();
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", M); await p.getByRole("button", { name: "Send code" }).click();
  await p.waitForURL("**/verify-otp**"); await p.getByLabel("Verification code").fill("1234"); await p.getByRole("button", { name: "Verify and continue" }).click(); await p.waitForURL("**/dashboard");
  await p.goto(`${B}/support`); await p.waitForLoadState("networkidle");
  await p.getByRole("button", { name: "New support ticket" }).click(); await p.fill("#tk-subject", "E2E failure path ticket"); await p.fill("#tk-body", "x x x x");
  await p.getByRole("button", { name: "Submit ticket" }).click(); await p.getByText("E2E failure path ticket").first().waitFor();
  ok(await db.ticket.findFirst({ where: { subject: "E2E failure path ticket" } }), "ticket not created");
  let log; for (let i = 0; i < 40 && !(log?.status === "failed"); i++) { await new Promise((r) => setTimeout(r, 300)); log = await db.emailLog.findFirst({ where: { template: "ticketReceived" }, orderBy: { id: "desc" } }); }
  ok(log && log.status === "failed" && log.attempts >= 1, `log ${JSON.stringify(log)}`);
  console.log("provider failure recorded:", log.detail, "attempts", log.attempts);
  await b.close(); await db.$disconnect(); console.log("EMAIL FAILURE E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
