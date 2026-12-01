import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { SupportClient } from "./SupportClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Support Centre" };

export default async function SupportPage() {
  const me = await requireMember();
  const tickets = await db.ticket.findMany({
    where: { memberId: me.id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
    orderBy: { updatedAt: "desc" },
    take: 30,
  });

  const rows = tickets.map((t) => ({
    id: t.id,
    subject: t.subject,
    category: t.category,
    priority: t.priority,
    status: t.status,
    createdAt: t.createdAt.toISOString(),
    messages: t.messages.map((msg) => ({
      id: msg.id,
      staff: msg.staff,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    })),
  }));

  return <SupportClient tickets={rows} />;
}
