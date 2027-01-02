import "server-only";
// Daily SQLite backup with a restore test. No new dependency, no schema change.
//  1. VACUUM INTO a dated copy (consistent snapshot while the site stays up).
//  2. Restore test: open the copy with its own Prisma client, run PRAGMA integrity_check and count members;
//     the count must match the live database at backup time.
//  3. Copy uploaded files that are not in the backup yet into backups/uploads. File names are random and never reused,
//     so each file is copied once. Files a member deleted are not removed here.
//  4. Keep the newest BACKUP_KEEP copies (default 14).
// Folder: BACKUP_DIR, else a "backups" folder next to the database file (outside the app folder, so deploys never touch it).
import { chmod, constants, copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { db } from "./db";
import { UPLOAD_DIR } from "./upload";

export function dbFile() {
  const url = process.env.DATABASE_URL || "file:./dev.db";
  const f = url.replace(/^file:/, "").split("?")[0];
  return path.isAbsolute(f) ? f : path.resolve(process.cwd(), "prisma", f);
}

export function backupDir() {
  return process.env.BACKUP_DIR || path.join(path.dirname(dbFile()), "backups");
}

export async function runBackup(now = new Date()) {
  const dir = backupDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = path.join(dir, `becci-${stamp}.db`);
  const members = await db.member.count();
  await db.$executeRawUnsafe(`VACUUM INTO '${file.replace(/'/g, "''")}'`);

  await chmod(file, 0o600); // the server account only

  // Restore test on the copy
  const copy = new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  let restored = -1;
  try {
    const check = await copy.$queryRawUnsafe<{ integrity_check: string }[]>("PRAGMA integrity_check");
    if (check[0]?.integrity_check !== "ok") throw new Error(`Backup integrity check failed: ${check[0]?.integrity_check ?? "no result"}`);
    restored = await copy.member.count();
  } finally {
    await copy.$disconnect();
  }
  if (restored < members) throw new Error(`Restore test failed: copy has ${restored} members, live had ${members}`);

  // Retention
  const keep = Math.max(3, Number(process.env.BACKUP_KEEP) || 14);
  const files = (await readdir(dir)).filter((f) => /^becci-.*\.db$/.test(f)).sort().reverse();
  for (const f of files.slice(keep)) await rm(path.join(dir, f), { force: true });

  const uploads = await backupUploads(path.join(dir, "uploads"));
  const size = (await stat(file)).size;
  return { file: path.basename(file), mb: +(size / 1024 ** 2).toFixed(1), members: restored, integrity: "ok", kept: Math.min(files.length, keep), uploads };
}

async function backupUploads(to: string) {
  await mkdir(to, { recursive: true, mode: 0o700 });
  const have = new Set(await readdir(to));
  const now = (await readdir(UPLOAD_DIR, { withFileTypes: true }).catch(() => [])).filter((f) => f.isFile()).map((f) => f.name);
  let copied = 0;
  for (const f of now) {
    if (have.has(f)) continue;
    const part = path.join(to, `.${f}.part`);
    // Copy under a temporary name first, so an interrupted copy is never mistaken for a finished one.
    await copyFile(path.join(UPLOAD_DIR, f), part);
    await chmod(part, 0o600);
    await copyFile(part, path.join(to, f), constants.COPYFILE_EXCL);
    await rm(part, { force: true });
    copied++;
  }
  return { files: now.length, copied };
}
