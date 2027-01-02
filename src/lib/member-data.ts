import "server-only";
// Read-modify-write of the member's JSON data (Member.data) for the `bdp` portal section.
import { db } from "./db";
import { saveMemberData } from "./save-json";

export type Bdp = Record<string, unknown>;
export function readBdp(data: string): Bdp { try { return (JSON.parse(data || "{}").bdp ?? {}) as Bdp; } catch { return {}; } }
export async function updateBdp(memberId: string, patch: (bdp: Bdp) => Bdp) {
  const m = await db.member.findUnique({ where: { id: memberId }, select: { data: true } });
  if (!m) throw new Error("Member not found");
  const data = JSON.parse(m.data || "{}");
  data.bdp = patch(data.bdp ?? {});
  await saveMemberData(memberId, m.data, data);
}
