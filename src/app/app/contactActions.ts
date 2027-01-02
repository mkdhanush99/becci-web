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
  await notify(toId, `${m.name} requested your contact details`, "Approve or reject in Contact requests.", "/community?tab=connections");
  await audit(m.id, "contact:request", toId);
  revalidatePath("/app/directory");
}
