"use server";
// Outcome verification (Membership operations capability, act; state/district admins within their jurisdiction).
// A reviewer can never review their own outcome or one where they are a party. Every decision is audited.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { scopeError } from "@/lib/jurisdiction-server";
import { clip } from "@/lib/growth-policy";
import { moveOutcome } from "@/lib/impact-server";
import { REVIEW_MOVES, REVIEW_NOTE_REQUIRED, checkVerification, parseNum, reviewConflict, type OutStatus } from "@/lib/impact";

export type RState = { error?: string; values?: Record<string, string> } | null;

export async function reviewOutcome(_: RState, fd: FormData): Promise<RState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const o = await db.businessOutcome.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!o) return { error: "Outcome not found." };
  const se = await scopeError(a, o.memberId, "outcome"); if (se) return { error: se };
  const to = clip(fd.get("to"), 20) as OutStatus;
  const values = { to, note: clip(fd.get("note"), 1000), verifiedValue: clip(fd.get("verifiedValue"), 20), verifiedJobs: clip(fd.get("verifiedJobs"), 10) };
  if (reviewConflict(a.id, o)) return { error: "You are involved in this outcome, so another reviewer must decide it.", values };
  if (!REVIEW_MOVES[o.status as OutStatus]?.includes(to)) return { error: "That decision is not possible from the current status. Reload the page.", values };
  if (REVIEW_NOTE_REQUIRED.includes(to) && values.note.length < 10) return { error: to === "verified" ? "Record what evidence you checked, in at least 10 characters." : "Write a note to the member of at least 10 characters.", values };
  let data: Record<string, unknown> = {};
  if (to === "verified") {
    const v = { value: parseNum(values.verifiedValue), jobs: parseNum(values.verifiedJobs) };
    const err = checkVerification({ value: o.value, jobs: o.jobs }, v); if (err) return { error: err, values };
    data = { verifiedValue: v.value, verifiedJobs: v.jobs };
  }
  if (["verified", "rejected", "info_required"].includes(to)) data = { ...data, reviewNote: values.note, reviewerId: a.id, decidedAt: new Date() };
  else data = { reviewerId: a.id };
  const err = await moveOutcome(o, to, "reviewer", a.id, values.note, data);
  if (err) return { error: err, values };
  revalidatePath(`/admin/business-impact/${o.id}`);
  redirect(`/admin/business-impact/${o.id}?done=${to}`);
}
