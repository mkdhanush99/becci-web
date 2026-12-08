// One-shot member reset, run from prepare-db.mjs at build time (production has no shell).
// Deletes every member account (role != "admin") and all data that depends on it; admin accounts stay.
//  1. Consistent backup of the database (VACUUM INTO) into <db dir>/backups/ before anything is deleted.
//  2. Delete non-admin members, then repeatedly delete rows that PRAGMA foreign_key_check reports as orphaned
//     (a generic cascade that follows every foreign key in the schema), plus rows whose plain memberId-style
//     columns point at a deleted member, plus OTP / pending-registration rows for non-admin mobiles.
//  3. Uploaded files of deleted documents are moved into the backup folder (not destroyed).
// Runs once per token: a marker file <db dir>/.reset-members-<token>.done stops a second run on later builds.
// Usage: node scripts/reset-members.mjs [--dry-run]
import { PrismaClient } from "@prisma/client";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const TOKEN_FILE = new URL("./reset-members.token", import.meta.url);
if (!existsSync(TOKEN_FILE)) process.exit(0);
// Token file: line 1 = run token, line 2 = the only database file this reset may touch.
const [token = "", target = ""] = readFileSync(TOKEN_FILE, "utf8").split("\n").map((l) => l.trim());
if (!/^[a-z0-9-]{6,64}$/.test(token)) { console.error("reset-members: bad token"); process.exit(1); }

const url = process.env.DATABASE_URL || "file:./dev.db";
const dbPath = url.startsWith("file:/") ? url.slice(5) : resolve("prisma", url.slice(5));
if (!target || resolve(target) !== resolve(dbPath)) { console.log("reset-members: not the target database, skipped"); process.exit(0); }
const dataDir = dirname(dbPath);
const marker = join(dataDir, `.reset-members-${token}.done`);
const dry = process.argv.includes("--dry-run");
if (existsSync(marker)) { console.log(`reset-members: ${token} already applied`); process.exit(0); }

const db = new PrismaClient();
const q = (sql) => db.$queryRawUnsafe(sql);
const x = (sql) => db.$executeRawUnsafe(sql);
const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = join(dataDir, "backups", `reset-members-${stamp}`);
mkdirSync(backupDir, { recursive: true });
await x(`VACUUM INTO '${join(backupDir, "becci-before-reset.db").replace(/'/g, "''")}'`);
console.log(`reset-members: backup written to ${backupDir}`);

const tables = (await q(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'`)).map((r) => r.name);
const before = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, Number((await q(`SELECT COUNT(*) AS n FROM ${ident(t)}`))[0].n)])));

const admins = await q(`SELECT id, mobile FROM "Member" WHERE role = 'admin'`);
const adminIds = new Set(admins.map((a) => a.id));
const adminMobiles = admins.map((a) => a.mobile);
const gone = (await q(`SELECT id FROM "Member" WHERE role <> 'admin'`)).map((r) => r.id);
console.log(`reset-members: ${admins.length} admin account(s) kept, ${gone.length} member account(s) to delete`);

// Files of documents that will disappear: owned by a deleted member, or orphaned after the cascade.
const docFiles = new Map((await q(`SELECT id, file FROM "Document"`)).map((d) => [d.id, d.file]));

if (dry) { console.log("reset-members: dry run, nothing deleted"); await db.$disconnect(); process.exit(0); }

await x(`PRAGMA foreign_keys = OFF`);
await x(`BEGIN`);
try {
  await x(`DELETE FROM "Member" WHERE role <> 'admin'`);
  // Plain (non-FK) member-reference columns: delete rows pointing at a deleted member.
  const memberCols = /^(memberId|ownerId|fromId|toId|senderId|recipientId|inviterId|requesterId|targetId|actorId|viewerId|userId|aId|bId|memberAId|memberBId|hostId|guestId|authorId|createdById|referrerId|refereeId|buyerId|sellerId)$/;
  const goneSet = new Set(gone);
  for (const t of tables) {
    if (t === "Member" || t === "AuditLog") continue;
    const cols = (await q(`PRAGMA table_info(${ident(t)})`)).map((c) => c.name).filter((c) => memberCols.test(c));
    for (const c of cols) {
      const vals = (await q(`SELECT DISTINCT ${ident(c)} AS v FROM ${ident(t)} WHERE ${ident(c)} IS NOT NULL`)).map((r) => r.v).filter((v) => goneSet.has(v));
      for (let i = 0; i < vals.length; i += 400) {
        const chunk = vals.slice(i, i + 400).map((v) => `'${String(v).replace(/'/g, "''")}'`).join(",");
        await x(`DELETE FROM ${ident(t)} WHERE ${ident(c)} IN (${chunk})`);
      }
    }
  }
  // Email log rows that name a deleted member only inside entity / idempotency key.
  for (const id of gone) if (/^[A-Za-z0-9_-]+$/.test(id)) await x(`DELETE FROM "EmailLog" WHERE entity LIKE '%${id}%' OR idemKey LIKE '%${id}%'`);
  // OTP codes, sessions and pending registrations keyed by mobile (non-admin numbers).
  for (const t of tables) {
    if (t === "Member" || t === "AuditLog") continue;
    const cols = (await q(`PRAGMA table_info(${ident(t)})`)).map((c) => c.name);
    if (cols.includes("mobile") && !cols.includes("memberId") && /otp|registration|pending|session|verify|login/i.test(t)) {
      const keep = adminMobiles.map((m) => `'${String(m).replace(/'/g, "''")}'`).join(",") || "''";
      await x(`DELETE FROM ${ident(t)} WHERE mobile NOT IN (${keep})`);
    }
  }
  // Generic cascade over every declared foreign key until nothing is orphaned.
  for (let pass = 0; pass < 50; pass++) {
    const orphans = await q(`PRAGMA foreign_key_check`);
    if (!orphans.length) break;
    const byTable = new Map();
    for (const o of orphans) { if (!byTable.has(o.table)) byTable.set(o.table, new Set()); byTable.get(o.table).add(Number(o.rowid)); }
    for (const [t, ids] of byTable) {
      const list = [...ids];
      for (let i = 0; i < list.length; i += 400) await x(`DELETE FROM ${ident(t)} WHERE rowid IN (${list.slice(i, i + 400).join(",")})`);
    }
  }
  const left = await q(`PRAGMA foreign_key_check`);
  if (left.length) throw new Error(`orphans remain: ${left.length}`);
  const remainingNonAdmin = Number((await q(`SELECT COUNT(*) AS n FROM "Member" WHERE role <> 'admin'`))[0].n);
  if (remainingNonAdmin !== 0) throw new Error("non-admin members remain");
  if (Number((await q(`SELECT COUNT(*) AS n FROM "Member" WHERE role = 'admin'`))[0].n) !== adminIds.size) throw new Error("admin count changed");
  await x(`COMMIT`);
} catch (e) {
  await x(`ROLLBACK`).catch(() => {});
  await x(`PRAGMA foreign_keys = ON`);
  console.error(`reset-members: FAILED, nothing changed (${e.message})`);
  await db.$disconnect();
  process.exit(1);
}
await x(`PRAGMA foreign_keys = ON`);

// Move files of deleted documents into the backup folder.
const remainingDocs = new Set((await q(`SELECT id FROM "Document"`)).map((d) => d.id));
const uploadDir = process.env.UPLOAD_DIR || join(process.cwd(), "uploads");
mkdirSync(join(backupDir, "uploads"), { recursive: true });
let moved = 0;
for (const [id, file] of docFiles) {
  if (remainingDocs.has(id) || !file || file.includes("/") || file.includes("..")) continue;
  const src = join(uploadDir, file);
  if (existsSync(src)) { renameSync(src, join(backupDir, "uploads", file)); moved++; }
}

const after = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, Number((await q(`SELECT COUNT(*) AS n FROM ${ident(t)}`))[0].n)])));
const changed = tables.filter((t) => before[t] !== after[t]).map((t) => `${t} ${before[t]}→${after[t]}`);
const summary = { token, at: new Date().toISOString(), adminsKept: admins.length, membersDeleted: gone.length, filesMoved: moved, tables: changed, backup: backupDir };
writeFileSync(marker, JSON.stringify(summary, null, 2));
writeFileSync(join(backupDir, "summary.json"), JSON.stringify(summary, null, 2));
console.log(`reset-members: done — ${gone.length} members deleted, ${admins.length} admins kept, ${moved} files moved to backup`);
console.log(`reset-members: ${changed.join("; ")}`);
await db.$disconnect();
