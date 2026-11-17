import "server-only";
import { db } from "./db";

// Atomic increment (single UPDATE ... RETURNING via upsert).
export async function nextNumber(name: string): Promise<number> {
  const c = await db.counter.upsert({ where: { name }, update: { value: { increment: 1 } }, create: { name, value: 1 } });
  return c.value;
}
