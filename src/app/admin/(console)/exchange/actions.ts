"use server";
// Opportunity Exchange moderation actions (Moderate content capability, act). Every decision is audited and
// recorded in the opportunity's history; the owner is notified.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/people";
import { clip } from "@/lib/growth-policy";
import { moveOpportunity } from "@/lib/exchange-server";
import { MOD_MOVES, MOD_NOTE_REQUIRED, PUBLIC_AFTER, type OppStatus } from "@/lib/exchange-opportunity";

export type AState = { error?: string; done?: string; values?: Record<string, string> } | null;

export async function moderate(_: AState, fd: FormData): Promise<AState> {
  const a = await requireAdmin("moderation", "act");
  const o = await db.opportunity.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!o) return { error: "Opportunity not found." };
  const to = clip(fd.get("to"), 20) as OppStatus;
  const note = clip(fd.get("note"), 1000);
  const values = { to, note };
  if (!MOD_MOVES[o.status as OppStatus]?.includes(to)) return { error: "That decision is not possible from the current status. Reload the page.", values };
  if ((MOD_NOTE_REQUIRED.includes(to) || (to === "published" && o.status === "suspended")) && note.length < 10) return { error: "Write a note to the owner of at least 10 characters.", values };
  if (o.ownerId === a.id) return { error: "You cannot moderate your own opportunity." };
  const err = await moveOpportunity(o, to, "moderator", a.id, note);
  if (err) return { error: err };
  revalidatePath(`/admin/exchange/${o.id}`);
  // The decision form changes with the status, so confirm on the page itself.
  redirect(`/admin/exchange/${o.id}?done=${to}`);
}

export async function setOfficial(_: AState, fd: FormData): Promise<AState> {
  const a = await requireAdmin("moderation", "act");
  const o = await db.opportunity.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!o) return { error: "Opportunity not found." };
  const on = fd.get("verified") === "on";
  const note = clip(fd.get("note"), 500);
  const values = { verified: on ? "on" : "", note };
  if (on && !PUBLIC_AFTER.includes(o.status as OppStatus)) return { error: "Only a published opportunity can be marked verified.", values };
  if (on && note.length < 10) return { error: "Record how BECCI verified it (source, document or reference), at least 10 characters.", values };
  await db.opportunity.update({ where: { id: o.id }, data: on ? { officialVerified: true, verifiedNote: note, verifiedBy: a.id, verifiedAt: new Date() } : { officialVerified: false, verifiedNote: "", verifiedBy: "", verifiedAt: null } });
  await db.opportunityEvent.create({ data: { opportunityId: o.id, actorId: a.id, from: o.status, to: o.status, note: on ? `Marked officially verified: ${note}` : "Official verification removed" } });
  await audit(a.id, on ? "opportunity:verified" : "opportunity:unverified", o.ref, note);
  if (on) await notify(o.ownerId, `Officially verified: ${o.title}`.slice(0, 140), "BECCI marked your opportunity as officially verified.", `/exchange/${o.id}`);
  revalidatePath(`/admin/exchange/${o.id}`);
  return { done: on ? "Marked officially verified." : "Verification removed." };
}

export async function closeReport(_: AState, fd: FormData): Promise<AState> {
  const a = await requireAdmin("moderation", "act");
  const id = clip(fd.get("id"), 40);
  const kind = fd.get("kind") === "consortium" ? "consortium" : "opportunity";
  const r = await db.moderationCase.updateMany({ where: { itemKind: kind, itemRef: id, source: "reported", status: "open" }, data: { status: "approved", decidedBy: a.id, decidedAt: new Date(), message: clip(fd.get("note"), 500) } });
  if (!r.count) return { error: "No open report." };
  await audit(a.id, `${kind}:report_closed`, id, clip(fd.get("note"), 500));
  revalidatePath(`/admin/${kind === "consortium" ? "consortiums" : "exchange"}/${id}`);
  redirect(`/admin/${kind === "consortium" ? "consortiums" : "exchange"}/${id}?done=report_closed`);
}
