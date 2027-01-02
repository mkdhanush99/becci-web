// Run by scripts/build.mjs, first on a copy of the database and, once the site has built, on the real one: make sure the SQLite folder exists,
// create/upgrade tables, and seed reference data (idempotent).
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { execSync } from "node:child_process";

const url = process.env.DATABASE_URL || "file:./dev.db";
if (url.startsWith("file:/")) mkdirSync(dirname(url.slice(5)), { recursive: true }); // absolute path (server)
if (process.env.UPLOAD_DIR) mkdirSync(process.env.UPLOAD_DIR, { recursive: true });
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
execSync("node scripts/reset-members.mjs", { stdio: "inherit" }); // one-shot, only when scripts/reset-members.token targets this database
execSync("node prisma/seed.mjs", { stdio: "inherit" });
execSync("node scripts/migrate-one-to-one.mjs", { stdio: "inherit" });
execSync("node scripts/backfill-member-location.mjs", { stdio: "inherit" });
execSync("node scripts/demo-members.mjs", { stdio: "inherit" }); // DEMO_MEMBERS: demo accounts, no fee, no expiry
