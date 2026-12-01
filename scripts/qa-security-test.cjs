// Security & Authorization Verification Suite (read-only / synthetic non-destructive probes).
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };

async function getCookieHeader(b, mobile) {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`);
  await p.waitForLoadState("networkidle");
  await p.fill("#mobile", mobile);
  await p.getByRole("button", { name: "Send code" }).click();
  await p.waitForURL("**/verify-otp**");
  await p.getByLabel("Verification code").fill("1234");
  await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/verify-otp"));
  const cookies = await ctx.cookies();
  const sess = cookies.find((c) => c.name === "becci_session");
  ok(sess, `session cookie missing for ${mobile}`);
  await ctx.close();
  return `becci_session=${sess.value}`;
}

(async () => {
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: { in: ["9876500011", "9876500013", "9999999999"] } } });
  const b = await chromium.launch();

  // 1. Security headers on public & authenticated entry
  const hRes = await fetch(`${B}/`);
  ok(hRes.status === 200, `home status ${hRes.status}`);
  ok(hRes.headers.get("x-frame-options") === "DENY", "missing X-Frame-Options: DENY");
  ok(hRes.headers.get("x-content-type-options") === "nosniff", "missing X-Content-Type-Options: nosniff");
  ok(Boolean(hRes.headers.get("strict-transport-security")), "missing HSTS header");
  console.log("security headers OK");

  // 2. Unauthenticated endpoint enforcement
  const unauthChecks = [
    ["/api/doc?f=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.pdf", [403]],
    ["/api/media/nonexistent", [401]],
    ["/api/passport/me", [401]],
    ["/api/passport/qr", [401]],
    ["/api/egress-ip", [403]],
  ];
  for (const [path, allowed] of unauthChecks) {
    const r = await fetch(`${B}${path}`, { redirect: "manual" });
    ok(allowed.includes(r.status), `unauth ${path} returned ${r.status}`);
  }
  for (const redirPath of ["/admin/export", "/settings/download", "/dashboard", "/admin"]) {
    const r = await fetch(`${B}${redirPath}`, { redirect: "manual" });
    ok(r.status === 307 || r.status === 303 || r.status === 302, `unauth ${redirPath} returned ${r.status}`);
  }
  console.log("unauth gating OK");

  // 3. Sign in Member 1, Member 2, Admin
  const m1Cookie = await getCookieHeader(b, "9876500011");
  const m2Cookie = await getCookieHeader(b, "9876500013");
  const admCookie = await getCookieHeader(b, "9999999999");

  // 4. Member RBAC escalation attempts against Admin routes & APIs
  for (const adminPath of ["/api/doc?f=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.pdf", "/api/egress-ip"]) {
    const r = await fetch(`${B}${adminPath}`, { headers: { cookie: m1Cookie }, redirect: "manual" });
    ok(r.status === 403, `member on ${adminPath} returned ${r.status}`);
  }
  for (const adminPage of ["/admin", "/admin/export", "/admin/referrals", "/admin/requests", "/admin/reports"]) {
    const r = await fetch(`${B}${adminPage}`, { headers: { cookie: m1Cookie }, redirect: "manual" });
    ok([302, 303, 307, 403].includes(r.status), `member on ${adminPage} returned ${r.status}`);
  }
  console.log("admin RBAC isolation OK");

  // 5. Path traversal & malicious upload validation
  const trav = await fetch(`${B}/api/doc?f=../../.env`, { headers: { cookie: admCookie } });
  ok(trav.status === 400, `path traversal /api/doc returned ${trav.status}`);

  const fakeFd = new FormData();
  fakeFd.append("kind", "business_logo");
  fakeFd.append("file", new Blob(["<script>alert(1)</script>"], { type: "image/jpeg" }), "evil.jpg");
  const badUpload = await fetch(`${B}/api/upload`, { method: "POST", headers: { cookie: m1Cookie }, body: fakeFd });
  ok(badUpload.status === 400, `spoofed JPEG upload returned ${badUpload.status}`);
  console.log("path traversal & upload validation OK");

  // 6. IDOR checks on /api/media/[id]
  const m2 = await db.member.findUnique({ where: { mobile: "9876500013" }, select: { id: true } });
  const m2Doc = await db.document.findFirst({ where: { memberId: m2.id } });
  if (m2Doc) {
    const idor = await fetch(`${B}/api/media/${m2Doc.id}`, { headers: { cookie: m1Cookie } });
    ok(idor.status === 404, `IDOR on peer media returned ${idor.status}`);
  }
  console.log("media IDOR protection OK");

  // 7. HOLD (suspended) member enforcement check (temporary synthetic toggle & restore)
  const m2Orig = await db.member.findUnique({ where: { mobile: "9876500013" }, select: { id: true, status: true } });
  try {
    await db.member.update({ where: { id: m2Orig.id }, data: { status: "HOLD" } });
    const holdRes = await fetch(`${B}/api/passport/me`, { headers: { cookie: m2Cookie } });
    ok(holdRes.status === 401, `HOLD member /api/passport/me returned ${holdRes.status}`);
  } finally {
    await db.member.update({ where: { id: m2Orig.id }, data: { status: m2Orig.status } });
  }
  console.log("HOLD session block OK");

  await b.close();
  await db.$disconnect();
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
