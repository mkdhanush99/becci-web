"use server";
// Business Impact Ledger member actions. Every write: session, active membership, ownership, status checks, the
// linked transaction must be one the member took part in, one claim per transaction and outcome type, rate limit,
// history. Members can never verify their own outcomes.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { ACT_DENIED, clip, istDate, mayAct } from "@/lib/growth-policy";
import { nextRef, overLimit, saveGrowthDocs } from "@/lib/growth-server";
import { eligibleSources, moveOutcome, snapshot } from "@/lib/impact-server";
import { EDITABLE, OWNER_MOVES, checkOutcome, claimKey, parseNum, type OutStatus } from "@/lib/impact";

export type OState = { error?: string; fields?: Record<string, string>; values?: Record<string, string> } | null;

const DOCS = 5;
const go = (id: string, key: string): never => { revalidatePath("/impact"); revalidatePath(`/impact/${id}`); redirect(`/impact/${id}?done=${key}`); };

export async function saveOutcome(_: OState, fd: FormData): Promise<OState> {
  const me = await requireMember();
  const values = Object.fromEntries(["id", "type", "title", "details", "outcomeDate", "value", "jobs", "customers", "counterparty", "source", "sourceRef", "evidenceNote"].map((k) => [k, clip(fd.get(k), k === "details" ? 3000 : k === "evidenceNote" ? 1000 : 200)]));
  if (!mayAct(me)) return { error: ACT_DENIED, values };
  const submit = fd.get("intent") === "submit";
  const files = fd.getAll("docs").filter((f) => f instanceof File && f.size > 0);
  const existing = values.id ? await db.businessOutcome.findUnique({ where: { id: values.id } }) : null;
  if (values.id && (!existing || existing.memberId !== me.id)) return { error: "Outcome not found.", values };
  if (existing && !EDITABLE.includes(existing.status as OutStatus)) return { error: "This outcome can no longer be edited.", values };
  const haveDocs = existing ? await db.growthDocument.count({ where: { scope: "outcome", scopeId: existing.id } }) : 0;
  const input = { ...values, value: parseNum(values.value), jobs: parseNum(values.jobs), customers: parseNum(values.customers) } as Parameters<typeof checkOutcome>[0];
  const fields = checkOutcome(input, submit, istDate(), haveDocs + files.length);
  if (haveDocs + files.length > DOCS) fields.docs = `Attach at most ${DOCS} evidence files.`;
  // The linked transaction must be one this member took part in.
  const src = input.source !== "direct" && !fields.sourceRef ? (await eligibleSources(me.id)).find((s) => s.kind === input.source && s.ref === input.sourceRef) : null;
  if (input.source !== "direct" && !fields.source && !fields.sourceRef && !src) fields.sourceRef = "You can only link a transaction you took part in.";
  if (Object.keys(fields).length) return { error: "Check the highlighted fields.", fields, values };
  const links = src ? [{ kind: src.kind, ref: src.ref, label: src.label }, ...(src.also ?? [])].map((l) => ({ ...l, claimKey: claimKey(l.kind, l.ref, input.type) })) : [];
  const taken = await db.outcomeLink.findMany({ where: { claimKey: { in: links.map((l) => l.claimKey!).filter(Boolean) }, ...(existing ? { outcomeId: { not: existing.id } } : {}) } });
  if (taken.length) return { error: "An outcome of this type is already recorded for that transaction, by you or another member. Each transaction is counted once.", fields: { sourceRef: "Already recorded." }, values };
  if (!existing) { const lim = await overLimit("outcome", me.id); if (lim) return { error: lim, values }; }
  const data = {
    type: input.type, title: input.title, details: input.details, outcomeDate: input.outcomeDate, value: input.value, jobs: input.jobs, customers: input.customers,
    counterparty: input.counterparty, source: input.source, parties: JSON.stringify(src?.parties ?? []), evidenceNote: input.evidenceNote,
  };
  const ref = existing ? "" : await nextRef("OUT"); // outside the transaction: SQLite allows one writer
  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      let o;
      if (existing) {
        const r = await tx.businessOutcome.updateMany({ where: { id: existing.id, version: existing.version }, data: { ...data, version: { increment: 1 } } });
        if (r.count !== 1) throw new Error("stale");
        o = existing;
        await tx.outcomeLink.deleteMany({ where: { outcomeId: o.id } });
        await tx.outcomeEvent.create({ data: { outcomeId: o.id, actorId: me.id, from: o.status, to: o.status, note: "Edited" } });
      } else {
        o = await tx.businessOutcome.create({ data: { ...data, ref, memberId: me.id, status: "draft" } });
        await tx.outcomeEvent.create({ data: { outcomeId: o.id, actorId: me.id, from: "", to: "draft", note: "Recorded" } });
      }
      for (const l of links) await tx.outcomeLink.create({ data: { outcomeId: o.id, ...l } });
      return o.id;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "An outcome of this type is already recorded for that transaction. Each transaction is counted once.", fields: { sourceRef: "Already recorded." }, values };
    if (e instanceof Error && e.message === "stale") return { error: "This outcome changed a moment ago. Reload the page.", values };
    throw e;
  }
  try { await saveGrowthDocs(files, "outcome", id, me.id, false, DOCS); }
  catch (e) { revalidatePath("/impact"); redirect(`/impact/${id}/edit?docerr=${encodeURIComponent(e instanceof Error ? e.message : "The file was not accepted.")}`); }
  if (submit) {
    const o = (await db.businessOutcome.findUnique({ where: { id } }))!;
    const err = await moveOutcome(o, "submitted", "owner", me.id, "", { submittedAt: new Date(), reviewNote: "", ...(await snapshot(me.id)) });
    if (err) return { error: err, values };
    go(id, "submitted");
  }
  go(id, "saved");
  return null;
}

export async function withdrawOutcome(_: OState, fd: FormData): Promise<OState> {
  const me = await requireMember();
  const o = await db.businessOutcome.findUnique({ where: { id: clip(fd.get("id"), 40) } });
  if (!o || o.memberId !== me.id) return { error: "Outcome not found." };
  if (!OWNER_MOVES[o.status as OutStatus]?.includes("withdrawn")) return { error: "This outcome can no longer be withdrawn." };
  const err = await moveOutcome(o, "withdrawn", "owner", me.id);
  if (err) return { error: err };
  go(o.id, "withdrawn");
  return null;
}
