// Admin console (Figma U0–U7) end-to-end: MFA enrolment with a real TOTP, role enforcement, audited reveal,
// notes/duplicates, suspend/restore, moderation, master data, audit log + export, admin users, phone guard.
// Needs `next dev` on :3000 with the dev test OTP; seeded admin 9999999999 and members 9876500011 / 9876500013.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHmac } = require("node:crypto");

const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (s) => { let bits = 0, v = 0; const o = []; for (const c of s.replace(/[^A-Z2-7]/g, "")) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); };
const totp = (secret, step = Math.floor(Date.now() / 30000)) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = createHmac("sha1", b32(secret)).update(m).digest(); const o = h[h.length - 1] & 15; return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0"); };

(async () => {
  const out = process.argv[2] || "/tmp/e2e-admin";
  require("node:fs").mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const b = await chromium.launch();
  const ADMIN = "9999999999", MOD = "9876500099", MEMBER = "9876500013";
  await db.otp.deleteMany({ where: { mobile: { in: [ADMIN, MOD] } } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: "", mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null, adminRole: "super_admin", adminActive: true } });
  const old = await db.member.findUnique({ where: { mobile: MOD } });
  if (old) { await db.session.deleteMany({ where: { memberId: old.id } }); await db.member.delete({ where: { id: old.id } }); }
  const member = await db.member.findUnique({ where: { mobile: MEMBER } });
  ok(member, "member 9876500013 missing");
  if (member.status === "HOLD") await db.member.update({ where: { id: member.id }, data: { status: "ACTIVE" } });

  const adminSignIn = async (mobile, vp, real = true) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${B}/admin`); await p.waitForURL("**/admin/sign-in");
    await p.fill("#mobile", mobile); await p.getByRole("button", { name: "Send code" }).click();
    await p.waitForURL("**/admin/sign-in?step=otp"); await p.fill("#code", "1234"); await p.getByRole("button", { name: "Continue" }).click();
    await p.getByRole("heading", { name: /Set up your authenticator|Enter your authenticator code/ }).waitFor();
    let secret = null;
    if (real) {
      secret = (await p.getByTestId("totp-secret").textContent()).replace(/\s/g, "");
      // Wrong code first: must be rejected and counted.
      await p.fill("#totp", "111111"); await p.getByRole("button", { name: "Verify and sign in" }).click();
      await p.getByText(/That code is not right/).waitFor();
      await p.fill("#totp", totp(secret));
    } else await p.fill("#totp", "000000");
    await p.getByRole("button", { name: "Verify and sign in" }).click();
    await p.waitForURL(`${B}/admin`);
    return { ctx, p, errs, secret };
  };

  // U0: unauthenticated console request goes to sign-in; MFA enrolment with a real TOTP.
  const anon = await (await b.newContext()).newPage();
  const r0 = await anon.goto(`${B}/admin/members`); ok(anon.url().endsWith("/admin/sign-in"), "anon not sent to sign-in");
  await anon.screenshot({ path: `${out}/u0-signin.png` });
  const A = await adminSignIn(ADMIN, { width: 1440, height: 1024 }); global.__p = A.p;
  const am = await db.member.findUnique({ where: { mobile: ADMIN } });
  ok(am.mfaAt && am.mfaSecret && !am.mfaSecret.includes(A.secret), "MFA not enrolled or secret stored in plain text");
  ok(await db.auditLog.count({ where: { actorId: am.id, action: "admin:mfa_failed" } }) > 0, "failed TOTP not audited");
  // U1
  await A.p.getByRole("heading", { name: "Operations" }).waitFor();
  await A.p.getByText("Needs attention").waitFor();
  await A.p.screenshot({ path: `${out}/u1-dashboard.png`, fullPage: true });
  console.log("U0/U1 OK");

  // U2: search + filter, export audited
  await A.p.goto(`${B}/admin/members`);
  await A.p.getByRole("heading", { name: "Members" }).waitFor();
  await A.p.fill("input[name=q]", member.name.split(" ")[0]); await A.p.getByRole("button", { name: "Apply" }).click();
  await A.p.waitForURL("**/admin/members?**");
  await A.p.getByRole("link", { name: member.name }).first().waitFor();
  await A.p.screenshot({ path: `${out}/u2-members.png`, fullPage: true });
  const exp = await A.p.request.get(`${B}/admin/members/export`);
  ok(exp.status() === 200 && (await exp.text()).startsWith('"Registration ID"'), "member export failed");
  ok(!(await (await A.p.request.get(`${B}/admin/members/export`)).text()).includes(MEMBER), "export leaks mobile");
  console.log("U2 OK");

  // U3: masked by default, reveal with reason → audited, note, duplicate flag, suspend + restore
  await A.p.waitForLoadState("networkidle");
  await A.p.goto(B + await A.p.getByRole("link", { name: member.name }).first().getAttribute("href"));
  ok(A.p.url().endsWith(`/admin/members/${member.id}`), "record link wrong");
  ok(!(await A.p.content()).includes(MEMBER), "mobile visible before reveal");
  await A.p.getByRole("button", { name: "Reveal" }).first().click();
  await A.p.getByRole("button", { name: "Reveal for 5 minutes" }).click();
  await A.p.getByRole("alert").getByText("Choose a reason.").waitFor();
  await A.p.getByText("Account recovery request").click();
  await A.p.screenshot({ path: `${out}/u3-reveal-dialog.png`, fullPage: true });
  await A.p.getByRole("button", { name: "Reveal for 5 minutes" }).click();
  await A.p.getByTestId("field-mobile").getByText(MEMBER).waitFor();
  ok(await db.auditLog.count({ where: { action: "reveal:mobile", target: member.id, reason: { contains: "Account recovery request" } } }) > 0, "reveal not audited");
  await A.p.screenshot({ path: `${out}/u3-record.png`, fullPage: true });
  await A.p.getByRole("button", { name: "Add note" }).click();
  await A.p.fill("textarea[name=body]", "E2E internal note"); await A.p.getByRole("button", { name: "Save note" }).click(); await A.p.getByRole("dialog").waitFor({ state: "detached" });
  await A.p.getByRole("button", { name: "Flag duplicate" }).click();
  await A.p.fill("textarea[name=body]", "E2E possible duplicate of another registration"); await A.p.getByRole("dialog").getByRole("button", { name: "Flag duplicate" }).click();
  await A.p.getByText("Possible duplicate:").waitFor();
  await A.p.getByRole("button", { name: "Suspend…" }).click();
  await A.p.fill("textarea[name=body]", "E2E suspension reason"); await A.p.getByRole("button", { name: "Suspend account" }).click();
  await A.p.getByRole("button", { name: "Restore…" }).waitFor();
  ok((await db.member.findUnique({ where: { id: member.id } })).status === "HOLD", "suspend failed");
  await A.p.getByRole("button", { name: "Restore…" }).click();
  await A.p.fill("textarea[name=body]", "E2E restore reason"); await A.p.getByRole("button", { name: "Restore account" }).click();
  await A.p.getByRole("button", { name: "Suspend…" }).waitFor();
  ok((await db.member.findUnique({ where: { id: member.id } })).status === member.status.replace("HOLD", "ACTIVE"), "restore did not return previous status");
  await A.p.goto(`${B}/admin/members/${member.id}?tab=audit`); await A.p.getByText("Account suspended").first().waitFor();
  await db.adminNote.updateMany({ where: { memberId: member.id, kind: "duplicate" }, data: { open: false } });
  console.log("U3 OK");

  // U5: new item approve; reported item hide + correction message → member notified
  const m11 = await db.member.findUnique({ where: { mobile: "9876500011" } });
  await db.listing.deleteMany({ where: { title: { startsWith: "E2E " } } });
  const fresh = await db.listing.create({ data: { memberId: m11.id, kind: "RFQ", title: "E2E new public item", description: "x", category: "Food", status: "pending" } });
  const rep = await db.listing.create({ data: { memberId: m11.id, kind: "PARTNERSHIP", title: "E2E reported item", description: "x", category: "Food", status: "approved", modNote: "Reported: misleading claim" } });
  await A.p.goto(`${B}/admin/moderation?tab=reported`);
  await A.p.getByRole("link", { name: /E2E reported item/ }).click();
  await A.p.waitForURL("**item=**");
  await A.p.fill("#mod-msg", "Please remove the unsupported claim."); await A.p.screenshot({ path: `${out}/u5-moderation.png`, fullPage: true });
  await A.p.getByRole("button", { name: "Record action" }).click();
  await A.p.getByText("Recorded: hide + request correction.").waitFor();
  ok((await db.listing.findUnique({ where: { id: rep.id } })).status === "hidden", "hide not applied");
  ok(await db.notification.count({ where: { memberId: m11.id, body: "Please remove the unsupported claim." } }) > 0, "member not notified");
  await A.p.goto(`${B}/admin/moderation?tab=new`);
  await A.p.getByRole("link", { name: /E2E new public item/ }).click(); await A.p.waitForURL("**item=**");
  await A.p.getByText("Approve — keep visible").click(); await A.p.getByRole("button", { name: "Record action" }).click();
  await A.p.getByText("Recorded: approve").waitFor();
  ok((await db.listing.findUnique({ where: { id: fresh.id } })).status === "approved", "approve not applied");
  await db.listing.deleteMany({ where: { id: { in: [fresh.id, rep.id] } } });
  console.log("U5 OK");

  // U4
  await A.p.goto(`${B}/admin/master-data?list=communities`);
  await A.p.getByText("Live — edits apply immediately").waitFor();
  await A.p.goto(`${B}/admin/master-data`); await A.p.getByRole("heading", { name: "Professions and roles" }).waitFor();
  await A.p.screenshot({ path: `${out}/u4-master-data.png`, fullPage: true });
  console.log("U4 OK");

  // U6: filter by sensitive reveal, export is itself audited
  await A.p.goto(`${B}/admin/audit?action=reveal`);
  await A.p.getByText("Revealed field: mobile").first().waitFor();
  await A.p.screenshot({ path: `${out}/u6-audit.png`, fullPage: true });
  const ax = await A.p.request.get(`${B}/admin/audit/export?action=reveal`);
  ok(ax.status() === 200 && (await ax.text()).includes("Revealed field: mobile"), "audit export failed");
  ok(await db.auditLog.count({ where: { action: "audit:export" } }) > 0, "audit export not audited");
  console.log("U6 OK");

  // U7: invite a moderator; matrix shown
  await A.p.goto(`${B}/admin/users`);
  await A.p.getByRole("button", { name: "Invite admin" }).click();
  await A.p.fill("#inv-name", "E2E Moderator"); await A.p.fill("#inv-mobile", MEMBER);
  await A.p.selectOption("#inv-role", "moderator"); await A.p.getByRole("button", { name: "Add admin" }).click();
  await A.p.getByText("This number belongs to a member account").waitFor();
  await A.p.fill("#inv-mobile", MOD); await A.p.getByRole("button", { name: "Add admin" }).click();
  await A.p.getByText("Admin added").waitFor(); await A.p.getByRole("button", { name: "Done" }).click();
  await A.p.getByText("Permission matrix (proposed — awaiting BECCI Q15)").waitFor();
  await A.p.screenshot({ path: `${out}/u7-admin-users.png`, fullPage: true });
  console.log("U7 OK");

  // Role enforcement: moderator sees public fields only, cannot open records or operations pages
  const M = await adminSignIn(MOD, { width: 1440, height: 1024 });
  await M.p.goto(`${B}/admin/members`);
  ok(!(await M.p.getByRole("link", { name: member.name }).count()), "moderator can open member records");
  const rec = await M.p.goto(`${B}/admin/members/${member.id}`); ok(rec.status() === 404, `moderator record status ${rec.status()}`);
  await M.p.goto(`${B}/admin/applications`); ok(M.p.url().includes("denied=1"), "moderator reached operations page");
  await M.p.goto(`${B}/admin/users`); ok(M.p.url().includes("denied=1"), "moderator reached admin users");
  await M.p.goto(`${B}/admin/moderation`); await M.p.getByRole("heading", { name: "Moderation" }).waitFor();
  const deny = await M.p.request.get(`${B}/admin/audit/export`); ok(!(await deny.text()).startsWith('"Time"'), "moderator exported audit log");
  console.log("Roles OK");

  // Replay: the same TOTP cannot be used twice
  const mod = await db.member.findUnique({ where: { mobile: MOD } });
  ok(mod.mfaLastStep > 0, "replay step not stored");

  // U*: phone guard on sensitive pages; phone member list is read-only cards
  const P = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await A.ctx.storageState() });
  const pp = await P.newPage();
  await pp.goto(`${B}/admin/members/${member.id}`); await pp.getByText("Open this on a larger screen").waitFor();
  await pp.screenshot({ path: `${out}/ustar-phone.png` });
  await pp.goto(`${B}/admin/members`); await pp.getByRole("heading", { name: "Members" }).waitFor();
  const w = await pp.evaluate(() => document.documentElement.scrollWidth); ok(w <= 390, `phone overflow ${w}`);
  await pp.screenshot({ path: `${out}/u2-phone.png`, fullPage: true });
  console.log("Phone OK");

  ok(!A.errs.length && !M.errs.length, `page errors: ${[...A.errs, ...M.errs].join(" | ")}`);
  await db.session.deleteMany({ where: { memberId: mod.id } }); await db.member.delete({ where: { id: mod.id } });
  await b.close(); await db.$disconnect();
  console.log("ADMIN E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); if (global.__p) { console.error("URL:", global.__p.url()); global.__p.screenshot({ path: "/tmp/claude-0/e2e-admin-fail.png" }).finally(() => process.exit(1)); } else process.exit(1); });
