"use server";
// Consortium Builder member actions. Every write: session, active membership, lead/participant checks, status checks,
// rate limits, history and notifications. Nothing here creates money movement, contracts or commitments.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { ACT_DENIED, clip, mayAct } from "@/lib/growth-policy";
import { nextRef, overLimit, saveGrowthDocs } from "@/lib/growth-server";
import { logCon, moveConsortium, tellParticipants } from "@/lib/consortium-server";
import { LEAD_MOVES, LISTED, RECRUITING, canSeeConsortium, checkConsortium, splitCaps, type ConStatus } from "@/lib/consortium";
import { LIVE, canView, effectiveStatus } from "@/lib/exchange-opportunity";

export type CState = { error?: string; fields?: Record<string, string>; values?: Record<string, string> } | null;

const done = (id: string, key: string): never => { revalidatePath(`/consortiums/${id}`); revalidatePath("/consortiums"); redirect(`/consortiums/${id}?done=${key}`); };

async function load(id: string) {
  const me = await requireMember();
  const c = await db.consortium.findUnique({ where: { id } });
  const part = c ? await db.consortiumMember.findUnique({ where: { consortiumId_memberId: { consortiumId: c.id, memberId: me.id } } }) : null;
  return { me, c, part, active: mayAct(me) };
}

export async function saveConsortium(_: CState, fd: FormData): Promise<CState> {
  const me = await requireMember();
  const values = { name: clip(fd.get("name"), 120), purpose: clip(fd.get("purpose"), 3000), capabilities: clip(fd.get("capabilities"), 1200), coverage: clip(fd.get("coverage"), 200), timeline: clip(fd.get("timeline"), 200), visibility: clip(fd.get("visibility"), 10), opportunityId: clip(fd.get("opportunityId"), 40), id: clip(fd.get("id"), 40) };
  if (!mayAct(me)) return { error: ACT_DENIED, values };
  const input = { ...values, capabilities: splitCaps(values.capabilities) };
  const fields = checkConsortium(input);
  if (!values.id && fd.get("ack") !== "on") fields.ack = "Confirm that you understand this before creating the consortium.";
  if (values.opportunityId) {
    const o = await db.opportunity.findUnique({ where: { id: values.opportunityId } });
    const responded = !!(o && (await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: o.id, memberId: me.id } } })));
    if (!o || !canView(o, { id: me.id, active: true, responded }) || !LIVE.includes(effectiveStatus(o))) fields.opportunityId = "That opportunity is not open.";
  }
  if (Object.keys(fields).length) return { error: "Check the highlighted fields.", fields, values };
  const data = { name: input.name, purpose: input.purpose, capabilities: JSON.stringify(input.capabilities), coverage: input.coverage, timeline: input.timeline, visibility: input.visibility, opportunityId: values.opportunityId || null };
  const open = fd.get("intent") === "open";
  if (values.id) {
    const c = await db.consortium.findUnique({ where: { id: values.id } });
    if (!c || c.leadId !== me.id) return { error: "Consortium not found.", values };
    if (!RECRUITING.includes(c.status as ConStatus)) return { error: "A formed, completed or cancelled consortium can no longer be edited.", values };
    const r = await db.consortium.updateMany({ where: { id: c.id, version: c.version }, data: { ...data, version: { increment: 1 } } });
    if (r.count !== 1) return { error: "This consortium changed a moment ago. Reload the page.", values };
    await logCon(c.id, me.id, "edited");
    done(c.id, "saved");
  }
  const lim = await overLimit("consortium", me.id);
  if (lim) return { error: lim, values };
  const ref = await nextRef("CON");
  // One transaction: the consortium, the lead as the first participant, and the first history entry.
  const c = await db.$transaction(async (tx) => {
    const c = await tx.consortium.create({ data: { ...data, ref, leadId: me.id, status: open ? "open" : "draft" } });
    await tx.consortiumMember.create({ data: { consortiumId: c.id, memberId: me.id, role: "Lead member", status: "accepted", ackAt: new Date(), decidedAt: new Date() } });
    await tx.consortiumEvent.create({ data: { consortiumId: c.id, actorId: me.id, action: open ? "status:open" : "status:draft" } });
    return c;
  });
  done(c.id, open ? "opened" : "created");
  return null;
}

export async function leadMove(_: CState, fd: FormData): Promise<CState> {
  const { me, c } = await load(clip(fd.get("id"), 40));
  if (!c || c.leadId !== me.id) return { error: "Consortium not found." };
  const to = clip(fd.get("to"), 20) as ConStatus;
  if (!LEAD_MOVES[c.status as ConStatus]?.includes(to)) return { error: "That change is not possible from the current status. Reload the page." };
  const err = await moveConsortium(c, to, "lead", me.id, clip(fd.get("note"), 500));
  if (err) return { error: err };
  done(c.id, `status_${to}`);
  return null;
}

export async function invite(_: CState, fd: FormData): Promise<CState> {
  const { me, c, active } = await load(clip(fd.get("id"), 40));
  if (!active) return { error: ACT_DENIED };
  if (!c || c.leadId !== me.id) return { error: "Consortium not found." };
  if (!RECRUITING.includes(c.status as ConStatus)) return { error: "Invitations are closed for this consortium." };
  const target = await db.member.findUnique({ where: { id: clip(fd.get("memberId"), 40) }, select: { id: true, role: true, status: true } });
  if (!target || target.id === me.id || !mayAct(target)) return { error: "Only active BECCI members can be invited." };
  const existing = await db.consortiumMember.findUnique({ where: { consortiumId_memberId: { consortiumId: c.id, memberId: target.id } } });
  if (existing && !["declined", "left", "removed"].includes(existing.status)) return { error: "This member is already invited or taking part." };
  if (existing?.status === "removed") return { error: "This member was removed from the consortium and cannot be invited again." };
  const lim = await overLimit("invite", me.id); if (lim) return { error: lim };
  const role = clip(fd.get("role"), 120), message = clip(fd.get("message"), 500);
  await db.consortiumMember.upsert({
    where: { consortiumId_memberId: { consortiumId: c.id, memberId: target.id } },
    create: { consortiumId: c.id, memberId: target.id, status: "invited", invitedBy: me.id, role, message },
    update: { status: "invited", invitedBy: me.id, role, message, ackAt: null, decidedAt: null },
  });
  await logCon(c.id, me.id, "invited", target.id);
  await notify(target.id, `Consortium invitation: ${c.name}`.slice(0, 140), "You are invited to take part. Joining is voluntary.", `/consortiums/${c.id}`);
  done(c.id, "invited");
  return null;
}

export async function answerInvite(_: CState, fd: FormData): Promise<CState> {
  const { me, c, part, active } = await load(clip(fd.get("id"), 40));
  if (!c || !part || part.status !== "invited") return { error: "Invitation not found." };
  const accept = fd.get("decision") === "accept";
  if (accept) {
    if (!active) return { error: ACT_DENIED };
    if (!RECRUITING.includes(c.status as ConStatus)) return { error: "This consortium is no longer taking participants." };
    if (fd.get("ack") !== "on") return { error: "Confirm that you understand joining is voluntary and creates no commitment." };
  }
  const businessId = clip(fd.get("businessId"), 40);
  const biz = businessId ? await db.business.findFirst({ where: { id: businessId, memberId: me.id, archivedAt: null } }) : null;
  const r = await db.consortiumMember.updateMany({ where: { id: part.id, status: "invited" }, data: accept ? { status: "accepted", ackAt: new Date(), decidedAt: new Date(), businessId: biz?.id ?? null } : { status: "declined", decidedAt: new Date() } });
  if (r.count !== 1) return { error: "This invitation changed a moment ago. Reload the page." };
  await logCon(c.id, me.id, accept ? "accepted invitation" : "declined invitation");
  await notify(c.leadId, `${accept ? "Invitation accepted" : "Invitation declined"}: ${c.name}`.slice(0, 140), "", `/consortiums/${c.id}`);
  done(c.id, accept ? "joined" : "declined");
  return null;
}

export async function requestJoin(_: CState, fd: FormData): Promise<CState> {
  const { me, c, part, active } = await load(clip(fd.get("id"), 40));
  const values = { contribution: clip(fd.get("contribution"), 500), message: clip(fd.get("message"), 500) };
  if (!active) return { error: ACT_DENIED, values };
  if (!c || !canSeeConsortium(c, { id: me.id, active, part }) || c.visibility !== "open" || !LISTED.includes(c.status as ConStatus)) return { error: "This consortium is not open for requests.", values };
  if (part && !["declined", "left"].includes(part.status)) return { error: "You are already invited or taking part.", values };
  if (values.contribution.length < 10) return { error: "Say what you can contribute in at least 10 characters.", fields: { contribution: "Say what you can contribute in at least 10 characters." }, values };
  if (fd.get("ack") !== "on") return { error: "Confirm that you understand joining is voluntary and creates no commitment.", values };
  await db.consortiumMember.upsert({
    where: { consortiumId_memberId: { consortiumId: c.id, memberId: me.id } },
    create: { consortiumId: c.id, memberId: me.id, status: "requested", ...values, ackAt: new Date() },
    update: { status: "requested", ...values, ackAt: new Date(), decidedAt: null },
  });
  await logCon(c.id, me.id, "asked to join");
  await notify(c.leadId, `Request to join: ${c.name}`.slice(0, 140), "A member asked to join your consortium.", `/consortiums/${c.id}`);
  done(c.id, "requested");
  return null;
}

async function leadPart(fd: FormData) {
  const me = await requireMember();
  const p = await db.consortiumMember.findUnique({ where: { id: clip(fd.get("partId"), 40) } });
  const c = p ? await db.consortium.findUnique({ where: { id: p.consortiumId } }) : null;
  return c && p && c.leadId === me.id && p.memberId !== me.id ? { me, c, p } : null;
}

export async function decideRequest(_: CState, fd: FormData): Promise<CState> {
  const x = await leadPart(fd);
  if (!x || x.p.status !== "requested") return { error: "Request not found." };
  const accept = fd.get("decision") === "accept";
  if (accept && !RECRUITING.includes(x.c.status as ConStatus)) return { error: "This consortium is no longer taking participants." };
  await db.consortiumMember.update({ where: { id: x.p.id }, data: { status: accept ? "accepted" : "declined", decidedAt: new Date() } });
  await logCon(x.c.id, x.me.id, accept ? "accepted request" : "declined request", x.p.memberId);
  await notify(x.p.memberId, `${accept ? "You joined" : "Request declined"}: ${x.c.name}`.slice(0, 140), "", `/consortiums/${x.c.id}`);
  done(x.c.id, accept ? "request_accepted" : "request_declined");
  return null;
}

export async function setRole(_: CState, fd: FormData): Promise<CState> {
  const x = await leadPart(fd);
  if (!x || !["accepted", "invited"].includes(x.p.status)) return { error: "Participant not found." };
  if (["completed", "cancelled", "suspended"].includes(x.c.status)) return { error: "Roles can no longer be changed." };
  await db.consortiumMember.update({ where: { id: x.p.id }, data: { role: clip(fd.get("role"), 120), responsibility: clip(fd.get("responsibility"), 500) } });
  await logCon(x.c.id, x.me.id, "assigned role", `${x.p.memberId}: ${clip(fd.get("role"), 120)}`);
  await notify(x.p.memberId, `Proposed role: ${x.c.name}`.slice(0, 140), clip(fd.get("role"), 120), `/consortiums/${x.c.id}`);
  done(x.c.id, "role_saved");
  return null;
}

export async function removePart(_: CState, fd: FormData): Promise<CState> {
  const x = await leadPart(fd);
  if (!x || !["accepted", "invited"].includes(x.p.status)) return { error: "Participant not found." };
  if (!RECRUITING.includes(x.c.status as ConStatus)) return { error: "Participants can no longer be removed." };
  await db.consortiumMember.update({ where: { id: x.p.id }, data: { status: "removed", decidedAt: new Date() } });
  await logCon(x.c.id, x.me.id, "removed participant", x.p.memberId);
  await notify(x.p.memberId, `Removed from consortium: ${x.c.name}`.slice(0, 140), clip(fd.get("note"), 300), "/consortiums");
  done(x.c.id, "removed");
  return null;
}

export async function leave(_: CState, fd: FormData): Promise<CState> {
  const { me, c, part } = await load(clip(fd.get("id"), 40));
  if (!c || !part || part.status !== "accepted" || c.leadId === me.id) return { error: "You are not a participant." };
  if (["completed", "cancelled"].includes(c.status)) return { error: "This consortium has ended." };
  await db.consortiumMember.update({ where: { id: part.id }, data: { status: "left", decidedAt: new Date() } });
  await logCon(c.id, me.id, "left");
  await notify(c.leadId, `A participant left: ${c.name}`.slice(0, 140), "", `/consortiums/${c.id}`);
  done(c.id, "left");
  return null;
}

export async function uploadDocs(_: CState, fd: FormData): Promise<CState> {
  const { me, c, part, active } = await load(clip(fd.get("id"), 40));
  if (!active) return { error: ACT_DENIED };
  if (!c || part?.status !== "accepted" || ["completed", "cancelled", "suspended"].includes(c.status)) return { error: "Only participants can share documents here." };
  try {
    const n = await saveGrowthDocs(fd.getAll("docs"), "consortium", c.id, me.id, fd.get("docConsent") === "on", 10);
    if (!n) return { error: "Choose a file to share." };
  } catch (e) { return { error: e instanceof Error ? e.message : "The document could not be saved." }; }
  await logCon(c.id, me.id, "shared a document");
  await tellParticipants(c, me.id, `New document: ${c.name}`, "A participant shared a document with the consortium.");
  done(c.id, "doc_shared");
  return null;
}

export async function reportConsortium(_: CState, fd: FormData): Promise<CState> {
  const { me, c, part, active } = await load(clip(fd.get("id"), 40));
  const reason = clip(fd.get("reason"), 500);
  if (!c || !canSeeConsortium(c, { id: me.id, active, part })) return { error: "Consortium not found." };
  if (reason.length < 10) return { error: "Tell BECCI what is wrong in at least 10 characters.", values: { reason } };
  const lim = await overLimit("report", me.id); if (lim) return { error: lim, values: { reason } };
  const k = { itemKind_itemRef_source: { itemKind: "consortium", itemRef: c.id, source: "reported" } };
  const ex = await db.moderationCase.findUnique({ where: k });
  if (ex) await db.moderationCase.update({ where: { id: ex.id }, data: { status: "open", reason: `${ex.reason}\n— ${reason}`.slice(-2000), reporterId: me.id } });
  else await db.moderationCase.create({ data: { source: "reported", itemKind: "consortium", itemRef: c.id, memberId: c.leadId, title: c.name, reason, reporterId: me.id } });
  done(c.id, "reported");
  return null;
}
