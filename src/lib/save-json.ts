import "server-only";
// Safe writes to Member.data and Business.data. The row is changed only if it still holds what was just read; otherwise
// the change is merged onto the newer value and tried again, so two requests at once cannot erase each other's work.
import type { Prisma } from "@prisma/client";
import { db, withLocation } from "./db";
import { mergeJson, parseObj } from "./json-merge";

const TRIES = 12;
const pause = (n: number) => new Promise((r) => setTimeout(r, Math.random() * 15 * (n + 1)));

/** `base` is the data string the change was built from; `next` is the full object to store. */
export async function saveMemberData(id: string, base: string | null | undefined, next: object, extra: Omit<Prisma.MemberUncheckedUpdateManyInput, "data" | "id"> = {}) {
  const from = parseObj(base), want = JSON.parse(JSON.stringify(next));
  for (let n = 0; n < TRIES; n++) {
    const row = await db.member.findUniqueOrThrow({ where: { id }, select: { data: true } });
    const data = JSON.stringify(mergeJson(from, want, parseObj(row.data)));
    const r = await db.member.updateMany({ where: { id, data: row.data }, data: withLocation({ ...extra, data }) });
    if (r.count) return;
    await pause(n);
  }
  throw new Error("The record is busy. Please try again.");
}

export async function saveBusinessData(id: string, base: string | null | undefined, next: object, extra: Omit<Prisma.BusinessUncheckedUpdateManyInput, "data" | "id"> = {}) {
  const from = parseObj(base), want = JSON.parse(JSON.stringify(next));
  for (let n = 0; n < TRIES; n++) {
    const row = await db.business.findUniqueOrThrow({ where: { id }, select: { data: true } });
    const r = await db.business.updateMany({ where: { id, data: row.data }, data: { ...extra, data: JSON.stringify(mergeJson(from, want, parseObj(row.data))) } });
    if (r.count) return;
    await pause(n);
  }
  throw new Error("The record is busy. Please try again.");
}
