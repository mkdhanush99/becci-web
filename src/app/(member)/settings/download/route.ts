// T4 › Download my data — the member's own records as JSON. Excludes internal admin notes and other members' data.
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const m = await requireMember();
  const [docs, notes, sessions] = await Promise.all([
    db.document.findMany({ where: { memberId: m.id }, select: { kind: true, status: true, createdAt: true } }),
    db.notification.findMany({ where: { memberId: m.id }, select: { title: true, body: true, createdAt: true } }),
    db.session.findMany({ where: { memberId: m.id }, select: { device: true, createdAt: true, lastSeen: true, revokedAt: true } }),
  ]);
  const data = JSON.parse(m.data || "{}");
  const body = {
    exportedAt: new Date().toISOString(),
    account: { name: m.name, mobile: m.mobile, email: m.email, dob: m.dob, memberType: m.memberType, status: m.status, createdAt: m.createdAt },
    registration: data.reg ?? {}, profile: data.bdp ?? {},
    documents: docs, // file contents are not included; request copies from BECCI
    notifications: notes, sessions,
  };
  await db.auditLog.create({ data: { actorId: m.id, action: "account.data_export", target: `member ${m.id}` } });
  return new Response(JSON.stringify(body, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="becci-my-data-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" } });
}
