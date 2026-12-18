"use server";
// Certificate admin actions. Issue, confirm payment and resend: membership operations permission (in scope).
// Revoke and reissue: Super admin or Membership officer only, with a reason. Settings: Super admin only.
// Every action is audited by the certificate library; nothing here deletes a certificate.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { scopeError } from "@/lib/jurisdiction-server";
import { certConfig, confirmPayment, eligibility, issueCertificate, reissueCertificate, resendCertificate, revokeCertificate } from "@/lib/certificate-server";

const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
/** Roles that may revoke or reissue an issued certificate. */
const CERT_AUTHORITY = new Set(["super_admin", "membership_officer"]);

function done(memberId: string, from: string, msg: string): never {
  revalidatePath(`/admin/members/${memberId}`); revalidatePath("/admin/certificates"); revalidatePath("/certificate"); revalidatePath("/profile");
  redirect(from === "list" ? `/admin/certificates?msg=${msg}` : `/admin/members/${memberId}?tab=membership&cert=${msg}#certificate`);
}

export async function certificateAction(fd: FormData) {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const op = s(fd, "op", 20), memberId = s(fd, "memberId", 40), from = s(fd, "from", 10);
  if (!memberId || (await scopeError(a, memberId, "certificate"))) done(memberId, from, "notfound");
  const m = await db.member.findUnique({ where: { id: memberId }, select: { role: true } });
  if (!m || m.role !== "member") done(memberId, from, "notfound");

  if (op === "issue") {
    const e = await eligibility(memberId);
    if (!e.ok) done(memberId, from, e.code === "already_issued" ? "exists" : "ineligible");
    const r = await issueCertificate(memberId, a.id);
    done(memberId, from, r.ok ? (r.created ? "issued" : "exists") : "ineligible");
  }
  if (op === "confirm") {
    const p = await db.payment.findUnique({ where: { id: s(fd, "paymentId", 40) }, select: { id: true, memberId: true, voidedAt: true } });
    if (!p || p.memberId !== memberId || p.voidedAt) done(memberId, from, "notfound");
    const r = await confirmPayment(p.id, a.id);
    done(memberId, from, r.ok && r.cert ? "confirmed_issued" : "confirmed");
  }
  const c = await db.membershipCertificate.findUnique({ where: { id: s(fd, "certId", 40) } });
  if (!c || c.memberId !== memberId) done(memberId, from, "notfound");
  if (op === "resend") {
    if (c.status !== "ISSUED") done(memberId, from, "notcurrent");
    const r = await resendCertificate(c.id, a.id);
    done(memberId, from, r.status === "sent" ? "sent" : r.status === "failed" ? "sendfailed" : "notsent");
  }
  if (op === "revoke" || op === "reissue") {
    if (!CERT_AUTHORITY.has(a.adminRole)) {
      await audit(a.id, "certificate:denied", memberId, `${op} ${c.certNo} · role ${a.adminRole}`);
      done(memberId, from, "denied");
    }
    const reason = s(fd, "reason", 300);
    if (reason.length < 5) done(memberId, from, "reason");
    if (op === "revoke") {
      const r = await revokeCertificate(c.id, a.id, reason);
      done(memberId, from, r.ok ? "revoked" : "notcurrent");
    }
    const r = await reissueCertificate(c.id, a.id, reason, fd.get("email") === "1");
    done(memberId, from, r.ok ? "reissued" : "ineligible");
  }
  done(memberId, from, "notfound");
}

export type CState = { error?: string; done?: string } | null;

const LIMITS = { heading: [3, 60], declaration: [20, 400], recognition: [0, 300], validityStatement: [20, 300], signatoryName: [0, 80], signatoryTitle: [0, 80] } as const;
const LABEL: Record<string, string> = { heading: "Heading", declaration: "Admission wording", recognition: "Recognition wording", validityStatement: "Validity statement", signatoryName: "Signatory name", signatoryTitle: "Signatory designation",
  autoIssueOnline: "Auto-issue on online payment", issueOnWaiver: "Issue on fee waiver", autoEmail: "Email on issue" };

/** Certificate wording, signatory and issuance policy. Super admin only. Applies to certificates rendered from now
 *  on (PDFs are rendered from the record and these settings each time they are downloaded or emailed). */
export async function saveCertConfig(_: CState, fd: FormData): Promise<CState> {
  const a = await requireAdmin("admins", "act");
  const v = {} as Record<keyof typeof LIMITS, string>;
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    v[k] = s(fd, k, 1000).replace(/\s+/g, " ");
    const [min, max] = LIMITS[k];
    if (v[k].length < min || v[k].length > max) return { error: `${LABEL[k]}: ${min ? `${min} to ` : "up to "}${max} characters.` };
  }
  if (v.signatoryName && !v.signatoryTitle) return { error: "Give the signatory's designation as well as their name." };
  if (!v.signatoryName && v.signatoryTitle) return { error: "Give the signatory's name as well as their designation, or leave both empty." };
  const flags = { autoIssueOnline: fd.get("autoIssueOnline") === "1", issueOnWaiver: fd.get("issueOnWaiver") === "1", autoEmail: fd.get("autoEmail") === "1" };
  const before = await certConfig();
  await db.certificateConfig.update({ where: { id: 1 }, data: { ...v, ...flags, updatedBy: a.id } });
  const changed = (Object.keys({ ...v, ...flags }) as (keyof typeof before)[]).filter((k) => before[k] !== ({ ...v, ...flags } as Record<string, unknown>)[k]);
  await audit(a.id, "certificate:config", "certificate-config", changed.length ? `changed ${changed.join(", ")}` : "saved without changes");
  revalidatePath("/admin/certificates");
  return { done: changed.length ? `Saved. Changed: ${changed.map((k) => LABEL[k] ?? k).join(", ")}.` : "Saved. Nothing changed." };
}
