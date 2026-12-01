"use server";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { nextNumber } from "@/lib/counter";
import { db } from "@/lib/db";
import { notify } from "@/lib/people";
import { fmtMemberId, parseRenewalReq } from "@/lib/membership";

function oneYearFromNow(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export async function activateOrRenewMember(fd: FormData) {
  const admin = await requireAdmin();
  const memberId = String(fd.get("memberId") || "").trim();
  const validUntil = String(fd.get("validUntil") || "").trim() || oneYearFromNow();
  if (!memberId) return;

  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m) return;

  const memberNo = m.memberNo ?? (await nextNumber("memberNo"));
  const data = JSON.parse(m.data || "{}") as Record<string, unknown>;
  const bdp = ((data.bdp as Record<string, unknown> | undefined) ?? {});
  bdp.membershipValidUntil = validUntil;
  data.bdp = bdp;

  await db.member.update({
    where: { id: memberId },
    data: { status: "ACTIVE", memberNo, data: JSON.stringify(data) },
  });

  await notify(
    memberId,
    "Membership activated",
    `Your Membership ID is ${fmtMemberId(memberNo)} (valid until ${validUntil}).`,
    "/my-membership",
  );
  await audit(admin.id, "membership.activate", `${memberId} (${fmtMemberId(memberNo)}) until ${validUntil}`);
  revalidatePath("/admin/membership");
  revalidatePath("/my-membership");
}

export async function setMembershipState(fd: FormData) {
  const admin = await requireAdmin();
  const memberId = String(fd.get("memberId") || "").trim();
  const status = String(fd.get("status") || "").trim();
  const note = String(fd.get("note") || "").trim().slice(0, 300);
  if (!memberId || !["HOLD", "EXPIRED", "ACTIVE"].includes(status)) return;

  await db.member.update({
    where: { id: memberId },
    data: { status, statusNote: note },
  });
  if (status === "HOLD") {
    await db.session.updateMany({ where: { memberId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  await notify(memberId, `Membership status updated: ${status}`, note, "/my-membership");
  await audit(admin.id, `membership.${status.toLowerCase()}`, `${memberId}${note ? ` — ${note}` : ""}`);
  revalidatePath("/admin/membership");
  revalidatePath("/my-membership");
}

export async function recordSecretariatPayment(fd: FormData) {
  const admin = await requireAdmin();
  const memberId = String(fd.get("memberId") || "").trim();
  const amount = Math.max(0, Math.round(Number(fd.get("amount")) || 0));
  const reference = String(fd.get("reference") || "").trim().slice(0, 80);
  const mode = String(fd.get("mode") || "Bank Transfer").trim().slice(0, 40);
  const note = String(fd.get("note") || "").trim().slice(0, 200);
  if (!memberId || amount <= 0) return;

  await db.post.create({
    data: {
      kind: "PAYMENT_RECORD",
      title: `pay:${memberId}`,
      link: memberId,
      body: JSON.stringify({
        memberId,
        amount,
        reference,
        mode,
        note,
        recordedAt: new Date().toISOString(),
      }),
    },
  });
  await notify(memberId, `Payment recorded: ₹${amount.toLocaleString("en-IN")}`, reference ? `Ref: ${reference}` : "", "/my-membership");
  await audit(admin.id, "membership.payment_record", `${memberId} ₹${amount} ${reference}`);
  revalidatePath("/admin/membership");
  revalidatePath("/my-membership");
}

export async function decideRenewalRequest(fd: FormData) {
  const admin = await requireAdmin();
  const postId = Number(fd.get("postId"));
  const decision = String(fd.get("decision") || "");
  if (!Number.isInteger(postId) || (decision !== "APPROVED" && decision !== "REJECTED")) return;

  const post = await db.post.findFirst({ where: { id: postId, kind: "RENEWAL_REQ" } });
  const parsed = parseRenewalReq(post?.body);
  if (!post || !parsed || parsed.status !== "OPEN") return;

  await db.post.update({
    where: { id: postId },
    data: { body: JSON.stringify({ ...parsed, status: decision, resolvedAt: new Date().toISOString() }) },
  });
  if (decision === "APPROVED") {
    const validUntil = oneYearFromNow();
    const m = await db.member.findUnique({ where: { id: parsed.memberId } });
    if (m) {
      const data = JSON.parse(m.data || "{}") as Record<string, unknown>;
      const bdp = ((data.bdp as Record<string, unknown> | undefined) ?? {});
      bdp.membershipValidUntil = validUntil;
      data.bdp = bdp;
      await db.member.update({ where: { id: m.id }, data: { status: "ACTIVE", data: JSON.stringify(data) } });
    }
  }
  await notify(parsed.memberId, `Membership renewal ${decision.toLowerCase()}`, "", "/my-membership");
  await audit(admin.id, `membership.renewal_${decision.toLowerCase()}`, `${parsed.memberId}`);
  revalidatePath("/admin/membership");
  revalidatePath("/my-membership");
}
