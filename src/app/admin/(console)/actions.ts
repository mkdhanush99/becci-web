"use server";
import { revalidatePath } from "next/cache";
import { saveMemberData } from "@/lib/save-json";
import { emailMember } from "@/lib/email";
import { redirect } from "next/navigation";
import { validFormUrl } from "@/lib/plans";
import { db } from "@/lib/db";
import { activateMembership } from "@/lib/membership";
import { audit, requireAdmin } from "@/lib/auth";
import { classification } from "@/lib/org";
import { statusEmail } from "@/lib/email";
import { notify } from "@/lib/people";
import { STATUS } from "@/lib/org";
import { scopeError } from "@/lib/jurisdiction-server";

const ALLOWED = ["UNDER_VERIFICATION", "CLARIFICATION", "DOCS_REQUIRED", "RECOMMENDED", "APPROVED", "REJECTED", "HOLD", "CANCELLED", "ACTIVE", "EXPIRED"];
const NEEDS_NOTE = ["CLARIFICATION", "DOCS_REQUIRED", "REJECTED", "HOLD", "CANCELLED"];

export async function setStatus(status: string, fd: FormData) {
  const admin = await requireAdmin("operations", "act", { scoped: true });
  const id = String(fd.get("id")), note = String(fd.get("note") || "").trim().slice(0, 1000);
  if (!ALLOWED.includes(status)) return;
  if (await scopeError(admin, id, `status:${status}`)) return;
  const fail = (msg: string) => redirect(`/admin/m/${id}?err=${encodeURIComponent(msg)}`);
  if (NEEDS_NOTE.includes(status) && !note) fail("Please write a reason in the note box for this action.");
  const m = await db.member.findUnique({ where: { id }, include: { community: true, category: true } });
  if (!m) return;
  if (status === "ACTIVE" && !m.categoryId) fail("Member must choose a category first.");
  const data: Record<string, unknown> = { status, statusNote: note };
  // Snapshot the exact recognition basis at approval; later list changes never auto-cancel.
  if (status === "APPROVED") data.recognitionBasis = m.community
    ? `${classification(m.community)} · ${m.community.name} (${m.community.state}) · ref: ${m.community.reference} · ${new Date().toISOString().slice(0, 10)}`
    : `Manual: ${JSON.parse(m.data).otherCommunity ?? "unlisted"} · ${note}`;
  await db.member.update({ where: { id }, data });
  // Activation issues the membership number, starts the first term and issues the certificate (once).
  const activated = status === "ACTIVE" ? await activateMembership(id, admin.id) : null;
  if (["HOLD", "CANCELLED"].includes(status)) await db.session.updateMany({ where: { memberId: id, revokedAt: null }, data: status === "CANCELLED" ? { revokedAt: new Date() } : {} });
  await statusEmail(activated ? { ...m, ...activated } : m, status, note, m.status);
  await notify(id, `Membership status: ${STATUS[status].label}`, note || STATUS[status].msg, "/app");
  await audit(admin.id, `status:${m.status}→${status}`, `${m.name} (${id})${note ? ` — ${note}` : ""}`);
  redirect(`/admin/m/${id}`);
}

export async function saveCategory(fd: FormData) {
  const admin = await requireAdmin("masterdata");
  const id = Number(fd.get("id")) || 0, name = String(fd.get("name") || "").trim();
  const fee = Math.max(0, Number(fd.get("fee")) || 0), features = fd.getAll("f").map(String).join(",");
  const term = fd.get("term") === "lifetime" ? "lifetime" : "annual";
  const rawUrl = String(fd.get("payUrl") || "").trim();
  const payUrl = rawUrl && validFormUrl(rawUrl) ? rawUrl : "";
  const upkeepFee = term === "lifetime" ? Math.max(0, Math.min(100000, Number(fd.get("upkeepFee")) || 0)) : 0;
  if (!name) return;
  if (id) await db.category.update({ where: { id }, data: { name, fee, term, payUrl, features, upkeepFee } });
  else await db.category.create({ data: { name, fee, term, payUrl, features, upkeepFee } });
  await audit(admin.id, id ? "category:update" : "category:create", `${name} [${features}] ₹${fee} ${term}`);
  revalidatePath("/admin/categories");
}

export async function saveCommunity(fd: FormData) {
  const admin = await requireAdmin("masterdata");
  const s = (k: string) => String(fd.get(k) || "").trim();
  const id = Number(s("id")) || 0;
  if (id) {
    const c = await db.community.update({ where: { id }, data: { active: s("active") === "1", verifiedAt: new Date() } });
    await audit(admin.id, `community:${c.active ? "activate" : "deactivate"}`, `${c.name} (${c.state})`);
  } else {
    const data = { name: s("name"), aliases: s("aliases"), state: s("state"), centralObc: !!fd.get("centralObc"), stateBc: !!fd.get("stateBc"), reference: s("reference") };
    if (!data.name || !data.state || (!data.centralObc && !data.stateBc)) throw new Error("Name, state and at least one list are required.");
    await db.community.upsert({ where: { name_state: { name: data.name, state: data.state } }, update: { ...data, verifiedAt: new Date() }, create: data });
    await audit(admin.id, "community:upsert", `${data.name} (${data.state}) C:${data.centralObc} S:${data.stateBc} ref:${data.reference}`);
  }
  revalidatePath("/admin/castes");
}

export async function addContent(fd: FormData) {
  const admin = await requireAdmin();
  const s = (k: string) => String(fd.get(k) || "").trim();
  // Links render as href on public pages: only http(s) links are kept (blocks javascript: and data: URLs).
  if (s("link") && !/^https?:\/\/[^\s]+$/i.test(s("link"))) throw new Error("Link must start with https://");
  if (s("kind") === "EVENT") {
    await db.event.create({ data: { title: s("title"), date: new Date(s("date")), location: s("location"), description: s("body"), link: s("link"), membersOnly: !!fd.get("membersOnly") } });
  } else {
    await db.post.create({ data: { kind: s("kind") === "KNOWLEDGE" ? "KNOWLEDGE" : "NEWS", title: s("title"), body: s("body"), link: s("link") } });
  }
  await audit(admin.id, `content:add:${s("kind")}`, s("title"));
  revalidatePath("/admin/content");
}

export async function deleteContent(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(fd.get("id"));
  if (fd.get("kind") === "EVENT") await db.event.delete({ where: { id } }); else await db.post.delete({ where: { id } });
  await audit(admin.id, `content:delete:${fd.get("kind")}`, String(id));
  revalidatePath("/admin/content");
}

const DOC_STATUSES = ["UNDER_REVIEW", "VERIFIED", "REJECTED", "REUPLOAD"];
export async function setDocStatus(docId: string, status: string, fd: FormData) {
  const admin = await requireAdmin("operations", "act", { scoped: true });
  if (!DOC_STATUSES.includes(status)) return;
  const d = await db.document.findUnique({ where: { id: docId } });
  if (!d || (await scopeError(admin, d.memberId, `document:${status}`))) return;
  const note = String(fd.get("note") || "").slice(0, 300);
  const history = [...JSON.parse(d.history), { at: new Date(), status, by: admin.id, note }];
  await db.document.update({ where: { id: docId }, data: { status, note, history: JSON.stringify(history) } });
  if (d.memberId && ["REJECTED", "REUPLOAD"].includes(status)) await emailMember(d.memberId, "actionNeeded", { what: `Document ${status === "REJECTED" ? "rejected" : "needs re-upload"}: ${d.label || d.kind}`, note: note || undefined }, { entity: `doc:${docId}:${status}` });
  if (d.memberId && ["REJECTED", "REUPLOAD"].includes(status)) await notify(d.memberId, `Document ${status === "REJECTED" ? "rejected" : "needs re-upload"}: ${d.label || d.kind}`, note, "/app");
  await audit(admin.id, `document:${status}`, `${d.kind} ${docId} (${d.memberId})`);
  if (d.memberId) revalidatePath(`/admin/m/${d.memberId}`);
}

// Community verification — Central and State recorded separately (never inferred from each other).
export async function verifyCommunity(memberId: string, fd: FormData) {
  const admin = await requireAdmin("operations", "act", { scoped: true });
  if (await scopeError(admin, memberId, "community")) return;
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m) return;
  const ok = ["Verified", "Not on list", "Pending"];
  const central = ok.includes(String(fd.get("central"))) ? String(fd.get("central")) : "Pending";
  const state = ok.includes(String(fd.get("state"))) ? String(fd.get("state")) : "Pending";
  const d = JSON.parse(m.data);
  d.communityVerification = { central, state, note: String(fd.get("note") || "").slice(0, 500), at: new Date().toISOString(), by: admin.id };
  await saveMemberData(memberId, m.data, d);
  await audit(admin.id, "community:verify", `${memberId} central=${central} state=${state}`);
  revalidatePath(`/admin/m/${memberId}`);
}
