import "server-only";
// Community eligibility verification. Four separate facts, never merged:
//   1. Declaration — what the member says (Member.communityId / reg.communityDeclaration). Self-declared only.
//   2. Supporting document — the certificate the member submits (Document kind community_certificate).
//   3. Administrative review — an officer's decision, with notes, recorded as events.
//   4. Outcome — the latest status of the CommunityVerification record.
// Choosing a community never makes a member "verified". Verification here is also not a finding about any scheme's
// eligibility rules: each scheme applies its own official rules.
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { notify } from "./people";

export const CV_STATUS = {
  pending: "Pending verification",
  under_review: "Under review",
  info_required: "Additional information required",
  verified: "Verified",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
} as const;
export type CvStatus = keyof typeof CV_STATUS;
export const CV_TONE: Record<CvStatus, "neutral" | "info" | "warning" | "success" | "error"> = {
  pending: "neutral", under_review: "info", info_required: "warning", verified: "success", rejected: "error", withdrawn: "neutral",
};
export const OPEN: CvStatus[] = ["pending", "under_review", "info_required"];
export const isCvStatus = (s: string): s is CvStatus => s in CV_STATUS;

/** Officer decisions allowed from each status. A note is required where the member must be told why. */
export const OFFICER_MOVES: Record<CvStatus, CvStatus[]> = {
  pending: ["under_review", "info_required", "verified", "rejected"],
  under_review: ["info_required", "verified", "rejected"],
  info_required: ["under_review", "rejected"],
  verified: ["rejected"], // revoke on later evidence, with a reason
  rejected: [],
  withdrawn: [],
};
export const NOTE_REQUIRED: CvStatus[] = ["info_required", "rejected"];

const MEMBER_TEXT: Partial<Record<CvStatus, string>> = {
  under_review: "A BECCI officer is reviewing your community certificate.",
  info_required: "BECCI needs more information about your community certificate.",
  verified: "Your community certificate has been verified by BECCI.",
  rejected: "Your community certificate could not be verified.",
};

export const latestFor = (memberId: string) => db.communityVerification.findFirst({ where: { memberId }, orderBy: { createdAt: "desc" } });

/** Member submits (or resubmits) a certificate. Opens a new record unless one is already open, in which case the new
 * document replaces the old one and the record returns to "pending". */
export async function submitCertificate(m: { id: string }, input: { communityId: number | null; declared: string; state: string; docId: string }) {
  const open = await db.communityVerification.findFirst({ where: { memberId: m.id, status: { in: OPEN } }, orderBy: { createdAt: "desc" } });
  if (open) {
    if (open.docId === input.docId && open.declared === input.declared) return open;
    const r = await db.communityVerification.update({ where: { id: open.id }, data: { ...input, status: "pending", note: "" } });
    await db.communityVerificationEvent.create({ data: { verificationId: r.id, status: "pending", note: "Member submitted a new document", actorId: m.id } });
    await audit(m.id, "community_verification:resubmit", r.ref);
    return r;
  }
  const ref = `CV-${new Date().getFullYear()}-${String(await nextNumber("community_verification")).padStart(6, "0")}`;
  const r = await db.communityVerification.create({ data: { ref, memberId: m.id, ...input } });
  await db.communityVerificationEvent.create({ data: { verificationId: r.id, status: "pending", note: "Member submitted a certificate", actorId: m.id } });
  await audit(m.id, "community_verification:submit", ref);
  return r;
}

/** Officer decision. Checks the move is allowed and the note rule, then records event, audit and member notification. */
export async function decide(adminId: string, id: string, to: CvStatus, note: string): Promise<string | null> {
  const r = await db.communityVerification.findUnique({ where: { id } });
  if (!r) return "Request not found.";
  const from = r.status as CvStatus;
  if (!OFFICER_MOVES[from]?.includes(to)) return `A request that is “${CV_STATUS[from]}” cannot be moved to “${CV_STATUS[to]}”.`;
  const text = note.trim().slice(0, 1000);
  if (NOTE_REQUIRED.includes(to) && text.length < 5) return "Write what the member needs to know (at least a few words).";
  // Optimistic check: only update if nobody else changed it meanwhile.
  const moved = await db.communityVerification.updateMany({ where: { id, status: from }, data: { status: to, note: text, reviewerId: adminId, reviewedAt: new Date() } });
  if (!moved.count) return "Someone else updated this request. Reload and try again.";
  await db.communityVerificationEvent.create({ data: { verificationId: id, status: to, note: text, actorId: adminId } });
  await audit(adminId, `community_verification:${to}`, r.ref, text);
  const msg = MEMBER_TEXT[to];
  if (msg) await notify(r.memberId, `Community verification · ${CV_STATUS[to]}`, [msg, NOTE_REQUIRED.includes(to) ? text : ""].filter(Boolean).join(" "), "/onboarding/verify");
  return null;
}
