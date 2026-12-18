// Admin: delete one member account completely so the same mobile can register again from scratch.
// Server-only. Steps:
//  1. Consistent backup of the whole database (VACUUM INTO) into <db dir>/backups/ before anything is deleted.
//  2. One interactive transaction with deferred foreign keys: delete the Member row, rows whose plain member-reference
//     columns point at it, OTP codes for its mobile, then every row PRAGMA foreign_key_check reports as orphaned.
//  3. Uploaded files of the member's deleted documents are moved into the backup folder (not destroyed).
// AuditLog rows are kept: the deletion itself is audited by the caller.
import "server-only";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { db } from "@/lib/db";
import { UPLOAD_DIR } from "@/lib/upload";

const MEMBER_COLS = /^(memberId|ownerId|fromId|toId|senderId|recipientId|inviterId|requesterId|targetId|viewerId|userId|aId|bId|memberAId|memberBId|hostId|guestId|authorId|createdById|referrerId|refereeId|buyerId|sellerId)$/;
const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

function dbFile() {
  const url = process.env.DATABASE_URL || "file:./dev.db";
  return url.startsWith("file:/") ? url.slice(5) : resolve("prisma", url.slice(5).replace(/^\.\//, ""));
}

export type DeleteResult = { ok: true; rows: number; backup: string } | { ok: false; error: string };

export async function deleteMemberCompletely(memberId: string): Promise<DeleteResult> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(memberId)) return { ok: false, error: "Unknown member." };
  const m = await db.member.findUnique({ where: { id: memberId }, select: { id: true, role: true, mobile: true } });
  if (!m) return { ok: false, error: "This member no longer exists." };
  if (m.role !== "member") return { ok: false, error: "Admin accounts cannot be deleted here." };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = join(dirname(dbFile()), "backups", `delete-member-${memberId}-${stamp}`);
  mkdirSync(backupDir, { recursive: true });
  await db.$executeRawUnsafe(`VACUUM INTO ${lit(join(backupDir, "becci-before-delete.db"))}`);

  const docs = await db.$queryRawUnsafe<{ id: string; file: string }[]>(`SELECT id, file FROM "Document"`);
  const docFiles = new Map(docs.map((d) => [String(d.id), d.file]));
  let rows = 0;

  try {
    await db.$transaction(async (tx) => {
      const q = <T,>(sql: string) => tx.$queryRawUnsafe<T>(sql);
      const x = async (sql: string) => { rows += Number(await tx.$executeRawUnsafe(sql)); };
      await tx.$executeRawUnsafe(`PRAGMA defer_foreign_keys = ON`);
      const tables = (await q<{ name: string }[]>(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'`)).map((r) => r.name);

      await x(`DELETE FROM "Member" WHERE id = ${lit(memberId)} AND role = 'member'`);
      for (const t of tables) {
        if (t === "Member" || t === "AuditLog") continue;
        const cols = (await q<{ name: string }[]>(`PRAGMA table_info(${ident(t)})`)).map((c) => c.name);
        for (const c of cols.filter((c) => MEMBER_COLS.test(c))) await x(`DELETE FROM ${ident(t)} WHERE ${ident(c)} = ${lit(memberId)}`);
        if (cols.includes("mobile") && !cols.includes("memberId") && /otp/i.test(t)) await x(`DELETE FROM ${ident(t)} WHERE mobile = ${lit(m.mobile)}`);
      }
      if (tables.includes("EmailLog")) await x(`DELETE FROM "EmailLog" WHERE entity LIKE ${lit(`%${memberId}%`)} OR idemKey LIKE ${lit(`%${memberId}%`)}`);

      for (let pass = 0; pass < 50; pass++) {
        const orphans = await q<{ table: string; rowid: bigint | number | null }[]>(`PRAGMA foreign_key_check`);
        if (!orphans.length) break;
        const byTable = new Map<string, number[]>();
        for (const o of orphans) if (o.rowid != null) byTable.set(o.table, [...(byTable.get(o.table) ?? []), Number(o.rowid)]);
        if (!byTable.size) throw new Error("orphans without rowid");
        for (const [t, ids] of byTable) for (let i = 0; i < ids.length; i += 400) await x(`DELETE FROM ${ident(t)} WHERE rowid IN (${ids.slice(i, i + 400).join(",")})`);
      }
      const left = await q<unknown[]>(`PRAGMA foreign_key_check`);
      if (left.length) throw new Error(`orphans remain: ${left.length}`);
      const still = await q<{ n: bigint | number }[]>(`SELECT COUNT(*) AS n FROM "Member" WHERE id = ${lit(memberId)}`);
      if (Number(still[0].n) !== 0) throw new Error("member row remains");
    }, { timeout: 60_000, maxWait: 15_000 });
  } catch (e) {
    console.error("deleteMemberCompletely failed", e);
    return { ok: false, error: "The delete did not go through and nothing was changed. Try again, or check the server log." };
  }

  // Move files of documents that no longer exist into the backup folder.
  const remaining = new Set((await db.$queryRawUnsafe<{ id: string }[]>(`SELECT id FROM "Document"`)).map((d) => String(d.id)));
  for (const [id, file] of docFiles) {
    if (remaining.has(id) || !file || file.includes("/") || file.includes("..")) continue;
    const src = join(UPLOAD_DIR, file);
    try { if (existsSync(src)) { mkdirSync(join(backupDir, "uploads"), { recursive: true }); renameSync(src, join(backupDir, "uploads", file)); } } catch { /* file stays; record is gone */ }
  }
  return { ok: true, rows, backup: backupDir };
}
