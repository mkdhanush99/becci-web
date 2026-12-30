"use server";
import { redirect } from "next/navigation";
import { autoApprove } from "@/lib/auto-approve";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { nextNumber } from "@/lib/counter";
import { statusEmail } from "@/lib/email";
import { notify } from "@/lib/people";
import { EDITABLE_STATUSES } from "@/lib/org";
import { CONSENT_VERSION, docsFor, flatten, validateAll, type V } from "@/lib/regform";

// Phase 1 identity fields can't be changed from Phase 2 (they were verified by OTP / Aadhaar).
const LOCKED = ["mobile", "memberType", "kyc", "consentAt"];

async function load() {
  const m = await requireMember();
  if (!EDITABLE_STATUSES.includes(m.status)) return { m, error: "Your application is not open for editing right now." };
  return { m, error: null as string | null };
}
function merge(prev: V, next: V): V {
  const out = { ...prev, ...next };
  for (const k of LOCKED) if (k in prev) out[k] = prev[k];
  return out;
}

export async function saveReg(values: V): Promise<string | null> {
  const { m, error } = await load();
  if (error) return error;
  if (JSON.stringify(values).length > 300_000) return "Form data too large.";
  const d = JSON.parse(m.data);
  const reg = merge(d.reg ?? {}, values);
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify({ ...d, ...flatten(reg), reg }), profession: String(reg.profession ?? m.profession) } });
  return null;
}

export async function submitReg(values: V): Promise<string | null> {
  const { m, error } = await load();
  if (error) return error;
  const d = JSON.parse(m.data);
  const reg = merge(d.reg ?? {}, values);
  const errs = validateAll(reg, "all");
  // Documents must exist and belong to this applicant.
  const docs = (reg.docs as Record<string, string>) ?? {};
  const owned = await db.document.findMany({ where: { id: { in: Object.values(docs) }, memberId: m.id }, select: { id: true } });
  const ok = new Set(owned.map((x) => x.id));
  for (const req of docsFor(reg)) if (req.required && !ok.has(docs[req.kind])) errs.push(`Documents: ${req.label} is required`);
  if (errs.length) return errs.slice(0, 15).join("\n");

  const appRef = m.appRef ?? `BECCI-APP-${new Date().getFullYear()}-${String(await nextNumber("app")).padStart(6, "0")}`;
  reg.consentRecord = { version: CONSENT_VERSION, at: new Date().toISOString(), terms: reg.consentTerms, privacy: reg.consentPrivacy, comms: reg.consentComms, optional: reg.optionalConsents ?? [], declarations: reg.decl };
  const resubmit = m.status !== "TEMPORARY";
  await db.member.update({ where: { id: m.id }, data: { appRef, status: "SUBMITTED", statusNote: "", submittedAt: m.submittedAt ?? new Date(), data: JSON.stringify({ ...d, ...flatten(reg), reg }) } });
  await audit(m.id, resubmit ? "application:resubmit" : "application:submit", `${appRef} (${m.id})`);
  await statusEmail(m, "SUBMITTED");
  if (!(await autoApprove(m.id, ["SUBMITTED"]))) await notify(m.id, `Application submitted: ${appRef}`, "We'll notify you as it is reviewed.", "/app");
  redirect("/app/submitted");
}
