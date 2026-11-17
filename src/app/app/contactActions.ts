"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, can, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";

const DAY = 86400_000;

export async function requestContact(fd: FormData) {
  const m = await requireMember();
  if (!can(m, "directory")) return;
  const toId = String(fd.get("toId"));
  if (toId === m.id) return;
  const [today, existing] = await Promise.all([
    db.contactRequest.count({ where: { fromId: m.id, createdAt: { gt: new Date(Date.now() - DAY) } } }),
    db.contactRequest.findFirst({ where: { fromId: m.id, toId, OR: [{ status: { in: ["pending", "approved", "blocked"] }, expiresAt: { gt: new Date() } }, { status: "blocked" }] } }),
  ]);
  if (today >= 10 || existing) return; // rate limit / duplicate / blocked
  await db.contactRequest.create({ data: { fromId: m.id, toId, message: String(fd.get("message") || "").slice(0, 300), expiresAt: new Date(Date.now() + 14 * DAY) } });
  await notify(toId, `${m.name} requested your contact details`, "Approve or reject in Contact requests.", "/app/requests");
  await audit(m.id, "contact:request", toId);
  revalidatePath("/app/directory");
}

export async function decideContact(decision: "approved" | "rejected" | "blocked" | "revoked", fd: FormData) {
  const m = await requireMember();
  const id = Number(fd.get("id"));
  const r = await db.contactRequest.findFirst({ where: { id, toId: m.id } }); // only the recipient decides
  if (!r) return;
  await db.contactRequest.update({ where: { id }, data: { status: decision, decidedAt: new Date(), ...(decision === "approved" ? { expiresAt: new Date(Date.now() + 90 * DAY) } : {}) } });
  if (decision === "approved") await notify(r.fromId, `${m.name} shared contact details with you`, "", "/app/directory");
  await audit(m.id, `contact:${decision}`, `request ${id} from ${r.fromId}`);
  revalidatePath("/app/requests");
}
