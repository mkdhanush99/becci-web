import "server-only";
// Consortium Builder server side: history, notifications and status moves (optimistic on version).
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { CON_STATUS, MOD_MOVES, canMove, type ConStatus } from "./consortium";

type Con = { id: string; ref: string; leadId: string; name: string; status: string; version: number };

export const logCon = (consortiumId: string, actorId: string, action: string, note = "") =>
  db.consortiumEvent.create({ data: { consortiumId, actorId, action: action.slice(0, 120), note: note.slice(0, 1000) } });

export const participants = (consortiumId: string) => db.consortiumMember.findMany({ where: { consortiumId }, orderBy: { createdAt: "asc" } });

/** Tells every accepted participant except the actor. */
export async function tellParticipants(c: Con, exceptId: string, title: string, body: string) {
  const ps = await db.consortiumMember.findMany({ where: { consortiumId: c.id, status: "accepted", memberId: { not: exceptId } }, select: { memberId: true } });
  for (const p of ps) await notify(p.memberId, title.slice(0, 140), body, `/consortiums/${c.id}`);
}

export async function moveConsortium(c: Con, to: ConStatus, by: "lead" | "moderator", actorId: string, note = ""): Promise<string | null> {
  const from = c.status as ConStatus;
  if (by === "lead") {
    const others = await db.consortiumMember.count({ where: { consortiumId: c.id, status: "accepted", memberId: { not: c.leadId } } });
    const err = canMove(from, to, others);
    if (err) return err;
  } else if (!MOD_MOVES[from]?.includes(to)) return "That decision is not possible from the current status. Reload the page.";
  const r = await db.consortium.updateMany({ where: { id: c.id, status: c.status, version: c.version }, data: { status: to, version: { increment: 1 }, ...(by === "moderator" ? { statusNote: note } : {}) } });
  if (r.count !== 1) return "Someone else changed this consortium a moment ago. Reload the page.";
  await logCon(c.id, actorId, `status:${to}`, note);
  if (by === "moderator") {
    await audit(actorId, `consortium:${to}`, c.ref, note);
    await notify(c.leadId, `${CON_STATUS[to]}: ${c.name}`.slice(0, 140), note || "BECCI changed the status of your consortium.", `/consortiums/${c.id}`);
  }
  if (to !== "open" || from !== "draft") await tellParticipants(c, actorId, `${CON_STATUS[to]}: ${c.name}`, "A consortium you take part in changed status.");
  return null;
}
