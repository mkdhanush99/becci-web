// One-time, idempotent: copies 1:1 meetings saved by the first version (Post rows of kind MEETING_1TO1) into the
// Meeting table. Each old post becomes MTG-LEGACY-<post id>; posts already copied, or without a readable time, are skipped.
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const STATUS = { REQUESTED: "requested", CONFIRMED: "accepted", COMPLETED: "completed", CANCELLED: "cancelled" };
let copied = 0, skipped = 0;
try {
  for (const p of await db.post.findMany({ where: { kind: "MEETING_1TO1" } })) {
    const ref = `MTG-LEGACY-${p.id}`;
    if (await db.meeting.findUnique({ where: { ref } })) continue;
    let b; try { b = JSON.parse(p.body || "{}"); } catch { skipped++; continue; }
    const dt = String(b.dateTime || "");
    const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dt) ? new Date(`${dt}:00+05:30`) : new Date(dt);
    if (!b.fromId || !b.toId || isNaN(at.getTime())) { skipped++; continue; }
    const status = STATUS[b.status] ?? "requested";
    await db.meeting.create({ data: {
      ref, requesterId: b.fromId, inviteeId: b.toId, awaitingId: status === "requested" ? b.toId : null,
      topic: String(p.title || "1:1 business meeting").slice(0, 120), agenda: String(b.agenda || "").slice(0, 600),
      mode: b.mode === "online" ? "online" : "in_person", place: String(b.location || "To be agreed").slice(0, 300),
      startsAt: at, minutes: 45, status, completedAt: status === "completed" ? p.createdAt : null, createdAt: p.createdAt,
    } });
    copied++;
  }
  if (copied || skipped) console.log(`1:1 meetings: copied ${copied}, skipped ${skipped}`);
} finally { await db.$disconnect(); }
