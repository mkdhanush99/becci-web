// U3 · Edit details — correct a member's record end to end (identity, contact, address, type and profession, community,
// role profiles, business basics). Only roles with members.edit reach this page; the save is audited.
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { roleTitle } from "@/lib/bdp";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { BUSINESS_FIELDS, CORE_SECTIONS, formValues, profileFields, type MemberSnapshot } from "@/lib/member-edit";
import { EditForm, type ProfileBlock, type BusinessBlock } from "./EditForm";

export const metadata = { title: "Edit member details" };

export default async function EditMember({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("members.edit");
  const { id } = await params;
  const m = await db.member.findUnique({ where: { id } });
  if (!m || m.role !== "member") notFound();
  const data = JSON.parse(m.data || "{}");
  const reg = (data.reg ?? {}) as Record<string, unknown>;
  const bdp = (data.bdp ?? {}) as Record<string, unknown>;
  const profiles = (bdp.profiles ?? {}) as Record<string, Record<string, unknown>>;
  const roles = Array.isArray(bdp.roles) ? (bdp.roles as string[]) : [];
  const businesses = await db.business.findMany({ where: { memberId: id, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, data: true } });
  const snap: MemberSnapshot = {
    name: m.name, mobile: m.mobile, email: m.email, dob: m.dob, memberType: m.memberType, profession: m.profession, communityId: m.communityId,
    reg, profiles, roles, businesses: businesses.map((b) => ({ id: b.id, name: b.name, data: JSON.parse(b.data || "{}") })),
  };
  const profileBlocks: ProfileBlock[] = roles.map((r) => ({ role: r, title: `${roleTitle(r as never)} profile`, fields: profileFields(r), values: profiles[r] ?? {} })).filter((b) => b.fields.length);
  const businessBlocks: BusinessBlock[] = snap.businesses.map((b) => ({
    id: b.id, name: b.name,
    values: Object.fromEntries(BUSINESS_FIELDS.map((f) => [f.k, f.k === "name" ? b.name : String(b.data[f.k] ?? "")])),
  }));
  return (
    <LargeScreenOnly>
      <AdminHeader title={`Edit details · ${m.name}`} lead="Correct the member's record. Changes take effect immediately, are recorded in the audit log with your reason, and the member is notified of which details changed." />
      <EditForm memberId={id} sections={CORE_SECTIONS} initial={formValues(snap)} profiles={profileBlocks} businesses={businessBlocks} businessFields={BUSINESS_FIELDS} />
    </LargeScreenOnly>
  );
}
