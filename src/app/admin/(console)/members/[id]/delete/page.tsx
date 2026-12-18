// Admin: delete a member account permanently (super admin only), e.g. so the same mobile can register again from scratch.
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { Alert } from "@/design/ui";
import { DeleteForm } from "./DeleteForm";

export const metadata = { title: "Delete member account" };

export default async function DeleteMember({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("members.delete");
  const { id } = await params;
  const m = await db.member.findUnique({ where: { id }, select: { id: true, role: true, name: true, mobile: true } });
  if (!m || m.role !== "member") notFound();
  const [biz, docs, pays] = await Promise.all([
    db.business.count({ where: { memberId: id } }),
    db.document.count({ where: { memberId: id } }),
    db.payment.count({ where: { memberId: id } }),
  ]);
  return (
    <LargeScreenOnly>
      <AdminHeader title={`Delete account · ${m.name}`} lead="Removes the member and everything linked to them, so the same mobile number can register again from the start." />
      <div className="mb-6 max-w-xl">
        <Alert tone="error" title="This cannot be undone from the console">
          The account, registration, profiles, {biz} business(es), {docs} document(s), {pays} payment record(s), connections, messages, enquiries and sessions are removed.
          A full database backup is taken on the server first. The audit log keeps the deletion and your reason.
        </Alert>
      </div>
      <DeleteForm memberId={id} mobileHint={m.mobile.slice(-4)} />
    </LargeScreenOnly>
  );
}
