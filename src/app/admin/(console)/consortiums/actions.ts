"use server";
// Consortium moderation (Moderate content capability, act): suspend and reinstate, each with a note, audited.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { clip } from "@/lib/growth-policy";
import { moveConsortium } from "@/lib/consortium-server";
import { MOD_MOVES, type ConStatus } from "@/lib/consortium";
import type { AState } from "../exchange/actions";

export async function moderateConsortium(_: AState, fd: FormData): Promise<AState> {
  const a = await requireAdmin("moderation", "act");
  const c = await db.consortium.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!c) return { error: "Consortium not found." };
  const to = clip(fd.get("to"), 20) as ConStatus;
  const note = clip(fd.get("note"), 1000);
  const values = { to, note };
  if (!MOD_MOVES[c.status as ConStatus]?.includes(to)) return { error: "That decision is not possible from the current status. Reload the page.", values };
  if (note.length < 10) return { error: "Write a note to the lead of at least 10 characters.", values };
  if (c.leadId === a.id) return { error: "You cannot moderate your own consortium.", values };
  const err = await moveConsortium(c, to, "moderator", a.id, note);
  if (err) return { error: err, values };
  revalidatePath(`/admin/consortiums/${c.id}`);
  redirect(`/admin/consortiums/${c.id}?done=${to}`);
}
