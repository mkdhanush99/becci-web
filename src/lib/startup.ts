import "server-only";
// Runs once when the server starts (src/instrumentation.ts).
import { chmod, readdir } from "node:fs/promises";
import path from "node:path";
import { backupDir, dbFile } from "./backup";
import { db } from "./db";
import { encryptFolder } from "./file-crypt";
import { drainOutbox } from "./outbox";
import { settingProblems, strictEnv } from "./secrets";
import { UPLOAD_DIR } from "./upload";

/** Only the server account may read the data folder, the database and its backups. */
export async function lockDownData() {
  const file = dbFile(), dirs = [path.dirname(file), UPLOAD_DIR, backupDir()];
  const files = [file, `${file}-wal`, `${file}-shm`, `${file}-journal`];
  for (const f of await readdir(backupDir()).catch(() => [] as string[])) if (f.endsWith(".db")) files.push(path.join(backupDir(), f));
  await Promise.all([...dirs.map((d) => chmod(d, 0o700)), ...files.map((f) => chmod(f, 0o600))].map((p) => p.catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") console.error("startup: could not limit access:", e.code); })));
}

export async function onStart() {
  const strict = strictEnv();
  if (strict) {
    const bad = settingProblems();
    if (bad.length) {
      console.error(`BECCI did not start. Fix these server settings, then start it again:\n- ${bad.join("\n- ")}`);
      process.exit(1);
    }
  }
  // Readers no longer wait for a writer, nor a writer for readers. The setting is stored in the database file.
  try { await db.$queryRawUnsafe("PRAGMA journal_mode = WAL"); } catch (e) { console.error("startup: WAL not switched on:", (e as Error).message); }
  if (strict) await lockDownData();
  // Not awaited: the site answers while these run.
  void (async () => {
    const n = await encryptFolder(UPLOAD_DIR) + await encryptFolder(backupDir(), true);
    if (n) console.log(`startup: ${n} stored file(s) encrypted`);
  })().catch((e) => console.error("startup: upload encryption:", (e as Error).message));
  const drain = () => drainOutbox().catch((e) => console.error("outbox:", (e as Error).message));
  setTimeout(drain, 3000).unref();
  setInterval(drain, 60_000).unref();
}
