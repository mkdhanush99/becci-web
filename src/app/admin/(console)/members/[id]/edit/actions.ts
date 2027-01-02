"use server";
// U3 "Edit details" — an admin corrects a member's record end to end: identity, contact, address, registration type,
// community, role-profile answers and business basics. Permission-checked (members.edit), a reason is required,
// every change is written to the audit log (field names only, never values), and the member is notified.
import { revalidatePath } from "next/cache";
import { saveBusinessData, saveMemberData } from "@/lib/save-json";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/people";
import { roleTitle } from "@/lib/bdp";
import {
  BUSINESS_FIELDS, CORE_SECTIONS, diffCore, formValues, profileFields, profileValue, sameValue, validateBusiness, validateCore,
  type Change, type Errors, type MemberSnapshot,
} from "@/lib/member-edit";

// Same map as the community picker; kept here because a client module cannot be read from server code.
const COMMUNITY_STATE_CODE: Record<string, string> = { Telangana: "TG", "Andhra Pradesh": "AP" };

export type EditState = { errors?: Errors; error?: string; values?: Record<string, string> } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveMemberEdits(_: EditState, fd: FormData): Promise<EditState> {
  const a = await requireAdmin("members.edit");
  const memberId = str(fd, "memberId");
  const reason = str(fd, "reason").slice(0, 300);
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m || m.role !== "member") return { error: "Member not found." };

  const data = JSON.parse(m.data || "{}") as { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } & Record<string, unknown>;
  const reg = { ...(data.reg ?? {}) } as Record<string, unknown>;
  const bdp = { ...(data.bdp ?? {}) } as Record<string, unknown>;
  const profiles = { ...((bdp.profiles ?? {}) as Record<string, Record<string, unknown>>) };
  const roles = Array.isArray(bdp.roles) ? (bdp.roles as string[]) : [];
  const businesses = await db.business.findMany({ where: { memberId, archivedAt: null }, select: { id: true, name: true, data: true } });
  const snap: MemberSnapshot = {
    name: m.name, mobile: m.mobile, email: m.email, dob: m.dob, memberType: m.memberType, profession: m.profession, communityId: m.communityId,
    reg, profiles, roles, businesses: businesses.map((b) => ({ id: b.id, name: b.name, data: JSON.parse(b.data || "{}") })),
  };

  // Everything the form sent, so typed input survives a validation error.
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && k !== "reason" && !k.startsWith("$")) values[k] = values[k] ? `${values[k]}\n${v}` : v;

  const before = formValues(snap);
  const after: Record<string, string> = { ...before };
  for (const sec of CORE_SECTIONS) for (const f of sec.fields) after[f.k] = str(fd, f.k);
  after.email = after.email.toLowerCase();
  after.commState = str(fd, "commState");
  after.communityId = str(fd, "c_id");
  after.communityName = str(fd, "c_name");
  after.communityOther = after.communityId === "other" ? str(fd, "c_other").slice(0, 120) : "";

  const errors: Errors = validateCore(after);
  // A listed community must exist in the master list for its state; anything else is declared as typed.
  let communityId: number | null = m.communityId;
  if (after.communityId && after.communityId !== "other") {
    const code = COMMUNITY_STATE_CODE[after.commState];
    const c = code && /^\d+$/.test(after.communityId) ? await db.community.findFirst({ where: { id: Number(after.communityId), state: code } }) : null;
    if (!c) errors.communityId = "Choose a community from the list for that state, or choose Others.";
    else { communityId = c.id; after.communityName = c.name; }
  } else if (after.communityId === "other") communityId = null;
  if (!errors.mobile && after.mobile !== m.mobile && (await db.member.findUnique({ where: { mobile: after.mobile }, select: { id: true } })))
    errors.mobile = "Another account already uses this mobile number.";

  // Role profiles.
  const profileChanges: Change[] = [];
  const nextProfiles = { ...profiles };
  for (const role of roles) {
    const fields = profileFields(role);
    if (!fields.length || !fd.has(`$p:${role}`)) continue;
    const cur = { ...(profiles[role] ?? {}) };
    let changed = false;
    for (const f of fields) {
      const v = profileValue(f, fd.getAll(`p:${role}:${f.k}`).map(String));
      if (!sameValue(cur[f.k], v)) { cur[f.k] = v; changed = true; profileChanges.push({ key: `${role}.${f.k}`, label: `${roleTitle(role as never)} profile · ${f.label}` }); }
    }
    if (changed) nextProfiles[role] = { ...cur, updatedAt: new Date().toISOString() };
  }

  // Business basics.
  const bizUpdates: { id: string; name: string; data: Record<string, unknown> }[] = [];
  const bizChanges: Change[] = [];
  for (const b of snap.businesses) {
    if (!fd.has(`$b:${b.id}`)) continue;
    const v: Record<string, string> = {};
    for (const f of BUSINESS_FIELDS) v[f.k] = f.kind === "textarea" ? String(fd.get(`b:${b.id}:${f.k}`) ?? "").replace(/\r/g, "").trim().slice(0, f.max) : str(fd, `b:${b.id}:${f.k}`).slice(0, f.max ?? 200);
    Object.assign(errors, validateBusiness(b.id, v));
    const nextData = { ...b.data };
    let changed = false;
    if (v.name !== b.name) { changed = true; bizChanges.push({ key: `${b.id}.name`, label: `Business "${b.name}" · name` }); }
    for (const f of BUSINESS_FIELDS) {
      if (f.k === "name") continue;
      if (!sameValue(b.data[f.k] ?? "", v[f.k])) { nextData[f.k] = v[f.k]; changed = true; bizChanges.push({ key: `${b.id}.${f.k}`, label: `Business "${b.name}" · ${f.label.toLowerCase()}` }); }
    }
    if (changed) bizUpdates.push({ id: b.id, name: v.name, data: nextData });
  }

  if (Object.keys(errors).length) return { errors, values };
  const coreChanges = diffCore(before, after);
  const changes = [...coreChanges, ...profileChanges, ...bizChanges];
  if (!changes.length) return { error: "Nothing has changed.", values };
  if (reason.length < 5) return { errors: { reason: "Say why these details are being changed. The reason is kept in the audit log." }, values };

  const nameParts = after.fullName.replace(/\s+/g, " ").trim().split(" ");
  const nextReg = {
    ...reg,
    fullName: after.fullName.replace(/\s+/g, " ").trim(), firstName: nameParts[0], lastName: nameParts.slice(1).join(" "),
    relationName: after.relationName, dob: after.dob, gender: after.gender, mobile: after.mobile, altMobile: after.altMobile, email: after.email,
    address1: after.address1, address2: after.address2, city: after.city, district: after.district, state: after.state, pincode: after.pincode,
    commState: after.commState, communityId: after.communityId, communityName: after.communityName, communityOther: after.communityOther,
  };
  // The member first: a mobile number taken meanwhile stops here, before any business is touched.
  await saveMemberData(memberId, m.data, { ...data, reg: nextReg, bdp: { ...bdp, profiles: nextProfiles } }, {
    name: nextReg.fullName, mobile: after.mobile, email: after.email, dob: after.dob, memberType: after.memberType, type: after.memberType === "INDIVIDUAL" ? "INDIVIDUAL" : "BUSINESS",
    profession: after.profession, communityId,
  });
  for (const b of bizUpdates) await saveBusinessData(b.id, businesses.find((x) => x.id === b.id)?.data, b.data, { name: b.name });

  const labels = changes.map((c) => c.label);
  await audit(a.id, "member:edit", memberId, `${labels.join(", ")} — ${reason}`);
  if (coreChanges.some((c) => c.key === "mobile")) await audit(a.id, "member:edit_mobile", memberId, reason);
  await notify(memberId, "BECCI updated your details",
    `A BECCI officer updated: ${labels.slice(0, 6).join(", ")}${labels.length > 6 ? ` and ${labels.length - 6} more` : ""}. If this looks wrong, contact BECCI support.`, "/profile");
  revalidatePath(`/admin/members/${memberId}`);
  redirect(`/admin/members/${memberId}?tab=overview&done=edited`);
}
