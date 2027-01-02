import "server-only";
// Verification centre. A member asks BECCI to verify one registration on a business with a proof document; an
// officer (Membership operations) approves, asks for a new document, rejects, or later withdraws. The Passport shows
// "<registration> verified" only while an approval exists for the exact number on the business record.
// Documents are private: officers open them through an audited route; nothing here is ever public.
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { emailMember } from "./email";
import { notify } from "./people";
import { decryptField, encryptField } from "./business-server";
import { parseBiz, regDef, type BizData } from "./business";
import { adminAlert } from "./email/admin-alerts";

/** Registrations BECCI can check against a certificate (and, for some, the IDSpay register lookup). */
export const VERIFIABLE = ["udyam", "gstin", "cin", "llpin", "fssai"] as const;
export type VKind = (typeof VERIFIABLE)[number];
export const isVerifiable = (k: string): k is VKind => (VERIFIABLE as readonly string[]).includes(k);
/** IDSpay lookup available for these (officer-triggered, billed). */
export const REGISTER_CHECK: Partial<Record<VKind, "udyam" | "gst" | "cin">> = { udyam: "udyam", gstin: "gst", cin: "cin" };

export const V_STATUS = { submitted: "Waiting for review", approved: "Verified", reupload: "New document needed", rejected: "Not approved", revoked: "Withdrawn", withdrawn: "Cancelled by member" } as const;
export type VStatus = keyof typeof V_STATUS;
export const V_TONE: Record<VStatus, "info" | "success" | "warning" | "error" | "neutral"> = { submitted: "info", approved: "success", reupload: "warning", rejected: "error", revoked: "error", withdrawn: "neutral" };
export const OPEN: VStatus[] = ["submitted"];
export const label = (k: string) => regDef(k)?.label ?? k;

const year = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 4);

async function business(memberId: string, businessId: string) {
  const b = await db.business.findFirst({ where: { id: businessId, memberId, archivedAt: null } });
  return b ? { ...b, d: parseBiz(b.data) } : null;
}
const currentNumber = (d: BizData, kind: string) => { const r = d.regs?.[kind]; if (!r) return null; try { return decryptField(r.ct); } catch { return null; } };

/** Member submits (or re-submits after "new document needed"). One open request per business and registration. */
export async function submitRequest(member: { id: string; name: string }, businessId: string, kind: string, docId: string) {
  if (!isVerifiable(kind)) throw new Error("This registration cannot be verified yet.");
  const b = await business(member.id, businessId);
  if (!b) throw new Error("Business not found.");
  const n = currentNumber(b.d, kind);
  if (!n) throw new Error(`Add the ${label(kind)} number to this business first.`);
  if (b.d.regs?.[kind]?.verified) throw new Error(`${label(kind)} is already verified.`);
  const open = await db.verificationRequest.findFirst({ where: { businessId, kind, status: "submitted" } });
  if (open) throw new Error("A request for this registration is already waiting for review.");
  const doc = await db.document.findFirst({ where: { id: docId, memberId: member.id, kind: "verification_proof" } });
  if (!doc) throw new Error("Upload the certificate or registration document.");
  // A request that asked for a new document is closed by the new one (keeps the history).
  await db.verificationRequest.updateMany({ where: { businessId, kind, status: "reupload" }, data: { status: "withdrawn" } });
  const ref = `VER-${year()}-${String(await nextNumber(`verification-${year()}`)).padStart(6, "0")}`;
  const r = await db.verificationRequest.create({ data: { ref, memberId: member.id, businessId, kind, numberCt: encryptField(n), masked: b.d.regs![kind].masked, docId } });
  await db.document.update({ where: { id: docId }, data: { label: `${label(kind)} proof · ${ref}`, status: "UNDER_REVIEW" } });
  await audit(member.id, "verification:request", ref, label(kind));
  await emailMember(member.id, "verificationUpdate", { reg: label(kind), business: b.name, ref, outcome: "received" }, { entity: `verification:${ref}:received` });
  await adminAlert("membership", "Verification request", `${label(kind)} · ${ref}`, `/admin/verify/${r.id}`, `verification:${ref}`);
  return r;
}

export async function withdrawRequest(memberId: string, id: string) {
  const r = await db.verificationRequest.findFirst({ where: { id, memberId, status: { in: ["submitted", "reupload"] } } });
  if (!r) throw new Error("Request not found.");
  await db.verificationRequest.update({ where: { id }, data: { status: "withdrawn" } });
  await audit(memberId, "verification:withdraw", r.ref);
}

/** The request with what an officer needs: member, business, the number as submitted and as it is now. */
export async function reviewView(id: string) {
  const r = await db.verificationRequest.findUnique({ where: { id } });
  if (!r) return null;
  const [m, b, doc, history] = await Promise.all([
    db.member.findUnique({ where: { id: r.memberId }, select: { id: true, name: true, memberNo: true, status: true } }),
    db.business.findUnique({ where: { id: r.businessId } }),
    db.document.findUnique({ where: { id: r.docId }, select: { id: true, file: true, createdAt: true } }),
    db.verificationRequest.findMany({ where: { businessId: r.businessId, kind: r.kind, id: { not: r.id } }, orderBy: { createdAt: "desc" }, select: { id: true, ref: true, status: true, note: true, createdAt: true, reviewedAt: true } }),
  ]);
  const d = b ? parseBiz(b.data) : {};
  let submitted = ""; try { submitted = decryptField(r.numberCt); } catch { /* key rotated */ }
  const now = currentNumber(d, r.kind);
  return { r, m, b: b ? { id: b.id, name: b.name, archived: !!b.archivedAt, constitution: d.constitution ?? null } : null, doc, history, submitted, current: now, matches: !!now && now === submitted, verified: d.regs?.[r.kind]?.verified ?? null };
}

type Decision = "approve" | "reupload" | "reject" | "revoke";
/** Officer decision. Approve sets the badge on the business registration; revoke removes it. Always audited. */
export async function decide(adminId: string, id: string, decision: Decision, note: string) {
  const v = await reviewView(id);
  if (!v || !v.m || !v.b) throw new Error("Request not found.");
  const { r } = v;
  if (decision === "revoke" ? r.status !== "approved" : r.status !== "submitted") throw new Error("This request was already decided. Reload the page.");
  if (decision !== "approve" && note.length < 8) throw new Error("Write a reason the member can act on (at least 8 characters).");
  if (decision === "approve") {
    if (v.b.archived) throw new Error("The business is archived.");
    if (!v.matches) throw new Error("The number on the business changed after the request. Ask the member to request again.");
  }
  const status: VStatus = { approve: "approved", reupload: "reupload", reject: "rejected", revoke: "revoked" }[decision] as VStatus;
  const at = new Date();
  await db.$transaction(async (tx) => {
    await tx.verificationRequest.update({ where: { id }, data: { status, note, reviewerId: adminId, reviewedAt: at } });
    if (decision === "approve" || decision === "revoke") {
      const b = await tx.business.findUniqueOrThrow({ where: { id: r.businessId } });
      const d = parseBiz(b.data), reg = d.regs?.[r.kind];
      if (reg) {
        const next = { ...reg };
        if (decision === "approve") next.verified = { at: at.toISOString(), ref: r.ref }; else delete next.verified;
        await tx.business.update({ where: { id: b.id }, data: { data: JSON.stringify({ ...d, regs: { ...d.regs, [r.kind]: next } }) } });
      }
    }
    if (decision !== "revoke") await tx.document.updateMany({ where: { id: r.docId }, data: { status: decision === "approve" ? "VERIFIED" : decision === "reupload" ? "REUPLOAD" : "REJECTED" } });
  });
  await audit(adminId, `verification:${decision}`, r.ref, note || label(r.kind));
  const outcome = ({ approve: "approved", reupload: "reupload", reject: "rejected", revoke: "revoked" } as const)[decision];
  await emailMember(r.memberId, "verificationUpdate", { reg: label(r.kind), business: v.b.name, ref: r.ref, outcome, ...(note ? { note } : {}) }, { entity: `verification:${r.ref}:${outcome}` });
  await notify(r.memberId, ({ approve: `${label(r.kind)} verified`, reupload: `${label(r.kind)}: new document needed`, reject: `${label(r.kind)} not verified`, revoke: `${label(r.kind)} badge withdrawn` })[decision], note || v.b.name, "/verification");
}

/** Record the officer's register lookup on the request (summary only). */
export async function recordCheck(id: string, summary: { title: string; status: string; active: boolean; at: string; by: string }) {
  await db.verificationRequest.update({ where: { id }, data: { check: JSON.stringify(summary) } });
}
