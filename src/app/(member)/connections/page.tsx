import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseConnectionNotes } from "@/lib/connections";
import { ConnectionsClient, type ConnectionRow } from "./ConnectionsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Connections & Private Notes" };

export default async function ConnectionsPage() {
  const me = await requireMember();

  const [self, members, businesses, contactReqs] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, select: { data: true } }),
    db.member.findMany({
      where: { id: { not: me.id }, status: { in: ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION"] } },
      select: { id: true, name: true, profession: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
    db.business.findMany({
      where: { archivedAt: null, primary: true },
      select: { memberId: true, name: true },
    }),
    db.contactRequest.findMany({
      where: { status: "approved", OR: [{ fromId: me.id }, { toId: me.id }] },
      select: { fromId: true, toId: true },
    }),
  ]);

  const notesMap = parseConnectionNotes(self?.data || "{}");
  const bizByMember = new Map(businesses.map((b) => [b.memberId, b.name]));
  const connectedIds = new Set(
    contactReqs.map((c) => (c.fromId === me.id ? c.toId : c.fromId)),
  );

  const rows: ConnectionRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    profession: m.profession || "Member",
    businessName: bizByMember.get(m.id) ?? "",
    connected: connectedIds.has(m.id),
    note: notesMap[m.id] ?? null,
  }));

  return <ConnectionsClient rows={rows} />;
}
