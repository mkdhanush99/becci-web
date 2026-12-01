// Progressive Concurrency & Load Test (10, 25, 50 concurrent requests) against local Next.js server.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";

async function getMemberCookie() {
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: "9876500011" } });
  await db.$disconnect();
  const b = await chromium.launch();
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`);
  await p.waitForLoadState("networkidle");
  await p.fill("#mobile", "9876500011");
  await p.getByRole("button", { name: "Send code" }).click();
  await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234");
  await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL("**/dashboard");
  const cookies = await ctx.cookies();
  const sess = cookies.find((c) => c.name === "becci_session");
  await b.close();
  return `becci_session=${sess.value}`;
}

async function runWave(path, concurrency, cookie) {
  const latencies = [];
  let okCount = 0;
  let errCount = 0;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const t0 = performance.now();
      try {
        const res = await fetch(`${B}${path}`, {
          headers: cookie ? { cookie } : undefined,
          redirect: "manual",
        });
        await res.text();
        if (res.status >= 200 && res.status < 400) okCount++;
        else errCount++;
      } catch {
        errCount++;
      } finally {
        latencies.push(performance.now() - t0);
      }
    }),
  );
  const totalMs = Math.round(performance.now() - started);
  latencies.sort((a, b) => a - b);
  const p50 = Math.round(latencies[Math.floor(latencies.length * 0.5)] || 0);
  const p95 = Math.round(latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] || 0);
  const max = Math.round(latencies[latencies.length - 1] || 0);
  return { path, concurrency, okCount, errCount, totalMs, p50, p95, max };
}

(async () => {
  const cookie = await getMemberCookie();
  // Warm up routes once before load waves
  for (const p of ["/", "/schemes", "/api/communities?state=TG&q=Mud", "/dashboard", "/referrals"]) {
    await fetch(`${B}${p}`, { headers: { cookie } }).then((r) => r.text());
  }

  const targets = [
    { path: "/", cookie: "" },
    { path: "/schemes", cookie: "" },
    { path: "/api/communities?state=TG&q=Mud", cookie: "" },
    { path: "/dashboard", cookie },
    { path: "/referrals", cookie },
  ];

  const results = [];
  for (const conc of [10, 25, 50]) {
    for (const t of targets) {
      results.push(await runWave(t.path, conc, t.cookie));
    }
  }
  console.log(JSON.stringify({ memMB: Math.round(process.memoryUsage().rss / 1024 / 1024), results }, null, 2));
})().catch((e) => {
  console.error("LOAD_FAIL:", e.message);
  process.exit(1);
});
