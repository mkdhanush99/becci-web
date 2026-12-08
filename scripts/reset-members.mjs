// One-time fresh start, confirmed by the owner before the 2026-12-08 deploys (run twice: -2 is the second request): erases every member and everything tied to
// members (sessions, OTPs, passports, businesses, documents and uploaded files, payments, invoices, messages, logs…).
// Keeps reference data (communities, categories, schemes), the Prisma bookkeeping table and opt-out / suppression lists.
// Runs once per RESET_ID: a marker file next to the database records that it ran, so later builds do nothing.
// The seed that runs after this recreates the ADMIN_MOBILE admin account.
import { PrismaClient } from "@prisma/client";
import { existsSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const RESET_ID = "fresh-2026-12-08-2";
const KEEP = new Set(["Community", "Category", "Scheme", "EmailSuppression", "ContactOptOut", "_prisma_migrations"]);

const url = process.env.DATABASE_URL || "file:./dev.db";
// Only on the member.becci.in server (Hostinger account u292126229); local and test databases are left alone.
if (!url.startsWith("file:") || !process.cwd().startsWith("/home/u292126229/")) process.exit(0);
const dbFile = resolve(url.slice(5).replace(/^\/\/+/, "/"));
const marker = join(dirname(dbFile), `.reset-${RESET_ID}`);
if (existsSync(marker)) process.exit(0);

const db = new PrismaClient();
const tables = (await db.$queryRawUnsafe(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`))
  .map((r) => r.name).filter((n) => !KEEP.has(n));
await db.$executeRawUnsafe("PRAGMA foreign_keys = OFF");
let rows = 0;
for (const t of tables) rows += await db.$executeRawUnsafe(`DELETE FROM "${t}"`);
await db.$executeRawUnsafe("PRAGMA foreign_keys = ON");
await db.$disconnect();

let files = 0;
const up = process.env.UPLOAD_DIR;
if (up && existsSync(up)) for (const f of readdirSync(up)) { rmSync(join(up, f), { recursive: true, force: true }); files++; }

writeFileSync(marker, new Date().toISOString());
console.log(`reset ${RESET_ID}: ${tables.length} tables cleared (${rows} rows), ${files} uploaded files removed`);
