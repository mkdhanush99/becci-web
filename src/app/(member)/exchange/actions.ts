"use server";
// Opportunity Exchange member actions. Every write: session, active membership, ownership/visibility, state machine,
// rate limit, history. BECCI reviews every opportunity before it is published.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { ACT_DENIED, clip, mayAct } from "@/lib/growth-policy";
import { nextRef, overLimit, saveGrowthDocs } from "@/lib/growth-server";
import { moveOpportunity } from "@/lib/exchange-server";
import { EDITABLE, LIVE, canView, checkOpportunity, effectiveStatus, type OppInput } from "@/lib/exchange-opportunity";

export type FState = { error?: string; fields?: Record<string, string>; values?: Record<string, string>; done?: string } | null;

const FIELDS: [keyof OppInput, number][] = [["title", 140], ["category", 20], ["description", 4000], ["organisation", 140], ["state", 60], ["district", 60], ["location", 140], ["industry", 60], ["capability", 300], ["estimate", 140], ["eligibility", 1500], ["closesOn", 10], ["contactPref", 10], ["visibility", 10], ["source", 10], ["sourceUrl", 300]];

async function actor() {
  const me = await requireMember();
  return { me, ok: mayAct(me) };
}

export async function saveOpportunity(_: FState, fd: FormData): Promise<FState> {
  const { me, ok } = await actor();
  const v = Object.fromEntries(FIELDS.map(([k, n]) => [k, clip(fd.get(k), n)])) as OppInput;
  const values = { ...v } as Record<string, string>;
  if (!ok) return { error: ACT_DENIED, values };
  const submit = fd.get("intent") === "submit";
  const id = clip(fd.get("id"), 40);
  const fields = checkOpportunity(v, submit);
  if (Object.keys(fields).length) return { error: submit ? "Check the highlighted fields." : fields.title, fields, values };
  const consent = fd.get("docConsent") === "on";
  const data = { ...v, sourceUrl: v.source === "external" ? v.sourceUrl : "" };
  let o;
  if (id) {
    o = await db.opportunity.findUnique({ where: { id } });
    if (!o || o.ownerId !== me.id) return { error: "Opportunity not found.", values };
    if (!EDITABLE.includes(o.status as never)) return { error: "This opportunity can no longer be edited.", values };
    const r = await db.opportunity.updateMany({ where: { id, status: o.status, version: o.version }, data: { ...data, version: { increment: 1 } } });
    if (r.count !== 1) return { error: "This opportunity changed a moment ago. Reload the page.", values };
    o = (await db.opportunity.findUnique({ where: { id } }))!;
  } else {
    const lim = await overLimit("opportunity", me.id);
    if (lim) return { error: lim, values };
    o = await db.opportunity.create({ data: { ...data, ref: await nextRef("OPP"), ownerId: me.id } });
    await db.opportunityEvent.create({ data: { opportunityId: o.id, actorId: me.id, from: "", to: "draft" } });
  }
  try { await saveGrowthDocs(fd.getAll("docs"), "opportunity", o.id, me.id, consent); }
  catch (e) { return { error: e instanceof Error ? e.message : "The document could not be saved.", values: { ...values, id: o.id } }; }
  if (submit) {
    const err = await moveOpportunity(o, "submitted", "owner", me.id);
    if (err) return { error: err, values: { ...values, id: o.id } };
  }
  revalidatePath("/exchange");
  redirect(`/exchange/${o.id}?done=${submit ? "submitted" : "saved"}`);
}

export async function ownerMove(_: FState, fd: FormData): Promise<FState> {
  const { me } = await actor();
  const o = await db.opportunity.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!o || o.ownerId !== me.id) return { error: "Opportunity not found." };
  const to = clip(fd.get("to"), 20);
  if (!["closed", "withdrawn"].includes(to)) return { error: "Unknown action." };
  const err = await moveOpportunity(o, to as "closed" | "withdrawn", "owner", me.id, clip(fd.get("note"), 500));
  if (err) return { error: err };
  revalidatePath(`/exchange/${o.id}`);
  redirect(`/exchange/${o.id}?done=${to}`);
}

async function viewable(id: string, meId: string, active: boolean) {
  const o = await db.opportunity.findUnique({ where: { id } });
  if (!o) return null;
  const responded = !!(await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: id, memberId: meId } } }));
  return canView(o, { id: meId, active, responded }) ? o : null;
}

export async function respond(_: FState, fd: FormData): Promise<FState> {
  const { me, ok } = await actor();
  const kind = fd.get("kind") === "proposal" ? "proposal" : "interest";
  const values = { kind, capability: clip(fd.get("capability"), 300), message: clip(fd.get("message"), 2000), quantity: clip(fd.get("quantity"), 140), timeline: clip(fd.get("timeline"), 140) };
  if (!ok) return { error: ACT_DENIED, values };
  const o = await viewable(clip(fd.get("id"), 40), me.id, true);
  if (!o) return { error: "Opportunity not found.", values };
  if (o.ownerId === me.id) return { error: "You cannot respond to your own opportunity.", values };
  if (!LIVE.includes(effectiveStatus(o))) return { error: "This opportunity is not open for responses.", values };
  const fields: Record<string, string> = {};
  if (values.message.length < (kind === "proposal" ? 40 : 10)) fields.message = kind === "proposal" ? "Describe your proposal in at least 40 characters." : "Add a short note of at least 10 characters.";
  if (kind === "proposal" && values.capability.length < 3) fields.capability = "Say what you can supply or do.";
  if (/\b[6-9]\d{9}\b/.test(values.message) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(values.message)) fields.message = "Remove phone numbers and email addresses. Use BECCI messages to share contact details.";
  if (Object.keys(fields).length) return { error: "Check the highlighted fields.", fields, values };
  const existing = await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: o.id, memberId: me.id } } });
  if (existing && existing.status !== "withdrawn" && !(existing.kind === "interest" && kind === "proposal")) return { error: "You have already responded. You can withdraw your response and send a new one.", values };
  if (!existing) { const lim = await overLimit("response", me.id); if (lim) return { error: lim, values }; }
  await db.opportunityResponse.upsert({
    where: { opportunityId_memberId: { opportunityId: o.id, memberId: me.id } },
    create: { opportunityId: o.id, memberId: me.id, ...values },
    update: { ...values, status: "sent", ownerNote: "" },
  });
  await db.opportunityEvent.create({ data: { opportunityId: o.id, actorId: me.id, from: o.status, to: o.status, note: kind === "proposal" ? "Proposal received" : "Interest received" } });
  if (o.status === "published") await moveOpportunity(o, "responses", "system", me.id);
  else await notify(o.ownerId, `New response: ${o.title}`.slice(0, 140), "A member responded to your opportunity.", `/exchange/${o.id}`);
  revalidatePath(`/exchange/${o.id}`);
  redirect(`/exchange/${o.id}?done=${kind}`);
}

export async function withdrawResponse(_: FState, fd: FormData): Promise<FState> {
  const { me } = await actor();
  const id = clip(fd.get("id"), 40);
  const r = await db.opportunityResponse.updateMany({ where: { opportunityId: id, memberId: me.id, status: { in: ["sent", "shortlisted"] } }, data: { status: "withdrawn" } });
  if (r.count !== 1) return { error: "Nothing to withdraw." };
  await db.opportunityEvent.create({ data: { opportunityId: id, actorId: me.id, from: "", to: "", note: "A response was withdrawn" } });
  revalidatePath(`/exchange/${id}`);
  redirect(`/exchange/${id}?done=response_withdrawn`);
}

export async function decideResponse(_: FState, fd: FormData): Promise<FState> {
  const { me } = await actor();
  const r = await db.opportunityResponse.findUnique({ where: { id: clip(fd.get("responseId"), 40) } });
  const o = r && (await db.opportunity.findUnique({ where: { id: r.opportunityId } }));
  if (!r || !o || o.ownerId !== me.id) return { error: "Response not found." };
  const to = clip(fd.get("decision"), 20);
  if (!["shortlisted", "declined"].includes(to)) return { error: "Unknown action." };
  if (!["sent", "shortlisted"].includes(r.status)) return { error: "This response was withdrawn." };
  const note = clip(fd.get("note"), 1000);
  await db.opportunityResponse.update({ where: { id: r.id }, data: { status: to, ownerNote: note } });
  await notify(r.memberId, `${to === "shortlisted" ? "Shortlisted" : "Response declined"}: ${o.title}`.slice(0, 140), note || (to === "shortlisted" ? "The owner shortlisted your response." : "The owner declined your response."), `/exchange/${o.id}`);
  revalidatePath(`/exchange/${o.id}`);
  return { done: to === "shortlisted" ? "Shortlisted. The member has been told." : "Declined. The member has been told." };
}

export async function toggleSave(fd: FormData) {
  const me = await requireMember();
  const id = clip(fd.get("id"), 40);
  if (!(await viewable(id, me.id, mayAct(me)))) return;
  const where = { memberId_opportunityId: { memberId: me.id, opportunityId: id } };
  if (await db.opportunitySave.findUnique({ where })) await db.opportunitySave.delete({ where });
  else await db.opportunitySave.create({ data: { memberId: me.id, opportunityId: id } });
  revalidatePath(`/exchange/${id}`); revalidatePath("/exchange");
}

export async function contactOwner(fd: FormData) {
  const { me, ok } = await actor();
  const o = await viewable(clip(fd.get("id"), 40), me.id, true);
  if (!ok || !o || o.ownerId === me.id || o.contactPref !== "message") redirect(`/exchange/${o?.id ?? ""}`);
  redirect(`/messages?to=${o.ownerId}`);
}

export async function reportOpportunity(_: FState, fd: FormData): Promise<FState> {
  const me = await requireMember();
  const o = await viewable(clip(fd.get("id"), 40), me.id, mayAct(me));
  const reason = clip(fd.get("reason"), 500);
  if (!o) return { error: "Opportunity not found." };
  if (reason.length < 10) return { error: "Tell BECCI what is wrong in at least 10 characters.", values: { reason } };
  const lim = await overLimit("report", me.id); if (lim) return { error: lim, values: { reason } };
  const c = await db.moderationCase.findUnique({ where: { itemKind_itemRef_source: { itemKind: "opportunity", itemRef: o.id, source: "reported" } } });
  if (c) await db.moderationCase.update({ where: { id: c.id }, data: { status: "open", reason: `${c.reason}\n— ${reason}`.slice(-2000), reporterId: me.id } });
  else await db.moderationCase.create({ data: { source: "reported", itemKind: "opportunity", itemRef: o.id, memberId: o.ownerId, title: o.title, reason, reporterId: me.id } });
  return { done: "Thank you. BECCI moderators will review it." };
}
