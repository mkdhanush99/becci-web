import "server-only";
// No manual review: once the mobile is verified, the application is approved automatically. The member then picks a
// plan and pays (or a full fee waiver activates it); payment, activation and membership numbering are unchanged.
import { db } from "./db";
import { audit } from "./auth";
import { statusEmail } from "./email";
import { notify } from "./people";
import { nextNumber } from "./counter";
import { classification } from "./org";

/** Moves a member from one of `from` to APPROVED once. Returns true when this call approved them. */
export async function autoApprove(memberId: string, from: string[]): Promise<boolean> {
  const m = await db.member.findUnique({ where: { id: memberId }, include: { community: true } });
  if (!m || m.role !== "member" || !from.includes(m.status)) return false;
  const now = new Date();
  const appRef = m.appRef ?? `BECCI-APP-${now.getFullYear()}-${String(await nextNumber("app")).padStart(6, "0")}`;
  const basis = m.community
    ? `${classification(m.community)} · ${m.community.name} (${m.community.state}) · ref: ${m.community.reference} · self-declared · ${now.toISOString().slice(0, 10)}`
    : `Self-declared at registration · ${now.toISOString().slice(0, 10)}`;
  const moved = await db.member.updateMany({
    where: { id: m.id, status: { in: from } },
    data: { status: "APPROVED", appRef, submittedAt: m.submittedAt ?? now, recognitionBasis: basis, statusNote: "Approved automatically after mobile verification" },
  });
  if (!moved.count) return false;
  await audit("system", `status:${m.status}→APPROVED`, `${m.name} (${m.id}) — automatic after mobile verification · ${appRef}`);
  await statusEmail({ ...m, appRef }, "APPROVED", "", m.status);
  await notify(m.id, "Your membership is approved", "Choose your plan and pay to activate your membership.", "/upgrade");
  return true;
}
