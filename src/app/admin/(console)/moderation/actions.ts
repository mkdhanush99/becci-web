"use server";
import { revalidatePath } from "next/cache";
import { emailMember } from "@/lib/email";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { notify } from "@/lib/people";
import { moderationQueue } from "@/lib/moderation";

export type ModState = { error?: string; done?: string } | null;
const ACTIONS = ["approve", "hide", "remove", "escalate"] as const;

export async function recordModeration(_: ModState, fd: FormData): Promise<ModState> {
  const admin = await requireAdmin("moderation");
  const key = String(fd.get("key") || ""), action = String(fd.get("action") || "") as (typeof ACTIONS)[number];
  const message = String(fd.get("message") || "").trim().slice(0, 600);
  if (!ACTIONS.includes(action)) return { error: "Choose an action." };
  if (action !== "approve" && message.length < 5) return { error: action === "escalate" ? "Write a note for the Super admin." : "Write the message that will be sent to the member." };
  const q = await moderationQueue();
  const item = [...q.reported, ...q.new, ...q.escalated].find((i) => i.key === key);
  if (!item) return { error: "This item is no longer in the queue." };
  if (item.source === "escalated" && admin.adminRole !== "super_admin") return { error: "Escalated items are decided by the Super admin." };
  if (action === "escalate" && item.source === "escalated") return { error: "This item is already escalated." };

  if (action !== "escalate") {
    if (item.itemKind === "listing") {
      const id = Number(item.itemRef);
      const data = action === "approve" ? { status: "approved", modNote: "" } : action === "hide" ? { status: "hidden", modNote: `Correction requested: ${message}` } : { status: "rejected", modNote: `Removed: ${message}` };
      await db.listing.update({ where: { id }, data });
    } else {
      const ref = item.itemRef;
      if (action === "approve") await db.post.deleteMany({ where: { kind: "MARKET_MOD", title: ref, body: { startsWith: "REPORTED:" } } });
      else {
        await db.post.deleteMany({ where: { kind: "MARKET_MOD", title: ref } });
        await db.post.create({ data: { kind: "MARKET_MOD", title: ref, body: `HIDDEN: ${message}`, link: `${admin.id}:${item.title}` } });
        if (action === "remove") await db.catalogueItem.update({ where: { id: ref }, data: { visibility: "private" } });
      }
    }
  }
  const status = action === "approve" ? "approved" : action === "hide" ? "hidden" : action === "remove" ? "removed" : "escalated";
  // Any earlier escalation of the same item is closed by this decision.
  await db.moderationCase.updateMany({ where: { itemKind: item.itemKind, itemRef: item.itemRef, status: "escalated" }, data: { status, decidedBy: admin.id, decidedAt: new Date() } });
  await db.moderationCase.upsert({
    where: { itemKind_itemRef_source: { itemKind: item.itemKind, itemRef: item.itemRef, source: action === "escalate" ? "escalated" : item.source } },
    update: { status, message, decidedBy: admin.id, decidedAt: new Date(), title: item.title, reason: action === "escalate" ? message : item.reason },
    create: { source: action === "escalate" ? "escalated" : item.source, itemKind: item.itemKind, itemRef: item.itemRef, memberId: item.memberId, title: item.title, reason: action === "escalate" ? message : item.reason, status, message, decidedBy: admin.id, decidedAt: new Date() },
  });
  if (item.memberId && (action === "hide" || action === "remove")) {
    await emailMember(item.memberId, "moderationNotice", { item: item.title, message, removed: action === "remove" }, { entity: `mod:${item.itemKind}:${item.itemRef}:${action}` });
    await notify(item.memberId, action === "hide" ? `Please correct: ${item.title}` : `Removed by BECCI moderation: ${item.title}`, message, item.itemKind === "listing" ? "/requirements" : "/businesses");
  }
  const label = { approve: "approve — keep visible", hide: "hide + request correction", remove: "remove", escalate: "escalate to Super admin" }[action];
  await audit(admin.id, `moderation:${action}`, `${item.kindLabel} ${item.itemKind}#${item.itemRef}`, message || item.reason);
  revalidatePath("/admin");
  const tab = ["reported", "new", "escalated"].includes(String(fd.get("tab"))) ? String(fd.get("tab")) : "reported";
  redirect(`/admin/moderation?tab=${tab}&done=${encodeURIComponent(`Recorded: ${label}.`)}`);
}
