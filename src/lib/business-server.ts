import "server-only";
import { cache } from "react";
// Business data access with ownership checks.
import { db } from "./db";
import { parseBiz, type BizData } from "./business";

export { decryptField, encryptField } from "./field-crypt";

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
