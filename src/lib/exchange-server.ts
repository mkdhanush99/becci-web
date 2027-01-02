import "server-only";
// Opportunity Exchange server side: status moves (optimistic, with history, audit and notifications) and expiry.
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { istDate } from "./growth-policy";
import { LIVE, MOD_MOVES, OPP_STATUS, OWNER_MOVES, type OppStatus } from "./exchange-opportunity";

type Opp = { id: string; ref: string; ownerId: string; title: string; status: string; version: number };
export type MoveBy = "owner" | "moderator" | "system";

/** Responders are told when a live opportunity they responded to ends or is suspended. */
const TELL_RESPONDERS: OppStatus[] = ["closed", "withdrawn", "suspended", "expired"];

export async function moveOpportunity(o: Opp, to: OppStatus, by: MoveBy, actorId: string, note = ""): Promise<string | null> {
  const from = o.status as OppStatus;
  const allowed = by === "owner" ? OWNER_MOVES[from] : by === "moderator" ? MOD_MOVES[from] : ({ published: ["responses", "expired"], responses: ["expired"] } as Partial<Record<OppStatus, OppStatus[]>>)[from];
  if (!allowed?.includes(to)) return "That change is not possible from the current status. Reload the page.";
  const now = new Date();
  const data: Record<string, unknown> = { status: to, version: { increment: 1 } };
  if (by === "moderator" && to !== "under_review") data.statusNote = note;
  if (to === "submitted") { data.submittedAt = now; data.statusNote = ""; }
  if (to === "published" && !(from === "suspended")) data.publishedAt = now;
  if (["closed", "withdrawn", "expired"].includes(to)) data.closedAt = now;
  const r = await db.opportunity.updateMany({ where: { id: o.id, status: o.status, version: o.version }, data });
  if (r.count !== 1) return "Someone else changed this opportunity a moment ago. Reload the page.";
  await db.opportunityEvent.create({ data: { opportunityId: o.id, actorId, from, to, note: note.slice(0, 1000) } });
  if (by === "moderator") await audit(actorId, `opportunity:${to}`, o.ref, note);
  if (by !== "owner" || to === "submitted") {
    const msg: Partial<Record<OppStatus, string>> = {
      submitted: "Submitted for review. BECCI checks every opportunity before it is published.",
      under_review: "BECCI is reviewing your opportunity.", published: "Your opportunity is published.",
      info_required: `BECCI asks for a clarification: ${note}`, rejected: `Your opportunity was not published: ${note}`,
      suspended: `Your opportunity was suspended: ${note}`, responses: "A member responded to your opportunity.", expired: "Your opportunity reached its closing date.",
    };
    if (msg[to]) await notify(o.ownerId, `${OPP_STATUS[to]}: ${o.title}`.slice(0, 140), msg[to]!, `/exchange/${o.id}`);
  }
  if (LIVE.includes(from) && TELL_RESPONDERS.includes(to)) {
    const rs = await db.opportunityResponse.findMany({ where: { opportunityId: o.id, status: { not: "withdrawn" } }, select: { memberId: true } });
    for (const x of rs) await notify(x.memberId, `${OPP_STATUS[to]}: ${o.title}`.slice(0, 140), "An opportunity you responded to has changed status.", `/exchange/${o.id}`);
  }
  return null;
}

/** Marks live opportunities past their closing date as expired. Idempotent; run by the daily job. */
export async function expireOpportunities() {
  const today = istDate();
  const due = await db.opportunity.findMany({ where: { status: { in: LIVE }, closesOn: { lt: today } }, select: { id: true, ref: true, ownerId: true, title: true, status: true, version: true } });
  let n = 0;
  for (const o of due) if (!(await moveOpportunity(o, "expired", "system", "system"))) n++;
  return { expired: n };
}
