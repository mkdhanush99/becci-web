// `npm run build`. The database is changed only after the new code has been built:
//  1. copy the database to a throwaway file next to it (a consistent snapshot);
//  2. apply the schema and seed steps to that copy, and build the site against it;
//  3. only if both worked: keep a backup of the real database, then apply the same steps to it.
// If any step before 3 fails, the real database has not been touched and the running site keeps working.
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

const { default: nextEnv } = await import("@next/env");
nextEnv.loadEnvConfig(process.cwd());
const url = process.env.DATABASE_URL || "file:./dev.db";
const raw = url.replace(/^file:/, "").split("?")[0];
const live = isAbsolute(raw) ? raw : resolve(process.cwd(), "prisma", raw);
// Its own folder: one-time seed steps leave ".name.done" markers beside the database they ran on, and the copy must not
// mark them as done for the real one.
const checkDir = join(dirname(live), ".build-check"), check = join(checkDir, basename(live));
const clean = () => rmSync(checkDir, { recursive: true, force: true });
const quote = (s) => `'${s.replace(/'/g, "''")}'`;
const run = (cmd, args, env) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env }, shell: process.platform === "win32" });
  if (r.status !== 0) { clean(); console.error(`\nBuild stopped at: ${cmd} ${args.join(" ")}`); process.exit(r.status || 1); }
};
async function snapshot(to) {
  const db = new PrismaClient({ datasources: { db: { url: `file:${live}` } } });
  try {
    await db.$executeRawUnsafe(`VACUUM INTO ${quote(to)}`);
  } finally { await db.$disconnect(); }
  chmodSync(to, 0o600);
  const copy = new PrismaClient({ datasources: { db: { url: `file:${to}` } } });
  try {
    const r = await copy.$queryRawUnsafe("PRAGMA integrity_check");
    if (r[0]?.integrity_check !== "ok") throw new Error("The database copy is damaged.");
  } finally { await copy.$disconnect(); }
}

mkdirSync(dirname(live), { recursive: true });
clean();
mkdirSync(checkDir, { mode: 0o700 });
for (const f of readdirSync(dirname(live)).filter((x) => /^\..+\.done$/.test(x))) copyFileSync(join(dirname(live), f), join(checkDir, f));
const existed = existsSync(live);
if (existed) await snapshot(check);
run("node", ["scripts/prepare-db.mjs"], { DATABASE_URL: `file:${check}` });
run("npx", ["next", "build"], { DATABASE_URL: `file:${check}` });
clean();

if (existed) {
  const dir = process.env.BACKUP_DIR || join(dirname(live), "backups");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `pre-deploy-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.db`);
  await snapshot(file);
  console.log(`Backup before the database update: ${file}`);
  for (const f of readdirSync(dir).filter((x) => /^pre-deploy-.*\.db$/.test(x)).sort().reverse().slice(5)) rmSync(join(dir, f), { force: true });
}
run("node", ["scripts/prepare-db.mjs"], { DATABASE_URL: `file:${live}` });
