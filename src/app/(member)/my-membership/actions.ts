"use server";
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseRenewalReq } from "@/lib/membership";

export async function selectMembershipCategory(categoryId: number) {
  const me = await requireMember();
  if (!["APPROVED", "ACTIVE", "EXPIRED"].includes(me.status)) {
    return { error: "Category selection is available after your application is approved." };
  }
  const cat = await db.category.findUnique({ where: { id: categoryId } });
  if (!cat) return { error: "Selected category not found." };

  await db.member.update({ where: { id: me.id }, data: { categoryId } });
  await audit(me.id, "membership.category_select", `${cat.name} (#${cat.id})`);
  revalidatePath("/my-membership");
  return { ok: true as const };
}

export async function requestMembershipRenewal(noteInput: string) {
  const me = await requireMember();
  if (!["ACTIVE", "EXPIRED"].includes(me.status)) {
    return { error: "Renewal requests are available for active or expired memberships." };
  }
  const existing = await db.post.findMany({ where: { kind: "RENEWAL_REQ", link: me.id } });
  const hasOpen = existing.some((p) => parseRenewalReq(p.body)?.status === "OPEN");
  if (hasOpen) return { error: "You already have an open renewal request under review." };

  const note = noteInput.trim().slice(0, 400);
  await db.post.create({
    data: {
      kind: "RENEWAL_REQ",
      title: `renewal:${me.id}`,
      link: me.id,
      body: JSON.stringify({
        memberId: me.id,
        memberName: me.name,
        note,
        status: "OPEN",
        createdAt: new Date().toISOString(),
      }),
    },
  });
  await audit(me.id, "membership.renewal_request", note || "Requested renewal");
  revalidatePath("/my-membership");
  revalidatePath("/admin/membership");
  return { ok: true as const };
}
