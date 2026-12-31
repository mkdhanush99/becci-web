import "server-only";
import { cache } from "react";
// Business data access with ownership checks, and field encryption for registration numbers.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { parseBiz, type BizData } from "./business";

function key() {
  const k = process.env.DATA_ENCRYPTION_KEY;
  if (k) { const b = Buffer.from(k, k.length === 64 ? "hex" : "base64"); if (b.length === 32) return b; throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes (hex or base64)"); }
  if (process.env.APP_ENV === "production") throw new Error("DATA_ENCRYPTION_KEY is required in production");
  return createHash("sha256").update(`becci-dev-only:${process.env.OTP_SECRET || "dev"}`).digest(); // local/dev only
}
/** AES-256-GCM. Output: base64(iv | tag | ciphertext). */
export function encryptField(plain: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function decryptField(blob: string) {
  const b = Buffer.from(blob, "base64"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

export type BizRow = { id: string; memberId: string; name: string; primary: boolean; visibility: string; data: string; archivedAt: Date | null; createdAt: Date; updatedAt: Date };

export async function ownBusiness(memberId: string, id: string) {
  const b = await db.business.findFirst({ where: { id, memberId } });
  return b ? { ...b, d: parseBiz(b.data) } : null;
}
export async function listBusinesses(memberId: string) {
  const rows = await db.business.findMany({ where: { memberId }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] });
  return rows.map((b) => ({ ...b, d: parseBiz(b.data) }));
}
/** Memoised per server render (the dashboard asked for it 4 times per render); straight-through in actions and routes. */
export const primaryBusiness = cache(async (memberId: string): Promise<(BizRow & { d: BizData }) | null> => {
  const b = await db.business.findFirst({ where: { memberId, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] });
  return b ? { ...b, d: parseBiz(b.data) } : null;
});
